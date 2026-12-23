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
 *     [--exclude-domains ./clients/exclude_domains.txt] \
 *     [--check-web] \
 *     [--openrouter]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadProjectEnv } from './lib/http_client.mjs';
import { cleanRootDomain, isCleanTeamPageUrl, resolveCompanyDomain, verifyLiveDomain } from './lib/domain_resolver.mjs';
import {
  closePlaywrightPool,
  readCompanyPages,
  toSnakeKey,
  verifyAccountWithOpenRouter,
} from './lib/web_researcher.mjs';
import { computeColumnsHash, getCachedResearch } from './lib/research_cache.mjs';
import {
  DEFAULT_SUPPRESSION_FILE,
  isDomainSuppressed,
  loadAuthoritativeSuppressions,
} from './lib/suppressions.mjs';
import { sendOpsAlert } from './lib/ops_alert.mjs';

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

const PIPELINE_META_KEYS = new Set([
  'domain_resolution',
  'website_live',
  'rendered_via_playwright',
  'resolved_brand_name',
  'maps_category',
  'maps_rating',
  'maps_reviews',
  'locations_url',
  'careers_url',
  'services_url',
  'portal_url',
  'rejected_domain',
  'registry_fact',
  'research_note',
  'research_cache_hit',
  'research_cache_source',
  'detection_method',
  'merged_account_ids',
  'missing_in_latest_run',
  'registry_miss_but_site_live',
  'registry_status',
]);

const IDENTIFIER_ALIAS_MAP = {
  ein: 'ein',
  sponsor_ein: 'ein',
  spons_dfe_ein: 'ein',
  npi: 'npi',
  npi_number: 'npi',
  primary_npi: 'npi',
  usdot: 'usdot',
  usdot_number: 'usdot',
  dot_number: 'usdot',
  cage_code: 'cage_code',
  cage: 'cage_code',
  uei: 'uei',
  sam_uei: 'uei',
  uei_number: 'uei',
  recipient_uei: 'uei',
  nces_id: 'nces_id',
  leaid: 'nces_id',
  rollup_hash: 'rollup_hash',
  license_number: 'license_number',
  state_license_number: 'license_number',
  contractor_license: 'license_number',
};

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
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const key = token.slice(2, eqIdx);
      const val = token.slice(eqIdx + 1);
      if (key) args[key] = val;
      continue;
    }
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

async function loadExcludedDomains(filePath, { includeLiveSupabase = true } = {}) {
  const { domains, liveMeta } = await loadAuthoritativeSuppressions({
    suppressionFile: DEFAULT_SUPPRESSION_FILE,
    extraExcludeFile: filePath || null,
    includeLiveSupabase,
  });
  return { excluded: domains, liveMeta };
}

export function deriveStableExternalAccountId({ vertical, row = {}, identifiers = {}, dedupeKey = '' }) {
  if (row.external_account_id && String(row.external_account_id).trim()) {
    return String(row.external_account_id).trim();
  }
  if (identifiers.usdot) return `sa_usdot_${String(identifiers.usdot).replace(/[^a-zA-Z0-9]/g, '')}`;
  if (identifiers.ein) return `sa_ein_${String(identifiers.ein).replace(/[^a-zA-Z0-9]/g, '')}`;
  if (identifiers.uei) return `sa_uei_${String(identifiers.uei).replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`;
  if (identifiers.rollup_hash) return `sa_nppes_${String(identifiers.rollup_hash).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`;
  if (identifiers.nces_id) return `sa_nces_${String(identifiers.nces_id).replace(/[^a-zA-Z0-9]/g, '')}`;
  if (identifiers.npi) return `sa_npi_${String(identifiers.npi).replace(/[^a-zA-Z0-9]/g, '')}`;
  return `sa_${sha256(`${vertical}|${dedupeKey}`).slice(0, 12)}`;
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

function extractStructuredFitValues(customFitFields) {
  const normalized = {};
  if (!customFitFields || typeof customFitFields !== 'object') return normalized;
  for (const [k, v] of Object.entries(customFitFields)) {
    const snake = toSnakeKey(k);
    if (!snake) continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v) {
      normalized[snake] = v.value ?? null;
    } else {
      normalized[snake] = v ?? null;
    }
  }
  return normalized;
}

/**
 * Deterministic factual payload hash (P1 fix):
 * Excludes freeform LLM prose (`raw_fact`, `fit_rule_passed`, `evidence_quote`) so
 * rewording across weekly Mondays never causes spurious `updated` churn, while
 * hashing factual structured fields (`priority_score`, `signal_events`, `source_url`,
 * `location_count`, `operating_states`, `confidence_status`, `record_status`,
 * `identifiers`, and factual values of `custom_fit_fields`).
 */
export function computePayloadHash(acct) {
  return sha256(
    stableJson({
      parent_company: acct.parent_company,
      domain: acct.domain || null,
      hq_city: acct.hq_city || null,
      hq_state: acct.hq_state || null,
      operating_states: Array.isArray(acct.operating_states) ? [...acct.operating_states].sort() : [],
      location_count: Number(acct.location_count ?? 1),
      team_page_url: acct.team_page_url || null,
      source_url: acct.source_url || null,
      confidence_status: acct.confidence_status || 'partial',
      record_status: acct.record_status || 'active',
      priority_score: Number(acct.priority_score ?? 0),
      signal_events: Array.isArray(acct.signal_events) ? [...acct.signal_events].sort() : [],
      custom_fit_fields: extractStructuredFitValues(acct.custom_fit_fields),
      identifiers: acct.identifiers || {},
    }),
  );
}

function clamp(min, max, value) {
  return Math.max(min, Math.min(max, value));
}

function parseBooleanFlag(val) {
  if (val === true) return true;
  if (typeof val === 'string') {
    return ['true', 'yes', 'y', '1'].includes(val.trim().toLowerCase());
  }
  return val === 1;
}

function parseNumericField(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/[$,%\s,]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseIsoDateString(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const mo = Number(iso[2]);
    const da = Number(iso[3]);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${iso[1]}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
    return null;
  }
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) {
    const mo = Number(us[1]);
    const da = Number(us[2]);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${us[3]}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
    return null;
  }
  const compact = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) {
    const mo = Number(compact[2]);
    const da = Number(compact[3]);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${compact[1]}-${compact[2]}-${compact[3]}`;
    }
  }
  return null;
}

function isoDateToUtcMs(isoDate) {
  if (!isoDate) return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function sanitizeSignalEvents(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[;,|]+/)
      : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const code = String(item || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!code || code.length > 48 || seen.has(code)) continue;
    seen.add(code);
    out.push(code);
  }
  return out;
}

function hasSpecificTeamPath(teamPageUrl) {
  if (!teamPageUrl || typeof teamPageUrl !== 'string') return false;
  try {
    const u = new URL(teamPageUrl.startsWith('http') ? teamPageUrl : `https://${teamPageUrl}`);
    const pathname = u.pathname.replace(/\/+$/, '');
    return pathname.length > 1;
  } catch {
    return false;
  }
}

/**
 * Interpretable 4-factor corporate signal score (zero personal PII):
 *   - fit_score (0–100): multi-site scale, operating state footprint, core ICP match
 *   - event_strength_score (0–100): ownership change, de novo clinic opening, permit/award/stack events
 *   - recency_score (0–100): <=30d = 100, <=90d = 75, <=180d = 45, older = 20
 *   - reachability_score (0–100): verified domain + team page URL + target buyer titles
 *   - suppression_penalty (0–30): closed/acquired/out-of-fit/low-confidence deductions
 *
 * Composite:
 *   priority_score = clamp(0, 100, round(0.35*fit + 0.30*event + 0.20*recency + 0.15*reachability - suppression))
 */
