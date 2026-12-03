#!/usr/bin/env node
/**
 * Sales Autonomy — Live Healthcare Multi-Site Group Ingestor (CMS NPPES API v2.1)
 *
 * Fetches active Type-2 (Organization) NPIs directly from official CMS NPPES Registry API
 * and deterministically groups multi-site clinic parents in memory.
 *
 * STRICT ENTITY-ONLY PRIVACY GUARD:
 *   - Authorized Official name & phone are used ONLY in memory as a mathematical rollup key
 *     to merge multi-site clinic LLCs under one parent company.
 *   - ZERO personal names, phones, or emails are ever written to output CSV.
 *
 * Usage:
 *   node pipelines/ingestors/ingest_healthcare_nppes.mjs \
 *     --states TX,FL,OH,NC \
 *     --taxonomy "Behavior Analyst,Physical Therapist,Urgent Care,Home Health" \
 *     --min-sites 2 \
 *     --limit 40 \
 *     --out ./out/seed_healthcare.csv
 */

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

const LEGAL_SUFFIXES = new Set([
  'LLC', 'LLP', 'LP', 'PC', 'PA', 'PLLC', 'INC', 'CORP', 'CORPORATION',
  'COMPANY', 'CO', 'LTD', 'LIMITED', 'PARTNERSHIP', 'THE', 'OF', 'P', 'A',
]);

const SKIP_COHERENCE_TOKENS = new Set([
  'LLC', 'INC', 'CORP', 'PLLC', 'PC', 'PA', 'THE', 'AND', 'FOR', 'OF', 'CENTER', 'CLINIC', 'HEALTH', 'CARE', 'SERVICES', 'GROUP',
]);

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

function pickCleanParentName(names) {
  const sorted = [...names].sort((a, b) => a.length - b.length);
  return titleCase(sorted[0]);
}

