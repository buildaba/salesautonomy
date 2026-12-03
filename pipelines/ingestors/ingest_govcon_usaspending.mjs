#!/usr/bin/env node
/**
 * Sales Autonomy — Live Federal Contractor Ingestor (USAspending.gov API v2)
 *
 * Queries live zero-auth USAspending.gov contract awards by NAICS, value, and timeframe,
 * rolling up awards cleanly by corporate recipient with expiring End Date and proof link.
 *
 * Usage:
 *   node pipelines/ingestors/ingest_govcon_usaspending.mjs \
 *     --naics 541512,541511,541519,541330 --min-award 500000 --limit 40 --out ./out/seed_govcon.csv
 */

import { httpJson } from '../lib/http_client.mjs';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_govcon_usaspending.mjs --out <seed.csv> [--naics 541512,541511,541330] [--states VA,MD,TX] [--min-award 500000] [--limit 40]',
    );
    process.exit(1);
  }

  const naicsCodes = (args.naics ? String(args.naics) : '541512,541511,541519,541330')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const states = args.states
    ? String(args.states)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z]{2}$/.test(s))
    : [];
  const minAward = Math.max(10000, Number.parseInt(String(args['min-award'] || '500000'), 10) || 500000);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '40'), 10) || 40);

  const today = new Date();
  const twoYearsAgo = new Date(today.getTime() - 730 * 86400 * 1000);
  const filters = {
    award_type_codes: ['A', 'B', 'C', 'D'],
    time_period: [
      {
        start_date: twoYearsAgo.toISOString().slice(0, 10),
        end_date: today.toISOString().slice(0, 10),
      },
    ],
    naics_codes: { require: naicsCodes },
    award_amounts: [{ lower_bound: minAward }],
  };
  if (states.length > 0) {
    filters.recipient_locations = states.map((st) => ({ country: 'USA', state: st }));
  }

  const payload = {
    fields: [
      'Award ID',
      'Recipient Name',
      'Award Amount',
      'Start Date',
      'End Date',
      'Awarding Agency',
      'Place of Performance City Code',
      'Place of Performance State Code',
      'NAICS Code',
      'generated_internal_id',
    ],
    filters,
    limit: Math.min(100, limit * 2),
    page: 1,
    sort: 'Award Amount',
    order: 'desc',
  };

  const data = await httpJson('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
    method: 'POST',
    timeoutSec: 25,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const grouped = new Map();
  for (const r of Array.isArray(data.results) ? data.results : []) {
    const rawRecipient = String(r['Recipient Name'] || '').trim();
    if (!rawRecipient) continue;
    const key = rawRecipient.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
    const amount = Number(r['Award Amount'] || 0);
    const agency = String(r['Awarding Agency'] || '').trim();
    const endDate = String(r['End Date'] || '').slice(0, 10);
    const state = String(r['Place of Performance State Code'] || '').trim().toUpperCase();
    const city = String(r['Place of Performance City Code'] || '').trim();
    const awardId = String(r['Award ID'] || '').trim();
    const internalId = String(r.generated_internal_id || '').trim();
    const sourceUrl = internalId
      ? `https://www.usaspending.gov/award/${encodeURIComponent(internalId)}`
      : 'https://www.usaspending.gov/search';

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        company_name: titleCase(rawRecipient),
        domain: '',
        city: titleCase(city),
        state: /^[A-Z]{2}$/.test(state) ? state : '',
        locations: 1,
        source_url: sourceUrl,
        total_award_usd: amount,
        active_awards: 1,
        primary_agency: agency,
        next_expiration_date: endDate,
        naics_code: String(r['NAICS Code'] || naicsCodes[0] || ''),
        sample_award_id: awardId,
      });
    } else {
      existing.total_award_usd += amount;
      existing.active_awards += 1;
      if (endDate && (!existing.next_expiration_date || endDate < existing.next_expiration_date)) {
        existing.next_expiration_date = endDate;
      }
    }
  }

  const rows = [...grouped.values()]
    .sort((a, b) => b.total_award_usd - a.total_award_usd)
    .slice(0, limit)
    .map((g) => ({
      company_name: g.company_name,
      domain: g.domain,
      city: g.city,
      state: g.state,
      locations: g.active_awards,
      source_url: g.source_url,
      raw_fact: `${g.company_name} holds ${g.active_awards} active federal contract award${g.active_awards === 1 ? '' : 's'} totaling $${Math.round(g.total_award_usd).toLocaleString()} (lead agency: ${g.primary_agency || 'Federal'}; contract end date ${g.next_expiration_date || 'active'}).`,
      priority_score: Math.min(98, 75 + (g.total_award_usd >= 5_000_000 ? 15 : 8)),
      total_award_usd: Math.round(g.total_award_usd),
      active_awards: g.active_awards,
      primary_agency: g.primary_agency,
      contract_end_date: g.next_expiration_date,
      naics_code: g.naics_code,
      sample_award_id: g.sample_award_id,
    }));

  const headers = [
    'company_name',
    'domain',
    'city',
    'state',
    'locations',
    'source_url',
    'raw_fact',
    'priority_score',
    'total_award_usd',
    'active_awards',
    'primary_agency',
    'contract_end_date',
    'naics_code',
    'sample_award_id',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, rows);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'govcon_usaspending',
        raw_awards_fetched: Array.isArray(data.results) ? data.results.length : 0,
        unique_contractors_written: rows.length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('USAspending GovCon ingestor failed:', err.message);
  process.exit(1);
});
