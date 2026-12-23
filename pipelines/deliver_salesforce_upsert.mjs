#!/usr/bin/env node
/**
 * Sales Autonomy — Batch Salesforce Account Connector & SFDX Metadata Generator
 *
 * Features:
 *   1. OAuth 2.0 Auth Support:
 *      - Client Credentials Flow (`SALESFORCE_CLIENT_ID` + `SALESFORCE_CLIENT_SECRET` + `SALESFORCE_INSTANCE_URL`)
 *      - Refresh Token Flow (`SALESFORCE_REFRESH_TOKEN` + `SALESFORCE_CLIENT_ID` [+ `SALESFORCE_CLIENT_SECRET`])
 *      - Direct Access Token fallback (`SALESFORCE_ACCESS_TOKEN` + `SALESFORCE_INSTANCE_URL`)
 *   2. Parameterized SFDX Metadata (`--generate-metadata <dir>`):
 *      Exports clean CustomField XML + PermissionSet XML using customizable
 *      `--prefix` (default `SA`), `--external-id-field` (default `Sales_Autonomy_ID__c`),
 *      and `--permset-name` (default `Sales_Autonomy_Sync_Access`).
 *   3. Targeted Chunked SOQL Deduplication (NO full Account table scan):
 *      Queries `WHERE <ExternalIdField> IN (...)` and targeted domain chunks.
 *   4. Composite SObject Collections (batches of 200):
 *      - Updates domain-matched CRM accounts via `PATCH /composite/sobjects` by `Id` (attaches External ID, zero dupes).
 *      - Upserts External-ID-matched & net-new accounts via `PATCH /composite/sobjects/Account/<ExternalIdField>`.
 *      - 5-step exponential backoff on 429 / 5xx / network errors.
 *   5. Non-Destructive Writes & Live Dry-Run Diff Preview (`crm_dry_run_diff.json`, `rep_fields_touched: 0`).
 *
 * Usage:
 *   node pipelines/deliver_salesforce_upsert.mjs \
 *     --input ./out/run_01/accounts.json \
 *     [--deltas ./out/run_01/weekly_deltas.json --deltas-only] \
 *     [--prefix SA] \
 *     [--external-id-field Sales_Autonomy_ID__c] \
 *     [--permset-name Sales_Autonomy_Sync_Access] \
 *     [--generate-metadata ./out/run_01/sf_metadata] \
 *     [--report ./out/run_01/salesforce_match_report.json] \
 *     [--diff-out ./out/run_01/crm_dry_run_diff.json] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from './lib/http_client.mjs';

const DEFAULT_API_VERSION = 'v61.0';
const SOQL_EXT_ID_CHUNK = 100;
const SOQL_DOMAIN_CHUNK = 15;
const COMPOSITE_BATCH_SIZE = 200;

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

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function normalizeDomain(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (!cleaned.includes('://')) cleaned = `https://${cleaned}`;
  try {
    const u = new URL(cleaned);
    return u.hostname.replace(/^www\./, '').trim() || null;
  } catch {
    return null;
  }
}

function sanitizePrefix(raw) {
  const cleaned = String(raw || 'SA')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);
  return cleaned || 'SA';
}

function sanitizeSfApiName(raw, fallback) {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_]+/g, '')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.endsWith('__c') ? cleaned : `${cleaned}__c`;
}

function sanitizePermSetName(raw, fallback) {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function toSfApiKey(prefix, key) {
  const cleaned = String(key || '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .replace(/__+/g, '_')
    .slice(0, 26);
  return `${prefix}_Fit_${cleaned}__c`;
}

function toTitleLabel(key) {
  return String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeSoqlLiteral(val) {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

function escapeSoslTerm(val) {
  return String(val || '').replace(/[?&|!{}[\]()^~*:\\"'+-]/g, '\\$&');
}

export function buildExactWebsiteVariants(dom) {
  const clean = escapeSoqlLiteral(dom);
  return [
    `'https://${clean}'`,
    `'https://${clean}/'`,
    `'https://www.${clean}'`,
    `'https://www.${clean}/'`,
    `'http://${clean}'`,
    `'http://www.${clean}'`,
    `'www.${clean}'`,
    `'${clean}'`,
  ];
}

export function buildSoslDomainSearch(domains, externalIdField) {
  const terms = domains.map((d) => escapeSoslTerm(d)).join(' OR ');
  const selectFields = externalIdField
    ? `Id, Name, Website, BillingCity, BillingState, ${externalIdField}`
    : 'Id, Name, Website, BillingCity, BillingState';
  return `FIND {${terms}} IN ALL FIELDS RETURNING Account(${selectFields} LIMIT 200)`;
}

function normalizeDeltaOrAccount(item) {
  if (item && item.account && typeof item.account === 'object') {
    return {
      ...item.account,
      external_account_id: item.external_account_id || item.account.external_account_id,
      parent_company: item.parent_company || item.account.parent_company,
      domain: item.domain ?? item.account.domain ?? null,
      hq_city: item.hq_city ?? item.account.hq_city ?? null,
      hq_state: item.hq_state ?? item.account.hq_state ?? null,
      raw_fact: item.raw_fact || item.account.raw_fact || '',
      fit_rule_passed: item.account.fit_rule_passed || item.why_it_matters || '',
      source_url: item.source_url || item.account.source_url || null,
      record_status:
        item.change_type === 'closed' ? 'closed' : item.account.record_status || 'active',
      _change_type: item.change_type || null,
    };
  }
  return item;
}

function loadTargetAccounts(args) {
  const raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
  const rawRows = Array.isArray(raw) ? raw : raw.accounts || raw.changes || [];
  let accounts = rawRows.map(normalizeDeltaOrAccount);

  if (args['deltas-only']) {
    if (args.deltas && fs.existsSync(path.resolve(args.deltas))) {
      const deltasRaw = JSON.parse(fs.readFileSync(path.resolve(args.deltas), 'utf8'));
      const deltas = Array.isArray(deltasRaw) ? deltasRaw : deltasRaw.changes || [];
      const acctById = new Map(accounts.map((a) => [a.external_account_id, a]));
      const deltaAccounts = [];
      const seen = new Set();
      for (const d of deltas) {
        const extId = d.external_account_id;
        if (!extId || seen.has(extId)) continue;
        seen.add(extId);
        const full = acctById.get(extId);
        if (full) {
          deltaAccounts.push({
            ...full,
            record_status: d.change_type === 'closed' ? 'closed' : full.record_status,
            _change_type: d.change_type,
          });
        } else {
          deltaAccounts.push(normalizeDeltaOrAccount(d));
        }
      }
      accounts = deltaAccounts;
    } else {
      const looksLikeDeltas = accounts.some((a) => Boolean(a._change_type || a.change_type));
      if (!looksLikeDeltas) {
        const siblingDeltas = path.join(path.dirname(path.resolve(args.input)), 'weekly_deltas.json');
        if (fs.existsSync(siblingDeltas)) {
          const deltasRaw = JSON.parse(fs.readFileSync(siblingDeltas, 'utf8'));
          const deltas = Array.isArray(deltasRaw) ? deltasRaw : deltasRaw.changes || [];
          const acctById = new Map(accounts.map((a) => [a.external_account_id, a]));
          const deltaIds = new Set(deltas.map((d) => d.external_account_id));
          accounts = accounts.filter((a) => deltaIds.has(a.external_account_id));
          for (const d of deltas) {
            if (!acctById.has(d.external_account_id)) {
              accounts.push(normalizeDeltaOrAccount(d));
            }
          }
        }
      }
    }
  }

  const limit = args.limit
    ? Math.min(accounts.length, Number.parseInt(String(args.limit), 10) || accounts.length)
    : accounts.length;
  return accounts.slice(0, limit);
}

function toSnakeKey(key) {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function extractScalarFitValue(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw) && 'value' in raw) {
    return raw.value === undefined || raw.value === null ? null : String(raw.value);
  }
  if (Array.isArray(raw)) return raw.map(String).join(', ');
  return String(raw);
}

export function collectCustomFitKeys(accounts, { requestedColumns = [], maxFields = 30 } = {}) {
  const cap = Math.max(1, Math.min(50, Number(maxFields) || 30));
  const ordered = [];
  const seen = new Set();
  const add = (rawKey) => {
    const norm = toSnakeKey(rawKey);
    if (!norm || seen.has(norm) || ordered.length >= cap) return;
    seen.add(norm);
    ordered.push(norm);
  };

  for (const col of requestedColumns) add(col);

  const discovered = new Set();
  for (const acct of accounts) {
    if (!acct.custom_fit_fields || typeof acct.custom_fit_fields !== 'object') continue;
    for (const k of Object.keys(acct.custom_fit_fields)) {
      const norm = toSnakeKey(k);
      if (norm && !seen.has(norm)) discovered.add(norm);
    }
  }
  for (const k of Array.from(discovered).sort()) {
    add(k);
    if (ordered.length >= cap) break;
  }
  return ordered;
}

export function buildFieldSpecs({ prefix, externalIdField, customKeys }) {
  const isDefault = prefix.toUpperCase() === 'SA';
  const brandLabel = isDefault ? 'Sales Autonomy' : toTitleLabel(prefix);

  const base = [
    {
      apiName: externalIdField,
      label: `${brandLabel} Account ID`.slice(0, 40),
      type: 'Text',
      length: 80,
      externalId: true,
      unique: true,
      help: `Unique stable account ID managed by ${brandLabel}.`,
    },
    {
      apiName: `${prefix}_Vertical__c`,
      label: `${prefix} Vertical`.slice(0, 40),
      type: 'Text',
      length: 120,
      help: 'Custom market database vertical.',
    },
    {
      apiName: `${prefix}_Location_Count__c`,
      label: `${prefix} Verified Locations`.slice(0, 40),
      type: 'Number',
      precision: 8,
      scale: 0,
      help: 'Total verified operating locations grouped under this parent company.',
    },
    {
      apiName: `${prefix}_Operating_States__c`,
      label: `${prefix} Operating States`.slice(0, 40),
      type: 'Text',
      length: 255,
      help: 'Comma-separated operating U.S. states.',
    },
    {
      apiName: `${prefix}_Team_Page_URL__c`,
      label: `${prefix} Leadership Page URL`.slice(0, 40),
      type: 'Url',
      help: 'Public leadership, team, or locations page URL.',
    },
    {
      apiName: `${prefix}_Target_Buyer_Titles__c`,
      label: `${prefix} Target Buyer Titles`.slice(0, 40),
      type: 'Text',
      length: 255,
      help: 'Recommended decision-maker job titles.',
    },
    {
      apiName: `${prefix}_Observed_Fact__c`,
      label: `${prefix} Verified Fact`.slice(0, 40),
      type: 'LongTextArea',
      length: 32000,
      visibleLines: 3,
      help: 'Observed factual detail from public websites, registries, or filings.',
    },
    {
      apiName: `${prefix}_Fit_Reason__c`,
      label: `${prefix} Why They Qualify`.slice(0, 40),
      type: 'LongTextArea',
      length: 32000,
      visibleLines: 3,
      help: 'Qualification rule passed by this account.',
    },
    {
      apiName: `${prefix}_Source_URL__c`,
      label: `${prefix} Source Proof Link`.slice(0, 40),
      type: 'Url',
      help: 'Direct source URL proving the account details.',
    },
    {
      apiName: `${prefix}_Confidence_Status__c`,
      label: `${prefix} Verification Status`.slice(0, 40),
      type: 'Text',
      length: 40,
      help: 'verified, partial, or not_verified.',
    },
    {
      apiName: `${prefix}_Record_Status__c`,
      label: `${prefix} Account Status`.slice(0, 40),
      type: 'Text',
      length: 40,
      help: 'active, acquired, closed, or out_of_fit.',
    },
    {
      apiName: `${prefix}_Priority_Score__c`,
      label: `${prefix} Signal Score`.slice(0, 40),
      type: 'Number',
      precision: 5,
      scale: 0,
      help: 'Account buying-signal priority score (0-100).',
    },
    {
      apiName: `${prefix}_Signal_Events__c`,
      label: `${prefix} Signal Events`.slice(0, 40),
      type: 'Text',
      length: 255,
      help: 'Comma-separated corporate buying signals detected for this account.',
    },
    {
      apiName: `${prefix}_Score_Breakdown__c`,
      label: `${prefix} Score Breakdown`.slice(0, 40),
      type: 'Text',
      length: 255,
      help: 'Point breakdown explaining the account priority score.',
    },
    {
      apiName: `${prefix}_Registry_IDs__c`,
      label: `${prefix} Registry IDs`.slice(0, 40),
      type: 'Text',
      length: 255,
      help: 'Official public registry identifiers (NPI, USDOT, EIN, UEI, NCES).',
    },
    {
      apiName: `${prefix}_Last_Checked__c`,
      label: `${prefix} Last Verified Date`.slice(0, 40),
      type: 'Text',
      length: 60,
      help: 'ISO timestamp of the latest verification check.',
    },
  ];

  const dynamic = customKeys.map((k) => ({
    apiName: toSfApiKey(prefix, k),
    label: `${prefix} ${toTitleLabel(k)}`.slice(0, 40),
    type: 'Text',
    length: 255,
    help: `Custom researched field (${k}) synced by ${brandLabel}.`,
  }));

  return [...base, ...dynamic];
}

function renderCustomFieldXml(spec) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">',
    `    <fullName>${escapeXml(spec.apiName)}</fullName>`,
    `    <label>${escapeXml(spec.label)}</label>`,
    `    <type>${escapeXml(spec.type)}</type>`,
  ];
  if (spec.length) lines.push(`    <length>${spec.length}</length>`);
  if (spec.precision) lines.push(`    <precision>${spec.precision}</precision>`);
  if (spec.scale !== undefined) lines.push(`    <scale>${spec.scale}</scale>`);
  if (spec.visibleLines) lines.push(`    <visibleLines>${spec.visibleLines}</visibleLines>`);
  if (spec.externalId) lines.push('    <externalId>true</externalId>');
  if (spec.unique) {
    lines.push('    <unique>true</unique>');
    lines.push('    <caseSensitive>false</caseSensitive>');
  }
  if (spec.help) lines.push(`    <inlineHelpText>${escapeXml(spec.help)}</inlineHelpText>`);
  lines.push('</CustomField>');
  return `${lines.join('\n')}\n`;
}

function renderPermissionSetXml(specs, permSetLabel, brandLabel) {
  const perms = specs
    .map((s) =>
      [
        '    <fieldPermissions>',
        '        <editable>true</editable>',
        `        <field>Account.${escapeXml(s.apiName)}</field>`,
        '        <readable>true</readable>',
        '    </fieldPermissions>',
      ].join('\n'),
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<PermissionSet xmlns="http://soap.sforce.com/2006/04/metadata">',
    `    <description>Read and write access to dedicated ${escapeXml(brandLabel)} Account fields.</description>`,
    '    <hasActivationRequired>false</hasActivationRequired>',
    `    <label>${escapeXml(permSetLabel)}</label>`,
    perms,
    '</PermissionSet>',
    '',
  ].join('\n');
}

function writeSfdxMetadata(outDir, { specs, permSetName, prefix }) {
  const fieldsDir = path.join(outDir, 'objects', 'Account', 'fields');
  const permDir = path.join(outDir, 'permissionsets');
  fs.mkdirSync(fieldsDir, { recursive: true });
  fs.mkdirSync(permDir, { recursive: true });

  const isDefault = prefix.toUpperCase() === 'SA';
  const brandLabel = isDefault ? 'Sales Autonomy' : toTitleLabel(prefix);
  const permSetLabel = permSetName.replace(/_/g, ' ').slice(0, 80);

  for (const spec of specs) {
    fs.writeFileSync(
      path.join(fieldsDir, `${spec.apiName}.field-meta.xml`),
      renderCustomFieldXml(spec),
    );
  }
  const permPath = path.join(permDir, `${permSetName}.permissionset-meta.xml`);
  fs.writeFileSync(permPath, renderPermissionSetXml(specs, permSetLabel, brandLabel));
  return {
    output_dir: outDir,
    prefix,
    fields_generated: specs.length,
    permission_set: permPath,
  };
}

export function buildPrefixedPayload(acct, { prefix, externalIdField, customKeys }) {
  const signalEvents = Array.isArray(acct.signal_events) ? acct.signal_events.join(', ').slice(0, 255) : '';
  const scoreBreakdown =
    acct.score_breakdown && typeof acct.score_breakdown === 'object'
      ? Object.entries(acct.score_breakdown)
          .map(([k, v]) => `${k}:${v}`)
          .join(', ')
          .slice(0, 255)
      : '';
  const registryIds =
    acct.identifiers && typeof acct.identifiers === 'object'
      ? Object.entries(acct.identifiers)
          .filter(([, v]) => v !== null && v !== undefined && String(v).trim())
          .map(([k, v]) => `${k}:${v}`)
          .join(', ')
          .slice(0, 255)
      : '';

  const payload = {
    [externalIdField]: acct.external_account_id,
    [`${prefix}_Vertical__c`]: (acct.vertical || '').slice(0, 120),
    [`${prefix}_Location_Count__c`]: Number(acct.location_count ?? 1),
    [`${prefix}_Operating_States__c`]: (acct.operating_states || []).join(', ').slice(0, 255),
    [`${prefix}_Team_Page_URL__c`]: acct.team_page_url || null,
    [`${prefix}_Target_Buyer_Titles__c`]: (acct.target_buyer_titles || []).join(', ').slice(0, 255),
    [`${prefix}_Observed_Fact__c`]: acct.raw_fact || '',
    [`${prefix}_Fit_Reason__c`]: acct.fit_rule_passed || '',
    [`${prefix}_Source_URL__c`]: acct.source_url || null,
    [`${prefix}_Confidence_Status__c`]: acct.confidence_status || 'verified',
    [`${prefix}_Record_Status__c`]: acct.record_status || 'active',
    [`${prefix}_Priority_Score__c`]: Number.isFinite(Number(acct.priority_score))
      ? Number(acct.priority_score)
      : 0,
    [`${prefix}_Signal_Events__c`]: signalEvents,
    [`${prefix}_Score_Breakdown__c`]: scoreBreakdown,
    [`${prefix}_Registry_IDs__c`]: registryIds,
    [`${prefix}_Last_Checked__c`]: acct.last_checked_at || new Date().toISOString(),
  };

  // Normalize custom_fit_fields keys to snake_case so non-snake keys never silently drop
  const normalizedFit = new Map();
  if (acct.custom_fit_fields && typeof acct.custom_fit_fields === 'object') {
    for (const [origKey, rawVal] of Object.entries(acct.custom_fit_fields)) {
      const snake = toSnakeKey(origKey);
      const scalar = extractScalarFitValue(rawVal);
      if (snake && scalar !== null && !normalizedFit.has(snake)) {
        normalizedFit.set(snake, scalar);
      }
    }
  }

  for (const k of customKeys) {
    const val = normalizedFit.get(k);
    if (val !== undefined && val !== null) {
      payload[toSfApiKey(prefix, k)] = val.slice(0, 255);
    }
  }
  return payload;
}

function buildStandardDefaults(acct) {
  const std = { Name: acct.parent_company };
  if (acct.domain) std.Website = `https://${acct.domain}`;
  if (acct.hq_city) std.BillingCity = acct.hq_city;
  if (acct.hq_state) std.BillingState = acct.hq_state;
  return std;
}

function buildBlankStandardFill(acct, existingRec) {
  const fill = {};
  if (!existingRec?.Website && acct.domain) fill.Website = `https://${acct.domain}`;
  if (!existingRec?.BillingCity && acct.hq_city) fill.BillingCity = acct.hq_city;
  if (!existingRec?.BillingState && acct.hq_state) fill.BillingState = acct.hq_state;
  return fill;
}

/**
 * Resolves Salesforce access token via:
 *   1. OAuth 2.0 Refresh Token flow (`SALESFORCE_REFRESH_TOKEN` + `SALESFORCE_CLIENT_ID`)
 *   2. OAuth 2.0 Client Credentials flow (`SALESFORCE_CLIENT_ID` + `SALESFORCE_CLIENT_SECRET` + `SALESFORCE_INSTANCE_URL`)
 *   3. Direct `SALESFORCE_ACCESS_TOKEN` + `SALESFORCE_INSTANCE_URL`
 */
