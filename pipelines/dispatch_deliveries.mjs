#!/usr/bin/env node
/**
 * Sales Autonomy — Universal Canonical Outbox Delivery Dispatcher
 *
 * Consumes immutable `public.sync_events` (or a local `--input` JSON fallback)
 * and delivers across every active `public.delivery_destinations` target:
 *   - Universal Signed Webhooks (`webhook`, `clay_webhook`) in 3 payload modes:
 *       1. `flat_record`     (Clay / Zapier / Make auto-mapping)
 *       2. `envelope_single` (Standard event envelope with `changed_fields` + `data`)
 *       3. `envelope_batch`  (Chunked up to 100 events `{ batch_id, event_count, events }`)
 *   - HubSpot Batch v3 (`hubspot`) with decrypted per-tenant credentials via child env
 *   - Salesforce Composite (`salesforce`) with decrypted per-tenant OAuth creds via child env
 *   - Monday Change Log Digest (`email_digest`) via Resend with signed Storage CSV links
 *
 * Security & Reliability:
 *   - Decrypts `tenant_credentials`, `signing_secret_encrypted`, and `custom_headers_encrypted`
 *     using AES-256-GCM (`pipelines/lib/crypto_vault.mjs`).
 *   - Anti-replay HMAC-SHA256 webhook signatures (`t=<ts>,v1=<hex>`) + DNS-resolved SSRF guard.
 *   - 5-attempt exponential backoff with jitter + `Retry-After` handling.
 *   - Logs every attempt in `public.delivery_attempts` (`retrying` -> `succeeded` | `dead_lettered`).
 *   - Advances `delivery_destinations.last_delivered_cursor` only contiguously on success.
 *   - Supports `--test-destination <uuid>` and `--replay-dlq`.
 *
 * Usage:
 *   node pipelines/dispatch_deliveries.mjs --tenant client_acme [--run-id <uuid>] [--run-dir ./out/run_01] [--fast-retry] [--dry-run]
 *   node pipelines/dispatch_deliveries.mjs --tenant client_acme --test-destination <uuid> [--dry-run]
 *   node pipelines/dispatch_deliveries.mjs --tenant client_acme --replay-dlq [--destination <uuid>] [--fast-retry]
 *   node pipelines/dispatch_deliveries.mjs --input ./out/run_01/weekly_deltas.json --webhook https://... [--mode flat_record] [--dry-run]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  assertSafeWebhookUrl,
  buildWebhookHeaders,
  decryptSecret,
  signWebhookPayload,
} from './lib/crypto_vault.mjs';
import { curlRequest, loadProjectEnv } from './lib/http_client.mjs';
import { sendOpsAlert } from './lib/ops_alert.mjs';

const execFileAsync = promisify(execFile);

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

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function getSupabaseEnv() {
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) return null;
  return { baseUrl, serviceKey };
}

async function supabaseRest(env, method, endpoint, { body, prefer, headers = {} } = {}) {
  const reqHeaders = {
    apikey: env.serviceKey,
    Authorization: `Bearer ${env.serviceKey}`,
    ...headers,
  };
  if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';
  if (prefer) reqHeaders.Prefer = prefer;

  const url = `${env.baseUrl}/rest/v1/${endpoint}`;
  const serialized = body !== undefined ? JSON.stringify(body) : undefined;
  let ok = false;
  let status = 0;
  let text = '';

  try {
    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: serialized,
      signal: AbortSignal.timeout(25_000),
    });
    ok = res.ok;
    status = res.status;
    text = await res.text();
  } catch {
    const fallback = await curlRequest(url, {
      method,
      headers: reqHeaders,
      body: serialized,
      timeoutSec: 25,
    });
    ok = fallback.ok;
    status = fallback.status;
    text = fallback.text;
  }

  if (!ok) {
    const err = new Error(`Supabase REST ${method} ${endpoint} (${status}): ${text.slice(0, 300)}`);
    err.status = status;
    err.bodyText = text;
    throw err;
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function createSignedStorageUrl(env, bucket, objectPath, expiresInSec = 604800) {
  if (!env || !bucket || !objectPath) return null;
  const encodedPath = objectPath
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
  try {
    const res = await fetch(`${env.baseUrl}/storage/v1/object/sign/${bucket}/${encodedPath}`, {
      method: 'POST',
      headers: {
        apikey: env.serviceKey,
        Authorization: `Bearer ${env.serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: expiresInSec }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const signedPath = data?.signedURL || data?.signedUrl || '';
    if (!signedPath) return null;
    if (signedPath.startsWith('http')) return signedPath;
    return `${env.baseUrl}/storage/v1${signedPath.startsWith('/') ? '' : '/'}${signedPath}`;
  } catch {
    return null;
  }
}

function tryDecryptJsonOrString(encryptedVal) {
  if (!encryptedVal) return null;
  const decrypted = decryptSecret(encryptedVal);
  try {
    return JSON.parse(decrypted);
  } catch {
    return decrypted;
  }
}

function parseCustomHeaders(encryptedHeaders) {
  if (!encryptedHeaders) return {};
  const val = tryDecryptJsonOrString(encryptedHeaders);
  if (val && typeof val === 'object' && !Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const idx = val.indexOf(':');
    if (idx > 0) {
      return { [val.slice(0, idx).trim()]: val.slice(idx + 1).trim() };
    }
  }
  return {};
}

function parseCredentialPayload(credRow) {
  if (!credRow?.encrypted_payload) return null;
  const val = tryDecryptJsonOrString(credRow.encrypted_payload);
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return { ...val, ...(credRow.metadata || {}), auth_mode: credRow.auth_mode };
  }
  if (typeof val === 'string') {
    return { access_token: val, ...(credRow.metadata || {}), auth_mode: credRow.auth_mode };
  }
  return null;
}

function formatFlatRecord(event, sourceTag) {
  const data = event.payload || {};
  const flat = {
    source: sourceTag,
    data_posture: 'pure_corporate_entity_only',
    event_id: event.event_id,
    event_type: event.event_type,
    idempotency_key: event.idempotency_key,
    occurred_at: event.created_at || new Date().toISOString(),
    external_account_id: event.external_account_id || data.external_account_id || null,
    vertical: data.vertical || null,
    parent_company: data.parent_company || null,
    domain: data.domain || null,
    hq_city: data.hq_city || null,
    hq_state: data.hq_state || null,
    operating_states: Array.isArray(data.operating_states) ? data.operating_states.join(', ') : null,
    location_count: data.location_count ?? null,
    team_page_url: data.team_page_url || null,
    target_buyer_titles: Array.isArray(data.target_buyer_titles)
      ? data.target_buyer_titles.join(', ')
      : null,
    change_type: data.change_type || null,
    changed_fields: Object.keys(event.changed_fields || {}).join(', ') || null,
    raw_fact: data.raw_fact || '',
    fit_rule_passed: data.fit_rule_passed || data.why_it_matters || '',
    source_url: data.source_url || null,
    confidence_status: data.confidence_status || 'verified',
    record_status: data.record_status || 'active',
    priority_score: data.priority_score ?? null,
    detected_on: data.detected_on || (event.created_at || new Date().toISOString()).slice(0, 10),
  };

  if (data.identifiers && typeof data.identifiers === 'object') {
    for (const [k, v] of Object.entries(data.identifiers)) {
      if (v !== null && v !== undefined && v !== '') flat[`id_${k}`] = v;
    }
  }
  if (data.custom_fit_fields && typeof data.custom_fit_fields === 'object') {
    for (const [k, v] of Object.entries(data.custom_fit_fields)) {
      flat[`fit_${k}`] = v;
    }
  }
  return flat;
}

function formatEnvelopeSingle(event, sourceTag) {
  return {
    event_id: event.event_id,
    event_type: event.event_type,
    idempotency_key: event.idempotency_key,
    occurred_at: event.created_at || new Date().toISOString(),
    tenant_id: event.tenant_id,
    source: sourceTag,
    data_posture: 'pure_corporate_entity_only',
    changed_fields: event.changed_fields || {},
    data: event.payload || {},
  };
}

function formatEnvelopeBatch(events, { tenantId, sourceTag }) {
  const batchId = `batch_${crypto.randomUUID()}`;
  return {
    batchId,
    idempotencyKey: sha256(events.map((e) => e.idempotency_key).join('|')),
    payload: {
      batch_id: batchId,
      source: sourceTag,
      tenant_id: tenantId,
      data_posture: 'pure_corporate_entity_only',
      event_count: events.length,
      events: events.map((e) => ({
        event_id: e.event_id,
        event_type: e.event_type,
        idempotency_key: e.idempotency_key,
        occurred_at: e.created_at || new Date().toISOString(),
        changed_fields: e.changed_fields || {},
        data: e.payload || {},
      })),
    },
  };
}

function parseRetryAfterMs(headerVal, fallbackMs) {
  if (!headerVal) return fallbackMs;
  const secs = Number(headerVal);
  if (Number.isFinite(secs) && secs >= 0) {
    return Math.min(30_000, Math.max(50, Math.round(secs * 1000)));
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) return Math.min(30_000, diff);
  }
  return fallbackMs;
}

async function createOrUpdateAttempt(supaEnv, existingAttemptId, row) {
  if (!supaEnv) return existingAttemptId || null;
  const writeRow = async (payload) => {
    if (!existingAttemptId) {
      const inserted = await supabaseRest(supaEnv, 'POST', 'delivery_attempts', {
        body: payload,
        prefer: 'return=representation',
      });
      return Array.isArray(inserted) && inserted[0]?.id ? inserted[0].id : null;
    }
    await supabaseRest(
      supaEnv,
      'PATCH',
      `delivery_attempts?id=eq.${encodeURIComponent(existingAttemptId)}`,
      {
        body: { ...payload, updated_at: new Date().toISOString() },
        prefer: 'return=minimal',
      },
    );
    return existingAttemptId;
  };

  try {
    return await writeRow(row);
  } catch (err) {
    const msg = err.bodyText || err.message || '';
    if ('batch_cursor_ids' in row && (msg.includes('batch_cursor_ids') || msg.includes('PGRST204'))) {
      const { batch_cursor_ids: _ignored, ...stripped } = row;
      try {
        return await writeRow(stripped);
      } catch (err2) {
        console.error('[dispatch_deliveries] Failed writing delivery_attempts:', err2.message);
        return existingAttemptId || null;
      }
    }
    console.error('[dispatch_deliveries] Failed writing delivery_attempts:', err.message);
    return existingAttemptId || null;
  }
}

async function updateDestinationStatus(supaEnv, destId, patch) {
  if (!supaEnv || !destId) return;
  try {
    await supabaseRest(
      supaEnv,
      'PATCH',
      `delivery_destinations?id=eq.${encodeURIComponent(destId)}`,
      {
        body: { ...patch, updated_at: new Date().toISOString() },
        prefer: 'return=minimal',
      },
    );
  } catch {
    // Non-fatal status update
  }
}

/**
 * Send one signed HTTP webhook request with 5-attempt exponential backoff + jitter
 * and full `delivery_attempts` audit logging (`retrying` -> `succeeded` | `dead_lettered`).
 */
