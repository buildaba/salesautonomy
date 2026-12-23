#!/usr/bin/env node
/**
 * Sales Autonomy — Live Healthcare Multi-Site Group Ingestor (CMS NPPES API v2.1 + Monthly Bulk CSV)
 *
 * Supports two ingestion engines:
 *   1. Live CMS NPPES Registry API v2.1 with `--max-per-query` pagination (skip=0, 200, 400...)
 *   2. Nationwide CMS NPPES Monthly Bulk Dissemination CSV streaming (`--nppes-csv=<path>`) via Node readline
 *
 * STRICT ENTITY-ONLY PRIVACY GUARD:
 *   - Authorized Official name & phone are combined ONLY as a transient local variable in memory,
 *     immediately hashed via one-way SHA-256 (`rollup_hash`, 16 hex chars), and discarded.
 *   - ZERO personal names, phones, or emails are ever stored on objects, snapshots, or CSV outputs.
 *   - Optional `--prior-snapshot` / `--save-snapshot` tracks `{ npi: rollup_hash }` across runs
 *     to emit Zero-PII MSO/PE `ownership_rollup_changed` buying signals.
 *
 * Usage (Live Paginated API):
 *   node pipelines/ingestors/ingest_healthcare_nppes.mjs \
 *     --states TX,FL,OH,NC \
 *     --taxonomy "Behavior Analyst,Physical Therapist,Urgent Care,Home Health" \
 *     --max-per-query 600 \
 *     --min-sites 2 \
 *     --limit 40 \
 *     [--prior-snapshot ./out/nppes_snapshot_prev.json] \
 *     [--save-snapshot ./out/nppes_snapshot_curr.json] \
 *     --out ./out/seed_healthcare.csv
 *
 * Usage (Nationwide CMS Bulk CSV Streaming):
 *   node pipelines/ingestors/ingest_healthcare_nppes.mjs \
 *     --nppes-csv=./npidata_pfile_20050523-20261108.csv \
 *     [--states TX,FL,OH,NC] \
 *     [--taxonomy "Behavior Analyst,Physical Therapist,Urgent Care,Home Health"] \
 *     [--all-taxonomies] \
 *     [--prior-snapshot=./out/nppes_snapshot_prev.json] \
 *     [--save-snapshot=./out/nppes_snapshot_curr.json] \
 *     --min-sites 2 \
 *     --limit 500 \
 *     --out ./out/seed_healthcare_bulk.csv
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { httpJson } from '../lib/http_client.mjs';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';

const DEFAULT_TAXONOMIES = [
  { category: 'Behavioral Health & ABA', taxonomy: 'Behavior Analyst' },
  { category: 'Physical Therapy', taxonomy: 'Physical Therapist' },
  { category: 'Home Health', taxonomy: 'Home Health' },
  { category: 'Urgent Care', taxonomy: 'Urgent Care' },
  { category: 'Dental Group', taxonomy: 'Dentist' },
  { category: 'Mental Health Clinic', taxonomy: 'Mental Health' },
];

// Official CMS / NUCC Healthcare Provider Taxonomy Codes for bulk CSV classification
const TAXONOMY_CODE_MAP = {
  '103K00000X': { category: 'Behavioral Health & ABA', desc: 'Behavior Analyst' },
  '106E00000X': { category: 'Behavioral Health & ABA', desc: 'Assistant Behavior Analyst' },
  '106S00000X': { category: 'Behavioral Health & ABA', desc: 'Behavior Technician' },
  '225100000X': { category: 'Physical Therapy', desc: 'Physical Therapist' },
  '261QP2000X': { category: 'Physical Therapy', desc: 'Clinic/Center, Physical Therapy' },
  '251E00000X': { category: 'Home Health', desc: 'Home Health' },
  '251F00000X': { category: 'Home Health', desc: 'Home Infusion' },
  '251G00000X': { category: 'Home Health', desc: 'Hospice Care, Community Based' },
  '253Z00000X': { category: 'Home Health', desc: 'In Home Supportive Care' },
  '261QU0200X': { category: 'Urgent Care', desc: 'Clinic/Center, Urgent Care' },
  '122300000X': { category: 'Dental Group', desc: 'Dentist' },
  '261QD0000X': { category: 'Dental Group', desc: 'Clinic/Center, Dental' },
  '261QM0801X': { category: 'Mental Health Clinic', desc: 'Clinic/Center, Mental Health' },
  '261QM0850X': { category: 'Mental Health Clinic', desc: 'Clinic/Center, Adult Mental Health' },
  '261QM0855X': { category: 'Mental Health Clinic', desc: 'Clinic/Center, Adolescent and Children Mental Health' },
  '2084P0800X': { category: 'Mental Health Clinic', desc: 'Psychiatry & Neurology, Psychiatry' },
  '261QA1903X': { category: 'Ambulatory Surgery', desc: 'Clinic/Center, Ambulatory Surgical' },
  '261QM1300X': { category: 'Multi-Specialty Clinic', desc: 'Clinic/Center, Multi-Specialty' },
  '261QP2300X': { category: 'Primary Care Clinic', desc: 'Clinic/Center, Primary Care' },
  '261QR0400X': { category: 'Rehabilitation Clinic', desc: 'Clinic/Center, Rehabilitation' },
  '225X00000X': { category: 'Occupational Therapy', desc: 'Occupational Therapist' },
  '111N00000X': { category: 'Chiropractic', desc: 'Chiropractor' },
  '152W00000X': { category: 'Optometry', desc: 'Optometrist' },
};

const TAXONOMY_PREFIX_MAP = [
  { prefix: '103K', category: 'Behavioral Health & ABA', desc: 'Behavior Analyst' },
  { prefix: '2251', category: 'Physical Therapy', desc: 'Physical Therapist' },
  { prefix: '251E', category: 'Home Health', desc: 'Home Health' },
  { prefix: '1223', category: 'Dental Group', desc: 'Dentist' },
  { prefix: '101Y', category: 'Mental Health Clinic', desc: 'Counselor / Mental Health' },
  { prefix: '103T', category: 'Mental Health Clinic', desc: 'Psychologist / Mental Health' },
  { prefix: '1041', category: 'Mental Health Clinic', desc: 'Clinical Social Worker / Mental Health' },
];

const LEGAL_SUFFIXES = new Set([
  'LLC', 'LLP', 'LP', 'PC', 'PA', 'PLLC', 'INC', 'CORP', 'CORPORATION',
  'COMPANY', 'CO', 'LTD', 'LIMITED', 'PARTNERSHIP', 'THE', 'OF', 'P', 'A',
]);

const SKIP_COHERENCE_TOKENS = new Set([
  'LLC', 'INC', 'CORP', 'PLLC', 'PC', 'PA', 'THE', 'AND', 'FOR', 'OF', 'CENTER', 'CLINIC', 'HEALTH', 'CARE', 'SERVICES', 'GROUP',
]);

// P0 deterministic hospital, university health system & national mega-chain exclusion patterns
export const EXCLUDED_HOSPITAL_TAXONOMY_PREFIXES = [
  '282N', // General Acute Care Hospital
  '281P', // Chronic Disease Hospital
  '283Q', // Psychiatric Hospital
  '2843', // Special Hospital
  '2865', // Military Hospital
  '2873', // Christian Science Sanitorium
  '273R', // Psychiatric Hospital Unit
  '273Y', // Rehabilitation Hospital Unit
];

export const EXCLUDED_HOSPITAL_NAME_RE = new RegExp(
  [
    '\\bhospital\\b',
    '\\bhospitals\\b',
    '\\bhealth\\s+system\\b',
    '\\bmedical\\s+center\\b',
    '\\buniversity\\s+(?:health|medical|affiliated|physicians|hospital)\\b',
    '\\badventhealth\\b',
    '\\badventist\\s+health\\b',
    '\\bduke\\s+(?:health|university)\\b',
    '\\batrium\\s+health\\b',
    '\\bhca\\s+(?:health|healthcare|florida|houston|midwest|mountain|virginia)\\b',
    '\\bmayo\\s+clinic\\b',
    '\\bcleveland\\s+clinic\\b',
    '\\bkaiser\\s+(?:permanente|foundation)\\b',
    '\\bascension\\s+(?:health|medical|st\\.)\\b',
    '\\bcommonspirit\\b',
    '\\bcatholic\\s+health\\b',
    '\\bchristus\\s+(?:health|spohn|santa|st\\.)\\b',
    '\\bprovidence\\s+(?:health|st\\.|medical|urgent)\\b',
    '\\bbanner\\s+(?:health|urgent|medical|physicians)\\b',
    '\\bintermountain\\s+(?:health|healthcare|medical)\\b',
    '\\bsutter\\s+(?:health|medical|pacific)\\b',
    '\\bbaylor\\s+scott\\b',
    '\\bnorthwell\\s+health\\b',
    '\\bmount\\s+sinai\\b',
    '\\bnyu\\s+langone\\b',
    '\\bmass\\s+general\\b',
    '\\bbrigham\\s+and\\s+women\\b',
    '\\bupmc\\b',
    '\\bnovant\\s+(?:health|medical)\\b',
    '\\bsentara\\b',
    '\\bcorewell\\s+health\\b',
    '\\bspectrum\\s+health\\b',
    '\\bhenry\\s+ford\\s+health\\b',
    '\\bjohns\\s+hopkins\\b',
    '\\bcedars[- ]sinai\\b',
    '\\bstanford\\s+health\\b',
    '\\bucla\\s+health\\b',
    '\\bmemorial\\s+hermann\\b',
    '\\btexas\\s+health\\s+(?:physicians|resources|presbyterian|harris)\\b',
    '\\bmercy\\s+(?:health|clinic|medical|urgent)\\b',
    '\\bpiedmont\\s+(?:healthcare|health|physicians|urgent)\\b',
    '\\bwellstar\\b',
    '\\bgeisinger\\b',
    '\\bmedstar\\b',
    '\\bhackensack\\s+meridian\\b',
    '\\brwjbarnabas\\b',
    '\\bsharp\\s+(?:health|rees|memorial)\\b',
    '\\bscripps\\s+(?:health|clinic|coastal)\\b',
    '\\binova\\s+(?:health|medical|urgent)\\b',
    '\\bochsner\\b',
    '\\bemory\\s+(?:healthcare|clinic|university)\\b',
    '\\bvanderbilt\\s+(?:university|health|medical)\\b',
    '\\btrinity\\s+health\\b',
    '\\bbon\\s+secours\\b',
    '\\bssm\\s+health\\b',
    '\\badvocate\\s+(?:health|aurora|medical)\\b',
    '\\baurora\\s+health\\b',
    '\\ballina\\s+health\\b',
    '\\bhealthpartners\\b',
    '\\bsanford\\s+(?:health|clinic)\\b',
    '\\bveterans\\s+affairs\\b',
    '\\bcounty\\s+(?:health|hospital|department)\\b',
    '\\bbon\\s+secours\\b',
    '\\btrinity\\s+health\\b',
    '\\btenet\\s+health\\b',
    '\\bva\\s+medical\\b',
    '\\bveterans\\s+affairs\\b',
    '\\bdepartment\\s+of\\s+(?:health|veterans)\\b',
    '\\bcounty\\s+health\\b',
    '\\bpublic\\s+health\\s+(?:department|district)\\b',
    '\\bchildren\'?s\\s+hospital\\b',
    '\\bshriners\\b',
    '\\bmethodist\\s+(?:health|hospital)\\b',
    '\\bbaptist\\s+(?:health|hospital)\\b',
    '\\bsaint\\s+lukes?\\s+health\\b',
    '\\bwellstar\\b',
    '\\bgeisinger\\b',
    '\\bochsner\\b',
    '\\bintermountain\\b',
    '\\buchealth\\b',
    '\\bprisma\\s+health\\b',
    '\\borlando\\s+health\\b',
    '\\btexas\\s+health\\s+resources\\b',
    '\\bhenry\\s+ford\\s+health\\b',
    '\\bspectrum\\s+health\\b',
    '\\binova\\s+health\\b',
    '\\bchristus\\s+health\\b',
    '\\bsanford\\s+health\\b',
    '\\bavera\\s+health\\b',
    '\\bfairview\\s+health\\b',
    '\\ballina\\s+health\\b',
    '\\bmulticare\\s+health\\b',
    '\\bpeacehealth\\b',
    '\\bfranciscan\\s+health\\b',
    '\\bpenn\\s+medicine\\b',
    '\\bjefferson\\s+health\\b',
    '\\btemple\\s+health\\b',
    '\\bmedstar\\s+health\\b',
    '\\bemory\\s+healthcare\\b',
    '\\bpiedmont\\s+healthcare\\b',
    '\\buab\\s+health\\b',
    '\\bvanderbilt\\s+(?:health|university)\\b',
    '\\bohs?u\\s+health\\b',
    '\\bamerican\\s+current\\s+care\\b',
    '\\bconcentra\\b',
  ].join('|'),
  'i',
);

export function isExcludedHospitalSystem(orgName, taxonomyCode = '') {
  const code = String(taxonomyCode || '').trim().toUpperCase();
  if (code && EXCLUDED_HOSPITAL_TAXONOMY_PREFIXES.some((p) => code.startsWith(p))) {
    return true;
  }
  const name = String(orgName || '').trim();
  if (!name) return false;
  return EXCLUDED_HOSPITAL_NAME_RE.test(name);
}

function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return d.length === 10 ? d : '';
}

function normText(s) {
  return String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normLegalStem(s) {
  const cleaned = normText(
    String(s || '')
      .replace(/\bP\.?\s*A\.?\b/gi, 'PA')
      .replace(/\bP\.?\s*C\.?\b/gi, 'PC')
      .replace(/\bL\.?\s*L\.?\s*C\.?\b/gi, 'LLC'),
  );
  return cleaned
    .split(' ')
    .filter((w) => w && !LEGAL_SUFFIXES.has(w))
    .slice(0, 3)
    .join(' ');
}

/**
 * Picks a deterministic, stable display parent name anchored on the oldest (founding)
 * clinic registration rather than shortest string (so opening a shorter-named clinic
 * never mutates the display name or external_account_id across weekly runs).
 */