export function computeAccountSignalScore(acct, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const refUtcMs = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const fitFields = acct.custom_fit_fields || {};
  const meta = acct.pipeline_meta || {};
  const identifiers = acct.identifiers || {};

  // 1. Collect & derive clean corporate signal_events
  const eventSet = new Set(sanitizeSignalEvents(acct.signal_events));

  const ownershipChanged =
    parseBooleanFlag(fitFields.ownership_change_detected) ||
    eventSet.has('ownership_rollup_changed');
  if (ownershipChanged) eventSet.add('ownership_rollup_changed');

  const newSites30d = parseNumericField(fitFields.new_sites_30d);
  const newSites90d = parseNumericField(fitFields.new_sites_90d);
  const deNovoSignal = String(fitFields.de_novo_signal || '').trim().toLowerCase();

  const newestOpeningIso = parseIsoDateString(fitFields.newest_opening_date);
  let newestOpeningAgeDays = null;
  if (newestOpeningIso) {
    const ms = isoDateToUtcMs(newestOpeningIso);
    if (ms !== null) {
      const diff = Math.floor((refUtcMs - ms) / 86400_000);
      newestOpeningAgeDays = diff < 0 && diff >= -7 ? 0 : diff;
    }
  }

  if (
    deNovoSignal === '30d_opening' ||
    newSites30d > 0 ||
    (newestOpeningAgeDays !== null && newestOpeningAgeDays >= 0 && newestOpeningAgeDays <= 30)
  ) {
    eventSet.add('de_novo_clinic_30d');
  } else if (
    deNovoSignal === '90d_opening' ||
    newSites90d > 0 ||
    (newestOpeningAgeDays !== null && newestOpeningAgeDays >= 0 && newestOpeningAgeDays <= 90)
  ) {
    eventSet.add('de_novo_clinic_90d');
  }

  const permitValuation = parseNumericField(fitFields.permit_valuation_usd);
  if (permitValuation >= 1_000_000) eventSet.add('high_value_permit_1m_plus');
  else if (permitValuation >= 250_000) eventSet.add('commercial_permit_filed');

  const totalAwardUsd = parseNumericField(fitFields.total_award_usd);
  const activeAwards = parseNumericField(fitFields.active_awards);
  if (totalAwardUsd >= 1_000_000) eventSet.add('federal_award_1m_plus');
  else if (totalAwardUsd > 0 || activeAwards > 0) eventSet.add('active_federal_award');

  const currentAts = String(fitFields.current_ats || '').trim().toLowerCase();
  if (currentAts && !['not_detected', 'unknown', 'none', 'not_verified'].includes(currentAts)) {
    eventSet.add('ats_stack_detected');
  }

  const currentCarrier = String(fitFields.current_carrier || '').trim().toLowerCase();
  if (currentCarrier && !['not_listed_in_scha', 'not_verified', 'unknown', 'none'].includes(currentCarrier)) {
    eventSet.add('carrier_identified_scha');
  }

  const auditedHeadcount = parseNumericField(fitFields.audited_headcount);
  if (auditedHeadcount >= 100) eventSet.add('audited_employer_100_plus');

  const powerUnits = parseNumericField(fitFields.power_units);
  if (powerUnits >= 50) eventSet.add('large_commercial_fleet');
  else if (powerUnits >= 15) eventSet.add('midmarket_commercial_fleet');

  if (parseBooleanFlag(fitFields.hazmat_authorized)) {
    eventSet.add('hazmat_fleet_authorized');
  }

  const hiringSignal = String(fitFields.hiring_or_expansion_signal || '').trim().toLowerCase();
  if (
    meta.careers_url ||
    fitFields.careers_url ||
    (hiringSignal && !['not_verified', 'none', 'false'].includes(hiringSignal))
  ) {
    eventSet.add('active_hiring_page');
  }

  const locations = Math.max(1, Number(acct.location_count) || 1);
  const operatingStates = Array.isArray(acct.operating_states) ? acct.operating_states : [];
  const stateCount = operatingStates.length > 0 ? operatingStates.length : acct.hq_state ? 1 : 0;

  if (stateCount >= 2) eventSet.add('multi_state_footprint');
  if (locations >= 10) eventSet.add('enterprise_multi_site');
  else if (locations >= 2) eventSet.add('multi_site_operator');

  if (acct.record_status === 'acquired') eventSet.add('ownership_acquired_status');

  const signalEvents = Array.from(eventSet);

  // 2. Factor 1: fit_score (0–100)
  const locationPts =
    locations >= 25 ? 35 : locations >= 10 ? 30 : locations >= 5 ? 24 : locations >= 2 ? 16 : 6;
  let verticalScalePts = 0;
  if (auditedHeadcount >= 250) verticalScalePts = Math.max(verticalScalePts, 30);
  else if (auditedHeadcount >= 100) verticalScalePts = Math.max(verticalScalePts, 22);
  if (powerUnits >= 100) verticalScalePts = Math.max(verticalScalePts, 30);
  else if (powerUnits >= 50) verticalScalePts = Math.max(verticalScalePts, 24);
  else if (powerUnits >= 15) verticalScalePts = Math.max(verticalScalePts, 16);
  if (totalAwardUsd >= 2_500_000) verticalScalePts = Math.max(verticalScalePts, 30);
  else if (totalAwardUsd >= 1_000_000) verticalScalePts = Math.max(verticalScalePts, 24);
  if (permitValuation >= 2_500_000) verticalScalePts = Math.max(verticalScalePts, 28);
  else if (permitValuation >= 1_000_000) verticalScalePts = Math.max(verticalScalePts, 22);

  const scalePts = Math.min(35, Math.max(locationPts, verticalScalePts));
  const footprintPts =
    stateCount >= 5 ? 15 : stateCount >= 3 ? 12 : stateCount === 2 ? 8 : stateCount === 1 ? 4 : 0;
  let icpMatchPts = 0;
  const fitText = String(acct.fit_rule_passed || '').trim();
  if (fitText.length > 0 && fitText.toLowerCase() !== 'pending website verification') icpMatchPts += 4;
  if (acct.source_url && acct.raw_fact) icpMatchPts += 4;
  if (
    Object.keys(identifiers).length > 0 ||
    String(fitFields.ownership_type || '').toLowerCase() === 'independent'
  ) {
    icpMatchPts += 2;
  }
  const fitScore = clamp(0, 100, 40 + scalePts + footprintPts + icpMatchPts);

  // 3. Factor 2: event_strength_score (0–100)
  let eventStrength = 20;
  if (eventSet.has('ownership_rollup_changed')) eventStrength += 45;
  if (eventSet.has('de_novo_clinic_30d')) eventStrength += 35;
  else if (eventSet.has('de_novo_clinic_90d')) eventStrength += 25;
  if (newSites30d >= 2 || newSites90d >= 3) eventStrength += 10;
  if (eventSet.has('high_value_permit_1m_plus')) eventStrength += 35;
  else if (eventSet.has('commercial_permit_filed')) eventStrength += 22;
  if (eventSet.has('federal_award_1m_plus')) eventStrength += 35;
  else if (eventSet.has('active_federal_award')) eventStrength += 22;
  if (eventSet.has('ats_stack_detected')) eventStrength += 25;
  if (eventSet.has('carrier_identified_scha')) eventStrength += 22;
  if (eventSet.has('audited_employer_100_plus')) eventStrength += 15;
  if (eventSet.has('large_commercial_fleet')) eventStrength += 25;
  else if (eventSet.has('midmarket_commercial_fleet')) eventStrength += 15;
  if (eventSet.has('hazmat_fleet_authorized')) eventStrength += 10;
  if (eventSet.has('active_hiring_page')) eventStrength += 10;
  if (eventSet.has('multi_state_footprint')) eventStrength += 8;
  if (eventSet.has('enterprise_multi_site')) eventStrength += 10;
  else if (eventSet.has('multi_site_operator')) eventStrength += 5;
  const eventStrengthScore = clamp(0, 100, eventStrength);

  // 4. Factor 3: recency_score (0–100: <=30d = 100, <=90d = 75, <=180d = 45, older = 20)
  let recencyScore = 20;
  if (eventSet.has('ownership_rollup_changed') || eventSet.has('de_novo_clinic_30d') || newSites30d > 0) {
    recencyScore = 100;
  } else {
    const pastDateCandidates = [
      fitFields.newest_opening_date,
      fitFields.issue_date,
      fitFields.mcs150_date,
      fitFields.event_date,
      fitFields.last_updated,
    ];
    const renewalDateCandidates = [fitFields.contract_end_date, fitFields.plan_year_end];

    let bestRecency = eventSet.has('de_novo_clinic_90d') || newSites90d > 0 ? 75 : 20;

    for (const rawDate of pastDateCandidates) {
      const iso = parseIsoDateString(rawDate);
      const ms = isoDateToUtcMs(iso);
      if (ms === null) continue;
      let ageDays = Math.floor((refUtcMs - ms) / 86400_000);
      if (ageDays < 0 && ageDays >= -7) ageDays = 0;
      if (ageDays < 0) continue;
      const tier = ageDays <= 30 ? 100 : ageDays <= 90 ? 75 : ageDays <= 180 ? 45 : 20;
      if (tier > bestRecency) bestRecency = tier;
    }

    for (const rawDate of renewalDateCandidates) {
      const iso = parseIsoDateString(rawDate);
      const ms = isoDateToUtcMs(iso);
      if (ms === null) continue;
      const deltaDays = Math.abs(Math.floor((ms - refUtcMs) / 86400_000));
      const tier = deltaDays <= 30 ? 100 : deltaDays <= 90 ? 75 : deltaDays <= 180 ? 45 : 20;
      if (tier > bestRecency) bestRecency = tier;
    }

    recencyScore = bestRecency;
  }

  // 5. Factor 4: reachability_score (0–100)
  const websiteLive =
    meta.website_live !== undefined
      ? meta.website_live
      : fitFields.website_live !== undefined
        ? parseBooleanFlag(fitFields.website_live)
        : undefined;

  let domainPts = 0;
  if (acct.domain) {
    if (websiteLive === true) domainPts = 50;
    else if (websiteLive === false) domainPts = 15;
    else domainPts = 40;
  }

  let teamPagePts = 0;
  if (acct.team_page_url) {
    teamPagePts = hasSpecificTeamPath(acct.team_page_url) ? 25 : 15;
  }
  if (meta.careers_url || meta.locations_url || fitFields.careers_url || fitFields.locations_url) {
    teamPagePts = Math.min(25, teamPagePts + 5);
  }

  const titlesCount = Array.isArray(acct.target_buyer_titles) ? acct.target_buyer_titles.length : 0;
  const titlesPts = titlesCount >= 3 ? 25 : titlesCount === 2 ? 18 : titlesCount === 1 ? 10 : 0;
  const reachabilityScore = clamp(0, 100, domainPts + teamPagePts + titlesPts);

  // 6. Suppression penalty (0–30)
  let suppression = 0;
  const recStatus = String(acct.record_status || 'active').toLowerCase();
  const confStatus = String(acct.confidence_status || 'verified').toLowerCase();
  if (recStatus === 'closed' || recStatus === 'out_of_fit') suppression += 30;
  else if (recStatus === 'acquired') suppression += 15;

  if (confStatus === 'not_verified' || confStatus === 'unverified' || confStatus === 'low') suppression += 15;
  else if (confStatus === 'partial') suppression += 8;

  if (meta.domain_resolution === 'rejected_website_mismatch') suppression += 10;
  if (websiteLive === false) suppression += 5;

  const suppressionPenalty = clamp(0, 30, suppression);

  // 7. Exact interpretable weighted composite (failed-fit / closed rows are hard-capped <= 25)
  let priorityScore = clamp(
    0,
    100,
    Math.round(
      0.35 * fitScore +
        0.30 * eventStrengthScore +
        0.20 * recencyScore +
        0.15 * reachabilityScore -
        suppressionPenalty,
    ),
  );
  if (recStatus === 'out_of_fit' || recStatus === 'closed') {
    priorityScore = Math.min(priorityScore, 25);
  }

  return {
    priority_score: priorityScore,
    signal_events: signalEvents,
    score_breakdown: {
      fit: fitScore,
      event_strength: eventStrengthScore,
      recency: recencyScore,
      reachability: reachabilityScore,
      suppression: suppressionPenalty,
    },
  };
}