async function deliverWebhookRequest({
  supaEnv,
  tenantId,
  destination,
  runId,
  eventCursorId,
  batchCursorIds = null,
  eventType,
  eventId,
  idempotencyKey,
  payload,
  signingSecret,
  customHeaders,
  headerPrefix,
  maxAttempts = 5,
  fastRetry = false,
  existingAttemptId = null,
}) {
  const bodyStr = JSON.stringify(payload);
  const baseMs = fastRetry ? 25 : 1000;
  let attemptRowId = existingAttemptId;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const signatureHeader = signingSecret ? signWebhookPayload(bodyStr, signingSecret).headerValue : null;
    const headers = buildWebhookHeaders({
      eventType,
      eventId,
      idempotencyKey,
      signatureHeader,
      headerPrefix,
      customHeaders,
    });

    let httpStatus = null;
    let responseExcerpt = null;
    let errorMessage = null;
    let retryAfterHeader = null;
    let retryable = false;

    try {
      const res = await fetch(destination.target_url, {
        method: 'POST',
        headers,
        body: bodyStr,
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      });
      httpStatus = res.status;
      if (httpStatus >= 300 && httpStatus < 400) {
        errorMessage = `Destination returned redirect HTTP ${httpStatus}. Redirects are blocked to prevent SSRF.`;
        retryable = false;
        attemptRowId = await createOrUpdateAttempt(supaEnv, attemptRowId, {
          tenant_id: tenantId,
          destination_id: destination.id,
          run_id: runId || null,
          event_cursor_id: eventCursorId ?? null,
          ...(Array.isArray(batchCursorIds) && batchCursorIds.length > 0 ? { batch_cursor_ids: batchCursorIds } : {}),
          idempotency_key: idempotencyKey,
          status: 'dead_lettered',
          attempt_count: attempt,
          max_attempts: maxAttempts,
          http_status: httpStatus,
          response_excerpt: null,
          error_message: errorMessage,
          next_retry_at: null,
          delivered_at: null,
        });
        return { ok: false, status: httpStatus, attempts: attempt, error: errorMessage, attempt_id: attemptRowId };
      }
      retryAfterHeader = res.headers.get('retry-after');
      const text = await res.text();
      responseExcerpt = text.slice(0, 300);

      if (res.ok) {
        attemptRowId = await createOrUpdateAttempt(supaEnv, attemptRowId, {
          tenant_id: tenantId,
          destination_id: destination.id,
          run_id: runId || null,
          event_cursor_id: eventCursorId ?? null,
          ...(Array.isArray(batchCursorIds) && batchCursorIds.length > 0 ? { batch_cursor_ids: batchCursorIds } : {}),
          idempotency_key: idempotencyKey,
          status: 'succeeded',
          attempt_count: attempt,
          max_attempts: maxAttempts,
          http_status: httpStatus,
          response_excerpt: responseExcerpt,
          error_message: null,
          next_retry_at: null,
          delivered_at: new Date().toISOString(),
        });
        return { ok: true, status: httpStatus, attempts: attempt, attempt_id: attemptRowId };
      }

      errorMessage = `HTTP ${httpStatus}: ${responseExcerpt}`;
      retryable = httpStatus === 429 || httpStatus === 408 || httpStatus >= 500;
    } catch (err) {
      errorMessage = err.message.slice(0, 300);
      retryable = true;
    }

    const willRetry = retryable && attempt < maxAttempts;
    const expMs = baseMs * 2 ** (attempt - 1);
    const jitterMs = Math.floor(Math.random() * Math.max(10, Math.round(expMs * 0.25)));
    const waitMs = willRetry ? parseRetryAfterMs(retryAfterHeader, expMs + jitterMs) : 0;

    attemptRowId = await createOrUpdateAttempt(supaEnv, attemptRowId, {
      tenant_id: tenantId,
      destination_id: destination.id,
      run_id: runId || null,
      event_cursor_id: eventCursorId ?? null,
      ...(Array.isArray(batchCursorIds) && batchCursorIds.length > 0 ? { batch_cursor_ids: batchCursorIds } : {}),
      idempotency_key: idempotencyKey,
      status: willRetry ? 'retrying' : 'dead_lettered',
      attempt_count: attempt,
      max_attempts: maxAttempts,
      http_status: httpStatus,
      response_excerpt: responseExcerpt,
      error_message: errorMessage,
      next_retry_at: willRetry ? new Date(Date.now() + waitMs).toISOString() : null,
      delivered_at: null,
    });

    if (!willRetry) {
      return {
        ok: false,
        status: httpStatus,
        attempts: attempt,
        dead_lettered: true,
        attempt_id: attemptRowId,
        error: errorMessage,
      };
    }
    await sleep(waitMs);
  }

  return { ok: false, status: 500, attempts: maxAttempts, dead_lettered: true, error: 'Retry exhausted' };
}

