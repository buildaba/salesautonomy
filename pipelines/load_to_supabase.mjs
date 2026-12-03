#!/usr/bin/env node
/**
 * Sales Autonomy — Load Vertical Accounts & Weekly Deltas to Supabase
 *
 * Upserts pure corporate account records into public.client_accounts and appends
 * Monday change logs into public.client_weekly_deltas under a client's tenant_id.
 * Immediately powers that client's private REST API (/api/v1/accounts) and MCP (/api/mcp).
 *
 * Usage:
 *   node pipelines/load_to_supabase.mjs \
 *     --tenant client_acme \
 *     --accounts ./out/run_01/accounts.json \
 *     [--deltas ./out/run_01/weekly_deltas.json] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { curlRequest } from './lib/http_client.mjs';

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

function loadEnv() {
  const candidates = [
    path.resolve(process.cwd(), 'storefront/.env.local'),
    path.resolve(process.cwd(), '.env.local'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

function assertEntityOnly(rows) {
  const forbidden = ['work_email', 'personal_email', 'email', 'direct_phone', 'mobile_phone', 'ssn'];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (forbidden.includes(key.toLowerCase())) {
        throw new Error(`Blocked personal PII field "${key}" from upload. Entity accounts only.`);
      }
    }
  }
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function supabasePost(baseUrl, serviceKey, endpoint, payload, prefer) {
  const res = await curlRequest(`${baseUrl}/rest/v1/${endpoint}`, {
    method: 'POST',
    timeoutSec: 25,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: prefer,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = res.text || '';
    if (text.includes('client_accounts') && (text.includes('does not exist') || text.includes('PGRST205'))) {
      throw new Error(
        'Table public.client_accounts not found yet. Run supabase/migrations/20261203000000_client_vertical_accounts.sql once in the Supabase SQL Editor first.',
      );
    }
    throw new Error(`Supabase REST error (${res.status}): ${text}`);
  }
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));

  if (!args.tenant || !args.accounts) {
    console.error(
      'Usage: node pipelines/load_to_supabase.mjs --tenant <tenant_id> --accounts <accounts.json> [--deltas <weekly_deltas.json>] [--dry-run]',
    );
    process.exit(1);
  }

  const tenantId = String(args.tenant).trim();
  const batchSize = Math.max(1, Number.parseInt(String(args['batch-size'] || '100'), 10) || 100);
  const dryRun = Boolean(args['dry-run']);

  const accountsRaw = JSON.parse(fs.readFileSync(path.resolve(args.accounts), 'utf8'));
  const accounts = Array.isArray(accountsRaw) ? accountsRaw : accountsRaw.accounts || [];
  assertEntityOnly(accounts);

  const accountRows = accounts.map((a) => ({
    tenant_id: tenantId,
    external_account_id: a.external_account_id,
    vertical: a.vertical || 'CUSTOM_VERTICAL',
    parent_company: a.parent_company,
    domain: a.domain || null,
    hq_city: a.hq_city || null,
    hq_state: a.hq_state || null,
    operating_states: Array.isArray(a.operating_states) ? a.operating_states : [],
    location_count: Number(a.location_count || 1),
    team_page_url: a.team_page_url || null,
    target_buyer_titles: Array.isArray(a.target_buyer_titles) ? a.target_buyer_titles : [],
    custom_fit_fields: a.custom_fit_fields || {},
    raw_fact: a.raw_fact || '',
    fit_rule_passed: a.fit_rule_passed || '',
    source_url: a.source_url || null,
    confidence_status: a.confidence_status || 'verified',
    record_status: a.record_status || 'active',
    priority_score: Number(a.priority_score ?? 75),
    payload_sha256: a.payload_sha256,
    last_checked_at: a.last_checked_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));

  let deltaRows = [];
  if (args.deltas && fs.existsSync(path.resolve(args.deltas))) {
    const deltasRaw = JSON.parse(fs.readFileSync(path.resolve(args.deltas), 'utf8'));
    const deltas = Array.isArray(deltasRaw) ? deltasRaw : deltasRaw.changes || [];
    assertEntityOnly(deltas);
    deltaRows = deltas.map((d) => ({
      tenant_id: tenantId,
      external_account_id: d.external_account_id,
      parent_company: d.parent_company,
      domain: d.domain || null,
      hq_city: d.hq_city || null,
      hq_state: d.hq_state || null,
      change_type: d.change_type || 'updated',
      raw_fact: d.raw_fact || '',
      why_it_matters: d.why_it_matters || '',
      source_url: d.source_url || null,
      detected_on: d.detected_on || new Date().toISOString().slice(0, 10),
      payload_sha256: d.payload_sha256 || null,
    }));
  }

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          tenant_id: tenantId,
          accounts_ready: accountRows.length,
          deltas_ready: deltaRows.length,
          sample_account: accountRows[0] || null,
          sample_delta: deltaRows[0] || null,
        },
        null,
        2,
      ),
    );
    return;
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }

  for (const batch of chunk(accountRows, batchSize)) {
    await supabasePost(
      baseUrl,
      serviceKey,
      'client_accounts?on_conflict=tenant_id,external_account_id',
      batch,
      'resolution=merge-duplicates,return=minimal',
    );
  }

  for (const batch of chunk(deltaRows, batchSize)) {
    await supabasePost(baseUrl, serviceKey, 'client_weekly_deltas', batch, 'return=minimal');
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        tenant_id: tenantId,
        accounts_upserted: accountRows.length,
        deltas_inserted: deltaRows.length,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Supabase load failed:', err.message);
  process.exit(1);
});
