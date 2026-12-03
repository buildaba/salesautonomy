#!/usr/bin/env node
/**
 * Sales Autonomy — Vertical Factory (Entity-Only Account Builder & SHA-256 Delta Engine)
 *
 * Turns any raw vertical seed file (CSV or JSON) into:
 *   1. Deduplicated, parent-rolled-up corporate accounts (accounts.json + accounts.csv)
 *   2. Deterministic SHA-256 Monday change deltas against a prior snapshot (weekly_deltas.json)
 *   3. A plain-English Monday change digest (monday_summary.md)
 *
 * Strictly pure corporate / entity intelligence:
 *   - Automatically strips any personal PII columns (emails, direct phones, individual names).
 *   - Separates observed raw_fact from fit_rule_passed, source_url, and confidence_status.
 *   - Outputs enrichment-ready domains, public team_page_url, and target_buyer_titles.
 *
 * Usage:
 *   node pipelines/vertical_factory.mjs \
 *     --input ./seed.csv \
 *     --out-dir ./out/run_01 \
 *     --vertical HEALTHCARE_GROUPS \
 *     --fit-rules "Independent multi-location clinics with 2+ sites" \
 *     --titles "Practice Administrator,Director of Operations,Managing Partner" \
 *     [--previous ./out/run_00/accounts.json] \
 *     [--check-web] \
 *     [--openrouter]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadProjectEnv } from './lib/http_client.mjs';
import { cleanRootDomain, resolveCompanyDomain, verifyLiveDomain } from './lib/domain_resolver.mjs';
import { readCompanyPages, verifyAccountWithOpenRouter } from './lib/web_researcher.mjs';

const BLOCKED_PII_KEYS = new Set([
  'email',
  'work_email',
  'personal_email',
  'contact_email',
  'phone',
  'direct_phone',
  'mobile',
  'mobile_phone',
  'cell',
  'cell_phone',
  'first_name',
  'last_name',
  'full_name',
  'contact_name',
  'person_name',
  'decision_maker_name',
  'linkedin_person_url',
  'ssn',
  'dob',
]);

const GENERIC_DIRECTORY_DOMAINS = new Set([
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'yelp.com',
  'google.com',
  'maps.google.com',
  'yellowpages.com',
  'bbb.org',
  'mapquest.com',
  'healthgrades.com',
  'zocdoc.com',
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

function loadEnvFromStorefront() {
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

/** RFC-4180 CSV parser (handles quoted fields, escaped quotes, and embedded commas/newlines). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) =>
    h
      .replace(/^\uFEFF/, '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, ''),
  );

  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

function readInputFile(inputPath) {
  const raw = fs.readFileSync(inputPath, 'utf8');
  if (inputPath.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed.accounts)) return parsed.accounts;
    if (Array.isArray(parsed.rows)) return parsed.rows;
    throw new Error('JSON input must be an array or contain an "accounts" / "rows" array.');
  }
  return parseCsv(raw);
}

function normalizeDomain(raw) {
  return cleanRootDomain(raw);
}

function canonicalCompanyKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(llc|l\.l\.c\.|inc|inc\.|corp|corporation|co|co\.|ltd|pllc|pc|p\.c\.|pa|p\.a\.|lp|llp|group|holdings|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanStateCode(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(s)) return s;
  return null;
}

function defaultTitlesForVertical(vertical) {
  const v = String(vertical || '').toUpperCase();
  if (v.includes('HEALTH') || v.includes('CLINIC') || v.includes('DENTAL')) {
    return ['Practice Administrator', 'Director of Operations', 'Managing Partner'];
  }
  if (v.includes('K12') || v.includes('SCHOOL') || v.includes('EDU')) {
    return ['Director of Human Resources', 'Assistant Superintendent', 'Chief Talent Officer'];
  }
  if (v.includes('FLEET') || v.includes('TRUCK') || v.includes('LOGISTICS')) {
    return ['Director of Fleet Operations', 'Safety Director', 'VP of Operations'];
  }
  return ['Director of Operations', 'Chief Estimator', 'Owner / Managing Principal'];
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function computePayloadHash(acct) {
  return sha256(
    stableJson({
      parent_company: acct.parent_company,
      domain: acct.domain,
      hq_city: acct.hq_city,
      hq_state: acct.hq_state,
      operating_states: acct.operating_states,
      location_count: acct.location_count,
      team_page_url: acct.team_page_url,
      custom_fit_fields: acct.custom_fit_fields,
      raw_fact: acct.raw_fact,
      fit_rule_passed: acct.fit_rule_passed,
      record_status: acct.record_status,
    }),
  );
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => next());
  await Promise.all(workers);
  return results;
}

function mergeAccountsByResolvedDomain(accounts, vertical) {
  const byDomain = new Map();
  const output = [];

  for (const acct of accounts) {
    const dom = cleanRootDomain(acct.domain);
    if (!dom) {
      output.push(acct);
      continue;
    }
    const existing = byDomain.get(dom);
    if (!existing) {
      byDomain.set(dom, acct);
      output.push(acct);
    } else {
      // Roll up multiple legal LLCs that resolved to the exact same corporate parent domain
      existing.location_count += acct.location_count;
      for (const st of acct.operating_states || []) {
        if (!existing.operating_states.includes(st)) existing.operating_states.push(st);
      }
      existing.operating_states.sort();
      if (!existing.team_page_url && acct.team_page_url) existing.team_page_url = acct.team_page_url;
      if (!existing.source_url && acct.source_url) existing.source_url = acct.source_url;
      if (acct.priority_score > existing.priority_score) existing.priority_score = acct.priority_score;
      existing.custom_fit_fields = { ...acct.custom_fit_fields, ...existing.custom_fit_fields };
      existing.external_account_id = `sa_${sha256(`${vertical}|${dom}`).slice(0, 12)}`;
    }
  }
  return output;
}

function escapeCsvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function accountsToCsv(accounts) {
  const customKeys = Array.from(
    new Set(accounts.flatMap((a) => Object.keys(a.custom_fit_fields || {}))),
  ).sort();

  const headers = [
    'external_account_id',
    'vertical',
    'parent_company',
    'domain',
    'hq_city',
    'hq_state',
    'operating_states',
    'location_count',
    'team_page_url',
    'target_buyer_titles',
    'raw_fact',
    'fit_rule_passed',
    'source_url',
    'confidence_status',
    'record_status',
    'priority_score',
    'last_checked_at',
    ...customKeys.map((k) => `fit_${k}`),
  ];

  const lines = [headers.join(',')];
  for (const a of accounts) {
    const row = [
      a.external_account_id,
      a.vertical,
      a.parent_company,
      a.domain || '',
      a.hq_city || '',
      a.hq_state || '',
      (a.operating_states || []).join('; '),
      a.location_count,
      a.team_page_url || '',
      (a.target_buyer_titles || []).join('; '),
      a.raw_fact,
      a.fit_rule_passed,
      a.source_url || '',
      a.confidence_status,
      a.record_status,
      a.priority_score,
      a.last_checked_at,
      ...customKeys.map((k) => a.custom_fit_fields?.[k] ?? ''),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\n')}\n`;
}

function computeWeeklyDeltas(currentAccounts, previousAccounts, todayIso) {
  const prevById = new Map(previousAccounts.map((a) => [a.external_account_id, a]));
  const currById = new Map(currentAccounts.map((a) => [a.external_account_id, a]));
  const deltas = [];

  for (const curr of currentAccounts) {
    const prev = prevById.get(curr.external_account_id);
    if (!prev) {
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'new_account',
        raw_fact: curr.raw_fact,
        why_it_matters: `New fit account added (${curr.location_count} site${curr.location_count === 1 ? '' : 's'}): ${curr.fit_rule_passed}`,
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
      });
      continue;
    }

    if (prev.payload_sha256 === curr.payload_sha256) continue;

    if (curr.record_status === 'acquired' && prev.record_status !== 'acquired') {
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'ownership_shift',
        raw_fact: curr.raw_fact,
        why_it_matters: 'Ownership changed — review fit or remove from independent target list.',
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
      });
    } else if (curr.record_status === 'closed' && prev.record_status !== 'closed') {
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'closed',
        raw_fact: curr.raw_fact,
        why_it_matters: 'Account marked closed — removed from active sales queue.',
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
      });
    } else if (
      curr.location_count > prev.location_count ||
      curr.operating_states.length > (prev.operating_states || []).length
    ) {
      const addedSites = curr.location_count - prev.location_count;
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'expansion',
        raw_fact:
          addedSites > 0
            ? `Location count grew from ${prev.location_count} to ${curr.location_count} (${curr.operating_states.join(', ')})`
            : `Expanded into new operating states: ${curr.operating_states.join(', ')}`,
        why_it_matters: 'Active multi-site expansion — prioritize for outreach this week.',
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
      });
    } else {
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'updated',
        raw_fact: curr.raw_fact,
        why_it_matters: `Verified account attributes updated: ${curr.fit_rule_passed}`,
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
      });
    }
  }

  // Flag accounts that disappeared since the prior active snapshot
  for (const prev of previousAccounts) {
    if (prev.record_status === 'closed') continue;
    if (!currById.has(prev.external_account_id)) {
      deltas.push({
        external_account_id: prev.external_account_id,
        parent_company: prev.parent_company,
        domain: prev.domain,
        hq_city: prev.hq_city,
        hq_state: prev.hq_state,
        change_type: 'closed',
        raw_fact: 'No longer present in active vertical registry snapshot.',
        why_it_matters: 'Removed from active target queue pending verification.',
        source_url: prev.source_url,
        detected_on: todayIso,
        payload_sha256: sha256(`closed|${prev.external_account_id}|${todayIso}`),
      });
    }
  }

  return deltas;
}

function buildMondaySummary(vertical, accounts, deltas, todayIso) {
  const counts = {
    new_account: 0,
    expansion: 0,
    ownership_shift: 0,
    updated: 0,
    closed: 0,
  };
  for (const d of deltas) {
    counts[d.change_type] = (counts[d.change_type] || 0) + 1;
  }

  const lines = [
    `# Monday Account Change Log — ${vertical}`,
    '',
    `- **Run date:** ${todayIso}`,
    `- **Total deduplicated parent accounts:** ${accounts.length}`,
    `- **Total changes since last snapshot:** ${deltas.length}`,
    `  - New accounts: ${counts.new_account}`,
    `  - Expansions: ${counts.expansion}`,
    `  - Ownership shifts: ${counts.ownership_shift}`,
    `  - Updated attributes: ${counts.updated}`,
    `  - Closed / removed: ${counts.closed}`,
    '',
    '## Changes to Review',
    '',
  ];

  if (deltas.length === 0) {
    lines.push('_No verified changes since the prior snapshot._');
  } else {
    lines.push('| Account | Domain | Change | Observed Fact | Source |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    for (const d of deltas.slice(0, 50)) {
      const src = d.source_url ? `[Source](${d.source_url})` : 'Seed registry';
      lines.push(
        `| ${d.parent_company} | ${d.domain || '—'} | ${d.change_type} | ${d.raw_fact.replace(/\|/g, '/')} | ${src} |`,
      );
    }
  }

  lines.push('');
  return lines.join('\n');
}

async function main() {
  loadProjectEnv();
  loadEnvFromStorefront();
  const args = parseArgs(process.argv.slice(2));

  if (!args.input || !args['out-dir']) {
    console.error(
      'Usage: node pipelines/vertical_factory.mjs --input <seed.csv|json> --out-dir <dir> [--vertical NAME] [--fit-rules TEXT] [--titles "Title 1,Title 2"] [--columns "col1,col2"] [--previous prev/accounts.json] [--resolve-domains] [--check-web] [--research] [--limit N] [--concurrency 3]',
    );
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  const outDir = path.resolve(args['out-dir']);
  const vertical = String(args.vertical || 'CUSTOM_VERTICAL').toUpperCase();
  const fitRules = String(args['fit-rules'] || 'Matches active vertical buyer profile');
  const requestedColumns = args.columns
    ? String(args.columns)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const limit = args.limit ? Math.max(1, Number.parseInt(String(args.limit), 10) || 0) : 0;
  const concurrency = Math.max(1, Math.min(8, Number.parseInt(String(args.concurrency || '3'), 10) || 3));
  const shouldResolveDomains = Boolean(args['resolve-domains']);
  const shouldResearch = Boolean(args.research || args.openrouter);
  const shouldCheckWeb = Boolean(args['check-web'] || shouldResearch);
  const targetTitles = args.titles
    ? String(args.titles)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : defaultTitlesForVertical(vertical);

  const rawRows = readInputFile(inputPath);
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);

  // 1. Parent-company rollup & deduplication (zero personal PII kept)
  const grouped = new Map();

  for (const row of rawRows) {
    const rawName =
      row.parent_company ||
      row.company_name ||
      row.organization ||
      row.account_name ||
      row.name ||
      '';
    const parentCompany = String(rawName).trim();
    if (!parentCompany) continue;

    const domain = normalizeDomain(row.domain || row.website || row.url || '');
    const city = String(row.hq_city || row.city || '').trim() || null;
    const state = cleanStateCode(row.hq_state || row.state);
    const rowLocations = Math.max(1, Number.parseInt(String(row.location_count || row.locations || '1'), 10) || 1);
    const sourceUrl = String(row.source_url || row.proof_url || '').trim() || (domain ? `https://${domain}` : null);
    const teamPageUrl = String(row.team_page_url || '').trim() || (domain ? `https://${domain}/about` : null);
    const rawFact =
      String(row.raw_fact || row.observed_fact || row.signal || '').trim() ||
      `${parentCompany} verified in ${vertical} seed registry${state ? ` (${state})` : ''}.`;
    const fitRulePassed = String(row.fit_rule_passed || row.fit_note || '').trim() || fitRules;
    const recordStatus = ['active', 'acquired', 'closed', 'out_of_fit'].includes(
      String(row.record_status || '').toLowerCase(),
    )
      ? String(row.record_status).toLowerCase()
      : 'active';
    const priorityScore = Math.min(
      100,
      Math.max(0, Number.parseInt(String(row.priority_score || '80'), 10) || 80),
    );

    const reservedKeys = new Set([
      'parent_company',
      'company_name',
      'organization',
      'account_name',
      'name',
      'domain',
      'website',
      'url',
      'hq_city',
      'city',
      'hq_state',
      'state',
      'location_count',
      'locations',
      'source_url',
      'proof_url',
      'team_page_url',
      'raw_fact',
      'observed_fact',
      'signal',
      'fit_rule_passed',
      'fit_note',
      'record_status',
      'priority_score',
      'external_account_id',
      'vertical',
      'confidence_status',
    ]);

    const customFields = {};
    for (const [k, v] of Object.entries(row)) {
      const normKey = k.toLowerCase();
      if (reservedKeys.has(normKey) || BLOCKED_PII_KEYS.has(normKey)) continue;
      if (normKey.includes('email') || normKey.includes('phone') || normKey.includes('mobile')) continue;
      if (v !== '' && v !== null && v !== undefined) {
        customFields[normKey] = v;
      }
    }

    const dedupeKey = domain || canonicalCompanyKey(parentCompany);
    const existing = grouped.get(dedupeKey);

    const operatingStates = Array.from(
      new Set(
        [
          state,
          ...String(row.operating_states || row.linked_states || '')
            .split(/[;,|]+/)
            .map((s) => cleanStateCode(s)),
        ].filter(Boolean),
      ),
    ).sort();

    if (!existing) {
      grouped.set(dedupeKey, {
        external_account_id:
          row.external_account_id || `sa_${sha256(`${vertical}|${dedupeKey}`).slice(0, 12)}`,
        vertical,
        parent_company: parentCompany,
        domain,
        hq_city: city,
        hq_state: state,
        operating_states: operatingStates,
        location_count: rowLocations,
        team_page_url: teamPageUrl,
        target_buyer_titles: targetTitles,
        custom_fit_fields: customFields,
        raw_fact: rawFact,
        fit_rule_passed: fitRulePassed,
        source_url: sourceUrl,
        confidence_status: sourceUrl ? 'verified' : 'partial',
        record_status: recordStatus,
        priority_score: priorityScore,
        last_checked_at: nowIso,
      });
    } else {
      existing.location_count += rowLocations;
      if (state && !existing.operating_states.includes(state)) {
        existing.operating_states.push(state);
        existing.operating_states.sort();
      }
      if (!existing.domain && domain) existing.domain = domain;
      if (!existing.hq_city && city) existing.hq_city = city;
      if (!existing.hq_state && state) existing.hq_state = state;
      if (!existing.source_url && sourceUrl) existing.source_url = sourceUrl;
      if (priorityScore > existing.priority_score) existing.priority_score = priorityScore;
      existing.custom_fit_fields = { ...existing.custom_fit_fields, ...customFields };
    }
  }

  let accounts = Array.from(grouped.values());
  accounts.sort((a, b) => b.priority_score - a.priority_score || b.location_count - a.location_count || a.parent_company.localeCompare(b.parent_company));
  if (limit > 0) {
    accounts = accounts.slice(0, limit);
  }

  // 2. Optional live domain resolution (DataForSEO Maps + OpenRouter Sonar),
  //    Playwright web reading, and OpenRouter structured column extraction
  const webCache = new Map();
  if (shouldResolveDomains || shouldCheckWeb || shouldResearch) {
    await runWithConcurrency(accounts, concurrency, async (acct) => {
      let resolved = null;
      if (shouldResolveDomains) {
        resolved = await resolveCompanyDomain({
          companyName: acct.parent_company,
          city: acct.hq_city || '',
          state: acct.hq_state || '',
          existingDomain: acct.domain,
          specialty: String(acct.custom_fit_fields.specialty || acct.vertical || ''),
          locationCount: acct.location_count,
        });
        if (resolved.domain && resolved.live) {
          acct.domain = resolved.domain;
          acct.team_page_url = resolved.teamPageUrl || acct.team_page_url || `https://${resolved.domain}`;
          if (!acct.source_url) acct.source_url = resolved.finalUrl || `https://${resolved.domain}`;
          acct.custom_fit_fields.domain_resolution = resolved.resolutionSource;
          acct.custom_fit_fields.website_live = true;
          if (resolved.mapsMeta?.resolved_brand_name) {
            acct.custom_fit_fields.resolved_brand_name = resolved.mapsMeta.resolved_brand_name;
          }
          if (resolved.mapsMeta?.maps_category) {
            acct.custom_fit_fields.maps_category = resolved.mapsMeta.maps_category;
          }
          if (resolved.mapsMeta?.maps_rating) {
            acct.custom_fit_fields.maps_rating = resolved.mapsMeta.maps_rating;
          }
          if (resolved.mapsMeta?.maps_reviews) {
            acct.custom_fit_fields.maps_reviews = resolved.mapsMeta.maps_reviews;
          }
          if (resolved.locationsUrl) acct.custom_fit_fields.locations_url = resolved.locationsUrl;
          if (resolved.careersUrl) acct.custom_fit_fields.careers_url = resolved.careersUrl;
        } else {
          acct.custom_fit_fields.domain_resolution = resolved.resolutionSource;
          acct.custom_fit_fields.website_live = false;
        }
        webCache.set(acct.external_account_id, resolved);
      } else if (shouldCheckWeb && acct.domain) {
        const verified = await verifyLiveDomain(acct.domain);
        acct.custom_fit_fields.website_live = verified.live;
        if (verified.live) {
          acct.domain = verified.domain;
          if (!acct.source_url) acct.source_url = verified.finalUrl;
        }
        webCache.set(acct.external_account_id, verified);
      }
    });

    // Second-pass parent rollup: merge any separate legal entities that resolved to the same corporate domain
    accounts = mergeAccountsByResolvedDomain(accounts, vertical);

    if (shouldResearch) {
      await runWithConcurrency(accounts, concurrency, async (acct) => {
        if (!acct.domain) return;
        const cached = webCache.get(acct.external_account_id) || {};
        const finalUrl = cached.finalUrl || `https://${acct.domain}`;
        const pageData = await readCompanyPages({
          finalUrl,
          initialHtml: cached.html || '',
          needsPlaywright: Boolean(cached.needsPlaywright),
          locationsUrl: cached.locationsUrl || acct.custom_fit_fields.locations_url || null,
        });

        if (pageData.usedPlaywright) {
          acct.custom_fit_fields.rendered_via_playwright = true;
        }
        if (pageData.discoveredLinks?.team_page_url) {
          acct.team_page_url = pageData.discoveredLinks.team_page_url;
        }
        if (pageData.discoveredLinks?.careers_url) {
          acct.custom_fit_fields.careers_url = pageData.discoveredLinks.careers_url;
        }
        if (pageData.discoveredLinks?.locations_url) {
          acct.custom_fit_fields.locations_url = pageData.discoveredLinks.locations_url;
        }

        if (pageData.text && pageData.text.length >= 120) {
          try {
            const llm = await verifyAccountWithOpenRouter({
              companyName: acct.parent_company,
              domain: acct.domain,
              city: acct.hq_city || '',
              state: acct.hq_state || '',
              locationCount: acct.location_count,
              vertical,
              fitRules,
              requestedColumns,
              pageText: pageData.text,
              sourceUrl: finalUrl,
            });
            if (llm) {
              if (llm.domain_matches_company === false) {
                // Self-healing guard: clear wrong/parked website and preserve truthful official registry fact
                acct.custom_fit_fields.rejected_domain = acct.domain;
                acct.custom_fit_fields.domain_resolution = 'rejected_website_mismatch';
                acct.custom_fit_fields.website_live = false;
                acct.domain = null;
                acct.team_page_url = null;
              } else {
                if (llm.raw_fact) {
                  acct.custom_fit_fields.registry_fact = acct.raw_fact;
                  acct.raw_fact = llm.raw_fact;
                }
                if (llm.fit_rule_passed) {
                  acct.fit_rule_passed = llm.fit_rule_passed;
                }
                // Keep verified when official registry + live website both confirm the account
                if (llm.confidence_status === 'verified') {
                  acct.confidence_status = 'verified';
                } else if (!acct.source_url) {
                  acct.confidence_status = llm.confidence_status;
                } else if (llm.confidence_status === 'partial' && acct.confidence_status !== 'verified') {
                  acct.confidence_status = 'partial';
                }
                for (const [k, v] of Object.entries(llm.custom_fit_fields || {})) {
                  if (!BLOCKED_PII_KEYS.has(k.toLowerCase())) {
                    acct.custom_fit_fields[k] = v;
                  }
                }
              }
            }
          } catch (err) {
            acct.custom_fit_fields.research_note = `skipped:${err.message.slice(0, 60)}`;
          }
        }
      });
    }
  }

  for (const acct of accounts) {
    acct.payload_sha256 = computePayloadHash(acct);
  }

  accounts.sort((a, b) => b.priority_score - a.priority_score || b.location_count - a.location_count || a.parent_company.localeCompare(b.parent_company));

  // 3. Weekly SHA-256 delta diff
  let previousAccounts = [];
  if (args.previous && fs.existsSync(path.resolve(args.previous))) {
    const prevRaw = JSON.parse(fs.readFileSync(path.resolve(args.previous), 'utf8'));
    previousAccounts = Array.isArray(prevRaw) ? prevRaw : prevRaw.accounts || [];
  }

  const deltas = computeWeeklyDeltas(accounts, previousAccounts, todayIso);

  // 4. Write clean artifacts
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'accounts.json'), `${JSON.stringify(accounts, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'accounts.csv'), accountsToCsv(accounts));
  fs.writeFileSync(path.join(outDir, 'weekly_deltas.json'), `${JSON.stringify(deltas, null, 2)}\n`);
  fs.writeFileSync(
    path.join(outDir, 'monday_summary.md'),
    buildMondaySummary(vertical, accounts, deltas, todayIso),
  );

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        vertical,
        input_rows: rawRows.length,
        deduplicated_parent_accounts: accounts.length,
        weekly_deltas_detected: deltas.length,
        outputs: {
          accounts_json: path.join(outDir, 'accounts.json'),
          accounts_csv: path.join(outDir, 'accounts.csv'),
          weekly_deltas_json: path.join(outDir, 'weekly_deltas.json'),
          monday_summary_md: path.join(outDir, 'monday_summary.md'),
        },
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Vertical Factory failed:', err.message);
  process.exit(1);
});