async function dispatchWebhookDestination({
  supaEnv,
  tenantId,
  destination,
  events,
  runId,
  whiteLabel,
  fastRetry,
  dryRun,
}) {
  const allowedTypes = Array.isArray(destination.event_types) && destination.event_types.length > 0
    ? new Set(destination.event_types)
    : new Set(['account.created', 'account.updated', 'account.disqualified', 'signal.detected']);

  const filtered = events.filter((e) => allowedTypes.has(e.event_type));
  const payloadMode = destination.payload_mode || 'flat_record';
  const sourceTag = destination.config?.source_tag || whiteLabel?.source_tag || 'sales_autonomy';
  const headerPrefix =
    destination.config?.header_prefix || whiteLabel?.header_prefix || 'X-SalesAutonomy';

  if (filtered.length === 0) {
    return {
      destination_id: destination.id,
      name: destination.name,
      type: destination.destination_type,
      payload_mode: payloadMode,
      status: 'skipped_no_matching_events',
      delivered: 0,
      failed: 0,
    };
  }

  if (dryRun) {
    const samplePayload =
      payloadMode === 'envelope_batch'
        ? formatEnvelopeBatch(filtered.slice(0, 5), { tenantId, sourceTag }).payload
        : payloadMode === 'envelope_single'
          ? formatEnvelopeSingle(filtered[0], sourceTag)
          : formatFlatRecord(filtered[0], sourceTag);

    return {
      destination_id: destination.id,
      name: destination.name,
      type: destination.destination_type,
      payload_mode: payloadMode,
      target_url: destination.target_url,
      mode: 'dry_run',
      events_matched: filtered.length,
      header_prefix: headerPrefix,
      source_tag: sourceTag,
      sample_payload: samplePayload,
    };
  }

  // Enforce DNS-resolved SSRF guard before touching network
  await assertSafeWebhookUrl(destination.target_url);

  const signingSecret =
    destination._plainSigningSecret ||
    (destination.signing_secret_encrypted ? decryptSecret(destination.signing_secret_encrypted) : null);
  const customHeaders =
    destination._plainCustomHeaders || parseCustomHeaders(destination.custom_headers_encrypted);

  let delivered = 0;
  let failed = 0;
  let highestContiguousCursor = Number(destination.last_delivered_cursor || 0);
  let encounteredFailure = false;
  const errors = [];

  if (payloadMode === 'envelope_batch') {
    const batchSize = Math.min(100, Math.max(1, Number(destination.config?.batch_size || 100)));
    for (const batchEvents of chunk(filtered, batchSize)) {
      const { batchId, idempotencyKey, payload } = formatEnvelopeBatch(batchEvents, {
        tenantId,
        sourceTag,
      });
      const batchCursors = batchEvents.map((e) => Number(e.cursor_id || 0)).filter((n) => n > 0);
      const lastCursorInBatch = batchCursors.length > 0 ? batchCursors[batchCursors.length - 1] : 0;
      const res = await deliverWebhookRequest({
        supaEnv,
        tenantId,
        destination,
        runId,
        eventCursorId: lastCursorInBatch || null,
        batchCursorIds: batchCursors,
        eventType: 'sync.batch',
        eventId: batchId,
        idempotencyKey,
        payload,
        signingSecret,
        customHeaders,
        headerPrefix,
        fastRetry,
      });

      if (res.ok) {
        delivered += batchEvents.length;
        if (!encounteredFailure && lastCursorInBatch > highestContiguousCursor) {
          highestContiguousCursor = lastCursorInBatch;
        }
      } else {
        failed += batchEvents.length;
        encounteredFailure = true;
        errors.push({ batch_id: batchId, error: res.error, status: res.status });
      }
    }
  } else {
    const delayMs = Math.max(0, Number(destination.config?.delay_ms ?? (fastRetry ? 0 : 100)));
    for (const ev of filtered) {
      const payload =
        payloadMode === 'envelope_single'
          ? formatEnvelopeSingle(ev, sourceTag)
          : formatFlatRecord(ev, sourceTag);
      const cursorNum = Number(ev.cursor_id || 0);

      const res = await deliverWebhookRequest({
        supaEnv,
        tenantId,
        destination,
        runId,
        eventCursorId: cursorNum || null,
        eventType: ev.event_type,
        eventId: ev.event_id,
        idempotencyKey: ev.idempotency_key,
        payload,
        signingSecret,
        customHeaders,
        headerPrefix,
        fastRetry,
      });

      if (res.ok) {
        delivered += 1;
        if (!encounteredFailure && cursorNum > highestContiguousCursor) {
          highestContiguousCursor = cursorNum;
        }
      } else {
        failed += 1;
        encounteredFailure = true;
        errors.push({
          event_id: ev.event_id,
          cursor_id: cursorNum,
          error: res.error,
          status: res.status,
        });
      }

      if (delayMs > 0) await sleep(delayMs);
    }
  }

  const finalStatus = failed === 0 ? 'succeeded' : delivered > 0 ? 'partial_failure' : 'failed';
  await updateDestinationStatus(supaEnv, destination.id, {
    last_delivered_cursor: highestContiguousCursor,
    last_status: finalStatus,
    last_delivered_at: delivered > 0 ? new Date().toISOString() : destination.last_delivered_at,
  });

  return {
    destination_id: destination.id,
    name: destination.name,
    type: destination.destination_type,
    payload_mode: payloadMode,
    status: finalStatus,
    delivered,
    failed,
    last_delivered_cursor: highestContiguousCursor,
    errors: errors.slice(0, 10),
  };
}

function writeEventsToTempInput(events, prefixName) {
  const tmpFile = path.join(os.tmpdir(), `${prefixName}_${crypto.randomUUID()}.json`);
  const accountItems = events
    .filter((e) => e.event_type !== 'sync.weekly_digest')
    .map((e) => ({
      ...(e.payload || {}),
      external_account_id: e.external_account_id || e.payload?.external_account_id,
      change_type: e.payload?.change_type || (e.event_type === 'account.disqualified' ? 'closed' : 'updated'),
    }));
  fs.writeFileSync(tmpFile, JSON.stringify(accountItems, null, 2));
  return { tmpFile, count: accountItems.length };
}

async function dispatchHubspotDestination({
  supaEnv,
  tenantId,
  destination,
  events,
  runId,
  runDir,
  cred,
  workspace,
  whiteLabel,
  dryRun,
}) {
  const accountEvents = events.filter((e) => e.event_type !== 'sync.weekly_digest');
  if (accountEvents.length === 0) {
    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'hubspot',
      status: 'skipped_no_account_events',
    };
  }

  const { tmpFile } = writeEventsToTempInput(accountEvents, `sa_hs_${tenantId}`);
  const prefix = destination.config?.prefix || whiteLabel?.hubspot_prefix || 'sa';
  const groupLabel =
    destination.config?.group_label ||
    whiteLabel?.hubspot_group_label ||
    (prefix === 'sa' ? 'Sales Autonomy Account Data' : undefined);
  const requestedColumns = Array.isArray(destination.config?.requested_columns)
    ? destination.config.requested_columns
    : Array.isArray(workspace?.pipeline_config?.requested_columns)
      ? workspace.pipeline_config.requested_columns
      : [];

  const scriptArgs = ['--input', tmpFile, '--prefix', prefix];
  if (groupLabel) scriptArgs.push('--group-label', groupLabel);
  if (destination.config?.provision_fields !== false) scriptArgs.push('--provision-fields');
  if (requestedColumns.length > 0) scriptArgs.push('--requested-columns', requestedColumns.join(','));
  if (runDir) scriptArgs.push('--report', path.join(runDir, `hubspot_match_${destination.id.slice(0, 8)}.json`));
  if (dryRun) scriptArgs.push('--dry-run');

  // Inject per-tenant decrypted credentials exclusively via child env (never CLI args)
  const childEnv = { ...process.env };
  if (cred?.access_token || cred?.token) {
    childEnv.HUBSPOT_ACCESS_TOKEN = cred.access_token || cred.token;
  }

  const batchCursors = accountEvents.map((e) => Number(e.cursor_id || 0)).filter((n) => n > 0);
  const maxCursor = batchCursors.length > 0 ? Math.max(...batchCursors) : 0;
  const idemKey = sha256(`${tenantId}|hubspot|${destination.id}|${runId || maxCursor}`);

  try {
    const absScript = path.resolve(process.cwd(), 'pipelines/deliver_hubspot_upsert.mjs');
    const { stdout } = await execFileAsync('node', [absScript, ...scriptArgs], {
      maxBuffer: 25 * 1024 * 1024,
      env: childEnv,
    });
    const parsed = JSON.parse(stdout.trim());
    const batchErrors = Number(parsed.batch_errors || 0);

    if (batchErrors > 0) {
      const errMsg = `HubSpot batch reported ${batchErrors} failed record(s); cursor NOT advanced.`;
      if (!dryRun) {
        await createOrUpdateAttempt(supaEnv, null, {
          tenant_id: tenantId,
          destination_id: destination.id,
          run_id: runId || null,
          event_cursor_id: maxCursor || null,
          batch_cursor_ids: batchCursors,
          idempotency_key: idemKey,
          status: 'dead_lettered',
          attempt_count: 1,
          max_attempts: 1,
          http_status: 207,
          error_message: errMsg,
        });
        await updateDestinationStatus(supaEnv, destination.id, { last_status: 'partial_failure' });
      }
      return {
        destination_id: destination.id,
        name: destination.name,
        type: 'hubspot',
        status: dryRun ? 'dry_run' : 'partial_failure',
        error: errMsg,
        result: parsed,
      };
    }

    if (!dryRun) {
      await createOrUpdateAttempt(supaEnv, null, {
        tenant_id: tenantId,
        destination_id: destination.id,
        run_id: runId || null,
        event_cursor_id: maxCursor || null,
        batch_cursor_ids: batchCursors,
        idempotency_key: idemKey,
        status: 'succeeded',
        attempt_count: 1,
        max_attempts: 1,
        http_status: 200,
        response_excerpt: JSON.stringify({
          created: parsed.net_new_created,
          updated: parsed.already_in_crm_updated,
        }).slice(0, 300),
        delivered_at: new Date().toISOString(),
      });
      await updateDestinationStatus(supaEnv, destination.id, {
        last_delivered_cursor: Math.max(Number(destination.last_delivered_cursor || 0), maxCursor),
        last_status: 'succeeded',
        last_delivered_at: new Date().toISOString(),
      });
    }

    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'hubspot',
      status: dryRun ? 'dry_run' : 'succeeded',
      result: parsed,
    };
  } catch (err) {
    let parsedErrStdout = null;
    try {
      if (err.stdout) parsedErrStdout = JSON.parse(String(err.stdout).trim());
    } catch {
      // ignore non-JSON stdout
    }
    const batchErrors = Number(parsedErrStdout?.batch_errors || 0);
    const isPartialBatch = batchErrors > 0;
    const errMsg = isPartialBatch
      ? `HubSpot batch reported ${batchErrors} failed record(s); cursor NOT advanced.`
      : (err.stderr || err.message || 'HubSpot dispatch failed').slice(0, 300);
    if (!dryRun) {
      await createOrUpdateAttempt(supaEnv, null, {
        tenant_id: tenantId,
        destination_id: destination.id,
        run_id: runId || null,
        event_cursor_id: maxCursor || null,
        batch_cursor_ids: batchCursors,
        idempotency_key: idemKey,
        status: 'dead_lettered',
        attempt_count: 1,
        max_attempts: 1,
        http_status: isPartialBatch ? 207 : null,
        error_message: errMsg,
      });
      await updateDestinationStatus(supaEnv, destination.id, {
        last_status: isPartialBatch ? 'partial_failure' : 'failed',
      });
    }
    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'hubspot',
      status: isPartialBatch ? 'partial_failure' : 'failed',
      error: errMsg,
      ...(parsedErrStdout ? { result: parsedErrStdout } : {}),
    };
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore temp cleanup errors
    }
  }
}

