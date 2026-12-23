#!/usr/bin/env node
/**
 * Sales Autonomy — Batch HubSpot Company Connector (Targeted Search + Batch v3)
 *
 * Features:
 *   1. --provision-fields : Auto-creates a dedicated property group and clean
 *      `<prefix>_*` company properties via HubSpot Properties API v3 (409-safe).
 *   2. Targeted Chunked Lookup (NO full-CRM scan) : Searches HubSpot in chunks of 50
 *      using `POST /crm/v3/objects/companies/search` by `<prefix>_external_id` (`IN`)
 *      and normalized `domain` (`IN`).
 *   3. HubSpot Batch API v3 : Upserts via `batch/create` and `batch/update` in
 *      chunks of 100 with 429 `Retry-After` + exponential backoff.
 *   4. Strictly Non-Destructive Writes : Writes ONLY prefixed custom properties plus
 *      blank standard fields (`domain`, `city`, `state`). NEVER overwrites rep notes,
 *      owners, lifecycle stage, or filled standard fields.
 *   5. Live Dry-Run Diff Preview : When `--dry-run` runs with `HUBSPOT_ACCESS_TOKEN`,
 *      performs read-only targeted searches and writes `crm_dry_run_diff.json`.
 *
 * Required HubSpot Private App scopes:
 *   - crm.objects.companies.read
 *   - crm.objects.companies.write
 *   - crm.schemas.companies.write  (only needed when running --provision-fields)
 *
 * Usage:
 *   HUBSPOT_ACCESS_TOKEN=pat-na1-... node pipelines/deliver_hubspot_upsert.mjs \
 *     --input ./out/run_01/accounts.json \
 *     [--deltas ./out/run_01/weekly_deltas.json --deltas-only] \
 *     [--prefix sa] \
 *     [--group-label "Sales Autonomy Account Data"] \
 *     [--provision-fields] \
 *     [--report ./out/run_01/hubspot_match_report.json] \
 *     [--diff-out ./out/run_01/crm_dry_run_diff.json] \
 *     [--limit 100] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from './lib/http_client.mjs';

const HUBSPOT_BASE = 'https://api.hubapi.com';
const SEARCH_CHUNK_SIZE = 50;
const BATCH_WRITE_SIZE = 100;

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

function toSnake(key) {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
}

function toTitleLabel(key) {
  return String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function sanitizePrefix(raw) {
  const cleaned = String(raw || 'sa')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20);
  return cleaned || 'sa';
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
      // If --input itself is a weekly_deltas.json (every item has change_type), keep as-is
      const looksLikeDeltas = accounts.some((a) => Boolean(a._change_type || a.change_type));
      if (!looksLikeDeltas) {
        // Check for sibling weekly_deltas.json automatically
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
    const safe = toSnake(rawKey);
    if (!safe || seen.has(safe) || ordered.length >= cap) return;
    seen.add(safe);
    ordered.push(safe);
  };

  // Prioritize client-requested custom columns first so ingestor metadata never bumps them
  for (const col of requestedColumns) add(col);

  const discovered = new Set();
  for (const acct of accounts) {
    if (!acct.custom_fit_fields || typeof acct.custom_fit_fields !== 'object') continue;
    for (const k of Object.keys(acct.custom_fit_fields)) {
      const safe = toSnake(k);
      if (safe && !seen.has(safe)) discovered.add(safe);
    }
  }
  for (const k of Array.from(discovered).sort()) {
    add(k);
    if (ordered.length >= cap) break;
  }
  return ordered;
}

export function buildPropertyDefinitions({ prefix, groupName, groupLabel, customKeys }) {
  const isDefault = prefix === 'sa';
  const brandLabel = isDefault ? 'Sales Autonomy' : toTitleLabel(prefix);
  const shortTag = prefix.toUpperCase();

  const baseProps = [
    {
      name: `${prefix}_external_id`,
      label: `${brandLabel} Account ID`,
      type: 'string',
      fieldType: 'text',
      groupName,
      description: `Stable deterministic account ID managed by ${brandLabel}.`,
    },
    {
      name: `${prefix}_vertical`,
      label: `${brandLabel} Vertical`,
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Custom market database category.',
    },
    {
      name: `${prefix}_location_count`,
      label: 'Verified Location Count',
      type: 'number',
      fieldType: 'number',
      groupName,
      description: 'Total verified operating sites grouped under this parent company.',
    },
    {
      name: `${prefix}_operating_states`,
      label: 'Operating States',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Comma-separated U.S. states where this company operates.',
    },
    {
      name: `${prefix}_team_page_url`,
      label: 'Leadership / Team Page URL',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Public leadership, about, or locations page URL.',
    },
    {
      name: `${prefix}_target_buyer_titles`,
      label: 'Target Buyer Titles',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Recommended decision-maker job titles for outreach or contact enrichment.',
    },
    {
      name: `${prefix}_observed_fact`,
      label: 'Verified Fact',
      type: 'string',
      fieldType: 'textarea',
      groupName,
      description: 'Direct public fact observed on source websites, registries, or filings.',
    },
    {
      name: `${prefix}_fit_reason`,
      label: 'Why They Qualify',
      type: 'string',
      fieldType: 'textarea',
      groupName,
      description: 'Plain-English qualification rule passed by this company.',
    },
    {
      name: `${prefix}_source_url`,
      label: 'Verification Source Link',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Direct source URL proving the verified account facts.',
    },
    {
      name: `${prefix}_confidence_status`,
      label: 'Verification Confidence',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'verified, partial, or not_verified.',
    },
    {
      name: `${prefix}_record_status`,
      label: 'Account Status',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'active, acquired, closed, or out_of_fit.',
    },
    {
      name: `${prefix}_priority_score`,
      label: 'Signal Priority Score',
      type: 'number',
      fieldType: 'number',
      groupName,
      description: 'Account buying-signal score (0-100) computed from public triggers.',
    },
    {
      name: `${prefix}_signal_events`,
      label: 'Active Signal Events',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Comma-separated corporate buying signals detected for this account.',
    },
    {
      name: `${prefix}_score_breakdown`,
      label: 'Signal Score Breakdown',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Point breakdown explaining the account priority score.',
    },
    {
      name: `${prefix}_registry_ids`,
      label: 'Official Registry IDs',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: 'Public registry identifiers (NPI, USDOT, EIN, UEI, NCES).',
    },
    {
      name: `${prefix}_last_checked`,
      label: 'Last Verified Date',
      type: 'string',
      fieldType: 'text',
      groupName,
      description: `Most recent ISO timestamp checked under ${groupLabel}.`,
    },
  ];

  const dynamicProps = customKeys.map((k) => ({
    name: `${prefix}_fit_${k}`,
    label: `${shortTag} Custom: ${toTitleLabel(k)}`,
    type: 'string',
    fieldType: 'text',
    groupName,
    description: `Custom researched account attribute (${k}) synced by ${brandLabel}.`,
  }));

  return [...baseProps, ...dynamicProps];
}

export function buildPrefixedProperties(acct, prefix, customKeys) {
  const signalEvents = Array.isArray(acct.signal_events) ? acct.signal_events.join(', ') : '';
  const scoreBreakdown =
    acct.score_breakdown && typeof acct.score_breakdown === 'object'
      ? Object.entries(acct.score_breakdown)
          .map(([k, v]) => `${k}:${v}`)
          .join(', ')
      : '';
  const registryIds =
    acct.identifiers && typeof acct.identifiers === 'object'
      ? Object.entries(acct.identifiers)
          .filter(([, v]) => v !== null && v !== undefined && String(v).trim())
          .map(([k, v]) => `${k}:${v}`)
          .join(', ')
      : '';

  const props = {
    [`${prefix}_external_id`]: acct.external_account_id || '',
    [`${prefix}_vertical`]: acct.vertical || '',
    [`${prefix}_location_count`]: String(acct.location_count ?? 1),
    [`${prefix}_operating_states`]: (acct.operating_states || []).join(', '),
    [`${prefix}_team_page_url`]: acct.team_page_url || '',
    [`${prefix}_target_buyer_titles`]: (acct.target_buyer_titles || []).join(', '),
    [`${prefix}_observed_fact`]: acct.raw_fact || '',
    [`${prefix}_fit_reason`]: acct.fit_rule_passed || '',
    [`${prefix}_source_url`]: acct.source_url || '',
    [`${prefix}_confidence_status`]: acct.confidence_status || 'verified',
    [`${prefix}_record_status`]: acct.record_status || 'active',
    [`${prefix}_priority_score`]: String(Number.isFinite(Number(acct.priority_score)) ? Number(acct.priority_score) : 0),
    [`${prefix}_signal_events`]: signalEvents,
    [`${prefix}_score_breakdown`]: scoreBreakdown,
    [`${prefix}_registry_ids`]: registryIds,
    [`${prefix}_last_checked`]: acct.last_checked_at || new Date().toISOString(),
  };

  // Normalize keys to snake_case so non-snake source keys never silently drop
  const normalizedFit = new Map();
  if (acct.custom_fit_fields && typeof acct.custom_fit_fields === 'object') {
    for (const [origKey, rawVal] of Object.entries(acct.custom_fit_fields)) {
      const snake = toSnake(origKey);
      const scalar = extractScalarFitValue(rawVal);
      if (snake && scalar !== null && !normalizedFit.has(snake)) {
        normalizedFit.set(snake, scalar);
      }
    }
  }

  for (const k of customKeys) {
    const val = normalizedFit.get(k);
    if (val !== undefined && val !== null) {
      props[`${prefix}_fit_${k}`] = val;
    }
  }
  return props;
}

function buildNewCompanyStandardFields(acct) {
  const std = { name: acct.parent_company };
  if (acct.domain) {
    std.domain = acct.domain;
    std.website = `https://${acct.domain}`;
  }
  if (acct.hq_city) std.city = acct.hq_city;
  if (acct.hq_state) std.state = acct.hq_state;
  return std;
}

function buildBlankStandardFillFields(acct, existingProps) {
  const fill = {};
  if (!existingProps?.domain && acct.domain) fill.domain = acct.domain;
  if (!existingProps?.city && acct.hq_city) fill.city = acct.hq_city;
  if (!existingProps?.state && acct.hq_state) fill.state = acct.hq_state;
  return fill;
}

function parseRetryAfterMs(headerVal, fallbackMs) {
  if (!headerVal) return fallbackMs;
  const secs = Number(headerVal);
  if (Number.isFinite(secs) && secs >= 0) {
    return Math.min(30_000, Math.max(100, Math.round(secs * 1000)));
  }
  return fallbackMs;
}

async function hsRequest(token, method, endpoint, body, { allowConflict = false, maxAttempts = 5 } = {}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(`${HUBSPOT_BASE}${endpoint}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(25_000),
      });

      if (allowConflict && res.status === 409) {
        return { conflict: true };
      }

      if (res.status === 429 || res.status >= 500) {
        if (attempt < maxAttempts) {
          const expMs = 800 * 2 ** (attempt - 1);
          const jitter = Math.floor(Math.random() * 250);
          await sleep(parseRetryAfterMs(res.headers.get('retry-after'), expMs + jitter));
          continue;
        }
      }

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HubSpot ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 260)}`);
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
  throw new Error(`HubSpot ${method} ${endpoint} failed after ${maxAttempts} attempts.`);
}

async function provisionHubSpotSchema(token, { groupName, groupLabel, propDefs }) {
  const groupRes = await hsRequest(
    token,
    'POST',
    '/crm/v3/properties/companies/groups',
    {
      name: groupName,
      label: groupLabel,
      displayOrder: -1,
    },
    { allowConflict: true },
  );

  let createdProps = 0;
  let existingProps = 0;
  for (const prop of propDefs) {
    const res = await hsRequest(token, 'POST', '/crm/v3/properties/companies', prop, {
      allowConflict: true,
    });
    if (res.conflict) existingProps += 1;
    else createdProps += 1;
  }

  return {
    group: groupName,
    group_label: groupLabel,
    group_status: groupRes.conflict ? 'already_exists' : 'created',
    properties_created: createdProps,
    properties_already_existing: existingProps,
  };
}

async function searchCompaniesByPropertyIn(token, propertyName, values, returnProps) {
  const matched = [];
  let searchCalls = 0;

  for (const batch of chunk(values, SEARCH_CHUNK_SIZE)) {
    let after = undefined;
    while (true) {
      const payload = {
        filterGroups: [
          {
            filters: [
              {
                propertyName,
                operator: 'IN',
                values: batch,
              },
            ],
          },
        ],
        properties: returnProps,
        limit: 100,
      };
      if (after) payload.after = after;

      searchCalls += 1;
      const data = await hsRequest(token, 'POST', '/crm/v3/objects/companies/search', payload);
      const results = Array.isArray(data.results) ? data.results : [];
      matched.push(...results);
      after = data?.paging?.next?.after;
      if (!after) break;
    }
  }

  return { matched, searchCalls };
}

/**
 * Targeted HubSpot lookup in chunks of 50 (zero full-CRM scan).
 * 1) Search by `<prefix>_external_id IN (...)`
 * 2) For remaining unmatched accounts, search by `domain IN (...)`
 */