function pickStableParentName(sortedNewestFirst) {
  if (!Array.isArray(sortedNewestFirst) || sortedNewestFirst.length === 0) return '';
  const oldest = sortedNewestFirst[sortedNewestFirst.length - 1];
  return titleCase(oldest.orgName || sortedNewestFirst[0].orgName);
}

/**
 * Normalizes CMS dates (`YYYY-MM-DD`, `MM/DD/YYYY`, `YYYY/MM/DD`, `YYYYMMDD`) to ISO `YYYY-MM-DD`.
 */
export function normalizeIsoDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';

  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const mo = Number(m);
    const da = Number(d);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
    return '';
  }

  const usMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (usMatch) {
    const [, m, d, y] = usMatch;
    const mo = Number(m);
    const da = Number(d);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
    return '';
  }

  const compactMatch = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    const [, y, m, d] = compactMatch;
    const mo = Number(m);
    const da = Number(d);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  return '';
}

/**
 * One-way canonical SHA-256 rollup hash (16 hex chars).
 * Keeps authorized-official rollup keys strictly transient in memory — zero PII written to disk.
 */
export function computeRollupHash(rollupKey, salt = process.env.SA_ROLLUP_HASH_SALT || '') {
  const material = salt ? `${salt}::${rollupKey}` : String(rollupKey || '');
  return crypto.createHash('sha256').update(material, 'utf8').digest('hex').slice(0, 16);
}