async function dispatchSalesforceDestination({
  supaEnv,
  tenantId,
  destination,
  events,
  runId,
  runDir,
  cred,
  workspace,
  whiteLabel,
  dryRun,
}) {
  const accountEvents = events.filter((e) => e.event_type !== 'sync.weekly_digest');
  if (accountEvents.length === 0) {
    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'salesforce',
      status: 'skipped_no_account_events',
    };
  }

  const { tmpFile } = writeEventsToTempInput(accountEvents, `sa_sf_${tenantId}`);
  const prefix = destination.config?.prefix || whiteLabel?.salesforce_prefix || 'SA';
  const extField =
    destination.config?.external_id_field || whiteLabel?.salesforce_external_id_field || '';
  const requestedColumns = Array.isArray(destination.config?.requested_columns)
    ? destination.config.requested_columns
    : Array.isArray(workspace?.pipeline_config?.requested_columns)
      ? workspace.pipeline_config.requested_columns
      : [];

  const scriptArgs = ['--input', tmpFile, '--prefix', prefix];
  if (extField) scriptArgs.push('--external-id-field', extField);
  if (requestedColumns.length > 0) scriptArgs.push('--requested-columns', requestedColumns.join(','));
  if (runDir) scriptArgs.push('--report', path.join(runDir, `salesforce_match_${destination.id.slice(0, 8)}.json`));
  if (dryRun) scriptArgs.push('--dry-run');

  // Inject decrypted per-tenant Salesforce OAuth creds via child env only (never CLI args)
  const childEnv = { ...process.env };
  if (cred) {
    delete childEnv.SALESFORCE_ACCESS_TOKEN;
    delete childEnv.SALESFORCE_REFRESH_TOKEN;
    delete childEnv.SALESFORCE_CLIENT_ID;
    delete childEnv.SALESFORCE_CLIENT_SECRET;
    delete childEnv.SALESFORCE_INSTANCE_URL;
    delete childEnv.SALESFORCE_LOGIN_URL;

    if (cred.instance_url) childEnv.SALESFORCE_INSTANCE_URL = cred.instance_url;
    if (cred.login_url) childEnv.SALESFORCE_LOGIN_URL = cred.login_url;
    if (cred.client_id) childEnv.SALESFORCE_CLIENT_ID = cred.client_id;
    if (cred.client_secret) childEnv.SALESFORCE_CLIENT_SECRET = cred.client_secret;
    if (cred.refresh_token) childEnv.SALESFORCE_REFRESH_TOKEN = cred.refresh_token;
    if (cred.access_token) childEnv.SALESFORCE_ACCESS_TOKEN = cred.access_token;
  }

  const batchCursors = accountEvents.map((e) => Number(e.cursor_id || 0)).filter((n) => n > 0);
  const maxCursor = batchCursors.length > 0 ? Math.max(...batchCursors) : 0;
  const idemKey = sha256(`${tenantId}|salesforce|${destination.id}|${runId || maxCursor}`);

  try {
    const absScript = path.resolve(process.cwd(), 'pipelines/deliver_salesforce_upsert.mjs');
    const { stdout } = await execFileAsync('node', [absScript, ...scriptArgs], {
      maxBuffer: 25 * 1024 * 1024,
      env: childEnv,
    });
    const parsed = JSON.parse(stdout.trim());
    const batchErrors = Number(parsed.batch_errors || 0);

    if (batchErrors > 0) {
      const errMsg = `Salesforce composite sync reported ${batchErrors} failed record(s); cursor NOT advanced.`;
      if (!dryRun) {
        await createOrUpdateAttempt(supaEnv, null, {
          tenant_id: tenantId,
          destination_id: destination.id,
          run_id: runId || null,
          event_cursor_id: maxCursor || null,
          batch_cursor_ids: batchCursors,
          idempotency_key: idemKey,
          status: 'dead_lettered',
          attempt_count: 1,
          max_attempts: 1,
          http_status: 207,
          error_message: errMsg,
        });
        await updateDestinationStatus(supaEnv, destination.id, { last_status: 'partial_failure' });
      }
      return {
        destination_id: destination.id,
        name: destination.name,
        type: 'salesforce',
        status: dryRun ? 'dry_run' : 'partial_failure',
        error: errMsg,
        result: parsed,
      };
    }

    if (!dryRun) {
      await createOrUpdateAttempt(supaEnv, null, {
        tenant_id: tenantId,
        destination_id: destination.id,
        run_id: runId || null,
        event_cursor_id: maxCursor || null,
        batch_cursor_ids: batchCursors,
        idempotency_key: idemKey,
        status: 'succeeded',
        attempt_count: 1,
        max_attempts: 1,
        http_status: 200,
        response_excerpt: JSON.stringify({
          created: parsed.net_new_created,
          updated: parsed.already_in_crm_updated,
        }).slice(0, 300),
        delivered_at: new Date().toISOString(),
      });
      await updateDestinationStatus(supaEnv, destination.id, {
        last_delivered_cursor: Math.max(Number(destination.last_delivered_cursor || 0), maxCursor),
        last_status: 'succeeded',
        last_delivered_at: new Date().toISOString(),
      });
    }

    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'salesforce',
      status: dryRun ? 'dry_run' : 'succeeded',
      result: parsed,
    };
  } catch (err) {
    let parsedErrStdout = null;
    try {
      if (err.stdout) parsedErrStdout = JSON.parse(String(err.stdout).trim());
    } catch {
      // ignore non-JSON stdout
    }
    const batchErrors = Number(parsedErrStdout?.batch_errors || 0);
    const isPartialBatch = batchErrors > 0;
    const errMsg = isPartialBatch
      ? `Salesforce composite sync reported ${batchErrors} failed record(s); cursor NOT advanced.`
      : (err.stderr || err.message || 'Salesforce dispatch failed').slice(0, 300);
    if (!dryRun) {
      await createOrUpdateAttempt(supaEnv, null, {
        tenant_id: tenantId,
        destination_id: destination.id,
        run_id: runId || null,
        event_cursor_id: maxCursor || null,
        batch_cursor_ids: batchCursors,
        idempotency_key: idemKey,
        status: 'dead_lettered',
        attempt_count: 1,
        max_attempts: 1,
        http_status: isPartialBatch ? 207 : null,
        error_message: errMsg,
      });
      await updateDestinationStatus(supaEnv, destination.id, {
        last_status: isPartialBatch ? 'partial_failure' : 'failed',
      });
    }
    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'salesforce',
      status: isPartialBatch ? 'partial_failure' : 'failed',
      error: errMsg,
      ...(parsedErrStdout ? { result: parsedErrStdout } : {}),
    };
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore temp cleanup errors
    }
  }
}

