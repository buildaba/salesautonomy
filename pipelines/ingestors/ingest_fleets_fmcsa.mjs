#!/usr/bin/env node
/**
 * Sales Autonomy — Live Commercial Fleets Ingestor (U.S. DOT FMCSA Motor Carrier Census)
 *
 * Queries zero-auth live DOT Socrata dataset (`az4n-8mr2`) for active commercial fleets.
 * Strictly corporate/entity-only: extracts corporate domain if present in business filing,
 * and NEVER writes personal emails, phone numbers, or individual officer names.
 *
 * Usage:
 *   node pipelines/ingestors/ingest_fleets_fmcsa.mjs \
 *     --min-units 15 --max-units 250 --states TX,OH,IL,GA --limit 50 --out ./out/seed_fleets.csv
 */

import { httpJson } from '../lib/http_client.mjs';
import {
  extractCorporateDomainFromEmail,
  parseCliArgs,
  titleCase,
  writeCanonicalCsv,
} from './csv_utils.mjs';

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_fleets_fmcsa.mjs --out <seed.csv> [--min-units 15] [--max-units 250] [--states TX,OH,IL] [--limit 50]',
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

  // Official DOT FMCSA `fleetsize` codes:
  // D=4-6, E=7-11, F=12-20, G=21-50, H=51-100, I=101-500, J=501-1000, K/L=1001+
  const bands = [];
  if (minUnits <= 6 && maxUnits >= 4) bands.push("'D'");
  if (minUnits <= 11 && maxUnits >= 7) bands.push("'E'");
  if (minUnits <= 20 && maxUnits >= 12) bands.push("'F'");
  if (minUnits <= 50 && maxUnits >= 21) bands.push("'G'");
  if (minUnits <= 100 && maxUnits >= 51) bands.push("'H'");
  if (minUnits <= 500 && maxUnits >= 101) bands.push("'I'");
  if (maxUnits >= 501) bands.push("'J'", "'K'", "'L'");
  if (bands.length === 0) bands.push("'G'", "'H'", "'I'");

  const clauses = [
    "status_code='A'",
    `fleetsize IN(${bands.join(',')})`,
  ];
  if (states.length > 0) {
    clauses.push(`phy_state IN(${states.map((s) => `'${s}'`).join(',')})`);
  }

  const fetchLimit = Math.min(1000, Math.max(200, limit * 10));
  const params = new URLSearchParams({
    $where: clauses.join(' AND '),
    $order: 'fleetsize DESC',
    $limit: String(fetchLimit),
  });
  const url = `https://data.transportation.gov/resource/az4n-8mr2.json?${params.toString()}`;
  const rawRows = await httpJson(url, { timeoutSec: 25 });

  const seenDot = new Set();
  const records = [];

  for (const row of Array.isArray(rawRows) ? rawRows : []) {
    const dot = String(row.dot_number || '').trim();
    const legalName = String(row.legal_name || '').trim();
    const dbaName = String(row.dba_name || '').trim();
    const powerUnits = Number.parseInt(String(row.power_units || row.truck_units || '0'), 10) || 0;
    const totalDrivers = Number.parseInt(String(row.total_drivers || powerUnits || '0'), 10) || 0;
    const city = String(row.phy_city || '').trim();
    const state = String(row.phy_state || '').trim().toUpperCase();

    if (!dot || !legalName || seenDot.has(dot) || powerUnits < minUnits || powerUnits > maxUnits || !state) continue;
    seenDot.add(dot);

    const isHazmat = String(row.hm_ind || '').toUpperCase() === 'Y';
    // Extract ONLY corporate root domain (blocking gmail/yahoo/etc. and NEVER storing the email itself)
    const corpDomain = extractCorporateDomainFromEmail(row.email_address || '');
    const companyName = titleCase(dbaName || legalName);
    const priorityScore = Math.min(98, 72 + (corpDomain ? 10 : 0) + (isHazmat ? 8 : 0) + (powerUnits >= 40 ? 6 : 0));

    records.push({
      company_name: companyName,
      domain: corpDomain,
      city: titleCase(city),
      state,
      locations: 1,
      source_url: `https://safer.fmcsa.dot.gov/query.asp?query_param=USDOT&query_string=${dot}`,
      raw_fact: `${companyName} is an active commercial motor carrier (${city ? `${titleCase(city)}, ` : ''}${state}) operating ${powerUnits} power units and ${totalDrivers} drivers${isHazmat ? ' with hazmat authority' : ''}.`,
      priority_score: priorityScore,
      usdot_number: dot,
      power_units: powerUnits,
      driver_total: totalDrivers,
      hazmat_authorized: isHazmat ? 'yes' : 'no',
      carrier_operation: String(row.carrier_operation || 'interstate').trim(),
      mcs150_date: String(row.mcs150_date || '').slice(0, 10),
    });

    if (records.length >= limit) break;
  }

  const headers = [
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'usdot_number',
    'power_units',
    'driver_total',
    'hazmat_authorized',
    'carrier_operation',
    'mcs150_date',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, records);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'fleets_fmcsa',
        raw_fetched: Array.isArray(rawRows) ? rawRows.length : 0,
        rows_written: records.length,
        with_corporate_domain_seed: records.filter((r) => Boolean(r.domain)).length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('FMCSA Fleets ingestor failed:', err.message);
  process.exit(1);
});