/**
 * Computes dynamic rolling 30-day and 90-day de novo site opening metrics from `referenceDate`.
 */
export function computeRecencyMetrics(members, referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const refUtcMs = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const cutoff30d = new Date(refUtcMs - 30 * 86400_000).toISOString().slice(0, 10);
  const cutoff90d = new Date(refUtcMs - 90 * 86400_000).toISOString().slice(0, 10);

  let newSites30d = 0;
  let newSites90d = 0;
  for (const m of members) {
    const d = normalizeIsoDate(m.enumerationDate);
    if (!d) continue;
    if (d >= cutoff30d) newSites30d += 1;
    if (d >= cutoff90d) newSites90d += 1;
  }

  const deNovoSignal =
    newSites30d > 0 ? '30d_opening' : newSites90d > 0 ? '90d_opening' : 'steady';

  return {
    new_sites_30d: newSites30d,
    new_sites_90d: newSites90d,
    de_novo_signal: deNovoSignal,
    cutoff_30d: cutoff30d,
    cutoff_90d: cutoff90d,
  };
}

/** RFC-4180 single-line CSV splitter for streaming multi-GB CMS bulk files. */
export function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function loadPriorSnapshot(snapshotPath) {
  if (!snapshotPath) return null;
  const resolved = path.resolve(snapshotPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Prior snapshot not found: ${resolved}`);
  }
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Prior snapshot must be a JSON object mapping npi -> rollup_hash: ${resolved}`);
  }
  if (parsed.npis && typeof parsed.npis === 'object' && !Array.isArray(parsed.npis)) {
    return parsed.npis;
  }
  if (parsed.snapshots && typeof parsed.snapshots === 'object' && !Array.isArray(parsed.snapshots)) {
    return parsed.snapshots;
  }
  return parsed;
}