function buildAccountSnapshot(acct) {
  return {
    external_account_id: acct.external_account_id,
    vertical: acct.vertical,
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
    raw_fact: acct.raw_fact || '',
    fit_rule_passed: acct.fit_rule_passed || '',
    exclusion_reason: acct.exclusion_reason || null,
    source_url: acct.source_url || null,
    confidence_status: acct.confidence_status || 'partial',
    record_status: acct.record_status || 'active',
    priority_score: Number(acct.priority_score ?? 80),
    signal_events: Array.isArray(acct.signal_events) ? acct.signal_events : [],
    score_breakdown: acct.score_breakdown || null,
    consecutive_misses: Number(acct.consecutive_misses || 0),
    payload_sha256: acct.payload_sha256 || null,
    last_checked_at: acct.last_checked_at || null,
  };
}

function computeChangedFields(prev, curr) {
  const changed = {};
  const scalarFields = [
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
  ];

  for (const field of scalarFields) {
    const oldVal = prev?.[field] ?? null;
    const newVal = curr?.[field] ?? null;
    if (stableJson(oldVal) !== stableJson(newVal)) {
      changed[field] = { old: oldVal, new: newVal };
    }
  }

  const prevFit = prev?.custom_fit_fields || {};
  const currFit = curr?.custom_fit_fields || {};
  const allFitKeys = new Set([...Object.keys(prevFit), ...Object.keys(currFit)]);
  for (const k of Array.from(allFitKeys).sort()) {
    const oldVal = prevFit[k] ?? null;
    const newVal = currFit[k] ?? null;
    if (stableJson(oldVal) !== stableJson(newVal)) {
      changed[`custom_fit_fields.${k}`] = { old: oldVal, new: newVal };
    }
  }

  const prevIds = prev?.identifiers || {};
  const currIds = curr?.identifiers || {};
  const allIdKeys = new Set([...Object.keys(prevIds), ...Object.keys(currIds)]);
  for (const k of Array.from(allIdKeys).sort()) {
    const oldVal = prevIds[k] ?? null;
    const newVal = currIds[k] ?? null;
    if (stableJson(oldVal) !== stableJson(newVal)) {
      changed[`identifiers.${k}`] = { old: oldVal, new: newVal };
    }
  }

  return changed;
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

export function mergeAccountsByResolvedDomain(accounts) {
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
      // Preserve the primary account's immutable external_account_id (NEVER flip IDs on merge!)
      existing.location_count += acct.location_count;
      for (const st of acct.operating_states || []) {
        if (!existing.operating_states.includes(st)) existing.operating_states.push(st);
      }
      existing.operating_states.sort();
      if (!existing.team_page_url && acct.team_page_url) existing.team_page_url = acct.team_page_url;
      if (!existing.source_url && acct.source_url) existing.source_url = acct.source_url;
      if (acct.priority_score > existing.priority_score) existing.priority_score = acct.priority_score;
      existing.custom_fit_fields = { ...acct.custom_fit_fields, ...existing.custom_fit_fields };
      existing.custom_fit_evidence = {
        ...(acct.custom_fit_evidence || {}),
        ...(existing.custom_fit_evidence || {}),
      };
      existing.pipeline_meta = { ...(acct.pipeline_meta || {}), ...(existing.pipeline_meta || {}) };
      const mergedIds = new Set([
        ...(Array.isArray(existing.pipeline_meta.merged_account_ids) ? existing.pipeline_meta.merged_account_ids : []),
        acct.external_account_id,
      ]);
      existing.pipeline_meta.merged_account_ids = Array.from(mergedIds);
      existing.identifiers = { ...(acct.identifiers || {}), ...(existing.identifiers || {}) };
      existing.signal_events = sanitizeSignalEvents([
        ...(existing.signal_events || []),
        ...(acct.signal_events || []),
      ]);
    }
  }
  return output;
}

function escapeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const s = /^[\s\t\r]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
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
    'exclusion_reason',
    'priority_score',
    'fit_score',
    'event_strength_score',
    'recency_score',
    'reachability_score',
    'suppression_penalty',
    'signal_events',
    'last_checked_at',
    ...customKeys.flatMap((k) => [`fit_${k}`, `fit_${k}_proof_url`]),
  ];

  const lines = [headers.join(',')];
  for (const a of accounts) {
    const sb = a.score_breakdown || {};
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
      a.exclusion_reason || '',
      a.priority_score,
      sb.fit ?? '',
      sb.event_strength ?? '',
      sb.recency ?? '',
      sb.reachability ?? '',
      sb.suppression ?? '',
      (a.signal_events || []).join('; '),
      a.last_checked_at,
      ...customKeys.flatMap((k) => {
        const rawVal = a.custom_fit_fields?.[k];
        const scalarVal =
          rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal) && 'value' in rawVal
            ? rawVal.value ?? ''
            : rawVal ?? '';
        const proofUrl =
          a.custom_fit_evidence?.[k]?.proof_url ||
          (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal) ? rawVal.proof_url : '') ||
          '';
        return [scalarVal, proofUrl];
      }),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\n')}\n`;
}

function deltasToCsv(deltas) {
  const headers = [
    'detected_on',
    'change_type',
    'external_account_id',
    'parent_company',
    'domain',
    'hq_city',
    'hq_state',
    'location_count',
    'record_status',
    'changed_fields',
    'raw_fact',
    'why_it_matters',
    'source_url',
    'payload_sha256',
  ];

  const lines = [headers.join(',')];
  for (const d of deltas) {
    const changedKeys = d.changed_fields && typeof d.changed_fields === 'object'
      ? Object.entries(d.changed_fields)
          .map(([k, diff]) => `${k}: ${JSON.stringify(diff?.old)} -> ${JSON.stringify(diff?.new)}`)
          .join('; ')
      : '';
    const row = [
      d.detected_on || '',
      d.change_type || '',
      d.external_account_id || '',
      d.parent_company || '',
      d.domain || '',
      d.hq_city || '',
      d.hq_state || '',
      d.account?.location_count ?? '',
      d.account?.record_status ?? '',
      changedKeys,
      d.raw_fact || '',
      d.why_it_matters || '',
      d.source_url || '',
      d.payload_sha256 || '',
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Row-count outage circuit breaker (P2):
 * Halts before weekly delta diffing if current seed/account count drops by more
 * than `maxDropPct` (default 30%) versus the prior active snapshot, protecting
 * downstream CRMs from transient public-registry outages.
 */
export function checkRowDropCircuitBreaker({
  previousAccounts = [],
  currentCount = 0,
  maxDropPct = 30,
  minBaseline = 10,
}) {
  const activePrior = previousAccounts.filter(
    (a) => String(a.record_status || 'active').toLowerCase() === 'active',
  ).length;
  if (activePrior < minBaseline) {
    return { tripped: false, activePrior, currentCount, dropPct: 0 };
  }
  const dropPct = Math.round(((activePrior - currentCount) / activePrior) * 100);
  return {
    tripped: dropPct > maxDropPct,
    activePrior,
    currentCount,
    dropPct,
    maxDropPct,
  };
}

/**
 * Computes deterministic weekly deltas (P1 false-`closed` fix):
 * - Emits `ownership_shift` when `record_status === 'acquired'` OR `ownership_rollup_changed` fires.
 * - Never marks a missing prior account `closed` on a single run miss (top-N shifts, 503s).
 *   Requires EITHER explicit `registry_status === 'deactivated'` OR `consecutive_misses >= 2`
 *   plus dead-HTTP verification (when `verifyDeadDomain` is provided).
 * - Carries forward miss-#1 accounts cleanly with `consecutive_misses: 1` (no false closure).
 */
export async function computeWeeklyDeltas(
  currentAccounts,
  previousAccounts,
  todayIso,
  {
    excludedDomains = new Set(),
    verifyDeadDomain = null,
    deactivatedIds = new Set(),
  } = {},
) {
  const prevById = new Map(previousAccounts.map((a) => [a.external_account_id, a]));
  const currById = new Map(currentAccounts.map((a) => [a.external_account_id, a]));
  const currByDomain = new Set(
    currentAccounts.map((a) => cleanRootDomain(a.domain)).filter(Boolean),
  );
  const currByCanonicalName = new Set(
    currentAccounts.map((a) => canonicalCompanyKey(a.parent_company)).filter(Boolean),
  );
  const mergedIntoCurrent = new Set();
  for (const acct of currentAccounts) {
    for (const mid of acct.pipeline_meta?.merged_account_ids || []) {
      mergedIntoCurrent.add(mid);
    }
  }

  const deltas = [];
  const carriedForward = [];

  for (const curr of currentAccounts) {
    curr.consecutive_misses = 0;
    if (curr.pipeline_meta) {
      delete curr.pipeline_meta.missing_in_latest_run;
    }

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
        changed_fields: {},
        account: buildAccountSnapshot(curr),
      });
      continue;
    }

    if (prev.payload_sha256 === curr.payload_sha256) continue;

    const changedFields = computeChangedFields(prev, curr);
    const snapshot = buildAccountSnapshot(curr);

    const ownershipSignalFired =
      (curr.record_status === 'acquired' && prev.record_status !== 'acquired') ||
      (Array.isArray(curr.signal_events) &&
        curr.signal_events.includes('ownership_rollup_changed') &&
        !(Array.isArray(prev.signal_events) && prev.signal_events.includes('ownership_rollup_changed')));

    if (ownershipSignalFired) {
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'ownership_shift',
        raw_fact: curr.raw_fact,
        why_it_matters: 'Ownership changed — review fit or prioritize post-acquisition outreach.',
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
        changed_fields: changedFields,
        account: snapshot,
      });
    } else if (
      (curr.record_status === 'closed' && prev.record_status !== 'closed') ||
      (curr.record_status === 'out_of_fit' && prev.record_status !== 'out_of_fit')
    ) {
      deltas.push({
        external_account_id: curr.external_account_id,
        parent_company: curr.parent_company,
        domain: curr.domain,
        hq_city: curr.hq_city,
        hq_state: curr.hq_state,
        change_type: 'closed',
        raw_fact: curr.raw_fact,
        why_it_matters:
          curr.record_status === 'out_of_fit'
            ? `Disqualified (${curr.exclusion_reason || 'failed buyer fit'}) — removed from active sales queue.`
            : 'Account marked closed — removed from active sales queue.',
        source_url: curr.source_url,
        detected_on: todayIso,
        payload_sha256: curr.payload_sha256,
        changed_fields: changedFields,
        account: snapshot,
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
        changed_fields: changedFields,
        account: snapshot,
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
        changed_fields: changedFields,
        account: snapshot,
      });
    }
  }

  // Handle prior active accounts absent from latest run WITHOUT emitting false closures on miss #1
  for (const prev of previousAccounts) {
    if (prev.record_status === 'closed' || prev.record_status === 'out_of_fit') continue;
    if (currById.has(prev.external_account_id)) continue;
    if (mergedIntoCurrent.has(prev.external_account_id)) continue;
    const prevDomain = cleanRootDomain(prev.domain);
    const prevCanonicalName = canonicalCompanyKey(prev.parent_company);
    if (prevDomain && currByDomain.has(prevDomain)) continue;
    if (prevCanonicalName && currByCanonicalName.has(prevCanonicalName)) continue;
    if (isDomainSuppressed(prev.domain, excludedDomains)) continue;

    const explicitlyDeactivated =
      deactivatedIds.has(prev.external_account_id) ||
      String(prev.pipeline_meta?.registry_status || '').toLowerCase() === 'deactivated';

    const nextMisses = Number(prev.consecutive_misses || 0) + 1;
    let shouldMarkClosed = explicitlyDeactivated;

    if (!shouldMarkClosed && nextMisses >= 2) {
      if (prev.domain && typeof verifyDeadDomain === 'function') {
        try {
          const check = await verifyDeadDomain(prev.domain);
          shouldMarkClosed = !check?.live;
        } catch {
          shouldMarkClosed = false;
        }
      } else if (!prev.domain) {
        shouldMarkClosed = true;
      }
    }

    if (shouldMarkClosed) {
      const closedSnapshot = {
        ...buildAccountSnapshot(prev),
        record_status: 'closed',
        consecutive_misses: nextMisses,
      };
      deltas.push({
        external_account_id: prev.external_account_id,
        parent_company: prev.parent_company,
        domain: prev.domain,
        hq_city: prev.hq_city,
        hq_state: prev.hq_state,
        change_type: 'closed',
        raw_fact: explicitlyDeactivated
          ? 'Registry filing marked deactivated.'
          : `Absent from ${nextMisses} consecutive snapshots and corporate website unreachable.`,
        why_it_matters: 'Confirmed closed — removed from active target queue.',
        source_url: prev.source_url,
        detected_on: todayIso,
        payload_sha256: sha256(`closed|${prev.external_account_id}|${todayIso}`),
        changed_fields: {
          record_status: { old: prev.record_status || 'active', new: 'closed' },
        },
        account: closedSnapshot,
      });
    } else {
      // Carry forward without false closure so the next weekly run can evaluate miss #2
      carriedForward.push({
        ...prev,
        consecutive_misses: nextMisses,
        pipeline_meta: {
          ...(prev.pipeline_meta || {}),
          missing_in_latest_run: true,
          ...(nextMisses >= 2 ? { registry_miss_but_site_live: true } : {}),
        },
      });
    }
  }

  return { deltas, carriedForward };
}

