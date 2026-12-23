#!/usr/bin/env node
/**
 * Sales Autonomy — Live Federal Contractor Ingestor (USAspending.gov API v2 + Optional SAM.gov Enrichment)
 *
 * P1 fixes:
 *   - Full multi-page pagination (no longer capped at 100 rows on page 1)
 *   - Active / expiring contract filter (`End Date >= today`, flags upcoming 6–18 month
 *     renewal windows and picks the NEXT future expiration date instead of 2015 expired mods)
 *   - Award value ceiling (`--max-award 50000000` default) excludes $32B defense mega-primes
 *   - Uses real `naics_code` (never fabricates `541512`) and `Recipient UEI` (`sa_uei_<uei>`)
 *   - Stops conflating `active_awards` with physical `locations`
 *   - Optional SAM.gov Entity API v3 enrichment when `SAM_API_KEY` is configured (adds corporate
 *     domain, registration expiration, and 8(a)/SDVOSB/WOSB/HUBZone certifications)
 *
 * Usage:
 *   node pipelines/ingestors/ingest_govcon_usaspending.mjs \
 *     --naics 541512,541511,541519,541330 --min-award 500000 --max-award 50000000 \
 *     [--expiring-only] [--states VA,MD,TX] --limit 50 --out ./out/seed_govcon.csv
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { httpJson, loadProjectEnv } from '../lib/http_client.mjs';
import { cleanRootDomain } from '../lib/domain_resolver.mjs';
import { parseCliArgs, titleCase, writeCanonicalCsv } from './csv_utils.mjs';

export function isExpiringInWindow(endDateIso, referenceDate = new Date(), minMonths = 6, maxMonths = 18) {
  if (!endDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(endDateIso)) return false;
  const endMs = Date.parse(`${endDateIso}T00:00:00Z`);
  if (!Number.isFinite(endMs)) return false;
  const refMs = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  const diffDays = Math.floor((endMs - refMs) / 86400_000);
  return diffDays >= minMonths * 30 && diffDays <= maxMonths * 30;
}

export function isFutureOrActiveEndDate(endDateIso, referenceDate = new Date()) {
  if (!endDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(endDateIso)) return false;
  const endMs = Date.parse(`${endDateIso}T00:00:00Z`);
  if (!Number.isFinite(endMs)) return false;
  const refMs = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  return endMs >= refMs;
}

async function enrichFromSamGov(uei, apiKey) {
  if (!uei || !apiKey) return null;
  try {
    const url = `https://api.sam.gov/entity-information/v3/entities?ueiSAM=${encodeURIComponent(uei)}&api_key=${encodeURIComponent(apiKey)}`;
    const data = await httpJson(url, { timeoutSec: 12 });
    const entity = Array.isArray(data.entityData) ? data.entityData[0] : null;
    if (!entity) return null;
    const reg = entity.entityRegistration || {};
    const core = entity.coreData || {};
    const assertions = entity.assertions || {};
    const rawUrl = core.entityInformation?.entityURL || '';
    const sbaList = (assertions.businessTypes?.sbaBusinessTypeList || [])
      .map((x) => x.sbaBusinessTypeDesc)
      .filter(Boolean);
    const addr = core.physicalAddress || {};
    return {
      domain: cleanRootDomain(rawUrl) || '',
      city: titleCase(addr.city || ''),
      state: String(addr.stateOrProvinceCode || '').toUpperCase(),
      sam_expiration_date: String(reg.registrationExpirationDate || '').slice(0, 10),
      certifications: sbaList.slice(0, 4).join('; '),
    };
  } catch {
    return null;
  }
}

async function main() {
  loadProjectEnv();
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.out) {
    console.error(
      'Usage: node pipelines/ingestors/ingest_govcon_usaspending.mjs --out <seed.csv> [--naics 541512,541511,541330] [--states VA,MD,TX] [--min-award 500000] [--max-award 50000000] [--expiring-only] [--limit 50]',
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
  const maxAward = Math.max(minAward, Number.parseInt(String(args['max-award'] || '50000000'), 10) || 50000000);
  const expiringOnly = Boolean(args['expiring-only']);
  const limit = Math.max(1, Number.parseInt(String(args.limit || '50'), 10) || 50);

  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const lookbackStart = new Date(today.getTime() - 730 * 86400_000).toISOString().slice(0, 10);

  const filters = {
    award_type_codes: ['A', 'B', 'C', 'D'],
    time_period: [
      {
        start_date: lookbackStart,
        end_date: todayIso,
        date_type: 'new_awards_only',
      },
    ],
    naics_codes: { require: naicsCodes },
    award_amounts: [{ lower_bound: minAward, upper_bound: maxAward }],
  };
  if (states.length > 0) {
    filters.recipient_locations = states.map((st) => ({ country: 'USA', state: st }));
  }

  const grouped = new Map();
  let totalRawAwards = 0;
  let skippedExpired = 0;
  const maxPages = Math.min(25, Math.ceil((limit * 4) / 100) + 2);

  for (let page = 1; page <= maxPages; page += 1) {
    const payload = {
      fields: [
        'Award ID',
        'Recipient Name',
        'Recipient UEI',
        'Award Amount',
        'Start Date',
        'End Date',
        'Awarding Agency',
        'Place of Performance State Code',
        'naics_code',
        'generated_internal_id',
      ],
      filters,
      limit: 100,
      page,
      sort: 'Start Date',
      order: 'desc',
    };

    const data = await httpJson('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
      method: 'POST',
      timeoutSec: 25,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const results = Array.isArray(data.results) ? data.results : [];
    if (results.length === 0) break;
    totalRawAwards += results.length;

    for (const r of results) {
      const rawRecipient = String(r['Recipient Name'] || '').trim();
      if (!rawRecipient) continue;
      const endDate = String(r['End Date'] || '').slice(0, 10);
      if (!isFutureOrActiveEndDate(endDate, today)) {
        skippedExpired += 1;
        continue;
      }

      const inRenewalWindow = isExpiringInWindow(endDate, today, 6, 18);
      if (expiringOnly && !inRenewalWindow) continue;

      const uei = String(r['Recipient UEI'] || '').trim().toUpperCase();
      const key = uei || rawRecipient.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
      const amount = Number(r['Award Amount'] || 0);
      const agency = String(r['Awarding Agency'] || '').trim();
      const state = String(r['Place of Performance State Code'] || '').trim().toUpperCase();
      const realNaics = String(r.naics_code || r['NAICS Code'] || '').trim();
      const awardId = String(r['Award ID'] || '').trim();
      const internalId = String(r.generated_internal_id || '').trim();
      const sourceUrl = internalId
        ? `https://www.usaspending.gov/award/${encodeURIComponent(internalId)}`
        : 'https://www.usaspending.gov/search';

      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          uei,
          company_name: titleCase(rawRecipient),
          domain: '',
          city: '',
          state: /^[A-Z]{2}$/.test(state) ? state : '',
          states: new Set(/^[A-Z]{2}$/.test(state) ? [state] : []),
          source_url: sourceUrl,
          total_award_usd: amount,
          active_awards: 1,
          expiring_awards_6_18m: inRenewalWindow ? 1 : 0,
          primary_agency: agency,
          next_expiration_date: endDate,
          naics_code: realNaics,
          sample_award_id: awardId,
        });
      } else {
        existing.total_award_usd += amount;
        existing.active_awards += 1;
        if (inRenewalWindow) existing.expiring_awards_6_18m += 1;
        if (/^[A-Z]{2}$/.test(state)) existing.states.add(state);
        if (!existing.naics_code && realNaics) existing.naics_code = realNaics;
        // Pick closest upcoming future expiration date (earliest future endDate >= today)
        if (endDate && (!existing.next_expiration_date || endDate < existing.next_expiration_date)) {
          existing.next_expiration_date = endDate;
          existing.source_url = sourceUrl;
          existing.sample_award_id = awardId;
        }
      }
    }

    if (grouped.size >= limit * 1.5 || !data.page_metadata?.hasNext) break;
  }

  const samKey = (process.env.SAM_API_KEY || '').trim();
  const topGroups = [...grouped.values()]
    .sort(
      (a, b) =>
        b.expiring_awards_6_18m - a.expiring_awards_6_18m ||
        b.total_award_usd - a.total_award_usd,
    )
    .slice(0, limit);

  if (samKey) {
    for (let i = 0; i < topGroups.length; i += 4) {
      const slice = topGroups.slice(i, i + 4);
      await Promise.all(
        slice.map(async (g) => {
          if (!g.uei) return;
          const sam = await enrichFromSamGov(g.uei, samKey);
          if (sam) {
            if (sam.domain) g.domain = sam.domain;
            if (sam.city) g.city = sam.city;
            if (sam.state && !g.state) g.state = sam.state;
            if (sam.sam_expiration_date) g.sam_expiration_date = sam.sam_expiration_date;
            if (sam.certifications) g.certifications = sam.certifications;
          }
        }),
      );
    }
  }

  const rows = topGroups.map((g) => {
    const operatingStates = Array.from(g.states).sort();
    const renewalBonus = g.expiring_awards_6_18m > 0 ? 10 : 0;
    return {
      ...(g.uei ? { external_account_id: `sa_uei_${g.uei}` } : {}),
      company_name: g.company_name,
      domain: g.domain,
      city: g.city,
      state: g.state,
      linked_states: operatingStates.join('; '),
      locations: Math.max(1, operatingStates.length),
      source_url: g.source_url,
      raw_fact: `${g.company_name} holds ${g.active_awards} active federal contract award${g.active_awards === 1 ? '' : 's'} totaling $${Math.round(g.total_award_usd).toLocaleString()} (lead agency: ${g.primary_agency || 'Federal'}; next expiration ${g.next_expiration_date}${g.expiring_awards_6_18m > 0 ? '; in 6–18 mo renewal window' : ''}).`,
      priority_score: Math.min(98, 74 + (g.total_award_usd >= 2_500_000 ? 12 : 6) + renewalBonus),
      uei: g.uei,
      total_award_usd: Math.round(g.total_award_usd),
      active_awards: g.active_awards,
      expiring_awards_6_18m: g.expiring_awards_6_18m,
      in_renewal_window_6_18m: g.expiring_awards_6_18m > 0 ? 'true' : 'false',
      primary_agency: g.primary_agency,
      contract_end_date: g.next_expiration_date,
      naics_code: g.naics_code,
      sample_award_id: g.sample_award_id,
      ...(g.sam_expiration_date ? { sam_expiration_date: g.sam_expiration_date } : {}),
      ...(g.certifications ? { certifications: g.certifications } : {}),
    };
  });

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
    'uei',
    'total_award_usd',
    'active_awards',
    'expiring_awards_6_18m',
    'in_renewal_window_6_18m',
    'primary_agency',
    'contract_end_date',
    'naics_code',
    'sample_award_id',
    'sam_expiration_date',
    'certifications',
  ];

  const outPath = writeCanonicalCsv(args.out, headers, rows);
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ingestor: 'govcon_usaspending',
        raw_awards_fetched: totalRawAwards,
        expired_awards_filtered_out: skippedExpired,
        sam_gov_enrichment: Boolean(samKey),
        unique_contractors_written: rows.length,
        in_6_18m_renewal_window: rows.filter((r) => r.in_renewal_window_6_18m === 'true').length,
        out_csv: outPath,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('USAspending GovCon ingestor failed:', err.message);
    process.exit(1);
  });
}
