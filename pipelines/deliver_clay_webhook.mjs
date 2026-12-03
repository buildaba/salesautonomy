#!/usr/bin/env node
/**
 * Sales Autonomy — Signed Clay / Webhook Delta Pusher
 *
 * Pushes clean corporate accounts or Monday deltas directly into a client's
 * Clay table webhook (or any n8n / Make / custom webhook endpoint) with
 * optional HMAC-SHA256 signing and polite pacing.
 *
 * Usage:
 *   node pipelines/deliver_clay_webhook.mjs \
 *     --webhook https://api.clay.com/v3/sources/webhook/... \
 *     --input ./out/run_01/weekly_deltas.json \
 *     [--secret my_hmac_secret] \
 *     [--delay-ms 150] \
 *     [--limit 50] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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

function flattenForClay(item) {
  const flat = {
    source: 'sales_autonomy',
    data_posture: 'pure_corporate_entity_only',
    external_account_id: item.external_account_id || item.account_id || null,
    parent_company: item.parent_company,
    domain: item.domain || null,
    hq_city: item.hq_city || null,
    hq_state: item.hq_state || null,
    operating_states: Array.isArray(item.operating_states) ? item.operating_states.join(', ') : null,
    location_count: item.location_count ?? null,
    team_page_url: item.team_page_url || null,
    target_buyer_titles: Array.isArray(item.target_buyer_titles)
      ? item.target_buyer_titles.join(', ')
      : null,
    change_type: item.change_type || null,
    raw_fact: item.raw_fact || '',
    fit_rule_passed: item.fit_rule_passed || item.why_it_matters || '',
    source_url: item.source_url || null,
    confidence_status: item.confidence_status || 'verified',
    detected_on: item.detected_on || item.last_checked_at || new Date().toISOString().slice(0, 10),
  };

  if (item.custom_fit_fields && typeof item.custom_fit_fields === 'object') {
    for (const [k, v] of Object.entries(item.custom_fit_fields)) {
      flat[`fit_${k}`] = v;
    }
  }
  return flat;
}

async function postRow(url, bodyStr, secret) {
  const headers = { 'Content-Type': 'application/json' };
  if (secret) {
    const sig = crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');
    headers['X-SalesAutonomy-Signature'] = `sha256=${sig}`;
  }

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const res = await fetch(url, { method: 'POST', headers, body: bodyStr });
    if (res.ok) return { ok: true, status: res.status };
    if ((res.status === 429 || res.status >= 500) && attempt === 1) {
      await sleep(1000);
      continue;
    }
    const errText = await res.text();
    return { ok: false, status: res.status, error: errText.slice(0, 200) };
  }
  return { ok: false, status: 500, error: 'Retry exhausted' };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);

  if (!args.input || (!args.webhook && !dryRun)) {
    console.error(
      'Usage: node pipelines/deliver_clay_webhook.mjs --webhook <url> --input <accounts.json|weekly_deltas.json> [--secret <hmac>] [--delay-ms 150] [--limit 50] [--dry-run]',
    );
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.accounts || raw.changes || [];
  const limit = args.limit ? Math.min(rows.length, Number.parseInt(String(args.limit), 10) || rows.length) : rows.length;
  const delayMs = Math.max(0, Number.parseInt(String(args['delay-ms'] || '150'), 10) || 150);
  const secret = args.secret || process.env.CLAY_WEBHOOK_SECRET || '';

  const payloadRows = rows.slice(0, limit).map(flattenForClay);

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          webhook: args.webhook || '(dry-run)',
          rows_ready: payloadRows.length,
          signed_hmac: Boolean(secret),
          sample_payload: payloadRows[0] || null,
        },
        null,
        2,
      ),
    );
    return;
  }

  let sent = 0;
  const failures = [];

  for (const row of payloadRows) {
    const result = await postRow(args.webhook, JSON.stringify(row), secret);
    if (result.ok) {
      sent += 1;
    } else {
      failures.push({ parent_company: row.parent_company, status: result.status, error: result.error });
    }
    if (delayMs > 0) await sleep(delayMs);
  }

  console.log(
    JSON.stringify(
      {
        status: failures.length === 0 ? 'ok' : 'partial',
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
  console.error('Clay webhook delivery failed:', err.message);
  process.exit(1);
});