async function resolveSalesforceAuth() {
  const instanceUrl = (process.env.SALESFORCE_INSTANCE_URL || '').replace(/\/+$/, '');
  const loginUrl = (process.env.SALESFORCE_LOGIN_URL || instanceUrl || 'https://login.salesforce.com').replace(
    /\/+$/,
    '',
  );
  const clientId = process.env.SALESFORCE_CLIENT_ID || '';
  const clientSecret = process.env.SALESFORCE_CLIENT_SECRET || '';
  const refreshToken = process.env.SALESFORCE_REFRESH_TOKEN || '';
  const directToken = process.env.SALESFORCE_ACCESS_TOKEN || '';

  if (refreshToken && clientId) {
    const form = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    });
    if (clientSecret) form.set('client_secret', clientSecret);

    const res = await fetch(`${loginUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Salesforce OAuth refresh_token failed (${res.status}): ${text.slice(0, 240)}`);
    }
    const parsed = JSON.parse(text);
    const resolvedInstance = (parsed.instance_url || instanceUrl).replace(/\/+$/, '');
    if (!parsed.access_token || !resolvedInstance) {
      throw new Error('Salesforce OAuth refresh_token response missing access_token or instance_url.');
    }
    return {
      accessToken: parsed.access_token,
      instanceUrl: resolvedInstance,
      authMethod: 'oauth2_refresh_token',
    };
  }

  if (clientId && clientSecret && instanceUrl) {
    const form = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    });
    const res = await fetch(`${instanceUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(
        `Salesforce OAuth client_credentials failed (${res.status}): ${text.slice(0, 240)}`,
      );
    }
    const parsed = JSON.parse(text);
    const resolvedInstance = (parsed.instance_url || instanceUrl).replace(/\/+$/, '');
    if (!parsed.access_token || !resolvedInstance) {
      throw new Error('Salesforce OAuth client_credentials response missing access_token.');
    }
    return {
      accessToken: parsed.access_token,
      instanceUrl: resolvedInstance,
      authMethod: 'oauth2_client_credentials',
    };
  }

  if (directToken && instanceUrl) {
    return {
      accessToken: directToken,
      instanceUrl,
      authMethod: 'direct_access_token',
    };
  }

  return null;
}

async function sfRequest(instanceUrl, token, method, endpoint, body, { maxAttempts = 5 } = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${instanceUrl.replace(/\/$/, '')}${endpoint}`;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000),
      });

      if (res.status === 429 || res.status >= 500) {
        if (attempt < maxAttempts) {
          const retrySec = Number(res.headers.get('retry-after'));
          const expMs = 800 * 2 ** (attempt - 1);
          const waitMs =
            Number.isFinite(retrySec) && retrySec > 0
              ? Math.min(30_000, retrySec * 1000)
              : expMs + Math.floor(Math.random() * 250);
          await sleep(waitMs);
          continue;
        }
      }

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Salesforce ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 280)}`);
      }
      if (res.status === 204) return {};
      return res.json();
    } catch (err) {
      if (attempt < maxAttempts && (err.name === 'AbortError' || err.name === 'TypeError')) {
        await sleep(800 * 2 ** (attempt - 1));
        continue;
      }
      throw err;
    }
  }
  throw new Error(`Salesforce ${method} ${endpoint} exhausted ${maxAttempts} retries.`);
}

async function runSoqlPaged(instanceUrl, token, apiVersion, soql) {
  let endpoint = `/services/data/${apiVersion}/query?q=${encodeURIComponent(soql)}`;
  const records = [];
  let queries = 0;

  while (endpoint) {
    queries += 1;
    const data = await sfRequest(instanceUrl, token, 'GET', endpoint);
    if (Array.isArray(data.records)) {
      records.push(...data.records);
    }
    endpoint = data.nextRecordsUrl || null;
  }
  return { records, queries };
}

/**
 * Selective chunked SOQL + indexed SOSL lookup (zero full Account table scan,
 * zero non-selective leading-wildcard `LIKE '%domain%'` queries).
 * 1) WHERE <ExternalIdField> IN (...) in chunks of 100
 * 2) Exact indexed WHERE Website IN (https/http/www/bare variants)
 * 3) Indexed SOSL fallback for any remaining unmatched domains
 */
async function lookupExistingAccountsTargeted(instanceUrl, token, apiVersion, accounts, externalIdField) {
  const byExternalId = new Map();
  const byDomain = new Map();
  let soqlQueries = 0;
  let extFieldMissing = false;

  const externalIds = Array.from(
    new Set(accounts.map((a) => a.external_account_id).filter(Boolean)),
  );

  for (const batch of chunk(externalIds, SOQL_EXT_ID_CHUNK)) {
    const inClause = batch.map((id) => `'${escapeSoqlLiteral(id)}'`).join(',');
    const soql = `SELECT Id, Name, Website, BillingCity, BillingState, ${externalIdField} FROM Account WHERE ${externalIdField} IN (${inClause})`;
    try {
      const res = await runSoqlPaged(instanceUrl, token, apiVersion, soql);
      soqlQueries += res.queries;
      for (const rec of res.records) {
        const ext = rec[externalIdField];
        const dom = normalizeDomain(rec.Website);
        if (ext) byExternalId.set(ext, rec);
        if (dom && !byDomain.has(dom)) byDomain.set(dom, rec);
      }
    } catch (err) {
      // External ID field might not be deployed yet during pre-deploy --dry-run
      if (!String(err.message).includes('INVALID_FIELD')) throw err;
      extFieldMissing = true;
      break;
    }
  }

  const unmatchedDomains = Array.from(
    new Set(
      accounts
        .filter((a) => !byExternalId.has(a.external_account_id))
        .map((a) => normalizeDomain(a.domain))
        .filter(Boolean),
    ),
  );

  // Step 2: Selective exact-URL Website IN (...) lookup (uses standard index, safe at >200k Accounts)
  for (const batch of chunk(unmatchedDomains, SOQL_DOMAIN_CHUNK)) {
    const exactUrls = batch.flatMap((dom) => buildExactWebsiteVariants(dom));
    const whereClause = `Website IN (${exactUrls.join(',')})`;
    const selectCols = extFieldMissing
      ? 'Id, Name, Website, BillingCity, BillingState'
      : `Id, Name, Website, BillingCity, BillingState, ${externalIdField}`;
    const soql = `SELECT ${selectCols} FROM Account WHERE ${whereClause}`;
    try {
      const res = await runSoqlPaged(instanceUrl, token, apiVersion, soql);
      soqlQueries += res.queries;
      for (const rec of res.records) {
        const dom = normalizeDomain(rec.Website);
        const ext = extFieldMissing ? null : rec[externalIdField];
        if (ext && !byExternalId.has(ext)) byExternalId.set(ext, rec);
        if (dom && !byDomain.has(dom)) byDomain.set(dom, rec);
      }
    } catch (err) {
      if (String(err.message).includes('INVALID_FIELD') && !extFieldMissing) {
        extFieldMissing = true;
        const fallbackSoql = `SELECT Id, Name, Website, BillingCity, BillingState FROM Account WHERE ${whereClause}`;
        const res = await runSoqlPaged(instanceUrl, token, apiVersion, fallbackSoql);
        soqlQueries += res.queries;
        for (const rec of res.records) {
          const dom = normalizeDomain(rec.Website);
          if (dom && !byDomain.has(dom)) byDomain.set(dom, rec);
        }
      } else {
        throw err;
      }
    }
  }

  // Step 3: Indexed SOSL fallback for unmatched domains stored with subpaths/ports in Website
  const stillUnmatched = unmatchedDomains.filter((d) => !byDomain.has(d));
  for (const batch of chunk(stillUnmatched, 10)) {
    const sosl = buildSoslDomainSearch(batch, extFieldMissing ? null : externalIdField);
    try {
      soqlQueries += 1;
      const data = await sfRequest(
        instanceUrl,
        token,
        'GET',
        `/services/data/${apiVersion}/search/?q=${encodeURIComponent(sosl)}`,
      );
      const searchRecords = Array.isArray(data?.searchRecords) ? data.searchRecords : [];
      for (const rec of searchRecords) {
        const dom = normalizeDomain(rec.Website);
        const ext = extFieldMissing ? null : rec[externalIdField];
        if (ext && !byExternalId.has(ext)) byExternalId.set(ext, rec);
        if (dom && !byDomain.has(dom)) byDomain.set(dom, rec);
      }
    } catch {
      // Non-fatal: exact Website IN already succeeded; continue cleanly
    }
  }

  return {
    byExternalId,
    byDomain,
    soqlQueries,
    matchedCount: new Set([
      ...Array.from(byExternalId.values()).map((r) => r.Id),
      ...Array.from(byDomain.values()).map((r) => r.Id),
    ]).size,
  };
}

function isDisqualifiedStatus(status) {
  return ['closed', 'out_of_fit', 'acquired'].includes(String(status || '').toLowerCase());
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);
  const deltasOnly = Boolean(args['deltas-only']);
  const apiVersion = process.env.SALESFORCE_API_VERSION || DEFAULT_API_VERSION;

  if (!args.input) {
    console.error(
      'Usage: node pipelines/deliver_salesforce_upsert.mjs --input <accounts.json> [--deltas <weekly_deltas.json> --deltas-only] [--prefix SA] [--external-id-field Sales_Autonomy_ID__c] [--permset-name Sales_Autonomy_Sync_Access] [--generate-metadata <dir>] [--report <match_report.json>] [--diff-out <crm_dry_run_diff.json>] [--limit 100] [--dry-run]',
    );
    process.exit(1);
  }

  const prefix = sanitizePrefix(args.prefix || 'SA');
  const defaultExtField = prefix.toUpperCase() === 'SA' ? 'Sales_Autonomy_ID__c' : `${prefix}_External_ID__c`;
  const externalIdField = sanitizeSfApiName(args['external-id-field'], defaultExtField);
  const defaultPermSet = prefix.toUpperCase() === 'SA' ? 'Sales_Autonomy_Sync_Access' : `${prefix}_Sync_Access`;
  const permSetName = sanitizePermSetName(args['permset-name'], defaultPermSet);

  const accounts = loadTargetAccounts(args);
  const requestedColumns = String(args['requested-columns'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const maxCustomFields = args['max-custom-fields'] ? Number(args['max-custom-fields']) : 30;
  const customKeys = collectCustomFitKeys(accounts, { requestedColumns, maxFields: maxCustomFields });
  const fieldSpecs = buildFieldSpecs({ prefix, externalIdField, customKeys });
  const customFieldsWritten = fieldSpecs.map((f) => f.apiName);

  let metadataResult = null;
  if (args['generate-metadata']) {
    metadataResult = writeSfdxMetadata(path.resolve(args['generate-metadata']), {
      specs: fieldSpecs,
      permSetName,
      prefix,
    });
  }

  const defaultDiffPath = args['diff-out']
    ? path.resolve(args['diff-out'])
    : args.report
      ? path.join(path.dirname(path.resolve(args.report)), 'crm_dry_run_diff.json')
      : path.join(path.dirname(path.resolve(args.input)), 'crm_dry_run_diff.json');

  const auth = await resolveSalesforceAuth().catch((err) => {
    if (dryRun) return { authError: err.message };
    throw err;
  });

  if (dryRun || (args['generate-metadata'] && (!auth || auth.authError))) {
    let liveChecked = false;
    let soqlQueries = 0;
    const toCreate = [];
    const toUpdate = [];
    const toFlagDisqualified = [];

    if (auth && !auth.authError && accounts.length > 0) {
      const existingIndex = await lookupExistingAccountsTargeted(
        auth.instanceUrl,
        auth.accessToken,
        apiVersion,
        accounts,
        externalIdField,
      );
      liveChecked = true;
      soqlQueries = existingIndex.soqlQueries;

      for (const acct of accounts) {
        const dom = normalizeDomain(acct.domain);
        const matched =
          existingIndex.byExternalId.get(acct.external_account_id) ||
          (dom ? existingIndex.byDomain.get(dom) : null) ||
          null;
        if (isDisqualifiedStatus(acct.record_status)) {
          toFlagDisqualified.push({
            external_account_id: acct.external_account_id,
            parent_company: acct.parent_company,
            domain: acct.domain,
            record_status: acct.record_status,
            salesforce_account_id: matched?.Id || null,
          });
        }
        if (matched) {
          toUpdate.push({
            external_account_id: acct.external_account_id,
            parent_company: acct.parent_company,
            domain: acct.domain,
            salesforce_account_id: matched.Id,
            blank_standard_fields_filled: Object.keys(buildBlankStandardFill(acct, matched)),
          });
        } else {
          toCreate.push({
            external_account_id: acct.external_account_id,
            parent_company: acct.parent_company,
            domain: acct.domain,
          });
        }
      }
    } else {
      for (const acct of accounts) {
        if (isDisqualifiedStatus(acct.record_status)) {
          toFlagDisqualified.push({
            external_account_id: acct.external_account_id,
            parent_company: acct.parent_company,
            domain: acct.domain,
            record_status: acct.record_status,
          });
        }
        toCreate.push({
          external_account_id: acct.external_account_id,
          parent_company: acct.parent_company,
          domain: acct.domain,
        });
      }
    }

    const diffPreview = {
      mode: 'dry_run',
      crm: 'salesforce',
      live_crm_checked: liveChecked,
      auth_method: auth && !auth.authError ? auth.authMethod : null,
      auth_warning: auth?.authError || null,
      deltas_only: deltasOnly,
      prefix,
      external_id_field: externalIdField,
      permission_set_name: permSetName,
      metadata_generated: metadataResult,
      targeted_soql_queries: soqlQueries,
      accounts_evaluated: accounts.length,
      net_new_to_create: toCreate.length,
      existing_matched_to_update: toUpdate.length,
      disqualified_to_flag: toFlagDisqualified.length,
      custom_fields_written: customFieldsWritten,
      rep_fields_touched: 0,
      safety_guarantees: [
        'Uses targeted chunked SOQL queries instead of scanning the full Account table.',
        `Upserts via Composite SObject Collections (200/batch) writing ONLY ${externalIdField}, ${prefix}_*__c, and blank Website/BillingCity/BillingState.`,
        'Never overwrites OwnerId, Description/rep notes, Account Type, or filled standard fields.',
      ],
      sample_net_new: toCreate.slice(0, 10),
      sample_existing_matches: toUpdate.slice(0, 10),
      sample_disqualified: toFlagDisqualified.slice(0, 10),
      diff_file: defaultDiffPath,
    };

    fs.mkdirSync(path.dirname(defaultDiffPath), { recursive: true });
    fs.writeFileSync(defaultDiffPath, `${JSON.stringify(diffPreview, null, 2)}\n`);
    console.log(JSON.stringify(diffPreview, null, 2));
    return;
  }

  if (!auth) {
    throw new Error(
      'Missing Salesforce credentials. Set (SALESFORCE_CLIENT_ID + SALESFORCE_CLIENT_SECRET + SALESFORCE_INSTANCE_URL), or SALESFORCE_REFRESH_TOKEN, or SALESFORCE_ACCESS_TOKEN.',
    );
  }

  if (accounts.length === 0) {
    console.log(
      JSON.stringify(
        {
          status: 'ok',
          auth_method: auth.authMethod,
          deltas_only: deltasOnly,
          metadata_generated: metadataResult,
          targeted_soql_queries: 0,
          net_new_created: 0,
          already_in_crm_updated: 0,
          rep_fields_touched: 0,
        },
        null,
        2,
      ),
    );
    return;
  }

  const existingIndex = await lookupExistingAccountsTargeted(
    auth.instanceUrl,
    auth.accessToken,
    apiVersion,
    accounts,
    externalIdField,
  );

  // Split into:
  // A) Existing CRM accounts matched by Website domain (missing ExternalIdField) -> PATCH /composite/sobjects by Id
  // B) External-ID-matched OR net-new accounts -> PATCH /composite/sobjects/Account/<ExternalIdField>
  const domainMatchedByIdQueue = [];
  const externalIdUpsertQueue = [];
  const matchReport = [];

  for (const acct of accounts) {
    const dom = normalizeDomain(acct.domain);
    const matchedByExt = existingIndex.byExternalId.get(acct.external_account_id) || null;
    const matchedByDom = !matchedByExt && dom ? existingIndex.byDomain.get(dom) || null : null;
    const prefixedProps = buildPrefixedPayload(acct, { prefix, externalIdField, customKeys });

    if (matchedByDom) {
      const blankFill = buildBlankStandardFill(acct, matchedByDom);
      domainMatchedByIdQueue.push({
        acct,
        sfId: matchedByDom.Id,
        record: {
          attributes: { type: 'Account' },
          Id: matchedByDom.Id,
          ...blankFill,
          ...prefixedProps,
        },
      });
    } else if (matchedByExt) {
      const blankFill = buildBlankStandardFill(acct, matchedByExt);
      externalIdUpsertQueue.push({
        acct,
        alreadyInCrm: true,
        sfId: matchedByExt.Id,
        record: {
          attributes: { type: 'Account' },
          ...blankFill,
          ...prefixedProps,
        },
      });
    } else {
      externalIdUpsertQueue.push({
        acct,
        alreadyInCrm: false,
        sfId: null,
        record: {
          attributes: { type: 'Account' },
          ...buildStandardDefaults(acct),
          ...prefixedProps,
        },
      });
    }
  }

  let created = 0;
  let updatedExisting = 0;
  let batchErrors = 0;

  // Execute domain-matched Id updates in batches of 200 (attaches ExternalId without creating duplicates)
  for (const batch of chunk(domainMatchedByIdQueue, COMPOSITE_BATCH_SIZE)) {
    const results = await sfRequest(
      auth.instanceUrl,
      auth.accessToken,
      'PATCH',
      `/services/data/${apiVersion}/composite/sobjects`,
      {
        allOrNone: false,
        records: batch.map((b) => b.record),
      },
    );
    const resList = Array.isArray(results) ? results : [];
    batch.forEach((item, idx) => {
      const r = resList[idx] || {};
      if (r.success) {
        updatedExisting += 1;
        matchReport.push({
          external_account_id: item.acct.external_account_id,
          parent_company: item.acct.parent_company,
          domain: item.acct.domain,
          already_in_crm: true,
          salesforce_account_id: r.id || item.sfId,
          action: `updated_${prefix}_fields_by_domain_match`,
        });
      } else {
        batchErrors += 1;
        matchReport.push({
          external_account_id: item.acct.external_account_id,
          parent_company: item.acct.parent_company,
          domain: item.acct.domain,
          already_in_crm: true,
          salesforce_account_id: item.sfId,
          action: 'error',
          errors: r.errors || [],
        });
      }
    });
  }

  // Execute Composite External ID upserts in batches of 200
  for (const batch of chunk(externalIdUpsertQueue, COMPOSITE_BATCH_SIZE)) {
    const results = await sfRequest(
      auth.instanceUrl,
      auth.accessToken,
      'PATCH',
      `/services/data/${apiVersion}/composite/sobjects/Account/${encodeURIComponent(externalIdField)}`,
      {
        allOrNone: false,
        records: batch.map((b) => b.record),
      },
    );
    const resList = Array.isArray(results) ? results : [];
    batch.forEach((item, idx) => {
      const r = resList[idx] || {};
      if (r.success) {
        if (r.created || !item.alreadyInCrm) {
          created += 1;
        } else {
          updatedExisting += 1;
        }
        matchReport.push({
          external_account_id: item.acct.external_account_id,
          parent_company: item.acct.parent_company,
          domain: item.acct.domain,
          already_in_crm: !r.created && item.alreadyInCrm,
          salesforce_account_id: r.id || item.sfId || null,
          action: r.created ? 'created' : `updated_${prefix}_fields_only`,
        });
      } else {
        batchErrors += 1;
        matchReport.push({
          external_account_id: item.acct.external_account_id,
          parent_company: item.acct.parent_company,
          domain: item.acct.domain,
          already_in_crm: item.alreadyInCrm,
          action: 'error',
          errors: r.errors || [],
        });
      }
    });
  }

  if (args.report) {
    const reportPath = path.resolve(args.report);
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, `${JSON.stringify(matchReport, null, 2)}\n`);
  }

  console.log(
    JSON.stringify(
      {
        status: batchErrors === 0 ? 'ok' : 'partial',
        auth_method: auth.authMethod,
        deltas_only: deltasOnly,
        prefix,
        external_id_field: externalIdField,
        metadata_generated: metadataResult,
        targeted_soql_queries: existingIndex.soqlQueries,
        existing_matches_found: existingIndex.matchedCount,
        net_new_created: created,
        already_in_crm_updated: updatedExisting,
        batch_errors: batchErrors,
        custom_fields_written: customFieldsWritten,
        rep_fields_touched: 0,
        report_written: args.report ? path.resolve(args.report) : null,
      },
      null,
      2,
    ),
  );

  // Never exit 0 on partial batch failure so dispatch_deliveries blocks cursor advancement
  if (batchErrors > 0) {
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Salesforce sync failed:', err.message);
    process.exit(1);
  });
}