async function dispatchEmailDigestDestination({
  supaEnv,
  tenantId,
  destination,
  events,
  runId,
  runDir,
  syncRun,
  workspace,
  whiteLabel,
  dryRun,
  recordAttempt = true,
}) {
  const recipients = Array.isArray(destination.config?.recipients) && destination.config.recipients.length > 0
    ? destination.config.recipients
    : Array.isArray(workspace?.digest_recipients)
      ? workspace.digest_recipients
      : [];

  if (recipients.length === 0) {
    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'email_digest',
      status: 'skipped_no_recipients',
    };
  }

  const tmpFiles = [];
  let summaryPath = runDir && fs.existsSync(path.join(runDir, 'monday_summary.md'))
    ? path.join(runDir, 'monday_summary.md')
    : null;
  let deltasPath = runDir && fs.existsSync(path.join(runDir, 'weekly_deltas.json'))
    ? path.join(runDir, 'weekly_deltas.json')
    : null;

  const digestEvent = events.find((e) => e.event_type === 'sync.weekly_digest');
  if (!summaryPath && (digestEvent?.payload?.summary_markdown || syncRun?.summary_markdown)) {
    summaryPath = path.join(os.tmpdir(), `sa_summary_${crypto.randomUUID()}.md`);
    fs.writeFileSync(
      summaryPath,
      digestEvent?.payload?.summary_markdown || syncRun?.summary_markdown || '',
    );
    tmpFiles.push(summaryPath);
  }
  if (!deltasPath) {
    deltasPath = path.join(os.tmpdir(), `sa_deltas_${crypto.randomUUID()}.json`);
    const deltaItems = events
      .filter((e) => e.event_type !== 'sync.weekly_digest')
      .map((e) => ({
        external_account_id: e.external_account_id,
        parent_company: e.payload?.parent_company || '',
        domain: e.payload?.domain || null,
        change_type: e.payload?.change_type || 'updated',
        raw_fact: e.payload?.raw_fact || '',
        source_url: e.payload?.source_url || null,
        detected_on: e.payload?.detected_on || new Date().toISOString().slice(0, 10),
      }));
    fs.writeFileSync(deltasPath, JSON.stringify(deltaItems, null, 2));
    tmpFiles.push(deltasPath);
  }

  // Generate 7-day signed download links for Storage CSVs if archived on sync_runs
  const artifactFiles = syncRun?.artifacts?.files || {};
  const bucket = syncRun?.artifacts?.bucket || 'client-deliverables';
  const csvUrl = artifactFiles.accounts_csv?.path
    ? await createSignedStorageUrl(supaEnv, bucket, artifactFiles.accounts_csv.path)
    : null;
  const deltasCsvUrl = artifactFiles.weekly_deltas_csv?.path
    ? await createSignedStorageUrl(supaEnv, bucket, artifactFiles.weekly_deltas_csv.path)
    : null;

  const brandName = destination.config?.brand_name || whiteLabel?.brand_name || 'Sales Autonomy';
  const fromEmail = destination.config?.from || whiteLabel?.digest_from || '';

  const scriptArgs = ['--to', recipients.join(','), '--brand-name', brandName];
  if (summaryPath) scriptArgs.push('--summary', summaryPath);
  if (deltasPath) scriptArgs.push('--deltas', deltasPath);
  if (csvUrl) scriptArgs.push('--csv-url', csvUrl);
  if (deltasCsvUrl) scriptArgs.push('--deltas-csv-url', deltasCsvUrl);
  if (fromEmail) scriptArgs.push('--from', fromEmail);
  if (dryRun) scriptArgs.push('--dry-run');

  const batchCursors = events.map((e) => Number(e.cursor_id || 0)).filter((n) => n > 0);
  const maxCursor = batchCursors.length > 0 ? Math.max(...batchCursors) : 0;
  const idemKey = sha256(`${tenantId}|email_digest|${destination.id}|${runId || maxCursor}`);

  try {
    const absScript = path.resolve(process.cwd(), 'pipelines/deliver_monday_digest.mjs');
    const { stdout } = await execFileAsync('node', [absScript, ...scriptArgs], {
      maxBuffer: 10 * 1024 * 1024,
      env: process.env,
    });
    const parsed = JSON.parse(stdout.trim());

    if (!dryRun && recordAttempt) {
      await createOrUpdateAttempt(supaEnv, null, {
        tenant_id: tenantId,
        destination_id: destination.id,
        run_id: runId || null,
        event_cursor_id: maxCursor || null,
        batch_cursor_ids: batchCursors,
        idempotency_key: idemKey,
        status: 'succeeded',
        attempt_count: 1,
        max_attempts: 1,
        http_status: 200,
        response_excerpt: JSON.stringify({ email_id: parsed.email_id, recipients: recipients.length }),
        delivered_at: new Date().toISOString(),
      });
      await updateDestinationStatus(supaEnv, destination.id, {
        last_delivered_cursor: Math.max(Number(destination.last_delivered_cursor || 0), maxCursor),
        last_status: 'succeeded',
        last_delivered_at: new Date().toISOString(),
      });
    }

    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'email_digest',
      status: dryRun ? 'dry_run' : 'succeeded',
      result: parsed,
    };
  } catch (err) {
    const errMsg = (err.stderr || err.message || 'Email digest failed').slice(0, 300);
    if (!dryRun && recordAttempt) {
      await createOrUpdateAttempt(supaEnv, null, {
        tenant_id: tenantId,
        destination_id: destination.id,
        run_id: runId || null,
        event_cursor_id: maxCursor || null,
        batch_cursor_ids: batchCursors,
        idempotency_key: idemKey,
        status: 'dead_lettered',
        attempt_count: 1,
        max_attempts: 1,
        error_message: errMsg,
      });
      await updateDestinationStatus(supaEnv, destination.id, { last_status: 'failed' });
    }
    return {
      destination_id: destination.id,
      name: destination.name,
      type: 'email_digest',
      status: 'failed',
      error: errMsg,
    };
  } finally {
    for (const f of tmpFiles) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
}

function buildSyntheticTestEvent(tenantId) {
  const today = new Date().toISOString().slice(0, 10);
  const eventId = crypto.randomUUID();
  return {
    cursor_id: null,
    event_id: eventId,
    tenant_id: tenantId,
    event_type: 'account.created',
    idempotency_key: sha256(`${tenantId}|test_event|${eventId}`),
    created_at: new Date().toISOString(),
    changed_fields: {},
    payload: {
      external_account_id: 'sa_test_00000001',
      vertical: 'TEST_VERIFICATION',
      parent_company: 'Apex Multi-Site Operations LLC (Test Event)',
      domain: 'apex-operations-example.test',
      hq_city: 'Austin',
      hq_state: 'TX',
      operating_states: ['TX', 'CO'],
      location_count: 3,
      team_page_url: 'https://apex-operations-example.test/about',
      target_buyer_titles: ['Director of Operations', 'VP of Operations'],
      custom_fit_fields: {
        ownership_type: 'Independent',
        multi_site_verified: true,
      },
      identifiers: {},
      change_type: 'new_account',
      raw_fact: 'Synthetic webhook verification event — pure corporate entity schema, zero PII.',
      fit_rule_passed: 'Webhook connection test passed.',
      source_url: 'https://apex-operations-example.test',
      confidence_status: 'verified',
      record_status: 'active',
      priority_score: 95,
      detected_on: today,
    },
  };
}

