#!/usr/bin/env node
/**
 * Sales Autonomy — Automated NCES CCD U.S. K-12 School District Registry Syncer (P2)
 *
 * Fetches official NCES Common Core of Data (CCD) public school district (LEA)
 * directory records (via Urban Institute Education Data Portal API, zero auth required)
 * with enrollment, school counts, NCES LEAID, HQ city/state, and district website URLs.
 *
 * Eliminates the seed-only crash in `ingest_k12_web_tech.mjs` when invoked with `--states`.
 *
 * Usage:
 *   node pipelines/syncers/sync_nces_k12.mjs [--states TX,OH,IL] [--min-enrollment 1000] [--out ./data/nces_k12_districts.csv]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { httpJson, httpText } from '../lib/http_client.mjs';
import { cleanRootDomain } from '../lib/domain_resolver.mjs';
import { parseCliArgs, titleCase, writeCanonicalCsv } from '../ingestors/csv_utils.mjs';

export const DEFAULT_NCES_CSV = path.resolve(process.cwd(), 'data/nces_k12_districts.csv');

export const STATE_ABBR_TO_FIPS = {
  AL: 1, AK: 2, AZ: 4, AR: 5, CA: 6, CO: 8, CT: 9, DE: 10, DC: 11, FL: 12,
  GA: 13, HI: 15, ID: 16, IL: 17, IN: 18, IA: 19, KS: 20, KY: 21, LA: 22, ME: 23,
  MD: 24, MA: 25, MI: 26, MN: 27, MS: 28, MO: 29, MT: 30, NE: 31, NV: 32, NH: 33,
  NJ: 34, NM: 35, NY: 36, NC: 37, ND: 38, OH: 39, OK: 40, OR: 41, PA: 42, RI: 44,
  SC: 45, SD: 46, TN: 47, TX: 48, UT: 49, VT: 50, VA: 51, WA: 53, WV: 54, WI: 55, WY: 56,
};

const FIPS_TO_STATE_ABBR = Object.fromEntries(
  Object.entries(STATE_ABBR_TO_FIPS).map(([abbr, fips]) => [fips, abbr]),
);

async function detectLatestCcdYear() {
  const currentYear = new Date().getUTCFullYear();
  for (let yr = currentYear; yr >= currentYear - 5; yr -= 1) {
    try {
      const probe = await httpJson(
        `https://educationdata.urban.org/api/v1/school-districts/ccd/directory/${yr}/?limit=1`,
        { timeoutSec: 12 },
      );
      if (Array.isArray(probe.results) && probe.results.length > 0) return yr;
    } catch {
      // try prior year
    }
  }
  return 2022;
}

/**
 * Resolves the official district website published on the federal NCES CCD district detail page
 * (`https://nces.ed.gov/ccd/districtsearch/district_detail.asp?ID2=<leaid>`). Zero auth required.
 */
