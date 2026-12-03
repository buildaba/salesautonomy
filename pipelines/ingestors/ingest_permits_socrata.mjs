#!/usr/bin/env node
/**
 * Sales Autonomy — Live Commercial Construction & Building Permits Ingestor (Municipal Socrata APIs)
 *
 * Pulls live commercial building permits above valuation threshold across major U.S. metros
 * (Chicago, Austin, Seattle), filtering strictly for corporate general contractor / owner entities.
 *
 * Usage:
 *   node pipelines/ingestors/ingest_permits_socrata.mjs \
 *     --metros chicago,austin,seattle --min-value 250000 --limit 40 --out ./out/seed_permits.csv
 */

import { httpJson } from '../lib/http_client.mjs';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';

const CORPORATE_HINT_RE =
  /\b(llc|inc|corp|co|ltd|lp|llp|construction|builders?|contracting|contractors?|development|developers?|group|partners?|properties|holdings|enterprises|design|architect|engineering|realty|management|plumbing|electric|mechanical|hvac|roofing|services)\b/i;

function looksCorporate(name) {
  if (!name || name.length < 4) return false;
  return CORPORATE_HINT_RE.test(name);
}

async function fetchChicago(minValue, limit) {
  const url = `https://data.cityofchicago.org/resource/ydr8-5enu.json?$where=${encodeURIComponent(
    `reported_cost>=${minValue} AND contact_1_name IS NOT NULL`,
  )}&$order=issue_date%20DESC&$limit=${Math.min(100, limit * 3)}`;
  const rows = await httpJson(url, { timeoutSec: 20 });
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    let company = '';
    for (let i = 1; i <= 9; i += 1) {
      const cType = String(r[`contact_${i}_type`] || '').toUpperCase();
      const cName = String(r[`contact_${i}_name`] || '').trim();
      if (!cName) continue;
      if (cType.includes('GENERAL CONTRACTOR') && looksCorporate(cName)) {
        company = cName;
        break;
      }
      if (!company && cType.includes('OWNER') && looksCorporate(cName)) {
        company = cName;
      }
    }
    if (!company) continue;
    const cost = Math.round(Number(r.reported_cost || 0));
    const permitId = String(r.permit_ || r.id || '').trim();
    const issueDate = String(r.issue_date || '').slice(0, 10);
    const addr = [r.street_number, r.street_direction, r.street_name].filter(Boolean).join(' ').trim();
    out.push({
      company_name: titleCase(company),
      domain: '',
      city: 'Chicago',
      state: 'IL',
      locations: 1,
      source_url: `https://data.cityofchicago.org/resource/ydr8-5enu.json?permit_=${encodeURIComponent(permitId)}`,
      raw_fact: `${titleCase(company)} pulled commercial building permit #${permitId} in Chicago, IL on ${issueDate} valued at $${cost.toLocaleString()} (${addr || 'commercial project'}).`,
      priority_score: Math.min(98, 76 + (cost >= 1_000_000 ? 14 : 6)),
      permit_number: permitId,
      permit_valuation_usd: cost,
      issue_date: issueDate,
      metro: 'Chicago, IL',
      work_scope: String(r.work_description || r.permit_type || 'Commercial construction').slice(0, 140),
    });
  }
  return out;
}

async function fetchAustin(minValue, limit) {
  const url = `https://data.austintexas.gov/resource/3syk-w9eu.json?$where=${encodeURIComponent(
    `permit_class_mapped='Commercial' AND total_valuation_remodel>=${minValue}`,
  )}&$order=issue_date%20DESC&$limit=${Math.min(100, limit * 3)}`;
  const rows = await httpJson(url, { timeoutSec: 20 });
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const company = String(r.contractor_company_name || r.applicant_org || '')
      .replace(/\*+[^*]*\*+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!looksCorporate(company)) continue;
    const cost = Math.round(Number(r.total_valuation_remodel || r.total_job_valuation || 0));
    const permitId = String(r.permit_number || '').trim();
    const issueDate = String(r.issue_date || '').slice(0, 10);
    out.push({
      company_name: titleCase(company),
      domain: '',
      city: 'Austin',
      state: 'TX',
      locations: 1,
      source_url: `https://data.austintexas.gov/resource/3syk-w9eu.json?permit_number=${encodeURIComponent(permitId)}`,
      raw_fact: `${titleCase(company)} pulled commercial permit #${permitId} in Austin, TX on ${issueDate} valued at $${cost.toLocaleString()}.`,
      priority_score: Math.min(98, 76 + (cost >= 1_000_000 ? 14 : 6)),
      permit_number: permitId,
      permit_valuation_usd: cost,
      issue_date: issueDate,
      metro: 'Austin, TX',
      work_scope: String(r.description || r.work_class || 'Commercial buildout').slice(0, 140),
    });
  }
  return out;
}

