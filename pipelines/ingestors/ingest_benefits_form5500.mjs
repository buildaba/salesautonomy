#!/usr/bin/env node
/**
 * Sales Autonomy — Streaming DOL Form 5500 + Schedule A Ingestor (Pure Node.js)
 *
 * Streams massive DOL EFAST2 Form 5500 bulk CSVs line-by-line with minimal RAM (zero DuckDB binary needed),
 * filters active employer benefit plans by audited headcount & state, optionally joins Schedule A
 * for current insurance carrier/broker name, and outputs pure corporate entity rows.
 *
 * Download official free DOL bulk CSVs from:
 *   https://www.dol.gov/agencies/ebsa/about-ebsa/our-activities/public-disclosure/foia/form-5500-datasets
 *
 * Usage:
 *   node pipelines/ingestors/ingest_benefits_form5500.mjs \
 *     --f5500 ./f_5500_2025_latest.csv \
 *     [--scha ./f_sch_a_2025_latest.csv] \
 *     --min-employees 75 --max-employees 1000 --states TX,OH,IL --limit 200 --out ./out/seed_benefits.csv
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';

function splitCsvLine(line) {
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

async function indexScheduleA(schAPath, ackIds) {
  const carriers = new Map();
  if (!schAPath || !fs.existsSync(schAPath) || ackIds.size === 0) return carriers;

  const rl = readline.createInterface({
    input: fs.createReadStream(schAPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let idxAck = -1;
  let idxCarrier = -1;
  let idxBroker = -1;
  let lineNo = 0;

  for await (const line of rl) {
    lineNo += 1;
    if (lineNo === 1) {
      const headers = splitCsvLine(line).map((h) => h.replace(/^\uFEFF/, '').toUpperCase());
      idxAck = headers.indexOf('ACK_ID');
      idxCarrier = headers.indexOf('INS_CARRIER_NAME');
      idxBroker = headers.indexOf('INS_BROKER_NAME');
      continue;
    }
    if (idxAck === -1) break;
    const cols = splitCsvLine(line);
    const ack = cols[idxAck];
    if (!ack || !ackIds.has(ack)) continue;
    const carrier = idxCarrier >= 0 ? cols[idxCarrier] : '';
    const broker = idxBroker >= 0 ? cols[idxBroker] : '';
    if (!carriers.has(ack)) {
      carriers.set(ack, { carrier: titleCase(carrier), broker: titleCase(broker) });
    }
  }
  return carriers;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.f5500 || !args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_benefits_form5500.mjs --f5500 <F_5500.csv> --out <seed.csv> [--scha <F_SCH_A.csv>] [--min-employees 75] [--max-employees 1000] [--states TX,OH] [--limit 200]',
    );
    process.exit(1);
  }

  const f5500Path = path.resolve(args.f5500);
  if (!fs.existsSync(f5500Path)) {
    throw new Error(`Form 5500 CSV not found at ${f5500Path}`);
  }

  const minEmp = Math.max(1, Number.parseInt(String(args['min-employees'] || '75'), 10) || 75);
  const maxEmp = Math.max(minEmp, Number.parseInt(String(args['max-employees'] || '1000'), 10) || 1000);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '200'), 10) || 200);
  const stateFilter = args.states
    ? new Set(
        String(args.states)
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      )
    : null;

  const rl = readline.createInterface({
    input: fs.createReadStream(f5500Path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let idx = {};
  let lineNo = 0;
  let scanned = 0;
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
        planEnd: headers.indexOf('FORM_TAX_PRD'),
        naics: headers.indexOf('BUSINESS_CODE'),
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
    const ein = cols[idx.ein] || '';
    if (!sponsor || !ein) continue;

    const existing = byEin.get(ein);
    if (!existing || headcount > existing.audited_headcount) {
      byEin.set(ein, {
        ack_id: idx.ack >= 0 ? cols[idx.ack] : '',
        ein,
        company_name: titleCase(sponsor),
        city: titleCase(idx.city >= 0 ? cols[idx.city] : ''),
        state,
        audited_headcount: headcount,
        plan_name: titleCase(idx.planName >= 0 ? cols[idx.planName] : ''),
        plan_year_end: idx.planEnd >= 0 ? cols[idx.planEnd] : '',
        naics_code: idx.naics >= 0 ? cols[idx.naics] : '',
      });
    }
  }

  const selected = [...byEin.values()]
    .sort((a, b) => b.audited_headcount - a.audited_headcount)
    .slice(0, limit);

  const ackIds = new Set(selected.map((r) => r.ack_id).filter(Boolean));
  const schAMap = await indexScheduleA(args.scha ? path.resolve(args.scha) : null, ackIds);

  const rows = selected.map((r) => {
    const sch = schAMap.get(r.ack_id) || {};
    const carrier = sch.carrier || 'not_listed_in_scha';
    const broker = sch.broker || 'not_listed_in_scha';
    return {
      company_name: r.company_name,
      domain: '',
      city: r.city,
      state: r.state,
      locations: 1,
      source_url: 'https://www.efast.dol.gov/5500Search/',
      raw_fact: `${r.company_name} (${r.city ? `${r.city}, ` : ''}${r.state}) filed Form 5500 reporting ${r.audited_headcount} active benefit participants (plan period ending ${r.plan_year_end || 'annual'}${sch.carrier ? `; carrier: ${sch.carrier}` : ''}).`,
      priority_score: Math.min(98, 76 + (sch.carrier ? 10 : 0) + (r.audited_headcount >= 150 ? 6 : 0)),
      audited_headcount: r.audited_headcount,
      plan_year_end: r.plan_year_end,
      current_carrier: carrier,
      current_broker: broker,
      plan_name: r.plan_name,
      naics_code: r.naics_code,
    };
  });

  const headers = [
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'audited_headcount',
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
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('DOL Form 5500 ingestor failed:', err.message);
  process.exit(1);
});
