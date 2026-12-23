#!/usr/bin/env node
/**
 * Sales Autonomy — Live Commercial Fleets Ingestor (U.S. DOT FMCSA Motor Carrier Census)
 *
 * Queries zero-auth live DOT Socrata dataset (`az4n-8mr2`) with:
 *   - Numeric `power_units::number` filtering (replaces broken letter-band table so
 *     fleets >23 trucks up to 10,000+ trucks query accurately)
 *   - Accurate DOT `fleetsize` band mapping (`F=12-14 .. Z=5002+`) exported for reference
 *   - `$offset` pagination scaling cleanly past 1,000 rows
 *   - Real cargo classifications, operation class, multi-state HQ/mailing signals,
 *     and immutable `external_account_id` anchored on USDOT number
 *
 * Strictly corporate/entity-only: extracts corporate domain if present in business filing,
 * and NEVER writes personal emails, phone numbers, or individual officer names.
 *
 * Usage:
 *   node pipelines/ingestors/ingest_fleets_fmcsa.mjs \
 *     --min-units 15 --max-units 250 --states TX,OH,IL,GA --limit 50 --out ./out/seed_fleets.csv
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { httpJson } from '../lib/http_client.mjs';
import {
  extractCorporateDomainFromEmail,
  parseCliArgs,
  titleCase,
  writeCanonicalCsv,
} from './csv_utils.mjs';

// Live-verified official DOT FMCSA `fleetsize` bands on dataset `az4n-8mr2`
export const FMCSA_FLEETSIZE_BANDS = [
  { code: 'B', min: 2, max: 3 },
  { code: 'C', min: 4, max: 6 },
  { code: 'D', min: 7, max: 8 },
  { code: 'E', min: 9, max: 11 },
  { code: 'F', min: 12, max: 14 },
  { code: 'G', min: 15, max: 17 },
  { code: 'H', min: 18, max: 19 },
  { code: 'I', min: 20, max: 23 },
  { code: 'J', min: 24, max: 28 },
  { code: 'K', min: 29, max: 32 },
  { code: 'L', min: 33, max: 38 },
  { code: 'M', min: 39, max: 44 },
  { code: 'N', min: 45, max: 55 },
  { code: 'O', min: 56, max: 75 },
  { code: 'P', min: 76, max: 100 },
  { code: 'Q', min: 101, max: 200 },
  { code: 'R', min: 201, max: 300 },
  { code: 'S', min: 301, max: 400 },
  { code: 'T', min: 401, max: 550 },
  { code: 'U', min: 551, max: 997 },
  { code: 'V', min: 998, max: 2000 },
  { code: 'W', min: 2001, max: 3000 },
  { code: 'X', min: 3001, max: 4000 },
  { code: 'Y', min: 4001, max: 5000 },
  { code: 'Z', min: 5001, max: 999999 },
];

export function selectFleetSizeBandCodes(minUnits, maxUnits) {
  return FMCSA_FLEETSIZE_BANDS
    .filter((b) => b.max >= minUnits && b.min <= maxUnits)
    .map((b) => b.code);
}

// Deterministic non-commercial fleet exclusion filter:
// blocks school districts, ISDs, public schools, city/county/state/federal agencies,
// municipal/public transit authorities, and .edu/.gov/.mil/.k12./ISD domains.
export const EXCLUDED_NON_COMMERCIAL_CLASSDEF_RE =
  /\b(?:LOCAL|STATE|FEDERAL)\s+GOVERNMENT\b/i;

export const EXCLUDED_NON_COMMERCIAL_DOMAIN_RE = new RegExp(
  [
    '\\.(?:edu|gov|mil)$',
    '(?:^|\\.)k12\\.',
    '\\.(?:state|ci|co|city|county)\\.[a-z]{2}\\.us$',
    '(?:^|[a-z0-9-])c?isd\\d*\\.(?:us|org|net)$',
    '^isd\\d+\\.(?:us|org|net)$',
  ].join('|'),
  'i',
);

export const EXCLUDED_NON_COMMERCIAL_NAME_RE = new RegExp(
  [
    // School districts, ISDs, public K-12 schools, school boards, public universities/colleges
    '\\bschool\\s+district\\b',
    '\\bindependent\\s+school\\b',
    '\\bunified\\s+school\\b',
    '\\bconsolidated\\s+school\\b',
    '\\bpublic\\s+schools?\\b',
    '\\b(?:county|city|parish|township|municipal)\\s+schools?\\b',
    '\\bschool\\s+board\\b',
    '\\bboard\\s+of\\s+education\\b',
    '\\bdepartment\\s+of\\s+education\\b',
    '\\b(?:elementary|middle|high|charter)\\s+school\\b',
    '\\bc?isd\\d*\\b',
    '\\b(?:public|state)\\s+university\\b',
    '\\buniversity\\s+of\\b',
    '\\bcommunity\\s+college\\b',
    '\\bstate\\s+college\\b',

    // City / county / state / federal / municipal government agencies
    '^\\s*(?:the\\s+)?(?:city|county|town|village|borough|township|parish|municipality|state|commonwealth)\\s+of\\b',
    '\\b(?:city|county|state|federal|municipal)\\s+(?:government|agency|department|dept\\.?|public\\s+works|utilities|utility|water|sewer|sanitation|road|highway|fleet\\s+services|sheriff|police|fire\\s+department|parks?)\\b',
    '\\bdepartment\\s+of\\s+(?:transportation|public\\s+works|corrections|health|defense|interior|agriculture|energy|homeland\\s+security|general\\s+services|natural\\s+resources|motor\\s+vehicles|fish\\s+and\\s+wildlife|forestry|environmental)\\b',
    '\\bdept\\.?\\s+of\\s+(?:transportation|public\\s+works|corrections|health|defense|general\\s+services)\\b',
    '\\b(?:txdot|caltrans|penndot)\\b',
    '\\b(?:u\\.?s\\.?|united\\s+states)\\s+(?:government|department\\s+of|postal\\s+service|army|navy|air\\s+force|marine\\s+corps|coast\\s+guard|forest\\s+service|national\\s+guard)\\b',
    '\\b(?:fire|water|sewer|irrigation|sanitation|reclamation|conservation|park|hospital|library)\\s+district\\b',
    '\\bmunicipal\\s+(?:utility|utilities|water|power|light|services|corporation|fleet)\\b',
    '\\bpublic\\s+works\\s+(?:department|dept\\.?|agency|division)\\b',

    // Municipal / regional / public transit & public infrastructure authorities
    '\\b(?:municipal|public|mass|rapid)\\s+transit\\b',
    '\\btransit\\s+(?:authority|district|agency|commission|board|system)\\b',
    '\\bpublic\\s+transportation\\s+(?:authority|district|agency|commission|system)\\b',
    '\\b(?:regional|metropolitan|metro|state|county|city|municipal)\\s+transportation\\s+(?:authority|district|commission|agency|board|department)\\b',
    '\\b(?:housing|water|sewer|port|airport|turnpike|bridge|toll|highway|solid\\s+waste|sanitation|utility|parking|redevelopment|river(?:\\s+and\\s+bay)?)\\s+authority\\b',
  ].join('|'),
  'i',
);

function normalizeHostForExclusion(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^mailto:/, '')
    .replace(/^.*@/, '')
    .replace(/^https?:\/\//, '')
    .split(/[/?#:]/)[0]
    .replace(/^www\./, '')
    .replace(/\.+$/, '');
}

export function isExcludedNonCommercialFleet(
  input,
  legacyDbaName = '',
  legacyDomain = '',
  legacyClassdef = '',
) {
  let legalName = '';
  let dbaName = '';
  let domain = '';
  let classdef = '';

  if (input && typeof input === 'object') {
    legalName = String(input.legalName ?? input.legal_name ?? input.company_name ?? '').trim();
    dbaName = String(input.dbaName ?? input.dba_name ?? '').trim();
    const rawDomain = String(input.domain ?? '').trim();
    const rawEmail = String(input.email_address ?? input.email ?? '').trim();
    domain = rawDomain || rawEmail;
    classdef = String(input.classdef ?? input.carrier_operation ?? '').trim();
  } else {
    legalName = String(input || '').trim();
    dbaName = String(legacyDbaName || '').trim();
    domain = String(legacyDomain || '').trim();
    classdef = String(legacyClassdef || '').trim();
  }

  if (classdef && EXCLUDED_NON_COMMERCIAL_CLASSDEF_RE.test(classdef)) {
    return true;
  }

  const host = normalizeHostForExclusion(domain);
  if (host && EXCLUDED_NON_COMMERCIAL_DOMAIN_RE.test(host)) {
    return true;
  }

  if (legalName && EXCLUDED_NON_COMMERCIAL_NAME_RE.test(legalName)) {
    return true;
  }
  if (dbaName && EXCLUDED_NON_COMMERCIAL_NAME_RE.test(dbaName)) {
    return true;
  }

  return false;
}

const CARGO_FIELDS = [
  ['crgo_genfreight', 'General Freight'],
  ['crgo_coldfood', 'Refrigerated Food'],
  ['crgo_produce', 'Fresh Produce'],
  ['crgo_bldgmat', 'Building Materials'],
  ['crgo_machlrg', 'Large Machinery'],
  ['crgo_metalsheet', 'Metal / Coils'],
  ['crgo_intermodal', 'Intermodal Containers'],
  ['crgo_chem', 'Chemicals'],
  ['crgo_liqgas', 'Liquids / Gases'],
  ['crgo_oilfield', 'Oilfield Equipment'],
  ['crgo_construct', 'Construction'],
  ['crgo_drybulk', 'Dry Bulk'],
  ['crgo_household', 'Household Goods'],
  ['crgo_motoveh', 'Motor Vehicles'],
  ['crgo_beverages', 'Beverages'],
  ['crgo_paperprod', 'Paper Products'],
  ['crgo_farmsupp', 'Farm Supplies'],
  ['crgo_grainfeed', 'Grain / Feed'],
  ['crgo_livestock', 'Livestock'],
  ['crgo_garbage', 'Waste / Refuse'],
];

function extractCargoTypes(row) {
  const tags = [];
  for (const [col, label] of CARGO_FIELDS) {
    const val = String(row[col] || '').trim().toUpperCase();
    if (val === 'X' || val === 'Y' || val === '1' || val === 'TRUE') {
      tags.push(label);
    }
  }
  return tags.slice(0, 5);
}

function formatMcsDate(raw) {
  const s = String(raw || '').trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s.slice(0, 10);
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_fleets_fmcsa.mjs --out <seed.csv> [--min-units 15] [--max-units 500] [--states TX,OH,IL] [--limit 50]',
    );
    process.exit(1);
  }

  const minUnits = Math.max(1, Number.parseInt(String(args['min-units'] || '15'), 10) || 15);
  const maxUnits = Math.max(minUnits, Number.parseInt(String(args['max-units'] || '500'), 10) || 500);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '50'), 10) || 50);
  const states = args.states
    ? String(args.states)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z]{2}$/.test(s))
    : [];

  const clauses = [
    "status_code='A'",
    'power_units IS NOT NULL',
    `power_units::number>=${minUnits}`,
    `power_units::number<=${maxUnits}`,
  ];
  if (states.length > 0) {
    clauses.push(`phy_state IN(${states.map((s) => `'${s}'`).join(',')})`);
  }

  const pageSize = 1000;
  const maxPages = Math.min(20, Math.ceil((limit * 2) / pageSize) + 1);
  const seenDot = new Set();
  const records = [];
  let totalRawFetched = 0;
  let excludedNonCommercial = 0;

  for (let page = 0; page < maxPages && records.length < limit; page += 1) {
    const offset = page * pageSize;
    const params = new URLSearchParams({
      $where: clauses.join(' AND '),
      $order: 'power_units::number DESC, dot_number ASC',
      $limit: String(pageSize),
      $offset: String(offset),
    });
    const url = `https://data.transportation.gov/resource/az4n-8mr2.json?${params.toString()}`;
    const rawRows = await httpJson(url, { timeoutSec: 25 });
    if (!Array.isArray(rawRows) || rawRows.length === 0) break;
    totalRawFetched += rawRows.length;

    for (const row of rawRows) {
      const dot = String(row.dot_number || '').trim();
      const legalName = String(row.legal_name || '').trim();
      const dbaName = String(row.dba_name || '').trim();
      const powerUnits = Number.parseInt(String(row.power_units || row.truck_units || '0'), 10) || 0;
      const totalDrivers = Number.parseInt(String(row.total_drivers || powerUnits || '0'), 10) || 0;
      const city = String(row.phy_city || '').trim();
      const state = String(row.phy_state || '').trim().toUpperCase();
      const mailState = String(row.carrier_mailing_state || '').trim().toUpperCase();

      if (!dot || !legalName || seenDot.has(dot) || powerUnits < minUnits || powerUnits > maxUnits || !state) {
        continue;
      }
      seenDot.add(dot);

      // Extract ONLY corporate root domain (blocking gmail/yahoo/etc. and NEVER storing the email itself)
      const corpDomain = extractCorporateDomainFromEmail(row.email_address || '');
      const rawEmailDomain = String(row.email_address || '').includes('@')
        ? String(row.email_address).trim().toLowerCase().split('@')[1] || ''
        : '';

      if (
        isExcludedNonCommercialFleet({
          legalName,
          dbaName,
          domain: corpDomain || rawEmailDomain,
          classdef: row.classdef || '',
        })
      ) {
        excludedNonCommercial += 1;
        continue;
      }

      const isHazmat = String(row.hm_ind || '').toUpperCase() === 'Y';
      const cargoTypes = extractCargoTypes(row);
      const opClass = titleCase(String(row.classdef || row.carrier_operation || 'Interstate').trim());
      const operatingStates = Array.from(
        new Set([state, /^[A-Z]{2}$/.test(mailState) ? mailState : null].filter(Boolean)),
      ).sort();

      const companyName = titleCase(dbaName || legalName);
      const priorityScore = Math.min(
        98,
        72 + (corpDomain ? 10 : 0) + (isHazmat ? 8 : 0) + (powerUnits >= 50 ? 6 : 0),
      );
      const mcsDate = formatMcsDate(row.mcs150_date);
      const cargoClause = cargoTypes.length > 0 ? ` hauling ${cargoTypes.slice(0, 3).join(', ')}` : '';

      records.push({
        external_account_id: `sa_usdot_${dot}`,
        company_name: companyName,
        domain: corpDomain,
        city: titleCase(city),
        state,
        linked_states: operatingStates.join('; '),
        locations: 1,
        source_url: `https://safer.fmcsa.dot.gov/query.asp?query_param=USDOT&query_string=${dot}`,
        raw_fact: `${companyName} (USDOT ${dot}, ${city ? `${titleCase(city)}, ` : ''}${state}) operates ${powerUnits} power units and ${totalDrivers} drivers (${opClass}${cargoClause}${isHazmat ? '; hazmat authorized' : ''}).`,
        priority_score: priorityScore,
        usdot_number: dot,
        power_units: powerUnits,
        fleet_unit_count: powerUnits,
        driver_total: totalDrivers,
        hazmat_authorized: isHazmat ? 'yes' : 'no',
        cargo_types: cargoTypes.join('; ') || 'General Freight',
        carrier_operation: opClass,
        fleetsize_band: String(row.fleetsize || '').trim(),
        mcs150_date: mcsDate,
      });

      if (records.length >= limit) break;
    }

    if (rawRows.length < pageSize) break;
  }

  const headers = [
    'external_account_id',
    'company_name',
    'domain',
    'city',
    'state',
    'linked_states',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'usdot_number',
    'power_units',
    'fleet_unit_count',
    'driver_total',
    'hazmat_authorized',
    'cargo_types',
    'carrier_operation',
    'fleetsize_band',
    'mcs150_date',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, records);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'fleets_fmcsa',
        min_units: minUnits,
        max_units: maxUnits,
        raw_fetched: totalRawFetched,
        excluded_non_commercial: excludedNonCommercial,
        rows_written: records.length,
        with_corporate_domain_seed: records.filter((r) => Boolean(r.domain)).length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('FMCSA Fleets ingestor failed:', err.message);
    process.exit(1);
  });
}