export function saveSnapshot(snapshotPath, allOrgs) {
  const resolved = path.resolve(snapshotPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const map = {};
  const npis = [...allOrgs.keys()].sort();
  for (const npi of npis) {
    map[npi] = allOrgs.get(npi).rollupHash;
  }
  fs.writeFileSync(resolved, `${JSON.stringify(map, null, 2)}\n`, 'utf8');
  return resolved;
}

function classifyTaxonomyCode(code, explicitDesc = '') {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (cleanCode && TAXONOMY_CODE_MAP[cleanCode]) {
    const mapped = TAXONOMY_CODE_MAP[cleanCode];
    return {
      category: mapped.category,
      desc: explicitDesc || mapped.desc,
    };
  }
  for (const p of TAXONOMY_PREFIX_MAP) {
    if (cleanCode.startsWith(p.prefix)) {
      return {
        category: p.category,
        desc: explicitDesc || p.desc,
      };
    }
  }
  if (explicitDesc) {
    const upper = explicitDesc.toUpperCase();
    if (upper.includes('BEHAVIOR')) return { category: 'Behavioral Health & ABA', desc: explicitDesc };
    if (upper.includes('PHYSICAL THERAP')) return { category: 'Physical Therapy', desc: explicitDesc };
    if (upper.includes('HOME HEALTH')) return { category: 'Home Health', desc: explicitDesc };
    if (upper.includes('URGENT CARE')) return { category: 'Urgent Care', desc: explicitDesc };
    if (upper.includes('DENT')) return { category: 'Dental Group', desc: explicitDesc };
    if (upper.includes('MENTAL HEALTH') || upper.includes('PSYCHIAT')) {
      return { category: 'Mental Health Clinic', desc: explicitDesc };
    }
    return { category: explicitDesc, desc: explicitDesc };
  }
  return { category: cleanCode || 'Outpatient Healthcare', desc: cleanCode || 'Outpatient Healthcare' };
}

function matchesTaxonomyQueries(code, desc, category, queries) {
  if (!queries || queries.length === 0) return null;
  const normCode = String(code || '').trim().toUpperCase();
  const normDesc = String(desc || '').trim().toUpperCase();
  const normCat = String(category || '').trim().toUpperCase();

  for (const q of queries) {
    const target = String(q.taxonomy || '').trim().toUpperCase();
    const targetCat = String(q.category || '').trim().toUpperCase();
    if (!target) continue;
    if (
      normCode === target ||
      normCode.startsWith(target) ||
      normDesc.includes(target) ||
      normCat.includes(target) ||
      (targetCat && normCat === targetCat)
    ) {
      return q;
    }
  }
  return null;
}

async function fetchNppesPage(taxonomy, state, limit = 200, skip = 0) {
  const params = new URLSearchParams({
    version: '2.1',
    enumeration_type: 'NPI-2',
    taxonomy_description: taxonomy,
    state,
    limit: String(limit),
  });
  if (skip > 0) params.set('skip', String(skip));
  const url = `https://npiregistry.cms.hhs.gov/api/?${params.toString()}`;
  const data = await httpJson(url, { timeoutSec: 20 });
  return Array.isArray(data.results) ? data.results : [];
}

/**
 * Paginates CMS NPPES API v2.1 past the 200-row cap (`skip=0, 200, 400...`) up to `maxPerQuery`.
 */
export async function fetchNppesPaginated(taxonomy, state, maxPerQuery = 600, fetchPageFn = fetchNppesPage) {
  const ceiling = Math.max(1, Math.min(1200, Number(maxPerQuery) || 600));
  const collected = [];
  for (let skip = 0; skip < ceiling; skip += 200) {
    const pageSize = Math.min(200, ceiling - skip);
    let batch;
    try {
      batch = await fetchPageFn(taxonomy, state, pageSize, skip);
    } catch {
      // Stop paginating this query on CMS ceiling/transient error while preserving collected pages
      break;
    }
    if (!Array.isArray(batch) || batch.length === 0) break;
    collected.push(...batch);
    if (batch.length < pageSize) break;
  }
  return collected;
}

/**
 * Streams a CMS NPPES Monthly Bulk Dissemination CSV line-by-line via Node `readline`.
 * Computes one-way `rollupHash` strictly in memory — zero officer names or phones retained.
 */
export async function ingestFromNppesCsv({
  csvPath,
  states = null,
  queries = DEFAULT_TAXONOMIES,
  allTaxonomies = false,
  includeHospitals = false,
  allowMissingAo = false,
}) {
  const resolved = path.resolve(csvPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`CMS NPPES bulk CSV not found: ${resolved}`);
  }

  const stateSet = states && states.length > 0 ? new Set(states) : null;
  const allOrgs = new Map();
  let rowsScanned = 0;

  const rl = readline.createInterface({
    input: fs.createReadStream(resolved, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let idx = null;
  let lineNo = 0;

  const findHeader = (headers, candidates) => {
    for (const c of candidates) {
      const i = headers.indexOf(c);
      if (i !== -1) return i;
    }
    return -1;
  };

  for await (const line of rl) {
    lineNo += 1;
    if (!line) continue;

    if (lineNo === 1) {
      const headers = splitCsvLine(line).map((h) => h.replace(/^\uFEFF/, '').trim().toUpperCase());
      const taxCodeCols = [];
      const taxSwitchCols = [];
      const taxDescCols = [];
      for (let slot = 1; slot <= 15; slot += 1) {
        const ci = headers.indexOf(`HEALTHCARE PROVIDER TAXONOMY CODE_${slot}`);
        const si = headers.indexOf(`HEALTHCARE PROVIDER PRIMARY TAXONOMY SWITCH_${slot}`);
        const di = headers.indexOf(`HEALTHCARE PROVIDER TAXONOMY DESCRIPTION_${slot}`);
        if (ci !== -1 || di !== -1) {
          taxCodeCols.push(ci);
          taxSwitchCols.push(si);
          taxDescCols.push(di);
        }
      }
      if (taxCodeCols.length === 0) {
        const fallbackCode = findHeader(headers, ['TAXONOMY_CODE', 'TAXONOMY CODE', 'PRIMARY_TAXONOMY_CODE']);
        const fallbackDesc = findHeader(headers, ['TAXONOMY_DESCRIPTION', 'TAXONOMY DESCRIPTION', 'PRIMARY_TAXONOMY']);
        if (fallbackCode !== -1 || fallbackDesc !== -1) {
          taxCodeCols.push(fallbackCode);
          taxSwitchCols.push(-1);
          taxDescCols.push(fallbackDesc);
        }
      }

      idx = {
        npi: findHeader(headers, ['NPI', 'NUMBER']),
        entityType: findHeader(headers, ['ENTITY TYPE CODE', 'ENTITY_TYPE_CODE', 'ENUMERATION_TYPE']),
        orgName: findHeader(headers, [
          'PROVIDER ORGANIZATION NAME (LEGAL BUSINESS NAME)',
          'ORGANIZATION_NAME',
          'PROVIDER ORGANIZATION NAME',
        ]),
        locCity: findHeader(headers, [
          'PROVIDER BUSINESS PRACTICE LOCATION ADDRESS CITY NAME',
          'PRACTICE_CITY',
          'CITY',
        ]),
        locState: findHeader(headers, [
          'PROVIDER BUSINESS PRACTICE LOCATION ADDRESS STATE NAME',
          'PRACTICE_STATE',
          'STATE',
        ]),
        mailCity: findHeader(headers, ['PROVIDER BUSINESS MAILING ADDRESS CITY NAME']),
        mailState: findHeader(headers, ['PROVIDER BUSINESS MAILING ADDRESS STATE NAME']),
        enumDate: findHeader(headers, ['PROVIDER ENUMERATION DATE', 'ENUMERATION_DATE']),
        lastUpdated: findHeader(headers, ['LAST UPDATE DATE', 'LAST_UPDATED']),
        deactivationDate: findHeader(headers, ['NPI DEACTIVATION DATE', 'DEACTIVATION_DATE']),
        reactivationDate: findHeader(headers, ['NPI REACTIVATION DATE', 'REACTIVATION_DATE']),
        status: findHeader(headers, ['STATUS']),
        aoFirst: findHeader(headers, ['AUTHORIZED OFFICIAL FIRST NAME', 'AUTHORIZED_OFFICIAL_FIRST_NAME']),
        aoLast: findHeader(headers, ['AUTHORIZED OFFICIAL LAST NAME', 'AUTHORIZED_OFFICIAL_LAST_NAME']),
        aoPhone: findHeader(headers, [
          'AUTHORIZED OFFICIAL TELEPHONE NUMBER',
          'AUTHORIZED_OFFICIAL_TELEPHONE_NUMBER',
        ]),
        taxCodeCols,
        taxSwitchCols,
        taxDescCols,
      };
      continue;
    }

    if (!idx || idx.npi === -1 || idx.orgName === -1) break;
    rowsScanned += 1;

    const cols = splitCsvLine(line);
    const entityType = idx.entityType >= 0 ? String(cols[idx.entityType] || '').trim().toUpperCase() : '2';
    if (entityType !== '2' && entityType !== 'NPI-2') continue;

    if (idx.status >= 0) {
      const status = String(cols[idx.status] || '').trim().toUpperCase();
      if (status && status !== 'A') continue;
    }

    const deactDate = idx.deactivationDate >= 0 ? normalizeIsoDate(cols[idx.deactivationDate]) : '';
    if (deactDate) {
      const reactDate = idx.reactivationDate >= 0 ? normalizeIsoDate(cols[idx.reactivationDate]) : '';
      if (!reactDate || reactDate < deactDate) continue;
    }

    const npi = String(cols[idx.npi] || '').trim();
    const orgName = String(cols[idx.orgName] || '').trim();
    const city = String(
      (idx.locCity >= 0 ? cols[idx.locCity] : '') || (idx.mailCity >= 0 ? cols[idx.mailCity] : ''),
    ).trim();
    const state = String(
      (idx.locState >= 0 ? cols[idx.locState] : '') || (idx.mailState >= 0 ? cols[idx.mailState] : ''),
    )
      .trim()
      .toUpperCase();

    if (!npi || !orgName || !city || !state) continue;
    if (stateSet && !stateSet.has(state)) continue;

    // Transient officer fields — hashed immediately and never attached to output records
    const aoFirst = idx.aoFirst >= 0 ? String(cols[idx.aoFirst] || '').trim() : '';
    const aoLast = idx.aoLast >= 0 ? String(cols[idx.aoLast] || '').trim() : '';
    const aoPhone = idx.aoPhone >= 0 ? normPhone(cols[idx.aoPhone]) : '';
    const hasAo = Boolean(aoFirst && aoLast && aoPhone);
    if (!hasAo && !allowMissingAo) continue;

    // Pick primary taxonomy (or first populated taxonomy slot)
    let primaryCode = '';
    let primaryDesc = '';
    let matchedQuery = null;
    let firstCode = '';
    let firstDesc = '';

    for (let s = 0; s < idx.taxCodeCols.length; s += 1) {
      const cIdx = idx.taxCodeCols[s];
      const sIdx = idx.taxSwitchCols[s];
      const dIdx = idx.taxDescCols[s];
      const code = cIdx >= 0 ? String(cols[cIdx] || '').trim().toUpperCase() : '';
      const desc = dIdx >= 0 ? String(cols[dIdx] || '').trim() : '';
      const sw = sIdx >= 0 ? String(cols[sIdx] || '').trim().toUpperCase() : '';
      if (!code && !desc) continue;

      if (!firstCode && !firstDesc) {
        firstCode = code;
        firstDesc = desc;
      }
      if (sw === 'Y' && !primaryCode && !primaryDesc) {
        primaryCode = code;
        primaryDesc = desc;
      }

      if (!allTaxonomies && !matchedQuery) {
        const cls = classifyTaxonomyCode(code, desc);
        const hit = matchesTaxonomyQueries(code, cls.desc, cls.category, queries);
        if (hit) {
          matchedQuery = hit;
          primaryCode = primaryCode || code;
          primaryDesc = primaryDesc || cls.desc;
        }
      }
    }

    if (!primaryCode && !primaryDesc) {
      primaryCode = firstCode;
      primaryDesc = firstDesc;
    }

    const classified = classifyTaxonomyCode(primaryCode, primaryDesc);
    if (!allTaxonomies && !matchedQuery) {
      matchedQuery = matchesTaxonomyQueries(primaryCode, classified.desc, classified.category, queries);
      if (!matchedQuery) continue;
    }

    if (!includeHospitals && isExcludedHospitalSystem(orgName, primaryCode)) continue;

    const rollupKey = hasAo
      ? `${normText(`${aoFirst} ${aoLast}`)}::${aoPhone}`
      : `stem::${normLegalStem(orgName)}::${state}`;
    const rollupHash = computeRollupHash(rollupKey);

    allOrgs.set(npi, {
      npi,
      orgName,
      category: matchedQuery ? matchedQuery.category : classified.category,
      taxonomyCode: primaryCode,
      taxonomyDesc: classified.desc,
      rollupHash,
      city,
      state,
      enumerationDate: idx.enumDate >= 0 ? normalizeIsoDate(cols[idx.enumDate]) : '',
      lastUpdated: idx.lastUpdated >= 0 ? normalizeIsoDate(cols[idx.lastUpdated]) : '',
    });
  }

  return { allOrgs, rowsScanned };
}

/**
 * Rolls up active Type-2 NPIs into multi-site corporate parent accounts with rolling 30/90d
 * de novo signals and zero-PII ownership-change detection against a prior snapshot.
 */
export function buildParentGroups(
  allOrgs,
  {
    minSites = 2,
    priorSnapshot = null,
    referenceDate = new Date(),
    includeHospitals = false,
    minCoherence = 0.35,
  } = {},
) {
  // Deterministic parent rollup by one-way rollup_hash (zero raw PII stored)
  const clusters = new Map();
  for (const rec of allOrgs.values()) {
    if (!includeHospitals && isExcludedHospitalSystem(rec.orgName, rec.taxonomyCode)) continue;
    if (!clusters.has(rec.rollupHash)) clusters.set(rec.rollupHash, []);
    clusters.get(rec.rollupHash).push(rec);
  }

  // Second-pass merge by shared normalized legal entity stem
  const mergedByStem = new Map();
  for (const members of clusters.values()) {
    if (members.length < minSites) continue;
    const stem = normLegalStem(members[0].orgName);
    if (!stem) continue;
    if (!mergedByStem.has(stem)) mergedByStem.set(stem, new Map());
    const bucket = mergedByStem.get(stem);
    for (const m of members) bucket.set(m.npi, m);
  }

  const groups = [];
  for (const memberMap of mergedByStem.values()) {
    const members = [...memberMap.values()];
    if (members.length < minSites) continue;

    const sorted = [...members].sort(
      (a, b) =>
        (b.enumerationDate || '').localeCompare(a.enumerationDate || '') ||
        String(a.npi).localeCompare(String(b.npi)),
    );
    // Guard against third-party billing agencies while keeping legitimate multi-brand MSOs
    const distinctRollupHashes = new Set(members.map((m) => m.rollupHash));
    const anchorTokens = new Set(
      normText(sorted[0].orgName)
        .split(' ')
        .filter((w) => w.length > 2 && !SKIP_COHERENCE_TOKENS.has(w)),
    );
    if (anchorTokens.size > 0 && distinctRollupHashes.size > 1) {
      const coherent = members.filter((m) =>
        normText(m.orgName)
          .split(' ')
          .some((t) => anchorTokens.has(t)),
      ).length;
      if (coherent / members.length < minCoherence) continue;
    }

    const operatingStates = [...new Set(members.map((m) => m.state))].sort();
    const hq = sorted[sorted.length - 1];
    const newestOpening = sorted[0].enumerationDate || '';
    const oldestOpening = hq.enumerationDate || '';
    const parentName = pickStableParentName(sorted);
    if (!includeHospitals && isExcludedHospitalSystem(parentName, sorted[0].taxonomyCode)) continue;

    // Majority specialty across linked clinics
    const catCounts = new Map();
    for (const m of members) catCounts.set(m.category, (catCounts.get(m.category) || 0) + 1);
    const specialty = [...catCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];

    // Dynamic rolling 30/90-day de novo opening detection
    const recency = computeRecencyMetrics(members, referenceDate);

    // Zero-PII MSO/PE ownership-change detection against prior `{ npi: rollup_hash }` snapshot
    let ownershipChangedSites = 0;
    if (priorSnapshot) {
      for (const m of members) {
        const priorHash = priorSnapshot[m.npi];
        if (priorHash && priorHash !== m.rollupHash) {
          ownershipChangedSites += 1;
        }
      }
    }
    const ownershipChangeDetected = ownershipChangedSites > 0;

    // Canonical cluster-level rollup_hash (16 hex chars, zero PII)
    const distinctHashes = [...new Set(members.map((m) => m.rollupHash))].sort();
    const clusterRollupHash =
      distinctHashes.length === 1
        ? distinctHashes[0]
        : crypto.createHash('sha256').update(distinctHashes.join('|'), 'utf8').digest('hex').slice(0, 16);

    const signalEvents = [];
    if (ownershipChangeDetected) signalEvents.push('ownership_rollup_changed');
    if (recency.de_novo_signal === '30d_opening') {
      signalEvents.push('de_novo_clinic_30d');
    } else if (recency.de_novo_signal === '90d_opening') {
      signalEvents.push('de_novo_clinic_90d');
    }
    if (operatingStates.length >= 2) signalEvents.push('multi_state_footprint');
    if (members.length >= 10) signalEvents.push('enterprise_multi_site');

    const recencyBonus =
      recency.de_novo_signal === '30d_opening' ? 10 : recency.de_novo_signal === '90d_opening' ? 6 : 0;
    const ownershipBonus = ownershipChangeDetected ? 10 : 0;
    const priorityScore = Math.min(98, 68 + Math.min(18, members.length * 2) + recencyBonus + ownershipBonus);

    const factParts = [
      `${parentName} operates ${members.length} active registered clinical locations across ${operatingStates.join(', ')} (${specialty}; newest site registered ${newestOpening || 'active'}).`,
    ];
    if (recency.new_sites_30d > 0) {
      factParts.push(
        `Added ${recency.new_sites_30d} de novo site${recency.new_sites_30d === 1 ? '' : 's'} in the last 30 days.`,
      );
    } else if (recency.new_sites_90d > 0) {
      factParts.push(
        `Added ${recency.new_sites_90d} de novo site${recency.new_sites_90d === 1 ? '' : 's'} in the last 90 days.`,
      );
    }
    if (ownershipChangeDetected) {
      factParts.push(
        `Ownership rollup change detected across ${ownershipChangedSites} registered NPI${ownershipChangedSites === 1 ? '' : 's'} versus prior CMS snapshot.`,
      );
    }

    groups.push({
      external_account_id: `sa_nppes_${clusterRollupHash}`,
      company_name: parentName,
      domain: '',
      city: titleCase(hq.city),
      state: hq.state,
      locations: members.length,
      source_url: `https://npiregistry.cms.hhs.gov/provider-view/${sorted[0].npi}`,
      raw_fact: factParts.join(' '),
      priority_score: priorityScore,
      specialty,
      primary_taxonomy: sorted[0].taxonomyDesc,
      newest_opening_date: newestOpening,
      oldest_clinic_date: oldestOpening,
      new_sites_30d: recency.new_sites_30d,
      new_sites_90d: recency.new_sites_90d,
      de_novo_signal: recency.de_novo_signal,
      ownership_change_detected: ownershipChangeDetected,
      signal_events: signalEvents,
      rollup_hash: clusterRollupHash,
      linked_states: operatingStates.join('; '),
      primary_registry_id: sorted[0].npi,
    });
  }

  groups.sort(
    (a, b) =>
      b.priority_score - a.priority_score ||
      Number(b.ownership_change_detected) - Number(a.ownership_change_detected) ||
      b.new_sites_30d - a.new_sites_30d ||
      b.locations - a.locations ||
      b.newest_opening_date.localeCompare(a.newest_opening_date),
  );

  return groups;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_healthcare_nppes.mjs --out <seed.csv> [--nppes-csv=<bulk.csv>] [--states TX,FL,OH,NC] [--taxonomy "Behavior Analyst,Urgent Care"] [--all-taxonomies] [--max-per-query 600] [--min-sites 2] [--limit 50] [--prior-snapshot=<prev.json>] [--save-snapshot=<curr.json>] [--out-json=<seed.json>]',
    );
    process.exit(1);
  }

  const isBulkCsv = Boolean(args['nppes-csv']);
  const states = args.states
    ? String(args.states)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z]{2}$/.test(s))
    : isBulkCsv
      ? []
      : ['TX', 'FL', 'OH', 'NC', 'GA', 'CO'];

  const queries = args.taxonomy
    ? String(args.taxonomy)
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => ({ category: t, taxonomy: t }))
    : DEFAULT_TAXONOMIES;

  const minSites = Math.max(1, Number.parseInt(String(args['min-sites'] || '2'), 10) || 2);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '50'), 10) || 50);
  const maxPerQuery = Math.max(1, Number.parseInt(String(args['max-per-query'] || '600'), 10) || 600);
  const allTaxonomies = Boolean(args['all-taxonomies']);
  const includeHospitals = Boolean(args['include-hospitals']);
  const allowMissingAo = Boolean(args['allow-missing-ao']);
  const minCoherence = args['min-coherence'] !== undefined ? Number(args['min-coherence']) : 0.35;
  const priorSnapshot = args['prior-snapshot'] ? loadPriorSnapshot(String(args['prior-snapshot'])) : null;

  let allOrgs = new Map();
  let csvRowsScanned = 0;

  if (isBulkCsv) {
    const bulk = await ingestFromNppesCsv({
      csvPath: String(args['nppes-csv']),
      states,
      queries,
      allTaxonomies,
      includeHospitals,
      allowMissingAo,
    });
    allOrgs = bulk.allOrgs;
    csvRowsScanned = bulk.rowsScanned;
  } else {
    const tasks = [];
    for (const q of queries) {
      for (const st of states) tasks.push({ ...q, state: st });
    }

    // Polite concurrency (4 concurrent paginated query streams against CMS NPPES API v2.1)
    for (let i = 0; i < tasks.length; i += 4) {
      const slice = tasks.slice(i, i + 4);
      await Promise.all(
        slice.map(async (t) => {
          try {
            const rows = await fetchNppesPaginated(t.taxonomy, t.state, maxPerQuery);
            for (const r of rows) {
              const npi = String(r.number || '').trim();
              const basic = r.basic || {};
              if (basic.status !== 'A') continue;
              const orgName = String(basic.organization_name || '').trim();
              const aoFirst = String(basic.authorized_official_first_name || '').trim();
              const aoLast = String(basic.authorized_official_last_name || '').trim();
              const aoPhone = normPhone(basic.authorized_official_telephone_number);
              const hasAo = Boolean(aoFirst && aoLast && aoPhone);
              if (!npi || !orgName || (!hasAo && !allowMissingAo)) continue;

              const addrs = r.addresses || [];
              const loc = addrs.find((a) => a.address_purpose === 'LOCATION') || addrs[0] || {};
              const city = String(loc.city || '').trim();
              const state = String(loc.state || t.state).trim().toUpperCase();
              if (!city || !state) continue;

              const taxes = r.taxonomies || [];
              const primaryTax = taxes.find((x) => x.primary) || taxes[0] || {};
              if (!includeHospitals && isExcludedHospitalSystem(orgName, primaryTax.code || '')) continue;

              // Transient officer rollup key hashed immediately — never persisted
              const rollupKey = hasAo
                ? `${normText(`${aoFirst} ${aoLast}`)}::${aoPhone}`
                : `stem::${normLegalStem(orgName)}::${state}`;
              const rollupHash = computeRollupHash(rollupKey);

              allOrgs.set(npi, {
                npi,
                orgName,
                category: t.category,
                taxonomyCode: primaryTax.code || '',
                taxonomyDesc: primaryTax.desc || t.taxonomy,
                rollupHash,
                city,
                state,
                enumerationDate: normalizeIsoDate(basic.enumeration_date),
                lastUpdated: normalizeIsoDate(basic.last_updated),
              });
            }
          } catch {
            // continue on transient CMS error
          }
        }),
      );
    }
  }

  let savedSnapshotPath = null;
  if (args['save-snapshot']) {
    savedSnapshotPath = saveSnapshot(String(args['save-snapshot']), allOrgs);
  }

  const groups = buildParentGroups(allOrgs, {
    minSites,
    priorSnapshot,
    referenceDate: new Date(),
    includeHospitals,
    minCoherence,
  });

  const selected = groups.slice(0, limit);
  const headers = [
    'external_account_id',
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'specialty',
    'primary_taxonomy',
    'newest_opening_date',
    'oldest_clinic_date',
    'new_sites_30d',
    'new_sites_90d',
    'de_novo_signal',
    'ownership_change_detected',
    'signal_events',
    'rollup_hash',
    'linked_states',
    'primary_registry_id',
  ];

  const csvRows = selected.map((g) => ({
    ...g,
    ownership_change_detected: g.ownership_change_detected ? 'true' : 'false',
    signal_events: Array.isArray(g.signal_events) ? g.signal_events.join('; ') : '',
  }));

  const outPath = writeCanonicalCsv(args.out, headers, csvRows);

  let outJsonPath = null;
  if (args['out-json']) {
    outJsonPath = path.resolve(String(args['out-json']));
    fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
    fs.writeFileSync(outJsonPath, `${JSON.stringify(selected, null, 2)}\n`, 'utf8');
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'healthcare_nppes',
        mode: isBulkCsv ? 'bulk_csv' : 'api_v2',
        ...(isBulkCsv ? { csv_rows_streamed: csvRowsScanned } : { max_per_query: maxPerQuery }),
        raw_type2_npis_scanned: allOrgs.size,
        multi_site_groups_found: groups.length,
        ownership_changes_detected: groups.filter((g) => g.ownership_change_detected).length,
        de_novo_30d_groups: groups.filter((g) => g.de_novo_signal === '30d_opening').length,
        de_novo_90d_groups: groups.filter((g) => g.de_novo_signal === '90d_opening').length,
        rows_written: selected.length,
        out_csv: outPath,
        ...(outJsonPath ? { out_json: outJsonPath } : {}),
        ...(savedSnapshotPath ? { snapshot_saved: savedSnapshotPath } : {}),
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Healthcare NPPES ingestor failed:', err.message);
    process.exit(1);
  });
}