async function fetchNppesBatch(taxonomy, state, limit = 200) {
  const params = new URLSearchParams({
    version: '2.1',
    enumeration_type: 'NPI-2',
    taxonomy_description: taxonomy,
    state,
    limit: String(limit),
  });
  const url = `https://npiregistry.cms.hhs.gov/api/?${params.toString()}`;
  const data = await httpJson(url, { timeoutSec: 20 });
  return Array.isArray(data.results) ? data.results : [];
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_healthcare_nppes.mjs --out <seed.csv> [--states TX,FL,OH,NC] [--taxonomy "Behavior Analyst,Urgent Care"] [--min-sites 2] [--limit 40]',
    );
    process.exit(1);
  }

  const states = (args.states ? String(args.states) : 'TX,FL,OH,NC,GA,CO')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]{2}$/.test(s));

  const queries = args.taxonomy
    ? String(args.taxonomy)
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => ({ category: t, taxonomy: t }))
    : DEFAULT_TAXONOMIES;

  const minSites = Math.max(1, Number.parseInt(String(args['min-sites'] || '2'), 10) || 2);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '50'), 10) || 50);

  const allOrgs = new Map();
  const tasks = [];
  for (const q of queries) {
    for (const st of states) tasks.push({ ...q, state: st });
  }

  // Polite batches of 6 concurrent requests to CMS NPPES API
  for (let i = 0; i < tasks.length; i += 6) {
    const slice = tasks.slice(i, i + 6);
    await Promise.all(
      slice.map(async (t) => {
        try {
          const rows = await fetchNppesBatch(t.taxonomy, t.state, 200);
          for (const r of rows) {
            const npi = String(r.number || '').trim();
            const basic = r.basic || {};
            if (basic.status !== 'A') continue;
            const orgName = String(basic.organization_name || '').trim();
            const aoFirst = String(basic.authorized_official_first_name || '').trim();
            const aoLast = String(basic.authorized_official_last_name || '').trim();
            const aoPhone = normPhone(basic.authorized_official_telephone_number);
            if (!npi || !orgName || !aoFirst || !aoLast || !aoPhone) continue;

            const addrs = r.addresses || [];
            const loc = addrs.find((a) => a.address_purpose === 'LOCATION') || addrs[0] || {};
            const city = String(loc.city || '').trim();
            const state = String(loc.state || t.state).trim().toUpperCase();
            if (!city || !state) continue;

            const taxes = r.taxonomies || [];
            const primaryTax = taxes.find((x) => x.primary) || taxes[0] || {};

            allOrgs.set(npi, {
              npi,
              orgName,
              category: t.category,
              taxonomyCode: primaryTax.code || '',
              taxonomyDesc: primaryTax.desc || t.taxonomy,
              // Internal-only rollup key (NEVER written to output)
              rollupKey: `${normText(`${aoFirst} ${aoLast}`)}::${aoPhone}`,
              city,
              state,
              enumerationDate: basic.enumeration_date || '',
              lastUpdated: basic.last_updated || '',
            });
          }
        } catch {
          // continue on transient CMS error
        }
      }),
    );
  }

  // Deterministic parent rollup by shared corporate officer key
  const clusters = new Map();
  for (const rec of allOrgs.values()) {
    if (!clusters.has(rec.rollupKey)) clusters.set(rec.rollupKey, []);
    clusters.get(rec.rollupKey).push(rec);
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

    const sorted = [...members].sort((a, b) => (b.enumerationDate || '').localeCompare(a.enumerationDate || ''));
    // Guard against third-party billing agencies by checking brand token coherence
    const anchorTokens = new Set(
      normText(sorted[0].orgName)
        .split(' ')
        .filter((w) => w.length > 2 && !SKIP_COHERENCE_TOKENS.has(w)),
    );
    if (anchorTokens.size > 0) {
      const coherent = members.filter((m) =>
        normText(m.orgName)
          .split(' ')
          .some((t) => anchorTokens.has(t)),
      ).length;
      if (coherent / members.length < 0.5) continue;
    }

    const operatingStates = [...new Set(members.map((m) => m.state))].sort();
    const hq = sorted[sorted.length - 1];
    const newestOpening = sorted[0].enumerationDate || '';
    const oldestOpening = hq.enumerationDate || '';
    const parentName = pickCleanParentName(members.map((m) => m.orgName));

    // Majority specialty across linked clinics
    const catCounts = new Map();
    for (const m of members) catCounts.set(m.category, (catCounts.get(m.category) || 0) + 1);
    const specialty = [...catCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];

    const isRecent = newestOpening >= '2024-01-01';
    const priorityScore = Math.min(98, 70 + Math.min(20, members.length * 2) + (isRecent ? 8 : 0));

    groups.push({
      company_name: parentName,
      domain: '',
      city: titleCase(hq.city),
      state: hq.state,
      locations: members.length,
      source_url: `https://npiregistry.cms.hhs.gov/provider-view/${sorted[0].npi}`,
      raw_fact: `${parentName} operates ${members.length} active registered clinical locations across ${operatingStates.join(', ')} (${specialty}; newest site registered ${newestOpening || 'active'}).`,
      priority_score: priorityScore,
      specialty,
      primary_taxonomy: sorted[0].taxonomyDesc,
      newest_opening_date: newestOpening,
      oldest_clinic_date: oldestOpening,
      linked_states: operatingStates.join('; '),
      primary_registry_id: sorted[0].npi,
    });
  }

  groups.sort(
    (a, b) =>
      b.priority_score - a.priority_score ||
      b.locations - a.locations ||
      b.newest_opening_date.localeCompare(a.newest_opening_date),
  );

  const selected = groups.slice(0, limit);
  const headers = [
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
    'linked_states',
    'primary_registry_id',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, selected);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'healthcare_nppes',
        raw_type2_npis_scanned: allOrgs.size,
        multi_site_groups_found: groups.length,
        rows_written: selected.length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Healthcare NPPES ingestor failed:', err.message);
  process.exit(1);
});