async function handleTestDestination(supaEnv, destId, { fastRetry, dryRun }) {
  const destRows = await supabaseRest(
    supaEnv,
    'GET',
    `delivery_destinations?id=eq.${encodeURIComponent(destId)}&limit=1`,
  );
  const dest = Array.isArray(destRows) ? destRows[0] : null;
  if (!dest) {
    throw new Error(`Delivery destination ${destId} not found.`);
  }
  if (!['webhook', 'clay_webhook'].includes(dest.destination_type)) {
    throw new Error(
      `--test-destination only sends test webhooks; destination "${dest.name}" is type "${dest.destination_type}".`,
    );
  }

  const wsRows = await supabaseRest(
    supaEnv,
    'GET',
    `workspaces?tenant_id=eq.${encodeURIComponent(dest.tenant_id)}&limit=1`,
  ).catch(() => []);
  const whiteLabel = (Array.isArray(wsRows) && wsRows[0]?.white_label_config) || {};
  const testEvent = buildSyntheticTestEvent(dest.tenant_id);
  const payloadMode = dest.payload_mode || 'flat_record';
  const sourceTag = dest.config?.source_tag || whiteLabel?.source_tag || 'sales_autonomy';
  const headerPrefix = dest.config?.header_prefix || whiteLabel?.header_prefix || 'X-SalesAutonomy';

  let payload;
  let eventType = testEvent.event_type;
  let eventId = testEvent.event_id;
  let idemKey = testEvent.idempotency_key;

  if (payloadMode === 'envelope_batch') {
    const batch = formatEnvelopeBatch([testEvent], { tenantId: dest.tenant_id, sourceTag });
    payload = batch.payload;
    eventType = 'sync.batch';
    eventId = batch.batchId;
    idemKey = batch.idempotencyKey;
  } else if (payloadMode === 'envelope_single') {
    payload = formatEnvelopeSingle(testEvent, sourceTag);
  } else {
    payload = formatFlatRecord(testEvent, sourceTag);
  }

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run_test_destination',
          destination_id: dest.id,
          name: dest.name,
          target_url: dest.target_url,
          payload_mode: payloadMode,
          sample_payload: payload,
        },
        null,
        2,
      ),
    );
    return;
  }

  await assertSafeWebhookUrl(dest.target_url);
  const signingSecret = dest.signing_secret_encrypted
    ? decryptSecret(dest.signing_secret_encrypted)
    : null;
  const customHeaders = parseCustomHeaders(dest.custom_headers_encrypted);

  const res = await deliverWebhookRequest({
    supaEnv,
    tenantId: dest.tenant_id,
    destination: dest,
    runId: null,
    eventCursorId: null,
    eventType,
    eventId,
    idempotencyKey: idemKey,
    payload,
    signingSecret,
    customHeaders,
    headerPrefix,
    maxAttempts: 2,
    fastRetry,
  });

  console.log(
    JSON.stringify(
      {
        status: res.ok ? 'ok' : 'failed',
        mode: 'test_destination',
        destination_id: dest.id,
        name: dest.name,
        payload_mode: payloadMode,
        http_status: res.status,
        attempts: res.attempts,
        error: res.error || null,
      },
      null,
      2,
    ),
  );
  if (!res.ok) process.exit(1);
}

async function handleReplayDlq(supaEnv, tenantId, destFilter, { fastRetry, dryRun }) {
  let query = `delivery_attempts?tenant_id=eq.${encodeURIComponent(tenantId)}&status=eq.dead_lettered&order=created_at.asc&limit=200`;
  if (destFilter) {
    query += `&destination_id=eq.${encodeURIComponent(destFilter)}`;
  }
  const deadAttempts = (await supabaseRest(supaEnv, 'GET', query)) || [];
  if (deadAttempts.length === 0) {
    console.log(
      JSON.stringify(
        { status: 'ok', mode: 'replay_dlq', tenant_id: tenantId, replayed: 0, succeeded: 0, failed: 0 },
        null,
        2,
      ),
    );
    return;
  }

  const [destRows, credRows, wsRows] = await Promise.all([
    supabaseRest(supaEnv, 'GET', `delivery_destinations?tenant_id=eq.${encodeURIComponent(tenantId)}`),
    supabaseRest(supaEnv, 'GET', `tenant_credentials?tenant_id=eq.${encodeURIComponent(tenantId)}&is_active=eq.true`).catch(() => []),
    supabaseRest(supaEnv, 'GET', `workspaces?tenant_id=eq.${encodeURIComponent(tenantId)}&limit=1`).catch(() => []),
  ]);
  const destById = new Map((destRows || []).map((d) => [d.id, d]));
  const credsByProvider = new Map();
  for (const row of Array.isArray(credRows) ? credRows : []) {
    try {
      credsByProvider.set(row.provider, parseCredentialPayload(row));
    } catch (err) {
      credsByProvider.set(row.provider, { _decryptError: err.message });
    }
  }
  const workspace = Array.isArray(wsRows) ? wsRows[0] || {} : {};
  const whiteLabel = workspace.white_label_config || {};

  let succeeded = 0;
  let failed = 0;
  const details = [];
  const contiguousByDest = new Map();

  for (const att of deadAttempts) {
    const dest = destById.get(att.destination_id);
    if (!dest) continue;

    // Collect full batch of cursors if recorded in batch_cursor_ids, otherwise fall back to event_cursor_id
    const cursorList = Array.isArray(att.batch_cursor_ids) && att.batch_cursor_ids.length > 0
      ? att.batch_cursor_ids.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : att.event_cursor_id
        ? [Number(att.event_cursor_id)]
        : [];

    let evRows = [];
    if (cursorList.length > 0) {
      const inList = cursorList.join(',');
      evRows =
        (await supabaseRest(
          supaEnv,
          'GET',
          `sync_events?tenant_id=eq.${encodeURIComponent(tenantId)}&cursor_id=in.(${inList})&order=cursor_id.asc`,
        )) || [];
    } else if (att.run_id) {
      evRows =
        (await supabaseRest(
          supaEnv,
          'GET',
          `sync_events?tenant_id=eq.${encodeURIComponent(tenantId)}&run_id=eq.${encodeURIComponent(att.run_id)}&order=cursor_id.asc&limit=500`,
        )) || [];
    }
    if (evRows.length === 0) continue;

    const maxCursorForAttempt = Math.max(...evRows.map((e) => Number(e.cursor_id || 0)), 0);

    if (dryRun) {
      details.push({
        attempt_id: att.id,
        destination: dest.name,
        type: dest.destination_type,
        events_in_attempt: evRows.length,
        max_cursor_id: maxCursorForAttempt,
        action: 'would_replay',
      });
      continue;
    }

    let ok = false;
    let httpStatus = null;
    let errMsg = null;

    try {
      if (['webhook', 'clay_webhook'].includes(dest.destination_type)) {
        await assertSafeWebhookUrl(dest.target_url);
        const signingSecret = dest.signing_secret_encrypted
          ? decryptSecret(dest.signing_secret_encrypted)
          : null;
        const customHeaders = parseCustomHeaders(dest.custom_headers_encrypted);
        const sourceTag = dest.config?.source_tag || whiteLabel?.source_tag || 'sales_autonomy';
        const headerPrefix = dest.config?.header_prefix || whiteLabel?.header_prefix || 'X-SalesAutonomy';
        const payloadMode = dest.payload_mode || 'flat_record';

        if (payloadMode === 'envelope_batch') {
          const batch = formatEnvelopeBatch(evRows, { tenantId, sourceTag });
          const res = await deliverWebhookRequest({
            supaEnv,
            tenantId,
            destination: dest,
            runId: att.run_id,
            eventCursorId: maxCursorForAttempt || null,
            batchCursorIds: cursorList,
            eventType: 'sync.batch',
            eventId: batch.batchId,
            idempotencyKey: att.idempotency_key,
            payload: batch.payload,
            signingSecret,
            customHeaders,
            headerPrefix,
            fastRetry,
            existingAttemptId: att.id,
          });
          ok = res.ok;
          httpStatus = res.status;
          errMsg = res.error || null;
        } else {
          const ev = evRows[0];
          const payload =
            payloadMode === 'envelope_single'
              ? formatEnvelopeSingle(ev, sourceTag)
              : formatFlatRecord(ev, sourceTag);
          const res = await deliverWebhookRequest({
            supaEnv,
            tenantId,
            destination: dest,
            runId: att.run_id,
            eventCursorId: ev.cursor_id,
            eventType: ev.event_type,
            eventId: ev.event_id,
            idempotencyKey: att.idempotency_key,
            payload,
            signingSecret,
            customHeaders,
            headerPrefix,
            fastRetry,
            existingAttemptId: att.id,
          });
          ok = res.ok;
          httpStatus = res.status;
          errMsg = res.error || null;
        }
      } else if (dest.destination_type === 'hubspot') {
        const cred = credsByProvider.get('hubspot');
        const res = await dispatchHubspotDestination({
          supaEnv: null,
          tenantId,
          destination: dest,
          events: evRows,
          runId: att.run_id,
          runDir: null,
          cred,
          workspace,
          whiteLabel,
          dryRun: false,
        });
        ok = res.status === 'succeeded';
        httpStatus = ok ? 200 : res.status === 'partial_failure' ? 207 : 500;
        errMsg = res.error || null;
        await createOrUpdateAttempt(supaEnv, att.id, {
          status: ok ? 'succeeded' : 'dead_lettered',
          attempt_count: Number(att.attempt_count || 1) + 1,
          http_status: httpStatus,
          error_message: errMsg,
          delivered_at: ok ? new Date().toISOString() : null,
        });
      } else if (dest.destination_type === 'salesforce') {
        const cred = credsByProvider.get('salesforce');
        const res = await dispatchSalesforceDestination({
          supaEnv: null,
          tenantId,
          destination: dest,
          events: evRows,
          runId: att.run_id,
          runDir: null,
          cred,
          workspace,
          whiteLabel,
          dryRun: false,
        });
        ok = res.status === 'succeeded';
        httpStatus = ok ? 200 : res.status === 'partial_failure' ? 207 : 500;
        errMsg = res.error || null;
        await createOrUpdateAttempt(supaEnv, att.id, {
          status: ok ? 'succeeded' : 'dead_lettered',
          attempt_count: Number(att.attempt_count || 1) + 1,
          http_status: httpStatus,
          error_message: errMsg,
          delivered_at: ok ? new Date().toISOString() : null,
        });
      } else if (dest.destination_type === 'email_digest') {
        const syncRunRows = att.run_id
          ? await supabaseRest(supaEnv, 'GET', `sync_runs?id=eq.${encodeURIComponent(att.run_id)}&limit=1`).catch(() => [])
          : [];
        const res = await dispatchEmailDigestDestination({
          supaEnv,
          tenantId,
          destination: dest,
          events: evRows,
          runId: att.run_id,
          runDir: null,
          syncRun: Array.isArray(syncRunRows) ? syncRunRows[0] || null : null,
          workspace,
          whiteLabel,
          dryRun: false,
          recordAttempt: false,
        });
        ok = res.status === 'succeeded';
        httpStatus = ok ? 200 : 500;
        errMsg = res.error || null;
        await createOrUpdateAttempt(supaEnv, att.id, {
          status: ok ? 'succeeded' : 'dead_lettered',
          attempt_count: Number(att.attempt_count || 1) + 1,
          http_status: httpStatus,
          error_message: errMsg,
          delivered_at: ok ? new Date().toISOString() : null,
        });
      } else {
        continue;
      }
    } catch (err) {
      ok = false;
      httpStatus = null;
      errMsg = String(err?.message || 'DLQ replay error').slice(0, 300);
      await createOrUpdateAttempt(supaEnv, att.id, {
        status: 'dead_lettered',
        attempt_count: Number(att.attempt_count || 1) + 1,
        error_message: errMsg,
      });
    }

    const tracker = contiguousByDest.get(dest.id) || {
      dest,
      highestContiguous: Number(dest.last_delivered_cursor || 0),
      blocked: false,
      anySucceeded: false,
    };

    if (ok) {
      succeeded += 1;
      tracker.anySucceeded = true;
      if (!tracker.blocked && maxCursorForAttempt > tracker.highestContiguous) {
        tracker.highestContiguous = maxCursorForAttempt;
      }
    } else {
      failed += 1;
      tracker.blocked = true;
    }
    contiguousByDest.set(dest.id, tracker);

    details.push({
      attempt_id: att.id,
      destination: dest.name,
      type: dest.destination_type,
      events_replayed: evRows.length,
      max_cursor_id: maxCursorForAttempt,
      ok,
      http_status: httpStatus,
      error: errMsg,
    });
  }

  // Advance destination cursors contiguously for all replayed destinations
  if (!dryRun) {
    for (const tracker of contiguousByDest.values()) {
      await updateDestinationStatus(supaEnv, tracker.dest.id, {
        last_delivered_cursor: tracker.highestContiguous,
        last_status: !tracker.blocked ? 'succeeded' : tracker.anySucceeded ? 'partial_failure' : 'failed',
        ...(tracker.anySucceeded ? { last_delivered_at: new Date().toISOString() } : {}),
      });
    }
    if (failed > 0) {
      await sendOpsAlert({
        severity: 'error',
        title: `DLQ Replay Partial Failure (${failed} remaining)`,
        tenantId,
        summary: `Replayed ${details.length} dead-lettered attempts: ${succeeded} succeeded, ${failed} still failing.`,
        details: details.filter((d) => !d.ok).slice(0, 5),
      }).catch(() => {});
    }
  }

  console.log(
    JSON.stringify(
      {
        status: failed === 0 ? 'ok' : 'partial',
        mode: dryRun ? 'dry_run_replay_dlq' : 'replay_dlq',
        tenant_id: tenantId,
        replayed: details.length,
        succeeded,
        failed,
        details: details.slice(0, 25),
      },
      null,
      2,
    ),
  );
  if (!dryRun && failed > 0) process.exit(1);
}

