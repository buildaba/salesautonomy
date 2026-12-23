#!/usr/bin/env node
/**
 * Sales Autonomy — Canonical Outbox Loader, Snapshot Exporter & Artifact Archiver
 *
 * Modes:
 *   1. Snapshot Export (`--export-snapshot <out.json>`):
 *      Paginates live `public.client_accounts` for a tenant (1,000 rows/page via PostgREST Range)
 *      and writes a clean `accounts.json` snapshot for CI Monday SHA-256 delta diffing.
 *
 *   2. Canonical Load (`--tenant <id> --accounts <accounts.json>`):
 *      - Upserts pure corporate accounts into `public.client_accounts` (with `pipeline_meta` & `identifiers`,
 *        gracefully falling back on legacy schemas).
 *      - Inserts a `public.sync_runs` ledger row.
 *      - Idempotently upserts `public.client_weekly_deltas` with deterministic `idempotency_key`.
 *      - Emits canonical immutable outbox events into `public.sync_events`
 *        (`account.created`, `account.updated`, `account.disqualified`, `signal.detected`, `sync.weekly_digest`).
 *      - Best-effort uploads `accounts.csv`, `weekly_deltas.csv`, `monday_summary.md`, and `qa_report.json`
 *        to private Supabase Storage bucket `client-deliverables/<tenant_id>/<run_id>/`.
 *
 * Usage:
 *   node pipelines/load_to_supabase.mjs --tenant client_acme --export-snapshot ./out/prior_snapshot.json
 *
 *   node pipelines/load_to_supabase.mjs \
 *     --tenant client_acme \
 *     --accounts ./out/run_01/accounts.json \
 *     [--deltas ./out/run_01/weekly_deltas.json] \
 *     [--summary ./out/run_01/monday_summary.md] \
 *     [--qa ./out/run_01/qa_report.json] \
 *     [--run-mode weekly_sync] \
 *     [--vertical HEALTHCARE_GROUPS] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { curlRequest, loadProjectEnv } from './lib/http_client.mjs';

const FORBIDDEN_PII_KEYS = new Set([
  'email',
  'work_email',
  'personal_email',
  'contact_email',
  'phone',
  'direct_phone',
  'home_phone',
  'mobile',
  'mobile_phone',
  'cell',
  'cell_phone',
  'ssn',
  'dob',
  'date_of_birth',
  'first_name',
  'last_name',
  'full_name',
  'contact_name',
  'person_name',
  'decision_maker_name',
  'officer_name',
  'owner_name',
  'authorized_official',
  'linkedin_url',
  'contacts',
  'buying_committee',
]);
const EMAIL_VALUE_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const SSN_VALUE_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const PHONE_VALUE_RE =
  /(?:^|[^\d])(?:\+?1[-.\s])?(?:\(\d{3}\)[-.\s]?\d{3}[-.\s]\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4})(?:[^\d]|$)/;
const LINKEDIN_PERSON_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-z0-9_%-]+/i;
const OFFICER_LEAK_RE = /\b(?:Verified\s+Authorized\s+Official|Authorized\s+Official|Verified\s+Officer)\s*:/i;
const PERSONAL_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
  'live.com',
  'msn.com',
  'me.com',
]);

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

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function assertSafeStringValue(val, full) {
  if (EMAIL_VALUE_RE.test(val)) {
    throw new Error(`Blocked raw email value in "${full}" from upload. Entity accounts only.`);
  }
  if (SSN_VALUE_RE.test(val)) {
    throw new Error(`Blocked SSN value in "${full}" from upload. Entity accounts only.`);
  }
  if (PHONE_VALUE_RE.test(val)) {
    throw new Error(`Blocked phone number in "${full}" from upload. Entity accounts only.`);
  }
  if (LINKEDIN_PERSON_RE.test(val)) {
    throw new Error(`Blocked personal LinkedIn /in/ URL in "${full}" from upload. Entity accounts only.`);
  }
  if (OFFICER_LEAK_RE.test(val)) {
    throw new Error(`Blocked individual officer name in "${full}" from upload. Entity accounts only.`);
  }
  if (/(?:^|\.)(?:domain|website|team_page_url)$/i.test(full)) {
    const cleaned = val
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
    if (PERSONAL_WEBMAIL_DOMAINS.has(cleaned)) {
      throw new Error(`Blocked personal webmail domain "${cleaned}" in "${full}".`);
    }
  }
}

export function assertEntityOnlyObject(obj, pathPrefix = '') {
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'string') {
    assertSafeStringValue(obj, pathPrefix || 'value');
    return;
  }
  if (typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertEntityOnlyObject(item, `${pathPrefix}[${idx}]`));
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    const full = pathPrefix ? `${pathPrefix}.${k}` : k;
    if (FORBIDDEN_PII_KEYS.has(k.toLowerCase())) {
      const isEmptyRetiredArray =
        (k.toLowerCase() === 'contacts' || k.toLowerCase() === 'buying_committee') &&
        Array.isArray(v) &&
        v.length === 0;
      if (!isEmptyRetiredArray) {
        throw new Error(`Blocked personal PII field "${full}" from upload. Entity accounts only.`);
      }
    }
    if (typeof v === 'string') {
      assertSafeStringValue(v, full);
    } else if (v && typeof v === 'object') {
      assertEntityOnlyObject(v, full);
    }
  }
}

export function assertEntityOnly(rows) {
  for (const row of rows) {
    assertEntityOnlyObject(row);
  }
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function requireSupabaseEnv() {
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }
  return { baseUrl, serviceKey };
}

/**
 * Resilient HTTP call using native fetch with automatic fallback to `curlRequest`
 * on local macOS TLS certificate proxy quirks.
 */