export async function fetchNcesDistrictDomain(leaid) {
  const cleanId = String(leaid || '').trim();
  if (!cleanId) return '';
  try {
    const res = await httpText(
      `https://nces.ed.gov/ccd/districtsearch/district_detail.asp?ID2=${encodeURIComponent(cleanId)}`,
      { timeoutSec: 10 },
    );
    if (!res.ok || !res.text) return '';
    const transferMatch = res.text.match(/\/transfer\.asp\?location=([^"'&\s<>]+)/i);
    if (transferMatch) {
      const dom = cleanRootDomain(decodeURIComponent(transferMatch[1]));
      if (dom) return dom;
    }
    const anchorMatch = res.text.match(/Website:\s*<\/span>\s*<a[^>]*>([^<]+)<\/a>/i);
    if (anchorMatch) {
      const dom = cleanRootDomain(anchorMatch[1]);
      if (dom) return dom;
    }
  } catch {
    // non-fatal federal lookup error
  }
  return '';
}

export async function syncNcesDistricts({
  states = [],
  minEnrollment = 500,
  year = null,
  outCsv = DEFAULT_NCES_CSV,
  maxPerState = 1000,
} = {}) {
  const resolvedYear = year || (await detectLatestCcdYear());
  const targetStates =
    Array.isArray(states) && states.length > 0
      ? states.map((s) => String(s).trim().toUpperCase()).filter((s) => STATE_ABBR_TO_FIPS[s])
      : Object.keys(STATE_ABBR_TO_FIPS);

  const records = [];
  const seenLeaid = new Set();

  for (const st of targetStates) {
    const fips = STATE_ABBR_TO_FIPS[st];
    let nextUrl = `https://educationdata.urban.org/api/v1/school-districts/ccd/directory/${resolvedYear}/?fips=${fips}&limit=500`;
    let fetchedForState = 0;

    while (nextUrl && fetchedForState < maxPerState) {
      let page;
      try {
        page = await httpJson(nextUrl, { timeoutSec: 20 });
      } catch {
        break;
      }
      const rows = Array.isArray(page.results) ? page.results : [];
      if (rows.length === 0) break;
      fetchedForState += rows.length;

      for (const r of rows) {
        const leaid = String(r.leaid || '').trim();
        const name = String(r.lea_name || '').trim();
        const enrollment = Number(r.enrollment ?? -1);
        const schools = Number(r.number_of_schools ?? 0);
        const agencyStatus = Number(r.agency_status || 1);
        const agencyType = Number(r.agency_type || 1);
        // Keep active open regular/charter local school districts (exclude state agencies & 0-school boards)
        if (!leaid || !name || seenLeaid.has(leaid)) continue;
        if (![1, 3, 4, 8].includes(agencyStatus)) continue;
        if (![1, 2, 7].includes(agencyType)) continue;
        if (schools < 1) continue;
        if (!Number.isFinite(enrollment) || enrollment < minEnrollment) continue;
        seenLeaid.add(leaid);

        const stateCode = FIPS_TO_STATE_ABBR[Number(r.fips)] || st;
        const domain = cleanRootDomain(r.website || r.url || '') || '';
        records.push({
          nces_id: leaid,
          external_account_id: `sa_nces_${leaid}`,
          company_name: titleCase(name),
          domain,
          city: titleCase(String(r.city_location || r.city_mailing || '').trim()),
          state: stateCode,
          locations: Math.max(1, schools),
          enrollment_total: Math.max(0, Math.round(enrollment)),
          schools_count: Math.max(1, schools),
          nces_year: resolvedYear,
          source_url: `https://nces.ed.gov/ccd/districtsearch/district_detail.asp?ID2=${encodeURIComponent(leaid)}`,
        });
      }

      nextUrl = page.next || null;
    }
  }

  records.sort((a, b) => b.enrollment_total - a.enrollment_total || a.company_name.localeCompare(b.company_name));

  const headers = [
    'nces_id',
    'external_account_id',
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'enrollment_total',
    'schools_count',
    'nces_year',
    'source_url',
  ];

  const outPath = writeCanonicalCsv(outCsv, headers, records);
  fs.writeFileSync(
    path.join(path.dirname(outPath), 'nces_k12_manifest.json'),
    `${JSON.stringify({ source: 'nces_ccd', year: resolvedYear, states: targetStates, districts_written: records.length, csv_path: outPath, synced_at: new Date().toISOString() }, null, 2)}\n`,
    'utf8',
  );

  return {
    status: 'ok',
    source: 'nces_ccd',
    year: resolvedYear,
    states_queried: targetStates.length,
    districts_written: records.length,
    csv_path: outPath,
  };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const states = args.states
    ? String(args.states).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : [];
  const res = await syncNcesDistricts({
    states,
    minEnrollment: Number.parseInt(String(args['min-enrollment'] || '500'), 10) || 500,
    year: args.year ? Number.parseInt(String(args.year), 10) : null,
    outCsv: args.out ? path.resolve(String(args.out)) : DEFAULT_NCES_CSV,
    maxPerState: Number.parseInt(String(args['max-per-state'] || '1000'), 10) || 1000,
  });
  console.log(JSON.stringify(res, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('NCES K-12 sync failed:', err.message);
    process.exit(1);
  });
}
