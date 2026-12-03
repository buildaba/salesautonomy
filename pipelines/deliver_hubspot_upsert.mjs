#!/usr/bin/env node
/**
 * Sales Autonomy — Zero-Friction HubSpot Company Connector
 *
 * Features:
 *   1. --provision-fields : Auto-creates a dedicated "Sales Autonomy Account Data"
 *      property group and clean `sa_*` company properties via HubSpot Properties API v3
 *      (handles 409 Conflict idempotently—zero manual field creation for clients).
 *   2. Read-Back Deduplication : Reads existing HubSpot Companies first, normalizes
 *      domains/names, tags every record as `already_in_crm` vs `net_new`, and prevents
 *      duplicate records.
 *   3. Non-Destructive Write-Back : Writes ONLY to dedicated `sa_*` fields (plus blank
 *      standard fields like city/state/website). NEVER overwrites rep notes, lifecycle
 *      stage, or owners.
 *
 * Required HubSpot Private App scopes (3 checkboxes):
 *   - crm.objects.companies.read
 *   - crm.objects.companies.write
 *   - crm.schemas.companies.write  (only needed when running --provision-fields)
 *
 * Usage:
 *   HUBSPOT_ACCESS_TOKEN=pat-na1-... node pipelines/deliver_hubspot_upsert.mjs \
 *     --input ./out/run_01/accounts.json \
 *     [--provision-fields] \
 *     [--report ./out/run_01/hubspot_match_report.json] \
 *     [--limit 100] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';

const HUBSPOT_BASE = 'https://api.hubapi.com';
const PROPERTY_GROUP_NAME = 'sales_autonomy_data';
const PROPERTY_GROUP_LABEL = 'Sales Autonomy Account Data';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

function normalizeDomain(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (!cleaned.includes('://')) cleaned = `https://${cleaned}`;
  try {
    const u = new URL(cleaned);
    return u.hostname.replace(/^www\./, '').trim() || null;
  } catch {
    return null;
  }
}

function normalizeName(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\b(llc|inc|corp|corporation|co|ltd|pllc|pc|pa|lp|llp)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toSnake(key) {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
}

function toTitleLabel(key) {
  return String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function collectCustomFitKeys(accounts) {
  const keys = new Set();
  for (const acct of accounts) {
    if (!acct.custom_fit_fields || typeof acct.custom_fit_fields !== 'object') continue;
    for (const k of Object.keys(acct.custom_fit_fields)) {
      const safe = toSnake(k);
      if (safe) keys.add(safe);
      if (keys.size >= 5) break;
    }
    if (keys.size >= 5) break;
  }
  return Array.from(keys).sort();
}

function buildPropertyDefinitions(customKeys) {
  const baseProps = [
    {
      name: 'sa_external_id',
      label: 'Sales Autonomy Account ID',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Stable deterministic account ID managed by Sales Autonomy.',
    },
    {
      name: 'sa_vertical',
      label: 'Sales Autonomy Vertical',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Custom market database category.',
    },
    {
      name: 'sa_location_count',
      label: 'Verified Location Count',
      type: 'number',
      fieldType: 'number',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Total verified operating sites grouped under this parent company.',
    },
    {
      name: 'sa_operating_states',
      label: 'Operating States',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Comma-separated U.S. states where this company operates.',
    },
    {
      name: 'sa_team_page_url',
      label: 'Leadership / Team Page URL',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Public leadership, about, or locations page URL.',
    },
    {
      name: 'sa_target_buyer_titles',
      label: 'Target Buyer Titles',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Recommended decision-maker job titles for outreach or contact enrichment.',
    },
    {
      name: 'sa_observed_fact',
      label: 'Verified Fact',
      type: 'string',
      fieldType: 'textarea',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Direct public fact observed on source websites, registries, or filings.',
    },
    {
      name: 'sa_fit_reason',
      label: 'Why They Qualify',
      type: 'string',
      fieldType: 'textarea',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Plain-English qualification rule passed by this company.',
    },
    {
      name: 'sa_source_url',
      label: 'Verification Source Link',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Direct source URL proving the verified account facts.',
    },
    {
      name: 'sa_confidence_status',
      label: 'Verification Confidence',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'verified, partial, or not_verified.',
    },
    {
      name: 'sa_record_status',
      label: 'Account Status',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'active, acquired, closed, or out_of_fit.',
    },
    {
      name: 'sa_last_checked',
      label: 'Last Verified Date',
      type: 'string',
      fieldType: 'text',
      groupName: PROPERTY_GROUP_NAME,
      description: 'Most recent ISO timestamp checked by Sales Autonomy.',
    },
  ];

  const dynamicProps = customKeys.map((k) => ({
    name: `sa_fit_${k}`,
    label: `SA Custom: ${toTitleLabel(k)}`,
    type: 'string',
    fieldType: 'text',
    groupName: PROPERTY_GROUP_NAME,
    description: `Custom researched account attribute (${k}) synced by Sales Autonomy.`,
  }));

  return [...baseProps, ...dynamicProps];
}

function buildSaProperties(acct, customKeys) {
  const sa = {
    sa_external_id: acct.external_account_id || '',
    sa_vertical: acct.vertical || '',
    sa_location_count: String(acct.location_count ?? 1),
    sa_operating_states: (acct.operating_states || []).join(', '),
    sa_team_page_url: acct.team_page_url || '',
    sa_target_buyer_titles: (acct.target_buyer_titles || []).join(', '),
    sa_observed_fact: acct.raw_fact || '',
    sa_fit_reason: acct.fit_rule_passed || '',
    sa_source_url: acct.source_url || '',
    sa_confidence_status: acct.confidence_status || 'verified',
    sa_record_status: acct.record_status || 'active',
    sa_last_checked: acct.last_checked_at || new Date().toISOString(),
  };

  for (const k of customKeys) {
    const val = acct.custom_fit_fields?.[k];
    if (val !== undefined && val !== null) {
      sa[`sa_fit_${k}`] = String(val);
    }
  }
  return sa;
}

function buildStandardDefaults(acct) {
  const std = { name: acct.parent_company };
  if (acct.domain) {
    std.domain = acct.domain;
    std.website = `https://${acct.domain}`;
  }
  if (acct.hq_city) std.city = acct.hq_city;
  if (acct.hq_state) std.state = acct.hq_state;
  return std;
}

async function hsRequest(token, method, endpoint, body, allowConflict = false) {
  const res = await fetch(`${HUBSPOT_BASE}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (allowConflict && res.status === 409) {
    return { conflict: true };
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HubSpot ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 240)}`);
  }
  if (res.status === 204) return {};
  return res.json();
}

async function provisionHubSpotSchema(token, propDefs) {
  const groupRes = await hsRequest(
    token,
    'POST',
    '/crm/v3/properties/companies/groups',
    {
      name: PROPERTY_GROUP_NAME,
      label: PROPERTY_GROUP_LABEL,
      displayOrder: -1,
    },
    true,
  );

  let createdProps = 0;
  let existingProps = 0;
  for (const prop of propDefs) {
    const res = await hsRequest(token, 'POST', '/crm/v3/properties/companies', prop, true);
    if (res.conflict) existingProps += 1;
    else createdProps += 1;
  }

  return {
    group: PROPERTY_GROUP_NAME,
    group_status: groupRes.conflict ? 'already_exists' : 'created',
    properties_created: createdProps,
    properties_already_existing: existingProps,
  };
}

async function readBackExistingCompanies(token) {
  const byDomain = new Map();
  const byExternalId = new Map();
  const byName = new Map();
  let after = null;
  let totalRead = 0;

  while (true) {
    const params = new URLSearchParams({
      limit: '100',
      properties: 'name,domain,website,city,state,sa_external_id',
    });
    if (after) params.set('after', after);

    const data = await hsRequest(token, 'GET', `/crm/v3/objects/companies?${params.toString()}`);
    for (const c of data.results || []) {
      totalRead += 1;
      const props = c.properties || {};
      const extId = props.sa_external_id;
      const dom = normalizeDomain(props.domain || props.website);
      const normName = normalizeName(props.name);

      if (extId) byExternalId.set(extId, c);
      if (dom && !byDomain.has(dom)) byDomain.set(dom, c);
      if (normName && !byName.has(normName)) byName.set(normName, c);
    }

    after = data?.paging?.next?.after || null;
    if (!after) break;
  }

  return { totalRead, byDomain, byExternalId, byName };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);
  const provisionFields = Boolean(args['provision-fields']);

  if (!args.input) {
    console.error(
      'Usage: node pipelines/deliver_hubspot_upsert.mjs --input <accounts.json> [--provision-fields] [--report <match_report.json>] [--limit 100] [--dry-run]',
    );
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.accounts || [];
  const limit = args.limit
    ? Math.min(rows.length, Number.parseInt(String(args.limit), 10) || rows.length)
    : rows.length;
  const accounts = rows.slice(0, limit);
  const customKeys = collectCustomFitKeys(accounts);
  const propDefs = buildPropertyDefinitions(customKeys);

  if (dryRun) {
    const sample = accounts[0] || null;
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          accounts_ready: accounts.length,
          property_group: {
            name: PROPERTY_GROUP_NAME,
            label: PROPERTY_GROUP_LABEL,
            properties_count: propDefs.length,
            property_names: propDefs.map((p) => p.name),
          },
          provision_fields_enabled: provisionFields,
          safety_rules: [
            'Reads all existing HubSpot Companies first to prevent duplicates and tag already_in_crm vs net_new.',
            'Writes ONLY to dedicated sa_* fields and blank standard fields.',
            'NEVER overwrites rep notes, lifecycle stage, or deal owners.',
          ],
          sample_new_company_payload: sample
            ? {
                properties: {
                  ...buildStandardDefaults(sample),
                  ...buildSaProperties(sample, customKeys),
                },
              }
            : null,
          sample_existing_company_patch: sample
            ? {
                properties: buildSaProperties(sample, customKeys),
              }
            : null,
        },
        null,
        2,
      ),
    );
    return;
  }

  const token = process.env.HUBSPOT_ACCESS_TOKEN;
  if (!token) {
    throw new Error('Missing HUBSPOT_ACCESS_TOKEN environment variable.');
  }

  let schemaResult = null;
  if (provisionFields) {
    schemaResult = await provisionHubSpotSchema(token, propDefs);
  }

  const existingIndex = await readBackExistingCompanies(token);

  let created = 0;
  let updatedExisting = 0;
  const matchReport = [];

  for (const acct of accounts) {
    const dom = normalizeDomain(acct.domain);
    const normName = normalizeName(acct.parent_company);
    const matched =
      existingIndex.byExternalId.get(acct.external_account_id) ||
      (dom ? existingIndex.byDomain.get(dom) : null) ||
      existingIndex.byName.get(normName) ||
      null;

    const saProps = buildSaProperties(acct, customKeys);
    const stdProps = buildStandardDefaults(acct);

    if (!matched) {
      await hsRequest(token, 'POST', '/crm/v3/objects/companies', {
        properties: { ...stdProps, ...saProps },
      });
      created += 1;
      matchReport.push({
        external_account_id: acct.external_account_id,
        parent_company: acct.parent_company,
        domain: acct.domain,
        already_in_crm: false,
        action: 'created',
      });
      continue;
    }

    // Fill ONLY blank standard properties + always refresh dedicated sa_* fields
    const currentProps = matched.properties || {};
    const patchProps = { ...saProps };
    for (const [k, v] of Object.entries(stdProps)) {
      if (!currentProps[k] && v) {
        patchProps[k] = v;
      }
    }

    await hsRequest(token, 'PATCH', `/crm/v3/objects/companies/${matched.id}`, {
      properties: patchProps,
    });
    updatedExisting += 1;
    matchReport.push({
      external_account_id: acct.external_account_id,
      parent_company: acct.parent_company,
      domain: acct.domain,
      already_in_crm: true,
      hubspot_company_id: matched.id,
      action: 'updated_sa_fields_only',
    });
  }

  if (args.report) {
    const reportPath = path.resolve(args.report);
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, `${JSON.stringify(matchReport, null, 2)}\n`);
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        schema_provisioned: schemaResult,
        existing_crm_companies_scanned: existingIndex.totalRead,
        net_new_created: created,
        already_in_crm_updated: updatedExisting,
        report_written: args.report ? path.resolve(args.report) : null,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('HubSpot sync failed:', err.message);
  process.exit(1);
});