async function resilientHttp(url, { method = 'GET', headers = {}, body = undefined, timeoutSec = 25 } = {}) {
  try {
    const res = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    const fallback = await curlRequest(url, {
      method,
      headers,
      body: body ?? null,
      timeoutSec,
    });
    if (fallback.status === 0) throw err;
    return { ok: fallback.ok, status: fallback.status, text: fallback.text };
  }
}

async function supabaseRest(baseUrl, serviceKey, method, endpoint, { body, prefer, headers = {} } = {}) {
  const reqHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    ...headers,
  };
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (prefer) {
    reqHeaders.Prefer = prefer;
  }

  const res = await resilientHttp(`${baseUrl}/rest/v1/${endpoint}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    timeoutSec: 25,
  });

  if (!res.ok) {
    const err = new Error(
      `Supabase REST ${method} ${endpoint} (${res.status}): ${(res.text || '').slice(0, 400)}`,
    );
    err.status = res.status;
    err.bodyText = res.text || '';
    throw err;
  }
  if (!res.text) return null;
  try {
    return JSON.parse(res.text);
  } catch {
    return res.text;
  }
}

async function exportLiveSnapshot(tenantId, outPath) {
  const { baseUrl, serviceKey } = requireSupabaseEnv();
  const pageSize = 1000;
  let offset = 0;
  const allRows = [];

  while (true) {
    const end = offset + pageSize - 1;
    const endpoint = `client_accounts?tenant_id=eq.${encodeURIComponent(tenantId)}&order=priority_score.desc,external_account_id.asc`;
    const res = await resilientHttp(`${baseUrl}/rest/v1/${endpoint}`, {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Range-Unit': 'items',
        Range: `${offset}-${end}`,
      },
      timeoutSec: 25,
    });

    if (res.status === 416) {
      break;
    }

    const text = res.text || '';
    if (!res.ok) {
      if (text.includes('client_accounts') && (text.includes('does not exist') || text.includes('PGRST205'))) {
        throw new Error(
          'Table public.client_accounts not found yet. Apply Supabase migrations first.',
        );
      }
      throw new Error(`Supabase snapshot export failed (${res.status}): ${text.slice(0, 300)}`);
    }

    const page = text ? JSON.parse(text) : [];
    if (!Array.isArray(page) || page.length === 0) break;
    allRows.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }

  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, `${JSON.stringify(allRows, null, 2)}\n`);

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        mode: 'export_snapshot',
        tenant_id: tenantId,
        accounts_exported: allRows.length,
        snapshot_path: absOut,
      },
      null,
      2,
    ),
  );
}

function mapDeltaToEventType(delta) {
  const change = String(delta.change_type || 'updated').toLowerCase();
  const status = String(delta.account?.record_status || '').toLowerCase();
  if (change === 'new_account') return 'account.created';
  if (change === 'closed' || status === 'closed' || status === 'out_of_fit') {
    return 'account.disqualified';
  }
  if (['expansion', 'ownership_shift', 'permit', 'tech_change'].includes(change)) {
    return 'signal.detected';
  }
  return 'account.updated';
}

export function buildCanonicalEvents({
  tenantId,
  runId,
  runMode = 'weekly_sync',
  vertical,
  accounts,
  deltas,
  summaryMarkdown,
  counts,
  todayIso,
}) {
  const acctById = new Map(accounts.map((a) => [a.external_account_id, a]));
  const events = [];

  if (deltas.length > 0) {
    for (const d of deltas) {
      const eventType = mapDeltaToEventType(d);
      const acct = d.account || acctById.get(d.external_account_id) || {};
      const detectedOn = d.detected_on || todayIso;
      const hashSeed = d.payload_sha256 || acct.payload_sha256 || sha256(JSON.stringify(d));
      const idempotencyKey = sha256(
        `${tenantId}|${eventType}|${d.external_account_id}|${hashSeed}|${detectedOn}`,
      );

      const payload = {
        external_account_id: d.external_account_id,
        vertical: acct.vertical || vertical,
        parent_company: d.parent_company || acct.parent_company,
        domain: d.domain ?? acct.domain ?? null,
        hq_city: d.hq_city ?? acct.hq_city ?? null,
        hq_state: d.hq_state ?? acct.hq_state ?? null,
        operating_states: Array.isArray(acct.operating_states) ? acct.operating_states : [],
        location_count: Number(acct.location_count ?? 1),
        team_page_url: acct.team_page_url || null,
        target_buyer_titles: Array.isArray(acct.target_buyer_titles) ? acct.target_buyer_titles : [],
        custom_fit_fields: acct.custom_fit_fields || {},
        custom_fit_evidence: acct.custom_fit_evidence || {},
        identifiers: acct.identifiers || {},
        signal_events: Array.isArray(acct.signal_events) ? acct.signal_events : [],
        score_breakdown: acct.score_breakdown || null,
        raw_fact: d.raw_fact || acct.raw_fact || '',
        fit_rule_passed: acct.fit_rule_passed || d.why_it_matters || '',
        why_it_matters: d.why_it_matters || '',
        change_type: d.change_type || 'updated',
        source_url: d.source_url || acct.source_url || null,
        confidence_status: acct.confidence_status || 'verified',
        record_status:
          d.change_type === 'closed' ? 'closed' : acct.record_status || 'active',
        priority_score: Number(acct.priority_score ?? 75),
        detected_on: detectedOn,
        payload_sha256: hashSeed,
      };

      events.push({
        tenant_id: tenantId,
        run_id: runId,
        external_account_id: d.external_account_id,
        event_type: eventType,
        idempotency_key: idempotencyKey,
        payload,
        changed_fields: d.changed_fields && typeof d.changed_fields === 'object' ? d.changed_fields : {},
      });
    }
  } else if (runMode === 'initial_build') {
    // P1 fix: emit account.created for the full table ONLY on initial_build — NEVER on quiet weekly_sync runs!
    for (const acct of accounts) {
      const hashSeed = acct.payload_sha256 || sha256(JSON.stringify(acct));
      const idempotencyKey = sha256(
        `${tenantId}|account.created|${acct.external_account_id}|${hashSeed}|initial_build`,
      );
      events.push({
        tenant_id: tenantId,
        run_id: runId,
        external_account_id: acct.external_account_id,
        event_type: 'account.created',
        idempotency_key: idempotencyKey,
        payload: {
          external_account_id: acct.external_account_id,
          vertical: acct.vertical || vertical,
          parent_company: acct.parent_company,
          domain: acct.domain || null,
          hq_city: acct.hq_city || null,
          hq_state: acct.hq_state || null,
          operating_states: Array.isArray(acct.operating_states) ? acct.operating_states : [],
          location_count: Number(acct.location_count ?? 1),
          team_page_url: acct.team_page_url || null,
          target_buyer_titles: Array.isArray(acct.target_buyer_titles) ? acct.target_buyer_titles : [],
          custom_fit_fields: acct.custom_fit_fields || {},
          custom_fit_evidence: acct.custom_fit_evidence || {},
          identifiers: acct.identifiers || {},
          signal_events: Array.isArray(acct.signal_events) ? acct.signal_events : [],
          score_breakdown: acct.score_breakdown || null,
          raw_fact: acct.raw_fact || '',
          fit_rule_passed: acct.fit_rule_passed || '',
          why_it_matters: acct.fit_rule_passed || '',
          change_type: 'new_account',
          source_url: acct.source_url || null,
          confidence_status: acct.confidence_status || 'verified',
          record_status: acct.record_status || 'active',
          priority_score: Number(acct.priority_score ?? 75),
          detected_on: todayIso,
          payload_sha256: hashSeed,
        },
        changed_fields: {},
      });
    }
  }

  const digestSeed = sha256(
    JSON.stringify({ counts, vertical, summary_len: (summaryMarkdown || '').length, todayIso }),
  );
  events.push({
    tenant_id: tenantId,
    run_id: runId,
    external_account_id: null,
    event_type: 'sync.weekly_digest',
    idempotency_key: sha256(`${tenantId}|sync.weekly_digest|${todayIso}|${digestSeed}`),
    payload: {
      run_id: runId,
      tenant_id: tenantId,
      vertical,
      detected_on: todayIso,
      counts,
      summary_markdown: summaryMarkdown || '',
    },
    changed_fields: {},
  });

  return events;
}

async function uploadStorageArtifact(baseUrl, serviceKey, bucket, objectPath, filePath, contentType) {
  const buf = fs.readFileSync(filePath);
  const encodedPath = objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const res = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${encodedPath}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: buf,
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Storage upload ${objectPath} (${res.status}): ${text.slice(0, 200)}`);
  }
  return {
    bucket,
    path: objectPath,
    bytes: buf.length,
    content_type: contentType,
  };
}