function buildMondaySummary(vertical, accounts, deltas, todayIso, suppressedExcludedCount = 0) {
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
    ...(suppressedExcludedCount > 0
      ? [`- **Suppressed existing-customer / excluded accounts removed:** ${suppressedExcludedCount}`]
      : []),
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
      'Usage: node pipelines/vertical_factory.mjs --input <seed.csv|json> --out-dir <dir> [--vertical NAME] [--fit-rules TEXT] [--titles "Title 1,Title 2"] [--columns "col1,col2"] [--previous prev/accounts.json] [--exclude-domains exclude.txt|csv] [--resolve-domains] [--check-web] [--research] [--limit N] [--concurrency 3]',
    );
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  const outDir = path.resolve(args['out-dir']);
  const vertical = String(args.vertical || 'CUSTOM_VERTICAL').toUpperCase();
  const fitRules = String(args['fit-rules'] || 'Matches active vertical buyer profile');
  const includeLiveSuppressions = !args['offline-suppressions'];
  const { excluded: excludedDomains, liveMeta: suppressionMeta } = await loadExcludedDomains(
    args['exclude-domains'],
    { includeLiveSupabase: includeLiveSuppressions },
  );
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
  const useResearchCache = !args['no-cache'];
  const maxDropPct = Math.max(1, Math.min(100, Number.parseInt(String(args['max-drop-pct'] || '30'), 10) || 30));
  const allowRowDrop = Boolean(args['allow-row-drop']);
  const targetTitles = args.titles
    ? String(args.titles)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : defaultTitlesForVertical(vertical);

  const rawRows = readInputFile(inputPath);
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);

  // Load prior snapshot early so row-count circuit breaker runs BEFORE spending API/LLM credits
  let previousAccounts = [];
  if (args.previous && fs.existsSync(path.resolve(args.previous))) {
    const prevRaw = JSON.parse(fs.readFileSync(path.resolve(args.previous), 'utf8'));
    previousAccounts = Array.isArray(prevRaw) ? prevRaw : prevRaw.accounts || [];
  }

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
    const rawTeamUrl = String(row.team_page_url || '').trim();
    const teamPageUrl =
      rawTeamUrl && isCleanTeamPageUrl(rawTeamUrl)
        ? rawTeamUrl
        : domain
          ? `https://${domain}`
          : null;
    const rawFact =
      String(row.raw_fact || row.observed_fact || row.signal || '').trim() ||
      `${parentCompany} verified in ${vertical} seed registry${state ? ` (${state})` : ''}.`;
    // P0 fix: NEVER leak raw CLI `--fit-rules` prompt into `fit_rule_passed`
    const fitRulePassed = String(row.fit_rule_passed || row.fit_note || '').trim() || 'Pending website verification';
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
      'id',
      'tenant_id',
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
      'operating_states',
      'linked_states',
      'location_count',
      'locations',
      'source_url',
      'proof_url',
      'team_page_url',
      'target_buyer_titles',
      'raw_fact',
      'observed_fact',
      'signal',
      'fit_rule_passed',
      'fit_note',
      'exclusion_reason',
      'record_status',
      'priority_score',
      'signal_events',
      'score_breakdown',
      'external_account_id',
      'vertical',
      'confidence_status',
      'custom_fit_fields',
      'custom_fit_evidence',
      'pipeline_meta',
      'identifiers',
      'consecutive_misses',
      'payload_sha256',
      'last_checked_at',
      'created_at',
      'updated_at',
    ]);

    const customFields = {};
    const customEvidence = {};
    const pipelineMeta = {};
    const identifiers = {};

    // Preserve structured identifiers if present on JSON rows
    if (row.identifiers && typeof row.identifiers === 'object' && !Array.isArray(row.identifiers)) {
      for (const [ik, iv] of Object.entries(row.identifiers)) {
        const mapped = IDENTIFIER_ALIAS_MAP[toSnakeKey(ik)];
        if (mapped && iv !== '' && iv !== null && iv !== undefined) {
          identifiers[mapped] = String(iv).trim();
        }
      }
    }

    // Preserve structured pipeline_meta if present on JSON rows
    if (row.pipeline_meta && typeof row.pipeline_meta === 'object' && !Array.isArray(row.pipeline_meta)) {
      for (const [mk, mv] of Object.entries(row.pipeline_meta)) {
        const normKey = toSnakeKey(mk);
        if (!normKey || BLOCKED_PII_KEYS.has(normKey) || normKey.includes('email') || normKey.includes('phone')) continue;
        if (mv !== '' && mv !== null && mv !== undefined) {
          pipelineMeta[normKey] = mv;
        }
      }
    }

    // Preserve custom_fit_evidence if present on JSON rows
    if (row.custom_fit_evidence && typeof row.custom_fit_evidence === 'object' && !Array.isArray(row.custom_fit_evidence)) {
      for (const [ek, ev] of Object.entries(row.custom_fit_evidence)) {
        const snake = toSnakeKey(ek);
        if (!snake || BLOCKED_PII_KEYS.has(snake) || snake.includes('email') || snake.includes('phone')) continue;
        if (ev && typeof ev === 'object') customEvidence[snake] = ev;
      }
    }

    // Unpack nested custom_fit_fields if input is JSON (normalized strictly to snake_case)
    if (row.custom_fit_fields && typeof row.custom_fit_fields === 'object' && !Array.isArray(row.custom_fit_fields)) {
      for (const [ck, cv] of Object.entries(row.custom_fit_fields)) {
        const normKey = toSnakeKey(ck);
        if (!normKey || BLOCKED_PII_KEYS.has(normKey) || normKey.includes('email') || normKey.includes('phone') || normKey.includes('mobile')) {
          continue;
        }
        if (cv === '' || cv === null || cv === undefined) continue;
        if (PIPELINE_META_KEYS.has(normKey)) {
          pipelineMeta[normKey] = cv;
        } else if (IDENTIFIER_ALIAS_MAP[normKey]) {
          identifiers[IDENTIFIER_ALIAS_MAP[normKey]] = String(cv).trim();
        } else if (cv && typeof cv === 'object' && !Array.isArray(cv) && 'value' in cv) {
          customFields[normKey] = cv.value;
          customEvidence[normKey] = cv;
        } else {
          customFields[normKey] = cv;
          if (!customEvidence[normKey] && sourceUrl) {
            customEvidence[normKey] = { value: cv, proof_url: sourceUrl, evidence_quote: null };
          }
        }
      }
    }

    for (const [k, v] of Object.entries(row)) {
      const normKey = toSnakeKey(k);
      if (!normKey || reservedKeys.has(normKey) || BLOCKED_PII_KEYS.has(normKey)) continue;
      if (normKey.includes('email') || normKey.includes('phone') || normKey.includes('mobile')) continue;
      if (v === '' || v === null || v === undefined) continue;

      if (IDENTIFIER_ALIAS_MAP[normKey]) {
        identifiers[IDENTIFIER_ALIAS_MAP[normKey]] = String(v).trim();
        continue;
      }
      if (
        normKey === 'primary_registry_id' &&
        (vertical.includes('HEALTH') || vertical.includes('CLINIC') || vertical.includes('DENTAL')) &&
        /^\d{10}$/.test(String(v).trim())
      ) {
        identifiers.npi = String(v).trim();
        continue;
      }
      if (PIPELINE_META_KEYS.has(normKey)) {
        pipelineMeta[normKey] = v;
        continue;
      }
      customFields[normKey] = v;
      if (!customEvidence[normKey] && sourceUrl) {
        customEvidence[normKey] = { value: v, proof_url: sourceUrl, evidence_quote: null };
      }
    }

    const dedupeKey =
      identifiers.usdot
        ? `usdot:${identifiers.usdot}`
        : identifiers.ein
          ? `ein:${identifiers.ein}`
          : identifiers.uei
            ? `uei:${identifiers.uei}`
            : identifiers.rollup_hash
              ? `rollup:${identifiers.rollup_hash}`
              : domain || canonicalCompanyKey(parentCompany);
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

    const incomingSignalEvents = sanitizeSignalEvents(row.signal_events);

    if (!existing) {
      const initialConfidence =
        sourceUrl && domain ? 'verified' : sourceUrl ? 'partial' : 'not_verified';
      grouped.set(dedupeKey, {
        external_account_id: deriveStableExternalAccountId({ vertical, row, identifiers, dedupeKey }),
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
        custom_fit_evidence: customEvidence,
        pipeline_meta: pipelineMeta,
        identifiers,
        raw_fact: rawFact,
        fit_rule_passed: fitRulePassed,
        exclusion_reason: row.exclusion_reason ? String(row.exclusion_reason).trim() : null,
        source_url: sourceUrl,
        confidence_status: initialConfidence,
        record_status: recordStatus,
        priority_score: priorityScore,
        signal_events: incomingSignalEvents,
        consecutive_misses: 0,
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
      existing.custom_fit_evidence = { ...existing.custom_fit_evidence, ...customEvidence };
      existing.pipeline_meta = { ...existing.pipeline_meta, ...pipelineMeta };
      existing.identifiers = { ...existing.identifiers, ...identifiers };
      existing.signal_events = sanitizeSignalEvents([
        ...(existing.signal_events || []),
        ...incomingSignalEvents,
      ]);
    }
  }

  let accounts = Array.from(grouped.values());
  let suppressedExcludedCount = 0;
  if (excludedDomains.size > 0) {
    const beforeCount = accounts.length;
    accounts = accounts.filter((acct) => !isDomainSuppressed(acct.domain, excludedDomains));
    suppressedExcludedCount += beforeCount - accounts.length;
  }

  // P2 Source Row-Count Outage Circuit Breaker
  const breaker = checkRowDropCircuitBreaker({
    previousAccounts,
    currentCount: accounts.length,
    maxDropPct,
  });
  if (breaker.tripped && !allowRowDrop) {
    const msg = `Circuit breaker tripped: ${vertical} seed count dropped ${breaker.dropPct}% (${breaker.activePrior} -> ${breaker.currentCount}, max allowed ${maxDropPct}%). Pass --allow-row-drop to override.`;
    await sendOpsAlert({
      severity: 'critical',
      title: 'Source Row-Count Circuit Breaker Tripped',
      tenantId: String(args.tenant || vertical),
      summary: msg,
      details: breaker,
    }).catch(() => {});
    console.error(JSON.stringify({ status: 'circuit_breaker_tripped', error: msg, ...breaker }, null, 2));
    process.exit(3);
  }

  const scoreRefDate = new Date(nowIso);
  for (const acct of accounts) {
    const scored = computeAccountSignalScore(acct, scoreRefDate);
    acct.priority_score = scored.priority_score;
    acct.signal_events = scored.signal_events;
    acct.score_breakdown = scored.score_breakdown;
  }
  accounts.sort((a, b) => b.priority_score - a.priority_score || b.location_count - a.location_count || a.parent_company.localeCompare(b.parent_company));
  if (limit > 0) {
    accounts = accounts.slice(0, limit);
  }

  // 2. Optional live domain resolution (DataForSEO Maps + OpenRouter Sonar),
  //    pooled Playwright web reading, and OpenRouter structured column extraction
  //    with 30-day incremental fast-path cache skip on unchanged weekly accounts (>85% faster/cheaper Mondays)
  const webCacheById = new Map();
  const webCacheByDomain = new Map();
  const prevByIdForCache = new Map(previousAccounts.map((a) => [a.external_account_id, a]));
  const columnsHash = computeColumnsHash({ vertical, fitRules, requestedColumns });
  let cacheHits = 0;
  let fastPathCacheSkips = 0;

  const applyResearchPayloadToAccount = (acct, llm, cacheSource = null) => {
    if (!llm) return;
    if (llm._cache_hit || cacheSource) {
      cacheHits += 1;
      acct.pipeline_meta.research_cache_hit = true;
      acct.pipeline_meta.research_cache_source = cacheSource || llm._cache_source || 'cache';
    }
    if (llm.domain_matches_company === false) {
      // Self-healing guard: clear wrong/parked website, downgrade confidence_status
      acct.pipeline_meta.rejected_domain = acct.domain;
      acct.pipeline_meta.domain_resolution = 'rejected_website_mismatch';
      acct.pipeline_meta.website_live = false;
      acct.domain = null;
      acct.team_page_url = null;
      acct.confidence_status = acct.source_url ? 'partial' : 'not_verified';
      return;
    }
    if (llm.raw_fact) {
      acct.pipeline_meta.registry_fact = acct.raw_fact;
      acct.raw_fact = llm.raw_fact;
    }
    if (llm.fit_rule_passed) {
      acct.fit_rule_passed = llm.fit_rule_passed;
    }
    // P0 fix: auto-disqualify failed fit accounts and apply closed/acquired status
    if (llm.fit_passed === false || llm.record_status === 'out_of_fit') {
      acct.record_status = 'out_of_fit';
      acct.exclusion_reason =
        llm.exclusion_reason || llm.fit_rule_passed || 'Failed buyer fit criteria';
    } else if (llm.record_status === 'closed' || llm.record_status === 'acquired') {
      acct.record_status = llm.record_status;
    }
    // P0 fix: allow confidence_status to downgrade honestly
    if (llm.confidence_status === 'verified') {
      acct.confidence_status = acct.domain && acct.source_url ? 'verified' : 'partial';
    } else if (llm.confidence_status === 'partial' || llm.confidence_status === 'not_verified') {
      acct.confidence_status = llm.confidence_status;
    }
    for (const [k, v] of Object.entries(llm.custom_fit_fields || {})) {
      const normKey = toSnakeKey(k);
      if (!normKey || BLOCKED_PII_KEYS.has(normKey) || normKey.includes('email') || normKey.includes('phone')) continue;
      if (PIPELINE_META_KEYS.has(normKey)) {
        acct.pipeline_meta[normKey] = v;
      } else {
        acct.custom_fit_fields[normKey] = v;
      }
    }
    for (const [ek, ev] of Object.entries(llm.custom_fit_evidence || {})) {
      const normKey = toSnakeKey(ek);
      if (!normKey || BLOCKED_PII_KEYS.has(normKey) || normKey.includes('email') || normKey.includes('phone')) continue;
      acct.custom_fit_evidence[normKey] = ev;
    }
  };

  // Pre-hydrate verified domains & 30-day TTL research cache hits BEFORE spending DataForSEO/Sonar/Playwright calls
  const fastPathCachedIds = new Set();
  if (useResearchCache && (shouldResolveDomains || shouldCheckWeb || shouldResearch)) {
    await runWithConcurrency(accounts, Math.min(8, concurrency * 2), async (acct) => {
      const prev = prevByIdForCache.get(acct.external_account_id);
      if (!acct.domain && prev?.domain && prev.pipeline_meta?.website_live !== false) {
        const cleanPrevDom = cleanRootDomain(prev.domain);
        if (cleanPrevDom) {
          acct.domain = cleanPrevDom;
          if (!acct.team_page_url && prev.team_page_url && isCleanTeamPageUrl(prev.team_page_url)) {
            acct.team_page_url = prev.team_page_url;
          }
          if (!acct.source_url && prev.source_url) acct.source_url = prev.source_url;
          acct.pipeline_meta.domain_resolution = 'prior_snapshot_cached';
          acct.pipeline_meta.website_live = true;
          for (const urlKey of ['locations_url', 'careers_url', 'services_url', 'portal_url']) {
            if (prev.pipeline_meta?.[urlKey] && !acct.pipeline_meta[urlKey]) {
              acct.pipeline_meta[urlKey] = prev.pipeline_meta[urlKey];
            }
          }
        }
      }

      if (!shouldResearch || !acct.domain) return;
      const registryUnchanged =
        !prev ||
        (Number(prev.location_count || 1) === Number(acct.location_count || 1) &&
          stableJson([...(prev.operating_states || [])].sort()) ===
            stableJson([...(acct.operating_states || [])].sort()) &&
          (prev.record_status || 'active') === (acct.record_status || 'active'));

      if (!registryUnchanged) return;

      const hit = await getCachedResearch({
        domain: acct.domain,
        columnsHash,
        acceptTtlOnly: true,
        useSupabase: !args['offline-cache'],
      });
      if (hit?.research_payload && hit.research_payload.domain_matches_company !== false) {
        acct.pipeline_meta.website_live = true;
        if (!acct.pipeline_meta.domain_resolution) {
          acct.pipeline_meta.domain_resolution = 'research_cache_30d';
        }
        if (hit.discovered_links?.team_page_url && isCleanTeamPageUrl(hit.discovered_links.team_page_url)) {
          acct.team_page_url = hit.discovered_links.team_page_url;
        }
        applyResearchPayloadToAccount(acct, hit.research_payload, hit.cache_source || 'ttl_fast_path');
        fastPathCachedIds.add(acct.external_account_id);
        fastPathCacheSkips += 1;
      }
    });
  }

  try {
    if (shouldResolveDomains || shouldCheckWeb || shouldResearch) {
      await runWithConcurrency(accounts, concurrency, async (acct) => {
        if (fastPathCachedIds.has(acct.external_account_id)) return;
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
            acct.pipeline_meta.domain_resolution = resolved.resolutionSource;
            acct.pipeline_meta.website_live = true;
            if (resolved.mapsMeta?.resolved_brand_name) {
              acct.pipeline_meta.resolved_brand_name = resolved.mapsMeta.resolved_brand_name;
            }
            if (resolved.mapsMeta?.maps_category) {
              acct.pipeline_meta.maps_category = resolved.mapsMeta.maps_category;
            }
            if (resolved.mapsMeta?.maps_rating) {
              acct.pipeline_meta.maps_rating = resolved.mapsMeta.maps_rating;
            }
            if (resolved.mapsMeta?.maps_reviews) {
              acct.pipeline_meta.maps_reviews = resolved.mapsMeta.maps_reviews;
            }
            if (resolved.locationsUrl) acct.pipeline_meta.locations_url = resolved.locationsUrl;
            if (resolved.careersUrl) acct.pipeline_meta.careers_url = resolved.careersUrl;
            if (resolved.servicesUrl) acct.pipeline_meta.services_url = resolved.servicesUrl;
            if (resolved.portalUrl) acct.pipeline_meta.portal_url = resolved.portalUrl;
            webCacheByDomain.set(resolved.domain, resolved);
          } else {
            acct.pipeline_meta.domain_resolution = resolved.resolutionSource;
            acct.pipeline_meta.website_live = false;
            // P0 fix: downgrade confidence_status when no live domain could be resolved
            acct.confidence_status = acct.source_url ? 'partial' : 'not_verified';
          }
          webCacheById.set(acct.external_account_id, resolved);
        } else if (shouldCheckWeb && acct.domain) {
          const verified = await verifyLiveDomain(acct.domain);
          acct.pipeline_meta.website_live = verified.live;
          if (verified.live) {
            acct.domain = verified.domain;
            if (!acct.source_url) acct.source_url = verified.finalUrl;
            webCacheByDomain.set(verified.domain, verified);
          } else {
            acct.confidence_status = acct.source_url ? 'partial' : 'not_verified';
          }
          webCacheById.set(acct.external_account_id, verified);
        }
      });

      // Second-pass parent rollup: merge separate legal entities sharing a corporate domain (keeps stable IDs!)
      accounts = mergeAccountsByResolvedDomain(accounts);

      // Strip any newly resolved corporate domains matching the client's existing-customer suppression list
      if (excludedDomains.size > 0) {
        const beforeResolvedCount = accounts.length;
        accounts = accounts.filter((acct) => !isDomainSuppressed(acct.domain, excludedDomains));
        suppressedExcludedCount += beforeResolvedCount - accounts.length;
      }

      if (shouldResearch) {
        await runWithConcurrency(accounts, concurrency, async (acct) => {
          if (fastPathCachedIds.has(acct.external_account_id)) return;
          if (!acct.domain) {
            acct.confidence_status = acct.source_url ? 'partial' : 'not_verified';
            return;
          }
          const cached =
            webCacheById.get(acct.external_account_id) ||
            webCacheByDomain.get(acct.domain) ||
            {};
          const finalUrl = cached.finalUrl || `https://${acct.domain}`;
          const pageData = await readCompanyPages({
            finalUrl,
            initialHtml: cached.html || '',
            needsPlaywright: Boolean(cached.needsPlaywright),
            locationsUrl: cached.locationsUrl || acct.pipeline_meta.locations_url || null,
            teamPageUrl: cached.teamPageUrl || acct.team_page_url || null,
            careersUrl: cached.careersUrl || acct.pipeline_meta.careers_url || null,
            servicesUrl: cached.servicesUrl || acct.pipeline_meta.services_url || null,
            externalLinks: cached.externalLinks || [],
          });

          if (pageData.usedPlaywright) {
            acct.pipeline_meta.rendered_via_playwright = true;
          }
          if (pageData.discoveredLinks?.team_page_url && isCleanTeamPageUrl(pageData.discoveredLinks.team_page_url)) {
            acct.team_page_url = pageData.discoveredLinks.team_page_url;
          }
          if (pageData.discoveredLinks?.careers_url) {
            acct.pipeline_meta.careers_url = pageData.discoveredLinks.careers_url;
          }
          if (pageData.discoveredLinks?.locations_url) {
            acct.pipeline_meta.locations_url = pageData.discoveredLinks.locations_url;
          }
          if (pageData.discoveredLinks?.services_url) {
            acct.pipeline_meta.services_url = pageData.discoveredLinks.services_url;
          }
          if (pageData.discoveredLinks?.portal_url) {
            acct.pipeline_meta.portal_url = pageData.discoveredLinks.portal_url;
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
                fetchedUrls: pageData.fetchedUrls,
                techSignatures: pageData.techSignatures,
                openRolesEstimate: pageData.openRolesEstimate,
                useCache: useResearchCache,
                useSupabaseCache: !args['offline-cache'],
              });
              if (llm) {
                applyResearchPayloadToAccount(acct, llm);
              }
            } catch (err) {
              acct.pipeline_meta.research_note = `skipped:${err.message.slice(0, 60)}`;
              acct.confidence_status = acct.source_url && acct.domain ? 'partial' : 'not_verified';
            }
          } else {
            acct.confidence_status = acct.source_url ? 'partial' : 'not_verified';
          }
        });
      }
    }
  } finally {
    closePlaywrightPool();
  }

  // Final confidence_status consistency guard: a row without a domain or with rejected/dead website is never 'verified'
  for (const acct of accounts) {
    if (!acct.domain || acct.pipeline_meta?.website_live === false || acct.pipeline_meta?.domain_resolution === 'rejected_website_mismatch') {
      if (acct.confidence_status === 'verified') {
        acct.confidence_status = acct.source_url ? 'partial' : 'not_verified';
      }
    }
    const scored = computeAccountSignalScore(acct, scoreRefDate);
    acct.priority_score = scored.priority_score;
    acct.signal_events = scored.signal_events;
    acct.score_breakdown = scored.score_breakdown;
    acct.payload_sha256 = computePayloadHash(acct);
  }

  accounts.sort((a, b) => b.priority_score - a.priority_score || b.location_count - a.location_count || a.parent_company.localeCompare(b.parent_company));

  // 3. Weekly SHA-256 delta diff (with false-closed guard)
  const { deltas, carriedForward } = await computeWeeklyDeltas(accounts, previousAccounts, todayIso, {
    excludedDomains,
    verifyDeadDomain: shouldCheckWeb || shouldResolveDomains ? verifyLiveDomain : null,
  });

  if (carriedForward.length > 0) {
    accounts.push(...carriedForward);
    accounts.sort((a, b) => b.priority_score - a.priority_score || b.location_count - a.location_count || a.parent_company.localeCompare(b.parent_company));
  }

  // 4. Write clean artifacts
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'accounts.json'), `${JSON.stringify(accounts, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'accounts.csv'), accountsToCsv(accounts));
  fs.writeFileSync(path.join(outDir, 'weekly_deltas.json'), `${JSON.stringify(deltas, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'weekly_deltas.csv'), deltasToCsv(deltas));
  fs.writeFileSync(
    path.join(outDir, 'monday_summary.md'),
    buildMondaySummary(vertical, accounts, deltas, todayIso, suppressedExcludedCount),
  );

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        vertical,
        input_rows: rawRows.length,
        deduplicated_parent_accounts: accounts.length,
        active_accounts: accounts.filter((a) => a.record_status === 'active').length,
        out_of_fit_accounts: accounts.filter((a) => a.record_status === 'out_of_fit').length,
        carried_forward_missing_1x: carriedForward.length,
        suppressed_excluded_count: suppressedExcludedCount,
        live_suppressions_source: suppressionMeta.source,
        research_cache_hits: cacheHits,
        fast_path_scrape_skips: fastPathCacheSkips,
        weekly_deltas_detected: deltas.length,
        outputs: {
          accounts_json: path.join(outDir, 'accounts.json'),
          accounts_csv: path.join(outDir, 'accounts.csv'),
          weekly_deltas_json: path.join(outDir, 'weekly_deltas.json'),
          weekly_deltas_csv: path.join(outDir, 'weekly_deltas.csv'),
          monday_summary_md: path.join(outDir, 'monday_summary.md'),
        },
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Vertical Factory failed:', err.message);
    process.exit(1);
  });
}
