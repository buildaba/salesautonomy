#!/usr/bin/env node
/**
 * Sales Autonomy — Real CRM / ZoomInfo Gap Scorecard Engine (P0)
 *
 * Diffs a client's exported CRM / ZoomInfo / Apollo account CSV or JSON against
 * our verified `accounts.json` to compute real, auditable coverage gaps (eliminating
 * hardcoded `--missed-pct 68` estimates).
 *
 * Matching logic (strictly pure corporate entity fields, zero PII retained):
 *   1. Exact normalized root domain match (`domain`, `website`, `company_domain`)
 *   2. Exact registry identifier match (`npi`, `usdot`, `ein`, `uei`)
 *   3. Canonical parent company stem match (`parent_company` / `account_name`)
 *
 * Usage:
 *   node pipelines/compute_crm_gap_scorecard.mjs \
 *     --accounts ./out/run_01/accounts.json \
 *     --crm ./client_crm_export.csv \
 *     [--acv 35000] \
 *     [--out-dir ./out/run_01]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { cleanRootDomain } from './lib/domain_resolver.mjs';
import { scanObjectForPii } from './qa_audit.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[key] = true;
    else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function canonicalCompanyName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(llc|l\.l\.c\.|inc|inc\.|corp|corporation|co|co\.|ltd|pllc|pc|p\.c\.|pa|p\.a\.|lp|llp|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) =>
    h.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
  );
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

function readRecordsFile(filePath) {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, 'utf8');
  if (abs.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed.accounts)) return parsed.accounts;
    if (Array.isArray(parsed.rows)) return parsed.rows;
    return [];
  }
  return parseCsvRows(raw);
}

/**
 * Pure function computing an auditable CRM vs. Verified Accounts gap scorecard.
 */
export function computeCrmGapScorecard({ verifiedAccounts = [], crmRows = [], acvUsd = 35000 } = {}) {
  const activeVerified = verifiedAccounts.filter(
    (a) => String(a.record_status || 'active').toLowerCase() === 'active',
  );

  // Build CRM indexes
  const crmDomainCounts = new Map();
  const crmNameToDomains = new Map();
  const crmRegistryIds = new Set();

  for (const row of crmRows) {
    const rawDomain =
      row.domain ||
      row.website ||
      row.company_domain ||
      row.website_url ||
      row.company_website ||
      row.url ||
      '';
    const dom = cleanRootDomain(rawDomain);
    const rawName =
      row.parent_company ||
      row.company_name ||
      row.account_name ||
      row.company ||
      row.name ||
      row.organization ||
      '';
    const cname = canonicalCompanyName(rawName);

    if (dom) {
      crmDomainCounts.set(dom, (crmDomainCounts.get(dom) || 0) + 1);
    }
    if (cname) {
      if (!crmNameToDomains.has(cname)) crmNameToDomains.set(cname, new Set());
      if (dom) crmNameToDomains.get(cname).add(dom);
    }

    for (const idKey of ['npi', 'usdot', 'usdot_number', 'dot_number', 'ein', 'uei']) {
      const val = String(row[idKey] || row.identifiers?.[idKey] || '').trim().toUpperCase();
      if (val) crmRegistryIds.add(`${idKey.replace(/_number$/, '')}:${val}`);
    }
  }

  let matchedByDomain = 0;
  let matchedByRegistryId = 0;
  let matchedByNameOnly = 0;
  let staleOrMissingDomainInCrm = 0;
  let unrolledCrmDuplicates = 0;
  const missedAccounts = [];
  const matchedAccounts = [];

  for (const acct of activeVerified) {
    const dom = cleanRootDomain(acct.domain);
    const cname = canonicalCompanyName(acct.parent_company || acct.company_name);
    const brandName = canonicalCompanyName(acct.pipeline_meta?.resolved_brand_name || acct.brand_name || '');
    const ids = acct.identifiers || {};

    let matchMethod = null;

    if (dom && crmDomainCounts.has(dom)) {
      matchMethod = 'domain';
      matchedByDomain += 1;
      const dupCount = crmDomainCounts.get(dom);
      if (dupCount > 1) unrolledCrmDuplicates += dupCount - 1;
    }

    if (!matchMethod) {
      for (const [ik, iv] of Object.entries(ids)) {
        const key = `${ik.toLowerCase()}:${String(iv || '').trim().toUpperCase()}`;
        if (iv && crmRegistryIds.has(key)) {
          matchMethod = 'registry_id';
          matchedByRegistryId += 1;
          break;
        }
      }
    }

    if (!matchMethod) {
      const nameHit = (cname && crmNameToDomains.has(cname))
        ? cname
        : brandName && crmNameToDomains.has(brandName)
          ? brandName
          : null;
      if (nameHit) {
        matchMethod = 'name_only';
        matchedByNameOnly += 1;
        const crmDoms = crmNameToDomains.get(nameHit);
        if (dom && (!crmDoms || !crmDoms.has(dom))) {
          staleOrMissingDomainInCrm += 1;
        }
      }
    }

    if (matchMethod) {
      matchedAccounts.push({
        external_account_id: acct.external_account_id,
        parent_company: acct.parent_company,
        domain: dom,
        match_method: matchMethod,
      });
    } else {
      missedAccounts.push({
        external_account_id: acct.external_account_id,
        parent_company: acct.parent_company,
        domain: dom,
        hq: [acct.hq_city, acct.hq_state].filter(Boolean).join(', ') || 'United States',
        location_count: Number(acct.location_count || 1),
        priority_score: Number(acct.priority_score || 0),
        signal_events: Array.isArray(acct.signal_events) ? acct.signal_events : [],
        source_url: acct.source_url || null,
      });
    }
  }

  const totalVerified = activeVerified.length;
  const matchedTotal = matchedAccounts.length;
  const missedCount = missedAccounts.length;
  const missedPct = totalVerified > 0 ? Math.round((missedCount / totalVerified) * 100) : 0;
  const estimatedPipelineUsd =
    Math.round(((missedCount * Number(acvUsd || 35000) * 0.25) / 5000)) * 5000;

  missedAccounts.sort(
    (a, b) => b.priority_score - a.priority_score || b.location_count - a.location_count,
  );

  const scorecard = {
    computed_at: new Date().toISOString(),
    methodology: 'deterministic_crm_diff',
    crm_rows_analyzed: crmRows.length,
    verified_parent_accounts: totalVerified,
    crm_matched_count: matchedTotal,
    missed_accounts_count: missedCount,
    missed_by_current_stack_pct: missedPct,
    match_breakdown: {
      by_domain: matchedByDomain,
      by_registry_id: matchedByRegistryId,
      by_name_only: matchedByNameOnly,
    },
    crm_hygiene_gaps: {
      unrolled_duplicate_rows_in_crm: unrolledCrmDuplicates,
      stale_or_missing_domain_in_crm: staleOrMissingDomainInCrm,
    },
    acv_assumption_usd: Number(acvUsd || 35000),
    estimated_pipeline_usd: estimatedPipelineUsd,
    top_missed_accounts: missedAccounts.slice(0, 15),
  };

  const piiHits = scanObjectForPii(scorecard);
  if (piiHits.length > 0) {
    throw new Error(`CRM Gap Scorecard blocked by zero-PII guard: ${piiHits.join('; ')}`);
  }
  return scorecard;
}

