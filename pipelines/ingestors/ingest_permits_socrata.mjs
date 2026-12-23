#!/usr/bin/env node
/**
 * Sales Autonomy — Live Commercial Construction & Building Permits Ingestor (Municipal Socrata APIs)
 *
 * P1 fixes:
 *   - Seattle (`76t5-zqzr`): strictly filters `issueddate IS NOT NULL AND permitclassmapped='Non-Residential'`
 *     so unissued residential LLC permits never ship as commercial permits
 *   - Austin (`3syk-w9eu`): filters `permit_class_mapped='Commercial'` across BOTH `total_job_valuation`
 *     AND `total_valuation_remodel`, cleaning trailing `**MAIN` tokens
 *   - Chicago (`ydr8-5enu`): retries transient 503s gracefully without failing other metros
 *   - Full `$offset` pagination across every metro (no 100-row cap)
 *   - Accepts `--states` (maps IL->chicago, TX->austin, WA->seattle) as well as `--metros`
 *   - Stops conflating `permit_count` with physical `locations`
 *
 * Usage:
 *   node pipelines/ingestors/ingest_permits_socrata.mjs \
 *     [--metros chicago,austin,seattle] [--states IL,TX,WA] --min-value 250000 --limit 60 --out ./out/seed_permits.csv
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { httpJson } from '../lib/http_client.mjs';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';

const CORPORATE_HINT_RE =
  /\b(llc|inc|corp|co|ltd|lp|llp|construction|builders?|contracting|contractors?|development|developers?|group|partners?|properties|holdings|enterprises|design|architect|engineering|realty|management|plumbing|electric|mechanical|hvac|roofing|services)\b/i;

const STATE_TO_METROS = {
  IL: ['chicago'],
  TX: ['austin'],
  WA: ['seattle'],
};

function looksCorporate(name) {
  if (!name || name.length < 4) return false;
  return CORPORATE_HINT_RE.test(name);
}

function cleanContractorName(raw) {
  return String(raw || '')
    .replace(/\*+[^*]*\*+/g, '')
    .replace(/\*\*.*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithRetry(url, { retries = 2, timeoutSec = 20 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await httpJson(url, { timeoutSec });
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

async function fetchSocrataPaged(baseUrl, { where, order, targetRows = 300, pageSize = 200 }) {
  const collected = [];
  const maxPages = Math.min(10, Math.ceil(targetRows / pageSize) + 1);
  for (let page = 0; page < maxPages && collected.length < targetRows; page += 1) {
    const params = new URLSearchParams({
      $where: where,
      $order: order,
      $limit: String(pageSize),
      $offset: String(page * pageSize),
    });
    const rows = await fetchJsonWithRetry(`${baseUrl}?${params.toString()}`);
    if (!Array.isArray(rows) || rows.length === 0) break;
    collected.push(...rows);
    if (rows.length < pageSize) break;
  }
  return collected;
}

async function fetchChicago(minValue, limit) {
  const rows = await fetchSocrataPaged('https://data.cityofchicago.org/resource/ydr8-5enu.json', {
    where: `reported_cost>=${minValue} AND issue_date IS NOT NULL AND contact_1_name IS NOT NULL`,
    order: 'issue_date DESC',
    targetRows: Math.max(200, limit * 3),
  });
  const out = [];
  for (const r of rows) {
    let company = '';
    for (let i = 1; i <= 9; i += 1) {
      const cType = String(r[`contact_${i}_type`] || '').toUpperCase();
      const cName = cleanContractorName(r[`contact_${i}_name`]);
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
  const rows = await fetchSocrataPaged('https://data.austintexas.gov/resource/3syk-w9eu.json', {
    where: `permit_class_mapped='Commercial' AND issue_date IS NOT NULL AND (total_job_valuation>=${minValue} OR total_valuation_remodel>=${minValue})`,
    order: 'issue_date DESC',
    targetRows: Math.max(200, limit * 3),
  });
  const out = [];
  for (const r of rows) {
    const company = cleanContractorName(r.contractor_company_name || r.applicant_org);
    if (!looksCorporate(company)) continue;
    const cost = Math.round(Math.max(Number(r.total_job_valuation || 0), Number(r.total_valuation_remodel || 0)));
    if (cost < minValue) continue;
    const permitId = String(r.permit_number || '').trim();
    const issueDate = String(r.issue_date || '').slice(0, 10);
    out.push({
      company_name: titleCase(company),
      domain: '',
      city: 'Austin',
      state: 'TX',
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
  const rows = await fetchSocrataPaged('https://data.seattle.gov/resource/76t5-zqzr.json', {
    where: `issueddate IS NOT NULL AND permitclassmapped='Non-Residential' AND estprojectcost>=${minValue} AND contractorcompanyname IS NOT NULL`,
    order: 'issueddate DESC',
    targetRows: Math.max(200, limit * 3),
  });
  const out = [];
  for (const r of rows) {
    const company = cleanContractorName(r.contractorcompanyname);
    if (!looksCorporate(company)) continue;
    const cost = Math.round(Number(r.estprojectcost || 0));
    const permitId = String(r.permitnum || '').trim();
    const issueDate = String(r.issueddate || '').slice(0, 10);
    if (!issueDate) continue;
    out.push({
      company_name: titleCase(company),
      domain: '',
      city: 'Seattle',
      state: 'WA',
      source_url: `https://data.seattle.gov/resource/76t5-zqzr.json?permitnum=${encodeURIComponent(permitId)}`,
      raw_fact: `${titleCase(company)} pulled commercial permit #${permitId} in Seattle, WA on ${issueDate} valued at $${cost.toLocaleString()}.`,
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

export function resolveMetrosFromArgs({ metrosArg, statesArg }) {
  if (metrosArg) {
    return String(metrosArg)
      .split(',')
      .map((m) => m.trim().toLowerCase())
      .filter(Boolean);
  }
  if (statesArg) {
    const mapped = new Set();
    for (const st of String(statesArg).split(',').map((s) => s.trim().toUpperCase())) {
      for (const metro of STATE_TO_METROS[st] || []) mapped.add(metro);
    }
    if (mapped.size > 0) return Array.from(mapped);
  }
  return ['chicago', 'austin', 'seattle'];
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_permits_socrata.mjs --out <seed.csv> [--metros chicago,austin,seattle] [--states IL,TX,WA] [--min-value 250000] [--limit 50]',
    );
    process.exit(1);
  }

  const metros = resolveMetrosFromArgs({ metrosArg: args.metros, statesArg: args.states });
  const minValue = Math.max(50000, Number.parseInt(String(args['min-value'] || '250000'), 10) || 250000);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '50'), 10) || 50);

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
      metroCounts[m] = `error:${err.message.slice(0, 80)}`;
    }
  }

  // Roll up duplicate contractors across permits WITHOUT conflating permit_count with physical locations
  const grouped = new Map();
  for (const row of rawAll) {
    const key = row.company_name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        ...row,
        permit_count: 1,
        total_permit_valuation_usd: row.permit_valuation_usd,
        metros_seen: new Set([row.metro]),
        states_seen: new Set([row.state]),
      });
    } else {
      existing.permit_count += 1;
      existing.total_permit_valuation_usd += row.permit_valuation_usd;
      existing.metros_seen.add(row.metro);
      existing.states_seen.add(row.state);
      if (row.permit_valuation_usd > existing.permit_valuation_usd) {
        existing.permit_valuation_usd = row.permit_valuation_usd;
        existing.permit_number = row.permit_number;
        existing.source_url = row.source_url;
        existing.raw_fact = row.raw_fact;
        existing.issue_date = row.issue_date;
      }
    }
  }

  const rows = [...grouped.values()]
    .sort((a, b) => b.total_permit_valuation_usd - a.total_permit_valuation_usd)
    .slice(0, limit)
    .map((g) => ({
      company_name: g.company_name,
      domain: g.domain,
      city: g.city,
      state: g.state,
      linked_states: Array.from(g.states_seen).sort().join('; '),
      locations: Math.max(1, g.metros_seen.size),
      source_url: g.source_url,
      raw_fact: g.raw_fact,
      priority_score: Math.min(98, 76 + (g.total_permit_valuation_usd >= 1_000_000 ? 14 : 6) + (g.permit_count >= 3 ? 4 : 0)),
      permit_count: g.permit_count,
      permit_number: g.permit_number,
      permit_valuation_usd: g.permit_valuation_usd,
      total_permit_valuation_usd: g.total_permit_valuation_usd,
      issue_date: g.issue_date,
      metro: g.metro,
      work_scope: g.work_scope,
    }));

  const headers = [
    'company_name',
    'domain',
    'city',
    'state',
    'linked_states',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'permit_count',
    'permit_number',
    'permit_valuation_usd',
    'total_permit_valuation_usd',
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
        metros_queried: metros,
        metro_counts: metroCounts,
        unique_contractors_written: rows.length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Commercial Permits ingestor failed:', err.message);
    process.exit(1);
  });
}
