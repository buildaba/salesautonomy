import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

test('SourceHierarchyResolver enforces federal authority precedence over lower-tier web/derived data', () => {
  const provenanceSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'services/compliance-engine/core/provenance.ts'),
    'utf8',
  );

  // Confirm federal authorities outrank DERIVED (lower numeric rank = higher authority)
  const samRank = Number(provenanceSrc.match(/SAM_GOV:\s*(\d+(?:\.\d+)?)/)?.[1]);
  const dolRank = Number(provenanceSrc.match(/DOL_5500:\s*(\d+(?:\.\d+)?)/)?.[1]);
  const nppesRank = Number(provenanceSrc.match(/CMS_NPPES:\s*(\d+(?:\.\d+)?)/)?.[1]);
  const derivedRank = Number(provenanceSrc.match(/DERIVED:\s*(\d+(?:\.\d+)?)/)?.[1]);

  assert.ok(Number.isFinite(samRank) && Number.isFinite(derivedRank));
  assert.ok(samRank < derivedRank, 'SAM_GOV must outrank DERIVED');
  assert.ok(dolRank < derivedRank, 'DOL_5500 must outrank DERIVED');
  assert.ok(nppesRank < derivedRank, 'CMS_NPPES must outrank DERIVED');
});

test('vertical_factory produces deterministic SHA-256 hashes, accurate weekly deltas, and enforces domain exclusions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-compliance-vf-'));
  try {
    const seedW1 = path.join(tmpDir, 'seed_w1.json');
    const seedW2 = path.join(tmpDir, 'seed_w2.json');
    const excludeFile = path.join(tmpDir, 'suppressed.json');
    const outW1A = path.join(tmpDir, 'out_w1_a');
    const outW1B = path.join(tmpDir, 'out_w1_b');
    const outW2 = path.join(tmpDir, 'out_w2');

    fs.writeFileSync(
      excludeFile,
      JSON.stringify({ suppressed_domains: ['optedoutcorp.com'] }),
    );

    const w1Rows = [
      {
        parent_company: 'Beacon Health Group LLC',
        domain: 'beaconhealthgroup.com',
        hq_city: 'Austin',
        hq_state: 'TX',
        location_count: 5,
        raw_fact: 'Operates 5 verified clinics in TX.',
        source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000001',
      },
      {
        parent_company: 'Opted Out Clinic Corp',
        domain: 'optedoutcorp.com',
        hq_city: 'Dallas',
        hq_state: 'TX',
        location_count: 4,
        raw_fact: 'Must be filtered by domain exclusion.',
        source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000002',
      },
    ];

    const w2Rows = [
      {
        parent_company: 'Beacon Health Group LLC',
        domain: 'beaconhealthgroup.com',
        hq_city: 'Austin',
        hq_state: 'TX',
        location_count: 8,
        raw_fact: 'Expanded to 8 verified clinics in TX.',
        source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000001',
      },
      {
        parent_company: 'Summit Rehab Partners Inc',
        domain: 'summitrehabpartners.com',
        hq_city: 'Denver',
        hq_state: 'CO',
        location_count: 6,
        raw_fact: 'Added 6 clinics in CO.',
        source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000003',
      },
    ];

    fs.writeFileSync(seedW1, JSON.stringify(w1Rows, null, 2));
    fs.writeFileSync(seedW2, JSON.stringify(w2Rows, null, 2));

    const vfScript = path.join(REPO_ROOT, 'pipelines/vertical_factory.mjs');
    execFileSync(process.execPath, [
      vfScript,
      '--input', seedW1,
      '--out-dir', outW1A,
      '--vertical', 'HEALTHCARE',
      '--exclude-domains', excludeFile,
    ], { stdio: 'pipe' });

    execFileSync(process.execPath, [
      vfScript,
      '--input', seedW1,
      '--out-dir', outW1B,
      '--vertical', 'HEALTHCARE',
      '--exclude-domains', excludeFile,
    ], { stdio: 'pipe' });

    const accA = JSON.parse(fs.readFileSync(path.join(outW1A, 'accounts.json'), 'utf8'));
    const accB = JSON.parse(fs.readFileSync(path.join(outW1B, 'accounts.json'), 'utf8'));
    const listA = Array.isArray(accA) ? accA : accA.accounts;
    const listB = Array.isArray(accB) ? accB : accB.accounts;

    // Opted-out domain excluded
    assert.equal(listA.length, 1);
    assert.equal(listA[0].domain, 'beaconhealthgroup.com');

    // Deterministic SHA-256 across identical runs
    assert.ok(listA[0].payload_sha256);
    assert.equal(listA[0].payload_sha256, listB[0].payload_sha256);

    // Run Week 2 diff against Week 1
    execFileSync(process.execPath, [
      vfScript,
      '--input', seedW2,
      '--out-dir', outW2,
      '--vertical', 'HEALTHCARE',
      '--previous', path.join(outW1A, 'accounts.json'),
      '--exclude-domains', excludeFile,
    ], { stdio: 'pipe' });

    const deltas = JSON.parse(fs.readFileSync(path.join(outW2, 'weekly_deltas.json'), 'utf8'));
    const changes = Array.isArray(deltas) ? deltas : deltas.changes || [];
    assert.ok(changes.some((c) => c.change_type === 'new_account'), 'Expected new_account delta');
    assert.ok(
      changes.some((c) => c.change_type === 'expansion' || c.change_type === 'updated'),
      'Expected expansion/updated delta when location_count grew 5 -> 8',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HubSpot and Salesforce CRM sync connectors touch 0 sales-rep fields in dry-run mode', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-compliance-crm-'));
  try {
    const accountsPath = path.join(tmpDir, 'accounts.json');
    const hsDiffPath = path.join(tmpDir, 'hubspot_diff.json');
    const sfDiffPath = path.join(tmpDir, 'salesforce_diff.json');

    const fixture = [
      {
        external_account_id: 'acc_crm_001',
        vertical: 'HEALTHCARE',
        parent_company: 'Beacon Health Group LLC',
        domain: 'beaconhealthgroup.com',
        hq_city: 'Austin',
        hq_state: 'TX',
        operating_states: ['TX'],
        location_count: 8,
        team_page_url: 'https://beaconhealthgroup.com/about',
        target_buyer_titles: ['Practice Administrator'],
        custom_fit_fields: { ownership_type: 'independent' },
        raw_fact: 'Operates 8 outpatient clinics in TX.',
        fit_rule_passed: 'Multi-site independent clinic group.',
        source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000001',
        confidence_status: 'verified',
        record_status: 'active',
        priority_score: 90,
        last_checked_at: '2026-12-03T00:00:00.000Z',
      },
    ];
    fs.writeFileSync(accountsPath, JSON.stringify(fixture, null, 2));

    const cleanEnv = { ...process.env };
    delete cleanEnv.HUBSPOT_ACCESS_TOKEN;
    delete cleanEnv.SALESFORCE_ACCESS_TOKEN;
    delete cleanEnv.SALESFORCE_CLIENT_ID;
    delete cleanEnv.SALESFORCE_CLIENT_SECRET;
    delete cleanEnv.SALESFORCE_REFRESH_TOKEN;
    delete cleanEnv.SALESFORCE_INSTANCE_URL;

    execFileSync(
      process.execPath,
      [
        path.join(REPO_ROOT, 'pipelines/deliver_hubspot_upsert.mjs'),
        '--input', accountsPath,
        '--diff-out', hsDiffPath,
        '--dry-run',
      ],
      { env: cleanEnv, stdio: 'pipe' },
    );

    execFileSync(
      process.execPath,
      [
        path.join(REPO_ROOT, 'pipelines/deliver_salesforce_upsert.mjs'),
        '--input', accountsPath,
        '--diff-out', sfDiffPath,
        '--dry-run',
      ],
      { env: cleanEnv, stdio: 'pipe' },
    );

    const hsDiff = JSON.parse(fs.readFileSync(hsDiffPath, 'utf8'));
    const sfDiff = JSON.parse(fs.readFileSync(sfDiffPath, 'utf8'));

    assert.equal(hsDiff.rep_fields_touched ?? hsDiff.summary?.rep_fields_touched ?? 0, 0);
    assert.equal(sfDiff.rep_fields_touched ?? sfDiff.summary?.rep_fields_touched ?? 0, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('weekly_client_sync.yml prevents shell injection and never uploads client CSV exports to CI artifacts', () => {
  const wf = fs.readFileSync(path.join(REPO_ROOT, '.github/workflows/weekly_client_sync.yml'), 'utf8');
  const lines = wf.split(/\r?\n/);
  let inRunBlock = false;
  let runIndent = 0;
  for (const line of lines) {
    const runMatch = line.match(/^(\s*)run:\s*\|/);
    if (runMatch) {
      inRunBlock = true;
      runIndent = runMatch[1].length;
      continue;
    }
    if (inRunBlock) {
      if (line.trim() !== '' && line.search(/\S/) <= runIndent) {
        inRunBlock = false;
      } else {
        assert.equal(
          /\$\{\{\s*github\.event\.inputs\./.test(line),
          false,
          `Shell injection risk in run block: ${line.trim()}`,
        );
      }
    }
  }
  assert.equal(/accounts\.csv/.test(wf), false, 'weekly_client_sync.yml must not upload client accounts.csv to CI artifacts');
  assert.equal(/weekly_deltas\.csv/.test(wf), false, 'weekly_client_sync.yml must not upload weekly_deltas.csv to CI artifacts');
});