function buildScorecardMarkdown(sc) {
  const lines = [
    '# TAM & CRM Gap Scorecard',
    '',
    `- **Computed at:** ${sc.computed_at}`,
    `- **Client CRM / ZoomInfo Rows Audited:** ${sc.crm_rows_analyzed.toLocaleString()}`,
    `- **Verified Active Parent Accounts Found:** ${sc.verified_parent_accounts.toLocaleString()}`,
    `- **Matched in Client CRM:** ${sc.crm_matched_count.toLocaleString()} (domain: ${sc.match_breakdown.by_domain}, registry ID: ${sc.match_breakdown.by_registry_id}, name only: ${sc.match_breakdown.by_name_only})`,
    `- **Missed by Client CRM:** ${sc.missed_accounts_count.toLocaleString()} (**${sc.missed_by_current_stack_pct}%** whitespace)`,
    `- **Unrolled Duplicate Rows in CRM:** ${sc.crm_hygiene_gaps.unrolled_duplicate_rows_in_crm}`,
    `- **Matched Accounts Missing / Stale Domain in CRM:** ${sc.crm_hygiene_gaps.stale_or_missing_domain_in_crm}`,
    `- **Estimated Addressable Whitespace Pipeline (25% capture @ $${sc.acv_assumption_usd.toLocaleString()} ACV):** $${sc.estimated_pipeline_usd.toLocaleString()}`,
    '',
    '## Top Missed High-Priority Accounts',
    '',
    '| Parent Company | Domain | HQ | Sites | Score | Proof |',
    '| :--- | :--- | :--- | ---: | ---: | :--- |',
  ];

  for (const m of sc.top_missed_accounts) {
    const src = m.source_url ? `[Source](${m.source_url})` : '—';
    lines.push(`| ${m.parent_company} | ${m.domain || '—'} | ${m.hq} | ${m.location_count} | ${m.priority_score} | ${src} |`);
  }
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.accounts || !args.crm) {
    console.error(
      'Usage: node pipelines/compute_crm_gap_scorecard.mjs --accounts <accounts.json> --crm <client_crm.csv|json> [--acv 35000] [--out-dir <dir>]',
    );
    process.exit(1);
  }

  const verifiedAccounts = readRecordsFile(args.accounts);
  const crmRows = readRecordsFile(args.crm);
  const acvUsd = args.acv ? Number(args.acv) : 35000;
  const scorecard = computeCrmGapScorecard({ verifiedAccounts, crmRows, acvUsd });

  const outDir = path.resolve(args['out-dir'] || path.dirname(path.resolve(args.accounts)));
  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, 'crm_gap_scorecard.json');
  const mdPath = path.join(outDir, 'crm_gap_scorecard.md');
  fs.writeFileSync(jsonPath, `${JSON.stringify(scorecard, null, 2)}\n`, 'utf8');
  fs.writeFileSync(mdPath, buildScorecardMarkdown(scorecard), 'utf8');

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        ...scorecard,
        outputs: { json: jsonPath, markdown: mdPath },
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('CRM Gap Scorecard failed:', err.message);
    process.exit(1);
  });
}
