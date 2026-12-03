#!/usr/bin/env node
/**
 * Sales Autonomy — Zero-Friction Salesforce Account Connector & Metadata Generator
 *
 * Features:
 *   1. --generate-metadata <dir> : Exports clean Salesforce SFDX CustomField XML files
 *      (`Sales_Autonomy_ID__c` External ID + dedicated `SA_*__c` fields + Permission Set)
 *      so a Salesforce Admin can deploy all custom fields in one command or 1-click deploy.
 *   2. Read-Back Deduplication : Queries existing Salesforce Accounts via SOQL first,
 *      matches by `Sales_Autonomy_ID__c`, normalized `Website` domain, or exact `Name`,
 *      and tags every record `already_in_crm` vs `net_new`.
 *   3. Non-Destructive Write-Back : Writes ONLY to dedicated `SA_*__c` fields (plus blank
 *      standard `Website` / `BillingCity` / `BillingState`). NEVER overwrites OwnerId,
 *      Description/rep notes, or Account Type.
 *
 * Usage:
 *   # Step 1: Generate SFDX field + PermissionSet XML for the client's Salesforce Admin
 *   node pipelines/deliver_salesforce_upsert.mjs \
 *     --input ./out/run_01/accounts.json \
 *     --generate-metadata ./out/run_01/sf_metadata
 *
 *   # Step 2: Dry-run or live sync
 *   SALESFORCE_INSTANCE_URL=https://acme.my.salesforce.com \
 *   SALESFORCE_ACCESS_TOKEN=00D... \
 *   node pipelines/deliver_salesforce_upsert.mjs \
 *     --input ./out/run_01/accounts.json \
 *     [--report ./out/run_01/salesforce_match_report.json] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_API_VERSION = 'v61.0';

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

function toSfApiKey(key) {
  const cleaned = String(key || '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .replace(/__+/g, '_')
    .slice(0, 30);
  return `SA_Fit_${cleaned}__c`;
}

function toTitleLabel(key) {
  return String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function collectCustomFitKeys(accounts) {
  const keys = new Set();
  for (const acct of accounts) {
    if (!acct.custom_fit_fields || typeof acct.custom_fit_fields !== 'object') continue;
    for (const k of Object.keys(acct.custom_fit_fields)) {
      const norm = k.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      if (norm) keys.add(norm);
      if (keys.size >= 5) break;
    }
    if (keys.size >= 5) break;
  }
  return Array.from(keys).sort();
}

function buildFieldSpecs(customKeys) {
  const base = [
    {
      apiName: 'Sales_Autonomy_ID__c',
      label: 'Sales Autonomy Account ID',
      type: 'Text',
      length: 80,
      externalId: true,
      unique: true,
      help: 'Unique stable account ID managed by Sales Autonomy.',
    },
    {
      apiName: 'SA_Vertical__c',
      label: 'SA Vertical',
      type: 'Text',
      length: 120,
      help: 'Custom market database vertical.',
    },
    {
      apiName: 'SA_Location_Count__c',
      label: 'SA Verified Locations',
      type: 'Number',
      precision: 8,
      scale: 0,
      help: 'Total verified operating locations grouped under this parent company.',
    },
    {
      apiName: 'SA_Operating_States__c',
      label: 'SA Operating States',
      type: 'Text',
      length: 255,
      help: 'Comma-separated operating U.S. states.',
    },
    {
      apiName: 'SA_Team_Page_URL__c',
      label: 'SA Leadership Page URL',
      type: 'Url',
      help: 'Public leadership, team, or locations page URL.',
    },
    {
      apiName: 'SA_Target_Buyer_Titles__c',
      label: 'SA Target Buyer Titles',
      type: 'Text',
      length: 255,
      help: 'Recommended decision-maker job titles.',
    },
    {
      apiName: 'SA_Observed_Fact__c',
      label: 'SA Verified Fact',
      type: 'LongTextArea',
      length: 32000,
      visibleLines: 3,
      help: 'Observed factual detail from public websites, registries, or filings.',
    },
    {
      apiName: 'SA_Fit_Reason__c',
      label: 'SA Why They Qualify',
      type: 'LongTextArea',
      length: 32000,
      visibleLines: 3,
      help: 'Qualification rule passed by this account.',
    },
    {
      apiName: 'SA_Source_URL__c',
      label: 'SA Source Proof Link',
      type: 'Url',
      help: 'Direct source URL proving the account details.',
    },
    {
      apiName: 'SA_Confidence_Status__c',
      label: 'SA Verification Status',
      type: 'Text',
      length: 40,
      help: 'verified, partial, or not_verified.',
    },
    {
      apiName: 'SA_Record_Status__c',
      label: 'SA Account Status',
      type: 'Text',
      length: 40,
      help: 'active, acquired, closed, or out_of_fit.',
    },
    {
      apiName: 'SA_Last_Checked__c',
      label: 'SA Last Verified Date',
      type: 'Text',
      length: 60,
      help: 'ISO timestamp of the latest verification check.',
    },
  ];

  const dynamic = customKeys.map((k) => ({
    apiName: toSfApiKey(k),
    label: `SA ${toTitleLabel(k)}`.slice(0, 40),
    type: 'Text',
    length: 255,
    help: `Custom researched field (${k}) synced by Sales Autonomy.`,
  }));

  return [...base, ...dynamic];
}

function renderCustomFieldXml(spec) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">',
    `    <fullName>${escapeXml(spec.apiName)}</fullName>`,
    `    <label>${escapeXml(spec.label)}</label>`,
    `    <type>${escapeXml(spec.type)}</type>`,
  ];
  if (spec.length) lines.push(`    <length>${spec.length}</length>`);
  if (spec.precision) lines.push(`    <precision>${spec.precision}</precision>`);
  if (spec.scale !== undefined) lines.push(`    <scale>${spec.scale}</scale>`);
  if (spec.visibleLines) lines.push(`    <visibleLines>${spec.visibleLines}</visibleLines>`);
  if (spec.externalId) lines.push('    <externalId>true</externalId>');
  if (spec.unique) {
    lines.push('    <unique>true</unique>');
    lines.push('    <caseSensitive>false</caseSensitive>');
  }
  if (spec.help) lines.push(`    <inlineHelpText>${escapeXml(spec.help)}</inlineHelpText>`);
  lines.push('</CustomField>');
  return `${lines.join('\n')}\n`;
}

function renderPermissionSetXml(specs) {
  const perms = specs
    .map((s) =>
      [
        '    <fieldPermissions>',
        '        <editable>true</editable>',
        `        <field>Account.${escapeXml(s.apiName)}</field>`,
        '        <readable>true</readable>',
        '    </fieldPermissions>',
      ].join('\n'),
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<PermissionSet xmlns="http://soap.sforce.com/2006/04/metadata">',
    '    <description>Read and write access to dedicated Sales Autonomy Account fields.</description>',
    '    <hasActivationRequired>false</hasActivationRequired>',
    '    <label>Sales Autonomy Sync Access</label>',
    perms,
    '</PermissionSet>',
    '',
  ].join('\n');
}

function writeSfdxMetadata(outDir, specs) {
  const fieldsDir = path.join(outDir, 'objects', 'Account', 'fields');
  const permDir = path.join(outDir, 'permissionsets');
  fs.mkdirSync(fieldsDir, { recursive: true });
  fs.mkdirSync(permDir, { recursive: true });

  for (const spec of specs) {
    fs.writeFileSync(
      path.join(fieldsDir, `${spec.apiName}.field-meta.xml`),
      renderCustomFieldXml(spec),
    );
  }
  fs.writeFileSync(
    path.join(permDir, 'Sales_Autonomy_Sync_Access.permissionset-meta.xml'),
    renderPermissionSetXml(specs),
  );
  return {
    output_dir: outDir,
    fields_generated: specs.length,
    permission_set: path.join(permDir, 'Sales_Autonomy_Sync_Access.permissionset-meta.xml'),
  };
}

function buildSaPayload(acct, customKeys) {
  const payload = {
    Sales_Autonomy_ID__c: acct.external_account_id,
    SA_Vertical__c: (acct.vertical || '').slice(0, 120),
    SA_Location_Count__c: Number(acct.location_count ?? 1),
    SA_Operating_States__c: (acct.operating_states || []).join(', ').slice(0, 255),
    SA_Team_Page_URL__c: acct.team_page_url || null,
    SA_Target_Buyer_Titles__c: (acct.target_buyer_titles || []).join(', ').slice(0, 255),
    SA_Observed_Fact__c: acct.raw_fact || '',
    SA_Fit_Reason__c: acct.fit_rule_passed || '',
    SA_Source_URL__c: acct.source_url || null,
    SA_Confidence_Status__c: acct.confidence_status || 'verified',
    SA_Record_Status__c: acct.record_status || 'active',
    SA_Last_Checked__c: acct.last_checked_at || new Date().toISOString(),
  };

  for (const k of customKeys) {
    const val = acct.custom_fit_fields?.[k];
    if (val !== undefined && val !== null) {
      payload[toSfApiKey(k)] = String(val).slice(0, 255);
    }
  }
  return payload;
}

function buildStandardDefaults(acct) {
  const std = { Name: acct.parent_company };
  if (acct.domain) std.Website = `https://${acct.domain}`;
  if (acct.hq_city) std.BillingCity = acct.hq_city;
  if (acct.hq_state) std.BillingState = acct.hq_state;
  return std;
}

async function sfRequest(instanceUrl, token, method, endpoint, body) {
  const url = endpoint.startsWith('http') ? endpoint : `${instanceUrl.replace(/\/$/, '')}${endpoint}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Salesforce ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 240)}`);
  }
  if (res.status === 204) return {};
  return res.json();
}

async function readBackExistingAccounts(instanceUrl, token, apiVersion) {
  const soql =
    'SELECT Id, Name, Website, BillingCity, BillingState, Sales_Autonomy_ID__c FROM Account';
  let endpoint = `/services/data/${apiVersion}/query?q=${encodeURIComponent(soql)}`;

  const byExternalId = new Map();
  const byDomain = new Map();
  const byName = new Map();
  let totalRead = 0;

  while (endpoint) {
    const data = await sfRequest(instanceUrl, token, 'GET', endpoint);
    for (const rec of data.records || []) {
      totalRead += 1;
      const extId = rec.Sales_Autonomy_ID__c;
      const dom = normalizeDomain(rec.Website);
      const normName = normalizeName(rec.Name);

      if (extId) byExternalId.set(extId, rec);
      if (dom && !byDomain.has(dom)) byDomain.set(dom, rec);
      if (normName && !byName.has(normName)) byName.set(normName, rec);
    }
    endpoint = data.nextRecordsUrl || null;
  }

  return { totalRead, byExternalId, byDomain, byName };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);
  const apiVersion = process.env.SALESFORCE_API_VERSION || DEFAULT_API_VERSION;

  if (!args.input) {
    console.error(
      'Usage: node pipelines/deliver_salesforce_upsert.mjs --input <accounts.json> [--generate-metadata <dir>] [--report <match_report.json>] [--limit 100] [--dry-run]',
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
  const fieldSpecs = buildFieldSpecs(customKeys);

  let metadataResult = null;
  if (args['generate-metadata']) {
    metadataResult = writeSfdxMetadata(path.resolve(args['generate-metadata']), fieldSpecs);
  }

  if (dryRun || (args['generate-metadata'] && !process.env.SALESFORCE_ACCESS_TOKEN)) {
    const sample = accounts[0] || null;
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          accounts_ready: accounts.length,
          metadata_generated: metadataResult,
          custom_fields_defined: fieldSpecs.map((f) => f.apiName),
          safety_rules: [
            'Reads existing Salesforce Accounts via SOQL first to avoid duplicates and tag already_in_crm.',
            'Writes ONLY to Sales_Autonomy_ID__c, SA_*__c fields, and blank standard fields.',
            'NEVER overwrites OwnerId, Description/rep notes, or Account Type.',
          ],
          sample_create_payload: sample
            ? { ...buildStandardDefaults(sample), ...buildSaPayload(sample, customKeys) }
            : null,
          sample_existing_patch_payload: sample ? buildSaPayload(sample, customKeys) : null,
        },
        null,
        2,
      ),
    );
    return;
  }

  const instanceUrl = process.env.SALESFORCE_INSTANCE_URL;
  const token = process.env.SALESFORCE_ACCESS_TOKEN;
  if (!instanceUrl || !token) {
    throw new Error('Missing SALESFORCE_INSTANCE_URL or SALESFORCE_ACCESS_TOKEN environment variable.');
  }

  const existingIndex = await readBackExistingAccounts(instanceUrl, token, apiVersion);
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

    const saProps = buildSaPayload(acct, customKeys);
    const stdProps = buildStandardDefaults(acct);

    if (!matched) {
      await sfRequest(instanceUrl, token, 'POST', `/services/data/${apiVersion}/sobjects/Account`, {
        ...stdProps,
        ...saProps,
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

    const patchProps = { ...saProps };
    for (const [k, v] of Object.entries(stdProps)) {
      if (!matched[k] && v) {
        patchProps[k] = v;
      }
    }

    await sfRequest(
      instanceUrl,
      token,
      'PATCH',
      `/services/data/${apiVersion}/sobjects/Account/${matched.Id}`,
      patchProps,
    );
    updatedExisting += 1;
    matchReport.push({
      external_account_id: acct.external_account_id,
      parent_company: acct.parent_company,
      domain: acct.domain,
      already_in_crm: true,
      salesforce_account_id: matched.Id,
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
        metadata_generated: metadataResult,
        existing_crm_accounts_scanned: existingIndex.totalRead,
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
  console.error('Salesforce sync failed:', err.message);
  process.exit(1);
});
