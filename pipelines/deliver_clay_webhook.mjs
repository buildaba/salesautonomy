#!/usr/bin/env node
/**
 * Sales Autonomy — Signed Universal / Clay Webhook Pusher
 *
 * Pushes clean corporate accounts or Monday deltas directly into Clay, Zapier,
 * Make, n8n, or any custom webhook endpoint with:
 *   - DNS-resolved SSRF protection (`assertSafeWebhookUrl`)
 *   - Anti-replay HMAC-SHA256 signing (`t=<ts>,v1=<hex>`)
 *   - Deterministic Idempotency-Key headers
 *   - White-label header prefix & source tag
 *   - 3 payload modes: `flat_record`, `envelope_single`, `envelope_batch`
 *   - 5-step exponential backoff with jitter and `Retry-After` support
 *
 * Usage:
 *   node pipelines/deliver_clay_webhook.mjs \
 *     --webhook https://api.clay.com/v3/sources/webhook/... \
 *     --input ./out/run_01/weekly_deltas.json \
 *     [--mode flat_record|envelope_single|envelope_batch] \
 *     [--secret whsec_...] \
 *     [--auth-header "x-clay-webhook-auth:secret"] \
 *     [--source-tag sales_autonomy] \
 *     [--header-prefix X-SalesAutonomy] \
 *     [--batch-size 50] \
 *     [--delay-ms 150] \
 *     [--limit 50] \
 *     [--fast-retry] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  assertSafeWebhookUrl,
  buildWebhookHeaders,
  signWebhookPayload,
} from './lib/crypto_vault.mjs';
import { loadProjectEnv } from './lib/http_client.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function parseAuthHeader(rawHeader) {
  if (!rawHeader || typeof rawHeader !== 'string') return {};
  const idx = rawHeader.indexOf(':');
  if (idx === -1) return {};
  const name = rawHeader.slice(0, idx).trim();
  const value = rawHeader.slice(idx + 1).trim();
  if (!name || !value) return {};
  return { [name]: value };
}

function inferEventType(item) {
  if (item.event_type) return item.event_type;
  const change = String(item.change_type || '').toLowerCase();
  const status = String(item.account?.record_status || item.record_status || '').toLowerCase();
  if (!change || change === 'new_account') return 'account.created';
  if (change === 'closed' || status === 'closed' || status === 'out_of_fit') return 'account.disqualified';
  if (['expansion', 'ownership_shift', 'permit', 'tech_change'].includes(change)) return 'signal.detected';
  return 'account.updated';
}

function normalizeSourceItem(item) {
  const acct = item.account && typeof item.account === 'object' ? item.account : item;
  const externalId = item.external_account_id || acct.external_account_id || item.account_id || null;
  const detectedOn = item.detected_on || acct.last_checked_at || new Date().toISOString().slice(0, 10);
  const eventType = inferEventType(item);
  const hashSeed = item.payload_sha256 || acct.payload_sha256 || sha256(JSON.stringify(item));
  const idempotencyKey =
    item.idempotency_key ||
    sha256(`${externalId || acct.parent_company || 'row'}|${eventType}|${hashSeed}|${detectedOn}`);
  const eventId = item.event_id || crypto.randomUUID();

  return {
    event_id: eventId,
    event_type: eventType,
    idempotency_key: idempotencyKey,
    occurred_at: item.occurred_at || acct.last_checked_at || new Date().toISOString(),
    changed_fields: item.changed_fields && typeof item.changed_fields === 'object' ? item.changed_fields : {},
    external_account_id: externalId,
    vertical: acct.vertical || item.vertical || null,
    parent_company: item.parent_company || acct.parent_company || '',
    domain: item.domain ?? acct.domain ?? null,
    hq_city: item.hq_city ?? acct.hq_city ?? null,
    hq_state: item.hq_state ?? acct.hq_state ?? null,
    operating_states: Array.isArray(acct.operating_states) ? acct.operating_states : [],
    location_count: acct.location_count ?? item.location_count ?? null,
    team_page_url: acct.team_page_url || item.team_page_url || null,
    target_buyer_titles: Array.isArray(acct.target_buyer_titles) ? acct.target_buyer_titles : [],
    custom_fit_fields: acct.custom_fit_fields || item.custom_fit_fields || {},
    identifiers: acct.identifiers || item.identifiers || {},
    change_type: item.change_type || null,
    raw_fact: item.raw_fact || acct.raw_fact || '',
    fit_rule_passed: acct.fit_rule_passed || item.fit_rule_passed || item.why_it_matters || '',
    why_it_matters: item.why_it_matters || '',
    source_url: item.source_url || acct.source_url || null,
    confidence_status: acct.confidence_status || item.confidence_status || 'verified',
    record_status: item.change_type === 'closed' ? 'closed' : acct.record_status || item.record_status || 'active',
    priority_score: acct.priority_score ?? item.priority_score ?? null,
    detected_on: detectedOn,
  };
}

function buildFlatRecord(norm, sourceTag) {
  const flat = {
    source: sourceTag,
    data_posture: 'pure_corporate_entity_only',
    event_id: norm.event_id,
    event_type: norm.event_type,
    idempotency_key: norm.idempotency_key,
    external_account_id: norm.external_account_id,
    vertical: norm.vertical,
    parent_company: norm.parent_company,
    domain: norm.domain,
    hq_city: norm.hq_city,
    hq_state: norm.hq_state,
    operating_states: norm.operating_states.length > 0 ? norm.operating_states.join(', ') : null,
    location_count: norm.location_count,
    team_page_url: norm.team_page_url,
    target_buyer_titles: norm.target_buyer_titles.length > 0 ? norm.target_buyer_titles.join(', ') : null,
    change_type: norm.change_type,
    changed_fields: Object.keys(norm.changed_fields || {}).join(', ') || null,
    raw_fact: norm.raw_fact,
    fit_rule_passed: norm.fit_rule_passed,
    source_url: norm.source_url,
    confidence_status: norm.confidence_status,
    record_status: norm.record_status,
    priority_score: norm.priority_score,
    detected_on: norm.detected_on,
  };

  if (norm.identifiers && typeof norm.identifiers === 'object') {
    for (const [k, v] of Object.entries(norm.identifiers)) {
      if (v !== null && v !== undefined && v !== '') {
        flat[`id_${k}`] = v;
      }
    }
  }

  if (norm.custom_fit_fields && typeof norm.custom_fit_fields === 'object') {
    for (const [k, v] of Object.entries(norm.custom_fit_fields)) {
      flat[`fit_${k}`] = v;
    }
  }
  return flat;
}

function buildEnvelopeSingle(norm, { sourceTag, tenantId }) {
  return {
    event_id: norm.event_id,
    event_type: norm.event_type,
    idempotency_key: norm.idempotency_key,
    occurred_at: norm.occurred_at,
    tenant_id: tenantId || null,
    source: sourceTag,
    data_posture: 'pure_corporate_entity_only',
    changed_fields: norm.changed_fields,
    data: {
      external_account_id: norm.external_account_id,
      vertical: norm.vertical,
      parent_company: norm.parent_company,
      domain: norm.domain,
      hq_city: norm.hq_city,
      hq_state: norm.hq_state,
      operating_states: norm.operating_states,
      location_count: norm.location_count,
      team_page_url: norm.team_page_url,
      target_buyer_titles: norm.target_buyer_titles,
      custom_fit_fields: norm.custom_fit_fields,
      identifiers: norm.identifiers,
      change_type: norm.change_type,
      raw_fact: norm.raw_fact,
      fit_rule_passed: norm.fit_rule_passed,
      why_it_matters: norm.why_it_matters,
      source_url: norm.source_url,
      confidence_status: norm.confidence_status,
      record_status: norm.record_status,
      priority_score: norm.priority_score,
      detected_on: norm.detected_on,
    },
  };
}

function parseRetryAfterMs(retryAfterHeader, fallbackMs) {
  if (!retryAfterHeader) return fallbackMs;
  const seconds = Number(retryAfterHeader);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(30_000, Math.max(50, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(retryAfterHeader);
  if (Number.isFinite(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) return Math.min(30_000, diff);
  }
  return fallbackMs;
}

async function postWithBackoff({
  url,
  bodyStr,
  secret,
  eventType,
  eventId,
  idempotencyKey,
  headerPrefix,
  customHeaders,
  maxAttempts = 5,
  fastRetry = false,
}) {
  const baseMs = fastRetry ? 25 : 1000;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const sig = secret ? signWebhookPayload(bodyStr, secret).headerValue : null;
    const headers = buildWebhookHeaders({
      eventType,
      eventId,
      idempotencyKey,
      signatureHeader: sig,
      headerPrefix,
      customHeaders,
    });

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: bodyStr,
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      });

      if (res.status >= 300 && res.status < 400) {
        return {
          ok: false,
          status: res.status,
          attempts: attempt,
          error: `Destination returned redirect HTTP ${res.status}. Redirects are blocked to prevent SSRF.`,
        };
      }

      if (res.ok) {
        return { ok: true, status: res.status, attempts: attempt };
      }

      const errText = (await res.text()).slice(0, 240);
      const retryable = res.status === 429 || res.status === 408 || res.status >= 500;
      if (!retryable || attempt === maxAttempts) {
        return { ok: false, status: res.status, attempts: attempt, error: errText };
      }

      const expMs = baseMs * 2 ** (attempt - 1);
      const jitterMs = Math.floor(Math.random() * Math.max(10, Math.round(expMs * 0.25)));
      const waitMs = parseRetryAfterMs(res.headers.get('retry-after'), expMs + jitterMs);
      await sleep(waitMs);
    } catch (err) {
      if (attempt === maxAttempts) {
        return { ok: false, status: 0, attempts: attempt, error: err.message.slice(0, 240) };
      }
      const expMs = baseMs * 2 ** (attempt - 1);
      const jitterMs = Math.floor(Math.random() * Math.max(10, Math.round(expMs * 0.25)));
      await sleep(expMs + jitterMs);
    }
  }

  return { ok: false, status: 500, attempts: maxAttempts, error: 'Retry budget exhausted' };
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);

  if (!args.input || (!args.webhook && !dryRun)) {
    console.error(
      'Usage: node pipelines/deliver_clay_webhook.mjs --webhook <url> --input <accounts.json|weekly_deltas.json> [--mode flat_record|envelope_single|envelope_batch] [--secret <whsec>] [--auth-header "x-clay-webhook-auth:secret"] [--source-tag sales_autonomy] [--header-prefix X-SalesAutonomy] [--batch-size 50] [--delay-ms 150] [--limit 50] [--fast-retry] [--dry-run]',
    );
    process.exit(1);
  }

  const mode = ['flat_record', 'envelope_single', 'envelope_batch'].includes(String(args.mode || ''))
    ? String(args.mode)
    : 'flat_record';
  const sourceTag = String(args['source-tag'] || 'sales_autonomy').trim();
  const headerPrefix = String(args['header-prefix'] || 'X-SalesAutonomy').trim();
  const tenantId = args.tenant ? String(args.tenant).trim() : null;
  const batchSize = Math.min(100, Math.max(1, Number.parseInt(String(args['batch-size'] || '50'), 10) || 50));
  const delayMs = Math.max(0, Number.parseInt(String(args['delay-ms'] || '150'), 10) || 150);
  const fastRetry = Boolean(args['fast-retry']);
  const secret = args.secret || process.env.CLAY_WEBHOOK_SECRET || process.env.WEBHOOK_SIGNING_SECRET || '';
  const customHeaders = parseAuthHeader(args['auth-header'] || process.env.CLAY_WEBHOOK_AUTH_HEADER || '');

  const raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.accounts || raw.changes || raw.events || [];
  const limit = args.limit
    ? Math.min(rows.length, Number.parseInt(String(args.limit), 10) || rows.length)
    : rows.length;
  const normalizedRows = rows.slice(0, limit).map(normalizeSourceItem);

  // Build outbound dispatch envelopes
  const dispatches = [];
  if (mode === 'envelope_batch') {
    for (const batch of chunk(normalizedRows, batchSize)) {
      const batchId = `batch_${crypto.randomUUID()}`;
      const batchIdemKey = sha256(batch.map((r) => r.idempotency_key).join('|'));
      const payload = {
        batch_id: batchId,
        source: sourceTag,
        tenant_id: tenantId,
        data_posture: 'pure_corporate_entity_only',
        event_count: batch.length,
        events: batch.map((r) => buildEnvelopeSingle(r, { sourceTag, tenantId })),
      };
      dispatches.push({
        label: `${batchId} (${batch.length} events)`,
        eventType: 'sync.batch',
        eventId: batchId,
        idempotencyKey: batchIdemKey,
        payload,
      });
    }
  } else {
    for (const norm of normalizedRows) {
      const payload =
        mode === 'envelope_single'
          ? buildEnvelopeSingle(norm, { sourceTag, tenantId })
          : buildFlatRecord(norm, sourceTag);
      dispatches.push({
        label: norm.parent_company || norm.external_account_id,
        eventType: norm.event_type,
        eventId: norm.event_id,
        idempotencyKey: norm.idempotency_key,
        payload,
      });
    }
  }

  if (dryRun) {
    const sample = dispatches[0] || null;
    const sampleBody = sample ? JSON.stringify(sample.payload) : '';
    const sampleHeaders = sample
      ? buildWebhookHeaders({
          eventType: sample.eventType,
          eventId: sample.eventId,
          idempotencyKey: sample.idempotencyKey,
          signatureHeader: secret ? signWebhookPayload(sampleBody, secret).headerValue : null,
          headerPrefix,
          customHeaders: Object.keys(customHeaders).length > 0 ? { [Object.keys(customHeaders)[0]]: '[redacted]' } : {},
        })
      : null;

    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          payload_mode: mode,
          webhook: args.webhook || '(dry-run)',
          source_tag: sourceTag,
          header_prefix: headerPrefix,
          rows_ready: normalizedRows.length,
          requests_ready: dispatches.length,
          signed_hmac: Boolean(secret),
          sample_headers: sampleHeaders,
          sample_payload: sample?.payload || null,
        },
        null,
        2,
      ),
    );
    return;
  }

  await assertSafeWebhookUrl(args.webhook);

  let sent = 0;
  const failures = [];

  for (const item of dispatches) {
    const result = await postWithBackoff({
      url: args.webhook,
      bodyStr: JSON.stringify(item.payload),
      secret,
      eventType: item.eventType,
      eventId: item.eventId,
      idempotencyKey: item.idempotencyKey,
      headerPrefix,
      customHeaders,
      maxAttempts: 5,
      fastRetry,
    });
    if (result.ok) {
      sent += 1;
    } else {
      failures.push({
        target: item.label,
        idempotency_key: item.idempotencyKey,
        status: result.status,
        attempts: result.attempts,
        error: result.error,
      });
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  console.log(
    JSON.stringify(
      {
        status: failures.length === 0 ? 'ok' : 'partial',
        payload_mode: mode,
        sent,
        failed: failures.length,
        failures: failures.slice(0, 10),
      },
      null,
      2,
    ),
  );
  if (failures.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Webhook delivery failed:', err.message);
  process.exit(1);
});
