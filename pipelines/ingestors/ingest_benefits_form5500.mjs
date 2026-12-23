#!/usr/bin/env node
/**
 * Sales Autonomy — Streaming DOL Form 5500 + Schedule A + Schedule A Part 1 Ingestor (Pure Node.js)
 *
 * P1 + P2 fixes:
 *   1. Reads `INS_BROKER_NAME` (plus broker city/state & commission indicator) from
 *      `F_SCH_A_PART1` (`--scha-part1`, with fallback to `--scha` if column exists there).
 *   2. Prioritizes Welfare/Health plans (`TYPE_WELFARE_BNFT_CODE` non-empty / Schedule A linked)
 *      over 401(k)/pension plans during EIN deduplication instead of picking max headcount blindly.
 *   3. Extracts funding type (`fully_insured`, `self_funded_trust`, `mixed_insured_and_trust`,
 *      `general_assets`) and renewal month from `FORM_TAX_PRD` / `PLAN_EFF_DATE`.
 *   4. Emits real per-filing DOL EFAST2 URL (`ack_id`) and immutable `external_account_id: sa_ein_<ein>`.
 *   5. Supports `--auto-sync` (via `pipelines/syncers/sync_dol_form5500.mjs`) or cached `data/dol_form5500/manifest.json`
 *      so `/kickoff` and CI cron runs never crash with missing local CSV paths.
 *
 * Usage:
 *   node pipelines/ingestors/ingest_benefits_form5500.mjs \
 *     [--f5500 ./f_5500.csv] [--scha ./f_sch_a.csv] [--scha-part1 ./f_sch_a_part1.csv] \
 *     [--auto-sync] --min-employees 75 --max-employees 1000 --states TX,OH,IL --limit 200 --out ./out/seed_benefits.csv
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';
import { syncDolForm5500 } from '../syncers/sync_dol_form5500.mjs';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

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

export function deriveRenewalMonth(planYearEndRaw) {
  const s = String(planYearEndRaw || '').trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  let endMonth = null;
  if (iso) endMonth = Number(iso[2]);
  else {
    const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (us) endMonth = Number(us[1]);
    else if (/^\d{8}$/.test(s)) endMonth = Number(s.slice(4, 6));
  }
  if (!endMonth || endMonth < 1 || endMonth > 12) return 'not_verified';
  // Renewal month is the month immediately following plan year-end (e.g., Dec 31 -> January)
  const renewalIdx = endMonth % 12;
  return MONTH_NAMES[renewalIdx] || 'not_verified';
}

export function deriveFundingType({
  fundingIns,
  fundingTrust,
  fundingGenAsset,
  benefitIns,
  hasScheduleA,
}) {
  const ins = String(fundingIns || '').trim() === '1' || String(benefitIns || '').trim() === '1' || hasScheduleA;
  const trust = String(fundingTrust || '').trim() === '1';
  const gen = String(fundingGenAsset || '').trim() === '1';
  if (ins && (trust || gen)) return 'mixed_insured_and_self_funded';
  if (ins) return 'fully_insured';
  if (trust) return 'self_funded_trust';
  if (gen) return 'self_funded_general_assets';
  return 'not_verified';
}

export async function indexScheduleA(schAPath, ackIds) {
  const map = new Map();
  if (!schAPath || !fs.existsSync(schAPath) || ackIds.size === 0) return map;

  const rl = readline.createInterface({
    input: fs.createReadStream(schAPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let idxAck = -1;
  let idxCarrier = -1;
  let idxBroker = -1;
  let idxHealth = -1;
  let lineNo = 0;

  for await (const line of rl) {
    lineNo += 1;
    if (lineNo === 1) {
      const headers = splitCsvLine(line).map((h) => h.replace(/^\uFEFF/, '').toUpperCase());
      idxAck = headers.indexOf('ACK_ID');
      idxCarrier = headers.indexOf('INS_CARRIER_NAME');
      idxBroker = headers.indexOf('INS_BROKER_NAME');
      idxHealth = headers.indexOf('WLFR_BNFT_HEALTH_IND');
      continue;
    }
    if (idxAck === -1) break;
    const cols = splitCsvLine(line);
    const ack = cols[idxAck];
    if (!ack || !ackIds.has(ack)) continue;

    const carrier = idxCarrier >= 0 ? titleCase(cols[idxCarrier]) : '';
    const broker = idxBroker >= 0 ? titleCase(cols[idxBroker]) : '';
    const isHealth = idxHealth >= 0 && String(cols[idxHealth] || '').trim() === '1';

    const existing = map.get(ack);
    if (!existing || (isHealth && !existing.is_health)) {
      map.set(ack, {
        carrier: carrier || existing?.carrier || '',
        broker: broker || existing?.broker || '',
        is_health: isHealth || Boolean(existing?.is_health),
      });
    }
  }
  return map;
}

/**
 * Streams DOL `F_SCH_A_PART1` where broker names (`INS_BROKER_NAME`) and
 * broker commissions/fees are actually published by DOL EFAST2.
 */