function loadLocalFallbackEvents(inputPath, tenantId) {
  const raw = JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.events || raw.changes || raw.accounts || [];
  return rows.map((row, idx) => {
    if (row.event_type && row.payload) {
      return {
        cursor_id: row.cursor_id ?? idx + 1,
        event_id: row.event_id || crypto.randomUUID(),
        tenant_id: row.tenant_id || tenantId,
        event_type: row.event_type,
        idempotency_key: row.idempotency_key || sha256(JSON.stringify(row)),
        changed_fields: row.changed_fields || {},
        payload: row.payload,
        created_at: row.created_at || new Date().toISOString(),
      };
    }
    const acct = row.account && typeof row.account === 'object' ? row.account : row;
    const change = String(row.change_type || 'new_account').toLowerCase();
    const eventType =
      change === 'new_account'
        ? 'account.created'
        : change === 'closed'
          ? 'account.disqualified'
          : ['expansion', 'ownership_shift', 'permit', 'tech_change'].includes(change)
            ? 'signal.detected'
            : 'account.updated';
    const externalId = row.external_account_id || acct.external_account_id || `local_${idx + 1}`;
    const detectedOn = row.detected_on || new Date().toISOString().slice(0, 10);
    return {
      cursor_id: idx + 1,
      event_id: crypto.randomUUID(),
      tenant_id: tenantId,
      event_type: eventType,
      idempotency_key: sha256(`${tenantId}|${eventType}|${externalId}|${row.payload_sha256 || ''}|${detectedOn}`),
      changed_fields: row.changed_fields || {},
      payload: {
        ...acct,
        external_account_id: externalId,
        parent_company: row.parent_company || acct.parent_company,
        domain: row.domain ?? acct.domain ?? null,
        change_type: row.change_type || null,
        raw_fact: row.raw_fact || acct.raw_fact || '',
        why_it_matters: row.why_it_matters || acct.fit_rule_passed || '',
        detected_on: detectedOn,
      },
      created_at: new Date().toISOString(),
    };
  });
}