async function upsertDeltasIdempotently(baseUrl, serviceKey, tenantId, batch, useLegacyColumns) {
  if (useLegacyColumns) {
    const stripped = batch.map(({ run_id: _r, idempotency_key: _k, ...rest }) => rest);
    await supabaseRest(baseUrl, serviceKey, 'POST', 'client_weekly_deltas', {
      body: stripped,
      prefer: 'return=minimal',
    });
    return { inserted: stripped.length, legacy: true };
  }

  try {
    await supabaseRest(
      baseUrl,
      serviceKey,
      'POST',
      'client_weekly_deltas?on_conflict=tenant_id,idempotency_key',
      {
        body: batch,
        prefer: 'resolution=merge-duplicates,return=minimal',
      },
    );
    return { inserted: batch.length, legacy: false };
  } catch (err) {
    const body = err.bodyText || err.message || '';
    if (body.includes('idempotency_key') || body.includes('run_id') || body.includes('PGRST204')) {
      const stripped = batch.map(({ run_id: _r, idempotency_key: _k, ...rest }) => rest);
      await supabaseRest(baseUrl, serviceKey, 'POST', 'client_weekly_deltas', {
        body: stripped,
        prefer: 'return=minimal',
      });
      return { inserted: stripped.length, legacy: true };
    }

    // PostgreSQL 42P10 when ON CONFLICT targets a partial unique index without predicate
    if (body.includes('42P10') || body.includes('no unique or exclusion constraint')) {
      const keys = batch.map((r) => r.idempotency_key).filter(Boolean);
      const inList = keys.map((k) => `"${k.replace(/"/g, '')}"`).join(',');
      const existing = await supabaseRest(
        baseUrl,
        serviceKey,
        'GET',
        `client_weekly_deltas?tenant_id=eq.${encodeURIComponent(tenantId)}&idempotency_key=in.(${encodeURIComponent(inList)})&select=idempotency_key`,
      );
      const seen = new Set((Array.isArray(existing) ? existing : []).map((r) => r.idempotency_key));
      const fresh = batch.filter((r) => !seen.has(r.idempotency_key));
      if (fresh.length > 0) {
        await supabaseRest(baseUrl, serviceKey, 'POST', 'client_weekly_deltas', {
          body: fresh,
          prefer: 'return=minimal',
        });
      }
      return { inserted: fresh.length, legacy: false };
    }
    throw err;
  }
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));

  if (args['export-snapshot']) {
    if (!args.tenant) {
      console.error('Usage: node pipelines/load_to_supabase.mjs --tenant <tenant_id> --export-snapshot <out.json>');
      process.exit(1);
    }
    await exportLiveSnapshot(String(args.tenant).trim(), String(args['export-snapshot']));
    return;
  }

  if (!args.tenant || !args.accounts) {
    console.error(
      'Usage: node pipelines/load_to_supabase.mjs --tenant <tenant_id> --accounts <accounts.json> [--deltas <weekly_deltas.json>] [--summary <monday_summary.md>] [--qa <qa_report.json>] [--run-mode weekly_sync] [--vertical NAME] [--dry-run]',
    );
    process.exit(1);
  }

  const tenantId = String(args.tenant).trim();
  const batchSize = Math.max(1, Number.parseInt(String(args['batch-size'] || '100'), 10) || 100);
  const dryRun = Boolean(args['dry-run']);
  const accountsPath = path.resolve(args.accounts);
  const runDir = path.dirname(accountsPath);
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);

  const accountsRaw = JSON.parse(fs.readFileSync(accountsPath, 'utf8'));
  const accounts = Array.isArray(accountsRaw) ? accountsRaw : accountsRaw.accounts || [];
  assertEntityOnly(accounts);

  const vertical = String(args.vertical || accounts[0]?.vertical || 'CUSTOM_VERTICAL').toUpperCase();

  let rawDeltas = [];
  if (args.deltas && fs.existsSync(path.resolve(args.deltas))) {
    const deltasRaw = JSON.parse(fs.readFileSync(path.resolve(args.deltas), 'utf8'));
    rawDeltas = Array.isArray(deltasRaw) ? deltasRaw : deltasRaw.changes || [];
    assertEntityOnly(rawDeltas);
  }

  const summaryPath = args.summary
    ? path.resolve(args.summary)
    : fs.existsSync(path.join(runDir, 'monday_summary.md'))
      ? path.join(runDir, 'monday_summary.md')
      : null;
  const summaryMarkdown = summaryPath && fs.existsSync(summaryPath) ? fs.readFileSync(summaryPath, 'utf8') : '';

  const qaPath = args.qa
    ? path.resolve(args.qa)
    : fs.existsSync(path.join(runDir, 'qa_report.json'))
      ? path.join(runDir, 'qa_report.json')
      : null;
  let qaPassed = false;
  if (qaPath && fs.existsSync(qaPath)) {
    try {
      const qaReport = JSON.parse(fs.readFileSync(qaPath, 'utf8'));
      qaPassed = Boolean(qaReport?.passed);
    } catch {
      qaPassed = false;
    }
  }
  if (!qaPassed && !args['allow-missing-qa']) {
    throw new Error(
      qaPath
        ? `Refusing to load accounts: QA gate failed in ${qaPath}. Fix all QA failures before syncing.`
        : 'Refusing to load accounts: missing qa_report.json. Run pipelines/qa_audit.mjs first.',
    );
  }

  const allowedModes = new Set(['initial_build', 'weekly_sync', 'manual_replay', 'dry_run']);
  const inferredMode = dryRun ? 'dry_run' : rawDeltas.length > 0 ? 'weekly_sync' : 'initial_build';
  const runMode = allowedModes.has(String(args['run-mode'] || ''))
    ? String(args['run-mode'])
    : inferredMode;

  const counts = {
    accounts_total: accounts.length,
    accounts_created: rawDeltas.filter((d) => d.change_type === 'new_account').length,
    accounts_updated: rawDeltas.filter((d) => d.change_type === 'updated').length,
    accounts_disqualified: rawDeltas.filter(
      (d) =>
        d.change_type === 'closed' ||
        d.account?.record_status === 'closed' ||
        d.account?.record_status === 'out_of_fit',
    ).length,
    signals_detected: rawDeltas.filter((d) =>
      ['expansion', 'ownership_shift', 'permit', 'tech_change'].includes(d.change_type),
    ).length,
  };
  if (rawDeltas.length === 0 && accounts.length > 0 && runMode === 'initial_build') {
    counts.accounts_created = accounts.length;
  }

  const existingIds = new Set(accounts.map((a) => a.external_account_id));
  const closedFromDeltas = rawDeltas
    .filter(
      (d) =>
        d.change_type === 'closed' &&
        d.account &&
        d.account.record_status === 'closed' &&
        d.external_account_id &&
        !existingIds.has(d.external_account_id),
    )
    .map((d) => ({
      ...d.account,
      external_account_id: d.external_account_id,
      record_status: 'closed',
      raw_fact: d.raw_fact || d.account.raw_fact || 'Account marked closed.',
      payload_sha256: d.payload_sha256 || d.account.payload_sha256,
    }));

  const accountRows = [...accounts, ...closedFromDeltas].map((a) => ({
    tenant_id: tenantId,
    external_account_id: a.external_account_id,
    vertical: a.vertical || vertical,
    parent_company: a.parent_company,
    domain: a.domain || null,
    hq_city: a.hq_city || null,
    hq_state: a.hq_state || null,
    operating_states: Array.isArray(a.operating_states) ? a.operating_states : [],
    location_count: Number(a.location_count || 1),
    team_page_url: a.team_page_url || null,
    target_buyer_titles: Array.isArray(a.target_buyer_titles) ? a.target_buyer_titles : [],
    custom_fit_fields: a.custom_fit_fields || {},
    custom_fit_evidence: a.custom_fit_evidence || {},
    pipeline_meta: a.pipeline_meta || {},
    identifiers: a.identifiers || {},
    signal_events: Array.isArray(a.signal_events) ? a.signal_events : [],
    score_breakdown: a.score_breakdown || null,
    consecutive_misses: Number(a.consecutive_misses || 0),
    exclusion_reason: a.exclusion_reason || null,
    raw_fact: a.raw_fact || '',
    fit_rule_passed: a.fit_rule_passed || '',
    source_url: a.source_url || null,
    confidence_status: a.confidence_status || 'verified',
    record_status: a.record_status || 'active',
    priority_score: Number(a.priority_score ?? 75),
    payload_sha256: a.payload_sha256 || sha256(JSON.stringify(a)),
    last_checked_at: a.last_checked_at || nowIso,
    updated_at: nowIso,
  }));

  const localArtifactCandidates = [
    { key: 'accounts_csv', file: 'accounts.csv', path: path.join(runDir, 'accounts.csv'), contentType: 'text/csv' },
    { key: 'weekly_deltas_csv', file: 'weekly_deltas.csv', path: path.join(runDir, 'weekly_deltas.csv'), contentType: 'text/csv' },
    { key: 'monday_summary_md', file: 'monday_summary.md', path: summaryPath, contentType: 'text/markdown' },
    { key: 'qa_report_json', file: 'qa_report.json', path: qaPath, contentType: 'application/json' },
  ].filter((c) => c.path && fs.existsSync(c.path));

  if (dryRun) {
    const previewRunId = `dryrun_${crypto.randomUUID()}`;
    const previewEvents = buildCanonicalEvents({
      tenantId,
      runId: previewRunId,
      runMode,
      vertical,
      accounts,
      deltas: rawDeltas,
      summaryMarkdown,
      counts,
      todayIso,
    });
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          tenant_id: tenantId,
          run_id: previewRunId,
          run_mode: runMode,
          vertical,
          qa_passed: qaPassed,
          accounts_ready: accountRows.length,
          deltas_ready: rawDeltas.length,
          events_ready: previewEvents.length,
          artifacts_ready: localArtifactCandidates.map((c) => c.file),
          counts,
          sample_account: accountRows[0] || null,
          sample_event: previewEvents[0] || null,
        },
        null,
        2,
      ),
    );
    return;
  }

  const { baseUrl, serviceKey } = requireSupabaseEnv();

  // 1. Upsert client_accounts (gracefully strip newer optional columns if DB not yet migrated)
  const stripP1Columns = (rows) =>
    rows.map(
      ({
        signal_events: _se,
        score_breakdown: _sb,
        custom_fit_evidence: _cfe,
        consecutive_misses: _cm,
        exclusion_reason: _er,
        ...rest
      }) => rest,
    );
  const stripLegacyColumns = (rows) =>
    stripP1Columns(rows).map(({ pipeline_meta: _pm, identifiers: _id, ...rest }) => rest);

  let schemaFallbackLevel = 0; // 0 = full, 1 = no p1 cols, 2 = legacy base cols
  for (const batch of chunk(accountRows, batchSize)) {
    const payload =
      schemaFallbackLevel === 2
        ? stripLegacyColumns(batch)
        : schemaFallbackLevel === 1
          ? stripP1Columns(batch)
          : batch;
    try {
      await supabaseRest(
        baseUrl,
        serviceKey,
        'POST',
        'client_accounts?on_conflict=tenant_id,external_account_id',
        {
          body: payload,
          prefer: 'resolution=merge-duplicates,return=minimal',
        },
      );
    } catch (err) {
      const msg = err.bodyText || err.message || '';
      if (
        schemaFallbackLevel === 0 &&
        (msg.includes('signal_events') ||
          msg.includes('score_breakdown') ||
          msg.includes('custom_fit_evidence') ||
          msg.includes('consecutive_misses') ||
          msg.includes('exclusion_reason') ||
          msg.includes('PGRST204'))
      ) {
        schemaFallbackLevel = 1;
        try {
          await supabaseRest(
            baseUrl,
            serviceKey,
            'POST',
            'client_accounts?on_conflict=tenant_id,external_account_id',
            {
              body: stripP1Columns(batch),
              prefer: 'resolution=merge-duplicates,return=minimal',
            },
          );
          continue;
        } catch (err2) {
          const msg2 = err2.bodyText || err2.message || '';
          if (msg2.includes('pipeline_meta') || msg2.includes('identifiers') || msg2.includes('PGRST204')) {
            schemaFallbackLevel = 2;
            await supabaseRest(
              baseUrl,
              serviceKey,
              'POST',
              'client_accounts?on_conflict=tenant_id,external_account_id',
              {
                body: stripLegacyColumns(batch),
                prefer: 'resolution=merge-duplicates,return=minimal',
              },
            );
            continue;
          }
          throw err2;
        }
      }
      if (
        schemaFallbackLevel < 2 &&
        (msg.includes('pipeline_meta') || msg.includes('identifiers') || msg.includes('PGRST204'))
      ) {
        schemaFallbackLevel = 2;
        await supabaseRest(
          baseUrl,
          serviceKey,
          'POST',
          'client_accounts?on_conflict=tenant_id,external_account_id',
          {
            body: stripLegacyColumns(batch),
            prefer: 'resolution=merge-duplicates,return=minimal',
          },
        );
      } else {
        throw err;
      }
    }
  }
  const legacyAccountsSchema = schemaFallbackLevel > 0;

  // 2. Create canonical sync_runs ledger row
  let runId = crypto.randomUUID();
  let hasOutboxTables = true;
  const warnings = [];
  try {
    const insertedRuns = await supabaseRest(baseUrl, serviceKey, 'POST', 'sync_runs', {
      body: {
        tenant_id: tenantId,
        vertical,
        run_mode: runMode,
        status: 'running',
        qa_passed: qaPassed,
        accounts_total: counts.accounts_total,
        accounts_created: counts.accounts_created,
        accounts_updated: counts.accounts_updated,
        accounts_disqualified: counts.accounts_disqualified,
        signals_detected: counts.signals_detected,
        summary_markdown: summaryMarkdown || null,
      },
      prefer: 'return=representation',
    });
    if (Array.isArray(insertedRuns) && insertedRuns[0]?.id) {
      runId = insertedRuns[0].id;
    }
  } catch (err) {
    const msg = err.bodyText || err.message || '';
    if (msg.includes('sync_runs') && (msg.includes('does not exist') || msg.includes('PGRST205'))) {
      hasOutboxTables = false;
      warnings.push('sync_runs table not yet migrated; skipped outbox tables.');
    } else {
      throw err;
    }
  }

  // 3. Upsert client_weekly_deltas idempotently
  const deltaRows = rawDeltas.map((d) => {
    const detectedOn = d.detected_on || todayIso;
    const changeType = d.change_type || 'updated';
    const payloadSha = d.payload_sha256 || '';
    const idempotencyKey = sha256(
      `${tenantId}|${d.external_account_id}|${changeType}|${payloadSha}|${detectedOn}`,
    );
    return {
      tenant_id: tenantId,
      run_id: hasOutboxTables ? runId : undefined,
      idempotency_key: idempotencyKey,
      external_account_id: d.external_account_id,
      parent_company: d.parent_company,
      domain: d.domain || null,
      hq_city: d.hq_city || null,
      hq_state: d.hq_state || null,
      change_type: changeType,
      raw_fact: d.raw_fact || '',
      why_it_matters: d.why_it_matters || '',
      source_url: d.source_url || null,
      detected_on: detectedOn,
      payload_sha256: payloadSha || null,
    };
  });

  let legacyDeltasSchema = !hasOutboxTables;
  let deltasUpserted = 0;
  for (const batch of chunk(deltaRows, batchSize)) {
    const res = await upsertDeltasIdempotently(baseUrl, serviceKey, tenantId, batch, legacyDeltasSchema);
    if (res.legacy) legacyDeltasSchema = true;
    deltasUpserted += res.inserted;
  }

  // 4. Emit canonical sync_events rows
  let eventsEmitted = 0;
  if (hasOutboxTables) {
    const eventRows = buildCanonicalEvents({
      tenantId,
      runId,
      runMode,
      vertical,
      accounts,
      deltas: rawDeltas,
      summaryMarkdown,
      counts,
      todayIso,
    });

    for (const batch of chunk(eventRows, batchSize)) {
      await supabaseRest(
        baseUrl,
        serviceKey,
        'POST',
        'sync_events?on_conflict=tenant_id,idempotency_key',
        {
          body: batch,
          prefer: 'resolution=ignore-duplicates,return=minimal',
        },
      );
      eventsEmitted += batch.length;
    }
  }

  // 5. Best-effort upload artifacts to private Supabase Storage bucket `client-deliverables/<tenant_id>/<run_id>/`
  const artifacts = {
    bucket: 'client-deliverables',
    prefix: `${tenantId}/${runId}`,
    files: {},
  };

  for (const candidate of localArtifactCandidates) {
    const objectPath = `${tenantId}/${runId}/${candidate.file}`;
    try {
      artifacts.files[candidate.key] = await uploadStorageArtifact(
        baseUrl,
        serviceKey,
        'client-deliverables',
        objectPath,
        candidate.path,
        candidate.contentType,
      );
    } catch (err) {
      warnings.push(err.message);
    }
  }

  // 6. Patch sync_runs with uploaded artifacts + completed status
  if (hasOutboxTables) {
    try {
      await supabaseRest(baseUrl, serviceKey, 'PATCH', `sync_runs?id=eq.${encodeURIComponent(runId)}`, {
        body: {
          artifacts,
          status: qaPassed ? 'completed' : 'qa_failed',
          completed_at: new Date().toISOString(),
        },
        prefer: 'return=minimal',
      });
    } catch (err) {
      warnings.push(`Failed to patch sync_runs completion: ${err.message}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        tenant_id: tenantId,
        run_id: runId,
        run_mode: runMode,
        vertical,
        qa_passed: qaPassed,
        accounts_upserted: accountRows.length,
        deltas_upserted: deltasUpserted,
        events_emitted: eventsEmitted,
        artifacts,
        legacy_schema_fallback: legacyAccountsSchema || legacyDeltasSchema,
        warnings,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Supabase load failed:', err.message);
    process.exit(1);
  });
}