async function lookupExistingCompaniesTargeted(token, accounts, prefix) {
  const extIdProp = `${prefix}_external_id`;
  const returnProps = ['name', 'domain', 'website', 'city', 'state', extIdProp];
  const byExternalId = new Map();
  const byDomain = new Map();
  let totalSearchCalls = 0;

  const externalIds = Array.from(
    new Set(accounts.map((a) => a.external_account_id).filter(Boolean)),
  );
  if (externalIds.length > 0) {
    try {
      const res = await searchCompaniesByPropertyIn(token, extIdProp, externalIds, returnProps);
      totalSearchCalls += res.searchCalls;
      for (const c of res.matched) {
        const extVal = c.properties?.[extIdProp];
        const dom = normalizeDomain(c.properties?.domain || c.properties?.website);
        if (extVal) byExternalId.set(extVal, c);
        if (dom && !byDomain.has(dom)) byDomain.set(dom, c);
      }
    } catch (err) {
      // Property might not exist yet if --dry-run runs before --provision-fields
      if (!String(err.message).includes('400')) throw err;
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
  if (unmatchedDomains.length > 0) {
    const res = await searchCompaniesByPropertyIn(token, 'domain', unmatchedDomains, returnProps);
    totalSearchCalls += res.searchCalls;
    for (const c of res.matched) {
      const dom = normalizeDomain(c.properties?.domain || c.properties?.website);
      const extVal = c.properties?.[extIdProp];
      if (extVal && !byExternalId.has(extVal)) byExternalId.set(extVal, c);
      if (dom && !byDomain.has(dom)) byDomain.set(dom, c);
    }
  }

  return {
    byExternalId,
    byDomain,
    searchCalls: totalSearchCalls,
    matchedCount: new Set([
      ...Array.from(byExternalId.values()).map((c) => c.id),
      ...Array.from(byDomain.values()).map((c) => c.id),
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
  const provisionFields = Boolean(args['provision-fields']);
  const deltasOnly = Boolean(args['deltas-only']);

  if (!args.input) {
    console.error(
      'Usage: node pipelines/deliver_hubspot_upsert.mjs --input <accounts.json> [--deltas <weekly_deltas.json> --deltas-only] [--prefix sa] [--group-label "Sales Autonomy Account Data"] [--provision-fields] [--report <match_report.json>] [--diff-out <crm_dry_run_diff.json>] [--limit 100] [--dry-run]',
    );
    process.exit(1);
  }

  const prefix = sanitizePrefix(args.prefix || 'sa');
  const groupName = prefix === 'sa' ? 'sales_autonomy_data' : `${prefix}_account_data`;
  const groupLabel = String(
    args['group-label'] ||
      (prefix === 'sa' ? 'Sales Autonomy Account Data' : `${toTitleLabel(prefix)} Account Data`),
  ).trim();

  const accounts = loadTargetAccounts(args);
  const requestedColumns = String(args['requested-columns'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const maxCustomFields = args['max-custom-fields'] ? Number(args['max-custom-fields']) : 30;
  const customKeys = collectCustomFitKeys(accounts, { requestedColumns, maxFields: maxCustomFields });
  const propDefs = buildPropertyDefinitions({ prefix, groupName, groupLabel, customKeys });
  const customFieldsWritten = propDefs.map((p) => p.name);
  const token = process.env.HUBSPOT_ACCESS_TOKEN || '';

  const defaultDiffPath = args['diff-out']
    ? path.resolve(args['diff-out'])
    : args.report
      ? path.join(path.dirname(path.resolve(args.report)), 'crm_dry_run_diff.json')
      : path.join(path.dirname(path.resolve(args.input)), 'crm_dry_run_diff.json');

  // Dry-run mode: perform a real read-only CRM diff preview when HUBSPOT_ACCESS_TOKEN is present
  if (dryRun) {
    let liveChecked = false;
    let searchCalls = 0;
    const toCreate = [];
    const toUpdate = [];
    const toFlagDisqualified = [];

    if (token && accounts.length > 0) {
      const existingIndex = await lookupExistingCompaniesTargeted(token, accounts, prefix);
      liveChecked = true;
      searchCalls = existingIndex.searchCalls;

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
            hubspot_company_id: matched?.id || null,
          });
        }
        if (matched) {
          toUpdate.push({
            external_account_id: acct.external_account_id,
            parent_company: acct.parent_company,
            domain: acct.domain,
            hubspot_company_id: matched.id,
            blank_standard_fields_filled: Object.keys(
              buildBlankStandardFillFields(acct, matched.properties || {}),
            ),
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
      crm: 'hubspot',
      live_crm_checked: liveChecked,
      deltas_only: deltasOnly,
      prefix,
      property_group: { name: groupName, label: groupLabel },
      provision_fields_enabled: provisionFields,
      targeted_search_calls: searchCalls,
      accounts_evaluated: accounts.length,
      net_new_to_create: toCreate.length,
      existing_matched_to_update: toUpdate.length,
      disqualified_to_flag: toFlagDisqualified.length,
      custom_fields_written: customFieldsWritten,
      rep_fields_touched: 0,
      safety_guarantees: [
        'Uses targeted chunked Search API (50/query) instead of scanning the full CRM.',
        `Writes ONLY dedicated ${prefix}_* properties and blank domain/city/state fields.`,
        'Never overwrites rep notes, owners, lifecycle stage, or filled standard fields.',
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

  if (!token) {
    throw new Error('Missing HUBSPOT_ACCESS_TOKEN environment variable.');
  }

  let schemaResult = null;
  if (provisionFields) {
    schemaResult = await provisionHubSpotSchema(token, { groupName, groupLabel, propDefs });
  }

  if (accounts.length === 0) {
    console.log(
      JSON.stringify(
        {
          status: 'ok',
          deltas_only: deltasOnly,
          schema_provisioned: schemaResult,
          targeted_search_calls: 0,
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

  const existingIndex = await lookupExistingCompaniesTargeted(token, accounts, prefix);

  const createQueue = [];
  const updateQueue = [];
  const matchReport = [];

  for (const acct of accounts) {
    const dom = normalizeDomain(acct.domain);
    const matched =
      existingIndex.byExternalId.get(acct.external_account_id) ||
      (dom ? existingIndex.byDomain.get(dom) : null) ||
      null;

    const prefixedProps = buildPrefixedProperties(acct, prefix, customKeys);

    if (!matched) {
      createQueue.push({
        acct,
        input: {
          properties: {
            ...buildNewCompanyStandardFields(acct),
            ...prefixedProps,
          },
        },
      });
    } else {
      const blankFill = buildBlankStandardFillFields(acct, matched.properties || {});
      updateQueue.push({
        acct,
        hubspotId: matched.id,
        input: {
          id: matched.id,
          properties: {
            ...blankFill,
            ...prefixedProps,
          },
        },
      });
    }
  }

  let created = 0;
  let updatedExisting = 0;
  let batchErrors = 0;

  for (const batch of chunk(createQueue, BATCH_WRITE_SIZE)) {
    const res = await hsRequest(token, 'POST', '/crm/v3/objects/companies/batch/create', {
      inputs: batch.map((item) => item.input),
    });
    const results = Array.isArray(res.results) ? res.results : [];
    created += results.length;
    if (Array.isArray(res.errors) && res.errors.length > 0) {
      batchErrors += res.errors.length;
    }
    const idByExt = new Map(
      results.map((r) => [r.properties?.[`${prefix}_external_id`], r.id]),
    );
    for (const item of batch) {
      matchReport.push({
        external_account_id: item.acct.external_account_id,
        parent_company: item.acct.parent_company,
        domain: item.acct.domain,
        already_in_crm: false,
        hubspot_company_id: idByExt.get(item.acct.external_account_id) || null,
        action: 'created',
      });
    }
  }

  for (const batch of chunk(updateQueue, BATCH_WRITE_SIZE)) {
    const res = await hsRequest(token, 'POST', '/crm/v3/objects/companies/batch/update', {
      inputs: batch.map((item) => item.input),
    });
    const results = Array.isArray(res.results) ? res.results : [];
    updatedExisting += results.length;
    if (Array.isArray(res.errors) && res.errors.length > 0) {
      batchErrors += res.errors.length;
    }
    for (const item of batch) {
      matchReport.push({
        external_account_id: item.acct.external_account_id,
        parent_company: item.acct.parent_company,
        domain: item.acct.domain,
        already_in_crm: true,
        hubspot_company_id: item.hubspotId,
        action: `updated_${prefix}_fields_only`,
      });
    }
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
        deltas_only: deltasOnly,
        prefix,
        schema_provisioned: schemaResult,
        targeted_search_calls: existingIndex.searchCalls,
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
    console.error('HubSpot sync failed:', err.message);
    process.exit(1);
  });
}
