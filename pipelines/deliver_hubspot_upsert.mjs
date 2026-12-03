#!/usr/bin/env node
/**
 * Sales Autonomy — Safe Non-Destructive HubSpot Company Upsert
 *
 * Syncs pure corporate account records into HubSpot Companies by matching on
 * `domain` first (or exact `name` if no domain exists).
 *
 * Safety rule:
 *   - Never overwrites existing rep notes, lifecycle stage, or filled standard fields.
 *   - Only fills blank standard fields on existing Companies, or creates new Companies.
 *
 * Usage:
 *   HUBSPOT_ACCESS_TOKEN=pat-na1-... node pipelines/deliver_hubspot_upsert.mjs \
 *     --input ./out/run_01/accounts.json \
 *     [--limit 50] \
 *     [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';

const HUBSPOT_BASE = 'https://api.hubapi.com';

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

function buildDescriptionNote(acct) {
  const lines = [
    `[Sales Autonomy Verified Account]`,
    `Observed Fact: ${acct.raw_fact}`,
    `Fit Rule Passed: ${acct.fit_rule_passed}`,
    `Locations: ${acct.location_count} (${(acct.operating_states || []).join(', ') || acct.hq_state || 'U.S.'})`,
    `Target Buyer Titles: ${(acct.target_buyer_titles || []).join(', ')}`,
  ];
  if (acct.team_page_url) lines.push(`Leadership Page: ${acct.team_page_url}`);
  if (acct.source_url) lines.push(`Source Proof: ${acct.source_url}`);
  return lines.join('\n');
}

function toHubSpotProperties(acct) {
  const props = {
    name: acct.parent_company,
    description: buildDescriptionNote(acct),
  };
  if (acct.domain) {
    props.domain = acct.domain;
    props.website = `https://${acct.domain}`;
  }
  if (acct.hq_city) props.city = acct.hq_city;
  if (acct.hq_state) props.state = acct.hq_state;
  return props;
}

async function hsRequest(token, method, endpoint, body) {
  const res = await fetch(`${HUBSPOT_BASE}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HubSpot ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 220)}`);
  }
  return res.json();
}

async function findExistingCompany(token, acct) {
  const filter = acct.domain
    ? { propertyName: 'domain', operator: 'EQ', value: acct.domain }
    : { propertyName: 'name', operator: 'EQ', value: acct.parent_company };

  const data = await hsRequest(token, 'POST', '/crm/v3/objects/companies/search', {
    filterGroups: [{ filters: [filter] }],
    properties: ['name', 'domain', 'website', 'city', 'state', 'description'],
    limit: 1,
  });

  return data?.results?.[0] || null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);

  if (!args.input) {
    console.error(
      'Usage: node pipelines/deliver_hubspot_upsert.mjs --input <accounts.json> [--limit 50] [--dry-run]',
    );
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.accounts || [];
  const limit = args.limit ? Math.min(rows.length, Number.parseInt(String(args.limit), 10) || rows.length) : rows.length;
  const accounts = rows.slice(0, limit);

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry_run',
          accounts_ready: accounts.length,
          non_destructive_rule: 'Only fills empty fields on existing HubSpot Companies; never overwrites rep notes.',
          sample_create_payload: accounts[0] ? { properties: toHubSpotProperties(accounts[0]) } : null,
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

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const acct of accounts) {
    const desired = toHubSpotProperties(acct);
    const existing = await findExistingCompany(token, acct);

    if (!existing) {
      await hsRequest(token, 'POST', '/crm/v3/objects/companies', { properties: desired });
      created += 1;
      continue;
    }

    // Only fill properties that are currently blank on the existing HubSpot Company
    const currentProps = existing.properties || {};
    const patchProps = {};
    for (const [k, v] of Object.entries(desired)) {
      if (!currentProps[k] && v) {
        patchProps[k] = v;
      }
    }

    if (Object.keys(patchProps).length === 0) {
      skipped += 1;
      continue;
    }

    await hsRequest(token, 'PATCH', `/crm/v3/objects/companies/${existing.id}`, {
      properties: patchProps,
    });
    updated += 1;
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        created,
        updated_blank_fields_only: updated,
        unchanged_skipped: skipped,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('HubSpot upsert failed:', err.message);
  process.exit(1);
});