async function fetchSyncEventsPaged(supaEnv, tenantId, cursorFloor, runId) {
  const pageSize = 1000;
  let offset = 0;
  const all = [];
  while (true) {
    let endpoint = `sync_events?tenant_id=eq.${encodeURIComponent(tenantId)}&cursor_id=gt.${cursorFloor}&order=cursor_id.asc`;
    if (runId) endpoint += `&run_id=eq.${encodeURIComponent(runId)}`;
    const res = await fetch(`${supaEnv.baseUrl}/rest/v1/${endpoint}`, {
      method: 'GET',
      headers: {
        apikey: supaEnv.serviceKey,
        Authorization: `Bearer ${supaEnv.serviceKey}`,
        'Range-Unit': 'items',
        Range: `${offset}-${offset + pageSize - 1}`,
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (res.status === 416) break;
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Supabase sync_events fetch (${res.status}): ${text.slice(0, 260)}`);
    }
    const page = text ? JSON.parse(text) : [];
    if (!Array.isArray(page) || page.length === 0) break;
    all.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);
  const fastRetry = Boolean(args['fast-retry']);
  const supaEnv = getSupabaseEnv();

  // Mode 1: Test a single destination by UUID
  if (args['test-destination']) {
    if (!supaEnv) {
      throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for --test-destination.');
    }
    await handleTestDestination(supaEnv, String(args['test-destination']).trim(), { fastRetry, dryRun });
    return;
  }

  // Mode 2: Replay dead-lettered attempts
  if (args['replay-dlq']) {
    if (!supaEnv || !args.tenant) {
      throw new Error('--replay-dlq requires --tenant <tenant_id> and Supabase env variables.');
    }
    await handleReplayDlq(supaEnv, String(args.tenant).trim(), args.destination ? String(args.destination) : null, {
      fastRetry,
      dryRun,
    });
    return;
  }

  // Mode 3: Local CLI fallback mode (without Supabase destinations)
  if (args.input && (!supaEnv || args.webhook)) {
    const tenantId = String(args.tenant || 'local_cli').trim();
    const events = loadLocalFallbackEvents(args.input, tenantId);
    const localCustomHeaders = {};
    if (args['auth-header'] && String(args['auth-header']).includes(':')) {
      const idx = String(args['auth-header']).indexOf(':');
      localCustomHeaders[String(args['auth-header']).slice(0, idx).trim()] = String(args['auth-header'])
        .slice(idx + 1)
        .trim();
    }
    const dest = {
      id: 'local_cli_webhook',
      name: 'CLI Webhook',
      destination_type: 'webhook',
      target_url: args.webhook || 'https://example.invalid/dry-run',
      payload_mode: args.mode || 'flat_record',
      event_types: ['account.created', 'account.updated', 'account.disqualified', 'signal.detected'],
      signing_secret_encrypted: null,
      custom_headers_encrypted: null,
      _plainSigningSecret: args.secret || process.env.WEBHOOK_SIGNING_SECRET || null,
      _plainCustomHeaders: localCustomHeaders,
      config: {
        source_tag: args['source-tag'] || 'sales_autonomy',
        header_prefix: args['header-prefix'] || 'X-SalesAutonomy',
        batch_size: Number(args['batch-size'] || 100),
      },
      last_delivered_cursor: 0,
    };

    const result = await dispatchWebhookDestination({
      supaEnv: null,
      tenantId,
      destination: dest,
      events,
      runId: null,
      whiteLabel: {},
      fastRetry,
      dryRun,
    });
    console.log(JSON.stringify({ status: result.failed ? 'partial' : 'ok', mode: 'local_cli', results: [result] }, null, 2));
    if (!dryRun && result.failed > 0) process.exit(1);
    return;
  }

  // Mode 4: Canonical Supabase outbox dispatch
  if (!args.tenant) {
    console.error(
      'Usage: node pipelines/dispatch_deliveries.mjs --tenant <tenant_id> [--run-id <uuid>] [--run-dir <dir>] [--test-destination <uuid>] [--replay-dlq] [--input <file> --webhook <url>] [--fast-retry] [--dry-run]',
    );
    process.exit(1);
  }
  if (!supaEnv) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }

  const tenantId = String(args.tenant).trim();
  const runId = args['run-id'] ? String(args['run-id']).trim() : null;
  const runDir = args['run-dir'] ? path.resolve(args['run-dir']) : null;

  // Fetch active destinations, encrypted credentials, workspace white-label config, and sync_run
  const [destinations, credRows, workspaceRows, syncRunRows] = await Promise.all([
    supabaseRest(
      supaEnv,
      'GET',
      `delivery_destinations?tenant_id=eq.${encodeURIComponent(tenantId)}&is_active=eq.true&order=created_at.asc`,
    ).catch((err) => {
      if (String(err.bodyText || err.message).includes('does not exist')) return [];
      throw err;
    }),
    supabaseRest(
      supaEnv,
      'GET',
      `tenant_credentials?tenant_id=eq.${encodeURIComponent(tenantId)}&is_active=eq.true`,
    ).catch(() => []),
    supabaseRest(
      supaEnv,
      'GET',
      `workspaces?tenant_id=eq.${encodeURIComponent(tenantId)}&limit=1`,
    ).catch(() => []),
    runId
      ? supabaseRest(
          supaEnv,
          'GET',
          `sync_runs?id=eq.${encodeURIComponent(runId)}&limit=1`,
        ).catch(() => [])
      : Promise.resolve([]),
  ]);

  const activeDestinations = Array.isArray(destinations) ? destinations : [];
  if (activeDestinations.length === 0) {
    console.log(
      JSON.stringify(
        {
          status: 'ok',
          tenant_id: tenantId,
          run_id: runId,
          destinations_dispatched: 0,
          message: 'No active delivery destinations configured in Supabase for this tenant.',
          results: [],
        },
        null,
        2,
      ),
    );
    return;
  }

  const credsByProvider = new Map();
  for (const row of Array.isArray(credRows) ? credRows : []) {
    try {
      credsByProvider.set(row.provider, parseCredentialPayload(row));
    } catch (err) {
      credsByProvider.set(row.provider, { _decryptError: err.message });
    }
  }
  const workspace = Array.isArray(workspaceRows) ? workspaceRows[0] || {} : {};
  const whiteLabel = workspace.white_label_config || {};
  const syncRun = Array.isArray(syncRunRows) ? syncRunRows[0] || null : null;

  const results = [];
  let anyFailure = false;

  for (const dest of activeDestinations) {
    const cursorFloor = Number(dest.last_delivered_cursor || 0);
    const events = await fetchSyncEventsPaged(supaEnv, tenantId, cursorFloor, runId);

    try {
      let res;
      if (dest.destination_type === 'webhook' || dest.destination_type === 'clay_webhook') {
        res = await dispatchWebhookDestination({
          supaEnv,
          tenantId,
          destination: dest,
          events,
          runId,
          whiteLabel,
          fastRetry,
          dryRun,
        });
      } else if (dest.destination_type === 'hubspot') {
        const cred = credsByProvider.get('hubspot');
        if (cred?._decryptError) throw new Error(`HubSpot credential decryption failed: ${cred._decryptError}`);
        res = await dispatchHubspotDestination({
          supaEnv,
          tenantId,
          destination: dest,
          events,
          runId,
          runDir,
          cred,
          workspace,
          whiteLabel,
          dryRun,
        });
      } else if (dest.destination_type === 'salesforce') {
        const cred = credsByProvider.get('salesforce');
        if (cred?._decryptError) throw new Error(`Salesforce credential decryption failed: ${cred._decryptError}`);
        res = await dispatchSalesforceDestination({
          supaEnv,
          tenantId,
          destination: dest,
          events,
          runId,
          runDir,
          cred,
          workspace,
          whiteLabel,
          dryRun,
        });
      } else if (dest.destination_type === 'email_digest') {
        res = await dispatchEmailDigestDestination({
          supaEnv,
          tenantId,
          destination: dest,
          events,
          runId,
          runDir,
          syncRun,
          workspace,
          whiteLabel,
          dryRun,
        });
      } else {
        res = {
          destination_id: dest.id,
          name: dest.name,
          type: dest.destination_type,
          status: 'unsupported_destination_type',
        };
      }

      if (res.status === 'failed' || res.status === 'partial_failure') {
        anyFailure = true;
      }
      results.push(res);
    } catch (err) {
      anyFailure = true;
      results.push({
        destination_id: dest.id,
        name: dest.name,
        type: dest.destination_type,
        status: 'failed',
        error: err.message,
      });
    }
  }

  if (runId && !dryRun && anyFailure) {
    await supabaseRest(supaEnv, 'PATCH', `sync_runs?id=eq.${encodeURIComponent(runId)}`, {
      body: { status: 'partial_delivery_failure' },
      prefer: 'return=minimal',
    }).catch(() => {});
    await sendOpsAlert({
      severity: 'error',
      title: `Delivery Dispatch Failure (${tenantId})`,
      tenantId,
      summary: `${results.filter((r) => r.status === 'failed' || r.status === 'partial_failure').length} destination(s) failed during run ${runId}.`,
      details: results.filter((r) => r.status === 'failed' || r.status === 'partial_failure'),
    }).catch(() => {});
  }

  console.log(
    JSON.stringify(
      {
        status: anyFailure ? 'partial_delivery_failure' : 'ok',
        tenant_id: tenantId,
        run_id: runId,
        destinations_dispatched: results.length,
        results,
      },
      null,
      2,
    ),
  );
  if (!dryRun && anyFailure) process.exit(1);
}

main().catch((err) => {
  console.error('Delivery dispatcher failed:', err.message);
  process.exit(1);
});