async function fetchSeattle(minValue, limit) {
  const url = `https://data.seattle.gov/resource/76t5-zqzr.json?$where=${encodeURIComponent(
    `estprojectcost>=${minValue} AND contractorcompanyname IS NOT NULL`,
  )}&$order=issueddate%20DESC&$limit=${Math.min(100, limit * 3)}`;
  const rows = await httpJson(url, { timeoutSec: 20 });
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const company = String(r.contractorcompanyname || '').trim();
    if (!looksCorporate(company)) continue;
    const cost = Math.round(Number(r.estprojectcost || 0));
    const permitId = String(r.permitnum || '').trim();
    const issueDate = String(r.issueddate || r.applieddate || '').slice(0, 10);
    const datePhrase = issueDate ? ` on ${issueDate}` : '';
    out.push({
      company_name: titleCase(company),
      domain: '',
      city: 'Seattle',
      state: 'WA',
      locations: 1,
      source_url: `https://data.seattle.gov/resource/76t5-zqzr.json?permitnum=${encodeURIComponent(permitId)}`,
      raw_fact: `${titleCase(company)} pulled commercial permit #${permitId} in Seattle, WA${datePhrase} valued at $${cost.toLocaleString()}.`,
      priority_score: Math.min(98, 76 + (cost >= 1_000_000 ? 14 : 6)),
      permit_number: permitId,
      permit_valuation_usd: cost,
      issue_date: issueDate,
      metro: 'Seattle, WA',
      work_scope: String(r.description || r.permitclass || 'Commercial permit').slice(0, 140),
    });
  }
  return out;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_permits_socrata.mjs --out <seed.csv> [--metros chicago,austin,seattle] [--min-value 250000] [--limit 40]',
    );
    process.exit(1);
  }

  const metros = (args.metros ? String(args.metros) : 'chicago,austin,seattle')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);
  const minValue = Math.max(50000, Number.parseInt(String(args['min-value'] || '250000'), 10) || 250000);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '40'), 10) || 40);

  const fetchers = {
    chicago: () => fetchChicago(minValue, limit),
    austin: () => fetchAustin(minValue, limit),
    seattle: () => fetchSeattle(minValue, limit),
  };

  const rawAll = [];
  const metroCounts = {};
  for (const m of metros) {
    if (!fetchers[m]) continue;
    try {
      const res = await fetchers[m]();
      metroCounts[m] = res.length;
      rawAll.push(...res);
    } catch (err) {
      metroCounts[m] = `error:${err.message.slice(0, 60)}`;
    }
  }

  // Roll up duplicate contractors across permits
  const grouped = new Map();
  for (const row of rawAll) {
    const key = row.company_name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { ...row });
    } else {
      existing.locations += 1;
      if (row.permit_valuation_usd > existing.permit_valuation_usd) {
        existing.permit_valuation_usd = row.permit_valuation_usd;
        existing.permit_number = row.permit_number;
        existing.source_url = row.source_url;
        existing.raw_fact = row.raw_fact;
      }
    }
  }

  const rows = [...grouped.values()]
    .sort((a, b) => b.permit_valuation_usd - a.permit_valuation_usd)
    .slice(0, limit);

  const headers = [
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'permit_number',
    'permit_valuation_usd',
    'issue_date',
    'metro',
    'work_scope',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, rows);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'permits_socrata',
        metro_counts: metroCounts,
        unique_contractors_written: rows.length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Commercial Permits ingestor failed:', err.message);
  process.exit(1);
});