export async function indexScheduleAPart1(schAPart1Path, ackIds) {
  const brokers = new Map();
  if (!schAPart1Path || !fs.existsSync(schAPart1Path) || ackIds.size === 0) return brokers;

  const rl = readline.createInterface({
    input: fs.createReadStream(schAPart1Path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let idxAck = -1;
  let idxBroker = -1;
  let idxComm = -1;
  let idxFees = -1;
  let lineNo = 0;

  for await (const line of rl) {
    lineNo += 1;
    if (lineNo === 1) {
      const headers = splitCsvLine(line).map((h) => h.replace(/^\uFEFF/, '').toUpperCase());
      idxAck = headers.indexOf('ACK_ID');
      idxBroker = headers.indexOf('INS_BROKER_NAME');
      idxComm = headers.indexOf('INS_BROKER_COMM_PD_AMT');
      idxFees = headers.indexOf('INS_BROKER_FEES_PD_AMT');
      continue;
    }
    if (idxAck === -1 || idxBroker === -1) break;
    const cols = splitCsvLine(line);
    const ack = cols[idxAck];
    if (!ack || !ackIds.has(ack)) continue;
    const broker = titleCase(cols[idxBroker] || '');
    if (!broker) continue;
    const comp =
      (Number(cols[idxComm] || 0) || 0) + (Number(cols[idxFees] || 0) || 0);

    const existing = brokers.get(ack);
    if (!existing || comp > existing.comp) {
      brokers.set(ack, { broker, comp });
    }
  }
  return brokers;
}

export async function ingestForm5500Files({
  f5500Path,
  schAPath = null,
  schAPart1Path = null,
  minEmp = 75,
  maxEmp = 1000,
  states = null,
  limit = 200,
}) {
  const stateFilter = states && states.length > 0 ? new Set(states) : null;
  const rl = readline.createInterface({
    input: fs.createReadStream(f5500Path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let idx = {};
  let lineNo = 0;
  let scanned = 0;
  // Store best plan per EIN, strictly prioritizing welfare/health plans over 401(k)/pension
  const byEin = new Map();

  for await (const line of rl) {
    lineNo += 1;
    if (lineNo === 1) {
      const headers = splitCsvLine(line).map((h) => h.replace(/^\uFEFF/, '').toUpperCase());
      idx = {
        ack: headers.indexOf('ACK_ID'),
        name: headers.indexOf('SPONSOR_DFE_NAME'),
        ein: headers.indexOf('SPONS_DFE_EIN'),
        city: headers.indexOf('SPONS_DFE_MAIL_US_CITY'),
        state: headers.indexOf('SPONS_DFE_MAIL_US_STATE'),
        activePart: headers.indexOf('TOT_ACTIVE_PARTCP_CNT'),
        totalPart: headers.indexOf('TOT_PARTCP_BOY_CNT'),
        planName: headers.indexOf('PLAN_NAME'),
        planEnd:
          headers.indexOf('FORM_TAX_PRD') >= 0
            ? headers.indexOf('FORM_TAX_PRD')
            : headers.indexOf('FORM_PLAN_YEAR_END_DATE'),
        naics: headers.indexOf('BUSINESS_CODE'),
        welfareCode: headers.indexOf('TYPE_WELFARE_BNFT_CODE'),
        schAInd: headers.indexOf('SCH_A_ATTACHED_IND'),
        fundingIns: headers.indexOf('FUNDING_INSURANCE_IND'),
        fundingTrust: headers.indexOf('FUNDING_TRUST_IND'),
        fundingGenAsset: headers.indexOf('FUNDING_GEN_ASSET_IND'),
        benefitIns: headers.indexOf('BENEFIT_INSURANCE_IND'),
      };
      continue;
    }
    scanned += 1;
    const cols = splitCsvLine(line);
    const state = (idx.state >= 0 ? cols[idx.state] : '').toUpperCase();
    if (stateFilter && !stateFilter.has(state)) continue;

    const headcount =
      Number.parseInt(cols[idx.activePart] || cols[idx.totalPart] || '0', 10) || 0;
    if (headcount < minEmp || headcount > maxEmp) continue;

    const sponsor = cols[idx.name] || '';
    const ein = String(cols[idx.ein] || '').replace(/\D/g, '');
    if (!sponsor || !ein) continue;

    const welfareCode = idx.welfareCode >= 0 ? String(cols[idx.welfareCode] || '').trim() : '';
    const schAAttached = idx.schAInd >= 0 && String(cols[idx.schAInd] || '').trim() === '1';
    const planName = titleCase(idx.planName >= 0 ? cols[idx.planName] : '');
    const isHealthOrWelfare =
      Boolean(welfareCode) ||
      schAAttached ||
      /\b(health|welfare|medical|dental|group\s+benefit|wrap\s+plan)\b/i.test(planName);

    const candidate = {
      ack_id: idx.ack >= 0 ? cols[idx.ack] : '',
      ein,
      company_name: titleCase(sponsor),
      city: titleCase(idx.city >= 0 ? cols[idx.city] : ''),
      state,
      audited_headcount: headcount,
      plan_name: planName,
      plan_year_end: idx.planEnd >= 0 ? cols[idx.planEnd] : '',
      naics_code: idx.naics >= 0 ? cols[idx.naics] : '',
      is_welfare: isHealthOrWelfare,
      sch_a_attached: schAAttached,
      funding_type: deriveFundingType({
        fundingIns: idx.fundingIns >= 0 ? cols[idx.fundingIns] : '',
        fundingTrust: idx.fundingTrust >= 0 ? cols[idx.fundingTrust] : '',
        fundingGenAsset: idx.fundingGenAsset >= 0 ? cols[idx.fundingGenAsset] : '',
        benefitIns: idx.benefitIns >= 0 ? cols[idx.benefitIns] : '',
        hasScheduleA: schAAttached,
      }),
    };

    const existing = byEin.get(ein);
    if (!existing) {
      byEin.set(ein, candidate);
    } else {
      // Strictly prefer Welfare/Health plans (and Schedule A attached) over 401(k) plans
      const candRank = (candidate.is_welfare ? 2 : 0) + (candidate.sch_a_attached ? 1 : 0);
      const existRank = (existing.is_welfare ? 2 : 0) + (existing.sch_a_attached ? 1 : 0);
      if (candRank > existRank || (candRank === existRank && candidate.audited_headcount > existing.audited_headcount)) {
        byEin.set(ein, candidate);
      }
    }
  }

  const selected = [...byEin.values()]
    .sort(
      (a, b) =>
        Number(b.is_welfare) - Number(a.is_welfare) ||
        Number(b.sch_a_attached) - Number(a.sch_a_attached) ||
        b.audited_headcount - a.audited_headcount,
    )
    .slice(0, limit);

  const ackIds = new Set(selected.map((r) => r.ack_id).filter(Boolean));
  const [schAMap, schAPart1Map] = await Promise.all([
    indexScheduleA(schAPath, ackIds),
    indexScheduleAPart1(schAPart1Path, ackIds),
  ]);

  const rows = selected.map((r) => {
    const sch = schAMap.get(r.ack_id) || {};
    const part1 = schAPart1Map.get(r.ack_id) || {};
    const carrier = sch.carrier || 'not_listed_in_scha';
    const broker = part1.broker || sch.broker || 'not_listed_in_scha';
    const renewalMonth = deriveRenewalMonth(r.plan_year_end);
    const filingUrl = r.ack_id
      ? `https://www.efast.dol.gov/5500Search/?ack_id=${encodeURIComponent(r.ack_id)}`
      : 'https://www.efast.dol.gov/5500Search/';

    return {
      external_account_id: `sa_ein_${r.ein}`,
      company_name: r.company_name,
      domain: '',
      city: r.city,
      state: r.state,
      locations: 1,
      source_url: filingUrl,
      raw_fact: `${r.company_name} (EIN ${r.ein}, ${r.city ? `${r.city}, ` : ''}${r.state}) filed Form 5500 reporting ${r.audited_headcount} active participants under ${r.plan_name || 'benefit plan'} (funding: ${r.funding_type}; renewal: ${renewalMonth}${carrier !== 'not_listed_in_scha' ? `; carrier: ${carrier}` : ''}${broker !== 'not_listed_in_scha' ? `; broker: ${broker}` : ''}).`,
      priority_score: Math.min(
        98,
        74 +
          (broker !== 'not_listed_in_scha' ? 10 : 0) +
          (carrier !== 'not_listed_in_scha' ? 6 : 0) +
          (r.audited_headcount >= 150 ? 6 : 0),
      ),
      ein: r.ein,
      ack_id: r.ack_id,
      audited_headcount: r.audited_headcount,
      plan_type: r.is_welfare ? 'welfare_health' : 'retirement_or_other',
      funding_type: r.funding_type,
      renewal_month: renewalMonth,
      plan_year_end: r.plan_year_end,
      current_carrier: carrier,
      current_broker: broker,
      plan_name: r.plan_name,
      naics_code: r.naics_code,
    };
  });

  return { rows, scanned };
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_benefits_form5500.mjs --out <seed.csv> [--f5500 <F_5500.csv>] [--scha <F_SCH_A.csv>] [--scha-part1 <F_SCH_A_PART1.csv>] [--auto-sync] [--min-employees 75] [--max-employees 1000] [--states TX,OH] [--limit 200]',
    );
    process.exit(1);
  }

  let f5500Path = args.f5500 ? path.resolve(String(args.f5500)) : null;
  let schAPath = args.scha ? path.resolve(String(args.scha)) : null;
  let schAPart1Path = args['scha-part1'] ? path.resolve(String(args['scha-part1'])) : null;

  // Auto-resolve from cached DOL bulk sync manifest or trigger --auto-sync
  const defaultManifestPath = path.resolve(process.cwd(), 'data/dol_form5500/manifest.json');
  if (!f5500Path) {
    if (args['auto-sync'] || !fs.existsSync(defaultManifestPath)) {
      const synced = await syncDolForm5500({});
      f5500Path = synced.f5500_csv;
      schAPath = schAPath || synced.scha_csv;
      schAPart1Path = schAPart1Path || synced.scha_part1_csv;
    } else {
      const manifest = JSON.parse(fs.readFileSync(defaultManifestPath, 'utf8'));
      f5500Path = manifest.f5500_csv;
      schAPath = schAPath || manifest.scha_csv;
      schAPart1Path = schAPart1Path || manifest.scha_part1_csv;
    }
  }

  if (!f5500Path || !fs.existsSync(f5500Path)) {
    throw new Error(`Form 5500 CSV not found at ${f5500Path}. Pass --f5500 <path> or --auto-sync.`);
  }

  const minEmp = Math.max(1, Number.parseInt(String(args['min-employees'] || '75'), 10) || 75);
  const maxEmp = Math.max(minEmp, Number.parseInt(String(args['max-employees'] || '1000'), 10) || 1000);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '200'), 10) || 200);
  const states = args.states
    ? String(args.states).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : null;

  const { rows, scanned } = await ingestForm5500Files({
    f5500Path,
    schAPath,
    schAPart1Path,
    minEmp,
    maxEmp,
    states,
    limit,
  });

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
    'ein',
    'ack_id',
    'audited_headcount',
    'plan_type',
    'funding_type',
    'renewal_month',
    'plan_year_end',
    'current_carrier',
    'current_broker',
    'plan_name',
    'naics_code',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, rows);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'benefits_form5500',
        rows_streamed: scanned,
        matching_employers_written: rows.length,
        with_schedule_a_carrier: rows.filter((r) => r.current_carrier !== 'not_listed_in_scha').length,
        with_schedule_a_part1_broker: rows.filter((r) => r.current_broker !== 'not_listed_in_scha').length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('DOL Form 5500 ingestor failed:', err.message);
    process.exit(1);
  });
}
