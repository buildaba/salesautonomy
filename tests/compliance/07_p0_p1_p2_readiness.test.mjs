import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  checkRowDropCircuitBreaker,
  computeAccountSignalScore,
  computePayloadHash,
  computeWeeklyDeltas,
  deriveStableExternalAccountId,
  mergeAccountsByResolvedDomain,
} from '../../pipelines/vertical_factory.mjs';
import { auditAccounts } from '../../pipelines/qa_audit.mjs';
import { buildCanonicalEvents } from '../../pipelines/load_to_supabase.mjs';
import {
  brandMatchesCandidate,
  isCleanTeamPageUrl,
  validateSonarDomainMatch,
} from '../../pipelines/lib/domain_resolver.mjs';
import {
  detectTechSignaturesFromHtml,
  estimateOpenRolesFromPage,
  toSnakeKey,
} from '../../pipelines/lib/web_researcher.mjs';
import {
  computeColumnsHash,
  getCachedResearch,
  setCachedResearch,
} from '../../pipelines/lib/research_cache.mjs';
import { isExcludedHospitalSystem } from '../../pipelines/ingestors/ingest_healthcare_nppes.mjs';
import {
  FMCSA_FLEETSIZE_BANDS,
  isExcludedNonCommercialFleet,
  selectFleetSizeBandCodes,
} from '../../pipelines/ingestors/ingest_fleets_fmcsa.mjs';
import {
  isExpiringInWindow,
  isFutureOrActiveEndDate,
} from '../../pipelines/ingestors/ingest_govcon_usaspending.mjs';
import { resolveMetrosFromArgs } from '../../pipelines/ingestors/ingest_permits_socrata.mjs';
import {
  deriveFundingType,
  deriveRenewalMonth,
} from '../../pipelines/ingestors/ingest_benefits_form5500.mjs';
import { computeCrmGapScorecard } from '../../pipelines/compute_crm_gap_scorecard.mjs';
import {
  buildBriefPayload,
  isEligibleBriefAccount,
  signBriefToken,
  verifyBriefToken,
} from '../../pipelines/create_brief_link.mjs';
import {
  buildPrefixedProperties as buildHubSpotProps,
  collectCustomFitKeys as collectHubSpotKeys,
} from '../../pipelines/deliver_hubspot_upsert.mjs';
import {
  buildExactWebsiteVariants,
  buildPrefixedPayload as buildSalesforcePayload,
  buildSoslDomainSearch,
  collectCustomFitKeys as collectSalesforceKeys,
} from '../../pipelines/deliver_salesforce_upsert.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

test('P0 vertical_factory CLI: eliminates prompt leak, downgrades confidence on missing domain, anchors immutable IDs, caps failed-fit score <= 25', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-p0-vf-'));
  try {
    const seedPath = path.join(tmpDir, 'seed.json');
    const outDir = path.join(tmpDir, 'out');
    const fitPrompt = 'Must operate 5+ outpatient clinics and exclude hospital chains.';

    fs.writeFileSync(
      seedPath,
      JSON.stringify([
        {
          company_name: 'Unresolved Practice LLC',
          city: 'Austin',
          state: 'TX',
          locations: 6,
          raw_fact: 'Operates 6 CMS locations in TX.',
          source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1234567890',
          rollup_hash: 'abcdef1234567890',
        },
        {
          company_name: 'Verified Clinic Group LLC',
          domain: 'verifiedclinicgroup.com',
          city: 'Dallas',
          state: 'TX',
          locations: 10,
          raw_fact: 'Operates 10 clinics across TX.',
          source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1234567899',
          rollup_hash: '1122334455667788',
        },
      ]),
    );

    execFileSync(process.execPath, [
      path.join(REPO_ROOT, 'pipelines/vertical_factory.mjs'),
      '--input', seedPath,
      '--out-dir', outDir,
      '--vertical', 'HEALTHCARE',
      '--fit-rules', fitPrompt,
      '--columns', 'EHR Software,Ownership Type',
      '--offline-suppressions',
    ], { stdio: 'pipe' });

    const accounts = JSON.parse(fs.readFileSync(path.join(outDir, 'accounts.json'), 'utf8'));
    const unresolved = accounts.find((a) => a.parent_company === 'Unresolved Practice LLC');
    assert.ok(unresolved);
    assert.equal(unresolved.fit_rule_passed, 'Pending website verification');
    assert.equal(unresolved.fit_rule_passed.includes('exclude hospital chains'), false);
    assert.equal(unresolved.confidence_status, 'partial');
    assert.equal(unresolved.external_account_id, 'sa_nppes_abcdef1234567890');

    // Registry-anchored ID stability
    assert.equal(
      deriveStableExternalAccountId({ vertical: 'FLEETS', identifiers: { usdot: '1234567' } }),
      'sa_usdot_1234567',
    );
    assert.equal(
      deriveStableExternalAccountId({ vertical: 'BENEFITS', identifiers: { ein: '12-3456789' } }),
      'sa_ein_123456789',
    );
    assert.equal(
      deriveStableExternalAccountId({ vertical: 'GOVCON', identifiers: { uei: 'ABC123456789' } }),
      'sa_uei_ABC123456789',
    );

    // Failed-fit / out_of_fit priority score hard-capped <= 25
    const failedFitScore = computeAccountSignalScore({
      record_status: 'out_of_fit',
      confidence_status: 'verified',
      domain: 'bayada.com',
      location_count: 80,
      operating_states: ['NJ', 'PA', 'FL'],
      source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1932930153',
      custom_fit_fields: { new_sites_30d: 5 },
    });
    assert.ok(failedFitScore.priority_score <= 25, `Expected <= 25, got ${failedFitScore.priority_score}`);
    assert.equal(toSnakeKey('EHR / Portal Stack'), 'ehr_portal_stack');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P1/P2 vertical_factory: factual-only payload hash, stable merge IDs, false-closed 2-miss guard, and row-drop circuit breaker', async () => {
  const base = {
    external_account_id: 'sa_usdot_123456',
    vertical: 'COMMERCIAL_FLEETS',
    parent_company: 'Midwest Express LLC',
    domain: 'midwestexpress.com',
    hq_city: 'Chicago',
    hq_state: 'IL',
    operating_states: ['IL', 'WI'],
    location_count: 1,
    record_status: 'active',
    confidence_status: 'verified',
    priority_score: 84,
    signal_events: ['large_commercial_fleet'],
    identifiers: { usdot: '123456' },
    custom_fit_fields: { power_units: 80, cargo_types: 'General Freight' },
    source_url: 'https://safer.fmcsa.dot.gov/query.asp?query_param=USDOT&query_string=123456',
    raw_fact: 'Prose wording version A.',
    fit_rule_passed: 'Fit wording version A.',
  };

  // Prose-only wording rewrite must NOT flip payload_sha256
  const proseEdited = {
    ...base,
    raw_fact: 'Slightly rephrased LLM prose version B.',
    fit_rule_passed: 'Rephrased fit note B.',
  };
  assert.equal(computePayloadHash(base), computePayloadHash(proseEdited));

  // Real structured field change MUST flip payload_sha256
  const factualChange = {
    ...base,
    custom_fit_fields: { power_units: 95, cargo_types: 'General Freight' },
  };
  assert.notEqual(computePayloadHash(base), computePayloadHash(factualChange));

  // Merge by domain keeps primary external_account_id and records merged_account_ids
  const secondary = {
    ...base,
    external_account_id: 'sa_usdot_999999',
    operating_states: ['IN'],
    location_count: 2,
  };
  const merged = mergeAccountsByResolvedDomain([base, secondary]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].external_account_id, 'sa_usdot_123456');
  assert.deepEqual(merged[0].pipeline_meta.merged_account_ids, ['sa_usdot_999999']);
  assert.deepEqual(merged[0].operating_states, ['IL', 'IN', 'WI']);

  // False-closed delta guard: miss #1 carries forward without emitting closed!
  const prevRun = [{ ...base, payload_sha256: computePayloadHash(base), consecutive_misses: 0 }];
  const miss1 = await computeWeeklyDeltas([], prevRun, '2026-12-07', {
    verifyDeadDomain: async () => ({ live: true }),
  });
  assert.equal(miss1.deltas.filter((d) => d.change_type === 'closed').length, 0);
  assert.equal(miss1.carriedForward.length, 1);
  assert.equal(miss1.carriedForward[0].consecutive_misses, 1);

  // Miss #2 with LIVE domain still does NOT falsely close!
  const miss2Live = await computeWeeklyDeltas([], miss1.carriedForward, '2026-12-14', {
    verifyDeadDomain: async () => ({ live: true }),
  });
  assert.equal(miss2Live.deltas.filter((d) => d.change_type === 'closed').length, 0);

  // Miss #2 with DEAD domain DOES close!
  const miss2Dead = await computeWeeklyDeltas([], miss1.carriedForward, '2026-12-14', {
    verifyDeadDomain: async () => ({ live: false }),
  });
  assert.equal(miss2Dead.deltas.filter((d) => d.change_type === 'closed').length, 1);

  // Circuit breaker trips on >30% sudden drop
  const priorHundred = Array.from({ length: 100 }, (_, i) => ({
    external_account_id: `sa_${i}`,
    record_status: 'active',
  }));
  const tripped = checkRowDropCircuitBreaker({
    previousAccounts: priorHundred,
    currentCount: 50,
    maxDropPct: 30,
  });
  assert.equal(tripped.tripped, true);
  assert.equal(tripped.dropPct, 50);

  const safe = checkRowDropCircuitBreaker({
    previousAccounts: priorHundred,
    currentCount: 82,
    maxDropPct: 30,
  });
  assert.equal(safe.tripped, false);
});

test('P0/P2 domain_resolver, web_researcher, and 30-day research_cache enforce brand/URL hygiene & tech signatures', async () => {
  // Team page URL hygiene
  assert.equal(isCleanTeamPageUrl('https://actionbehavior.com/about-us'), true);
  assert.equal(isCleanTeamPageUrl('https://actionbehavior.com/leadership'), true);
  assert.equal(isCleanTeamPageUrl('https://actionbehavior.com/about-us/accessibility'), false);
  assert.equal(isCleanTeamPageUrl('https://actionbehavior.com/about-us/newsroom'), false);
  assert.equal(isCleanTeamPageUrl('https://actionbehavior.com/privacy-policy'), false);

  // Brand mismatch guards (actual live regressions from audit!)
  assert.equal(
    brandMatchesCandidate('ABA Cares of Florida LLC', 'ABA Centers of Florida', 'abacentersfl.com'),
    false,
  );
  assert.equal(
    validateSonarDomainMatch('ABA Cares of Florida LLC', {
      domain: 'abacentersfl.com',
      dbaBrand: 'ABA Centers of Florida',
    }),
    false,
  );
  assert.equal(
    brandMatchesCandidate('American Line Truck', 'Pioneer Truck Lines', 'pioneertrucklines.com'),
    false,
  );
  assert.equal(
    validateSonarDomainMatch('American Line Truck', {
      domain: 'pioneertrucklines.com',
      dbaBrand: 'Pioneer Truck Lines',
    }),
    false,
  );
  assert.equal(
    validateSonarDomainMatch('Action Behavior Centers LLC', {
      domain: 'actionbehavior.com',
      dbaBrand: 'Action Behavior Centers',
    }),
    true,
  );

  // Tech stack signature detection BEFORE HTML stripping
  const rawHtml = `
    <html><body>
      <a href="https://boards.greenhouse.io/acmehealth">Careers</a>
      <a href="https://mychart.acmehealth.com/login">Patient Portal</a>
      <script src="https://static.servicetitan.com/widget.js"></script>
      <a href="https://23456.portal.athenahealth.com/">Book Online</a>
    </body></html>
  `;
  const tech = detectTechSignaturesFromHtml(rawHtml, [
    'https://boards.greenhouse.io/acmehealth',
    'https://23456.portal.athenahealth.com/',
  ]);
  assert.ok(tech.ats.includes('Greenhouse'));
  assert.ok(tech.ehr_portal.includes('Athenahealth'));
  assert.ok(tech.ehr_portal.includes('Epic MyChart'));
  assert.ok(tech.field_or_pos.includes('ServiceTitan'));
  assert.equal(tech.proof_urls.Athenahealth, 'https://23456.portal.athenahealth.com/');

  // Open role counting
  const rolesText = 'Careers — 24 open positions available nationwide';
  const rolesHtml = '<div class="job-listing">Role 1</div>';
  const roleEst = estimateOpenRolesFromPage(rolesText, rolesHtml);
  assert.equal(roleEst.count, 24);
  assert.equal(roleEst.method, 'explicit_counter');

  // Local 30-day research cache hit & miss on content hash change
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-cache-test-'));
  const cacheFile = path.join(tmpDir, 'cache.json');
  try {
    const colHash = computeColumnsHash({
      vertical: 'HEALTHCARE',
      fitRules: '5+ clinics',
      requestedColumns: ['ehr_software', 'ownership_type'],
    });
    await setCachedResearch({
      domain: 'acmeclinics.example',
      columnsHash: colHash,
      contentSha256: 'hash_v1',
      researchPayload: { fit_passed: true, raw_fact: 'Cached result' },
      useSupabase: false,
      localCachePath: cacheFile,
    });

    const hit = await getCachedResearch({
      domain: 'acmeclinics.example',
      columnsHash: colHash,
      contentSha256: 'hash_v1',
      useSupabase: false,
      localCachePath: cacheFile,
    });
    assert.equal(hit?.research_payload?.raw_fact, 'Cached result');

    const missChanged = await getCachedResearch({
      domain: 'acmeclinics.example',
      columnsHash: colHash,
      contentSha256: 'hash_v2',
      useSupabase: false,
      localCachePath: cacheFile,
    });
    assert.equal(missChanged, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0/P1 qa_audit catches verified-missing-domain, prompt leaks, active failed-fit, invalid evidence URLs, and subdomain suppressions', async () => {
  const badAccounts = [
    {
      external_account_id: 'sa_bad_1',
      parent_company: 'Bad Verified Null Domain LLC',
      domain: null,
      confidence_status: 'verified',
      record_status: 'active',
      source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000001',
      fit_rule_passed: 'Buyer Criteria: Must have 5+ clinics',
      custom_fit_fields: { ehr: 'Athenahealth' },
      custom_fit_evidence: {
        ehr: { value: 'Athenahealth', proof_url: 'javascript:alert(1)' },
      },
    },
    {
      external_account_id: 'sa_bad_2',
      parent_company: 'Subdomain Suppressed Corp',
      domain: 'portal.optedout.example',
      confidence_status: 'verified',
      record_status: 'active',
      fit_passed: false,
      source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1000000002',
      fit_rule_passed: 'Does not meet buyer criteria.',
    },
  ];

  const report = await auditAccounts(badAccounts, {
    suppressedDomains: new Set(['optedout.example']),
  });
  assert.equal(report.passed, false);
  assert.equal(report.verified_missing_domain.length, 1);
  assert.equal(report.prompt_leak_violations.length, 1);
  assert.equal(report.failed_fit_active_violations.length, 1);
  assert.equal(report.invalid_evidence_urls.length, 1);
  assert.equal(report.suppression_violations.length, 1);
});

test('P1 load_to_supabase quiet-week fix: zero account.created events on quiet weekly_sync', () => {
  const accounts = [
    {
      external_account_id: 'sa_001',
      parent_company: 'Quiet Week Clinics LLC',
      domain: 'quietweek.com',
      record_status: 'active',
      priority_score: 88,
    },
  ];

  // Initial build emits account.created
  const initialEvents = buildCanonicalEvents({
    tenantId: 'ten_test',
    runId: 'run_1',
    vertical: 'HEALTHCARE',
    accounts,
    deltas: [],
    summaryMarkdown: 'Initial load',
    counts: { accounts_total: 1, accounts_created: 1 },
    todayIso: '2026-12-04',
    runMode: 'initial_build',
  });
  assert.equal(initialEvents.filter((e) => e.event_type === 'account.created').length, 1);

  // Quiet weekly sync (deltas = []) emits ZERO account.created events!
  const quietWeekly = buildCanonicalEvents({
    tenantId: 'ten_test',
    runId: 'run_2',
    vertical: 'HEALTHCARE',
    accounts,
    deltas: [],
    summaryMarkdown: 'No changes this week',
    counts: { accounts_total: 1, accounts_created: 0 },
    todayIso: '2026-12-11',
    runMode: 'weekly_sync',
  });
  assert.equal(quietWeekly.filter((e) => e.event_type === 'account.created').length, 0);
  assert.equal(quietWeekly.filter((e) => e.event_type === 'sync.weekly_digest').length, 1);
});

test('P0/P1/P2 Ingestors: hospital filter, FMCSA bands, GovCon renewal window, Permits states, and Form 5500 Schedule A Part 1 streaming', () => {
  // Healthcare hospital filter
  assert.equal(isExcludedHospitalSystem('Adventist Health System/Sunbelt Inc.', ''), true);
  assert.equal(isExcludedHospitalSystem('Duke University Affiliated Physicians, Inc.', ''), true);
  assert.equal(isExcludedHospitalSystem('Atrium Health Specialty Network Inc.', ''), true);
  assert.equal(isExcludedHospitalSystem('Banner Urgent Care Arizona LLC', ''), true);
  assert.equal(isExcludedHospitalSystem('Catholic Health Initiatives Colorado', ''), true);
  assert.equal(isExcludedHospitalSystem('American Current Care PA.', ''), true);
  assert.equal(isExcludedHospitalSystem('Regional General Care LLC', '282N00000X'), true);
  assert.equal(isExcludedHospitalSystem('Action Behavior Centers LLC', '103K00000X'), false);
  assert.equal(isExcludedHospitalSystem('Architech Sports and Physical Therapy, LLC', '225100000X'), false);

  // FMCSA fleetsize band table (25–250 trucks -> J..R, not C..I!)
  const bandJ = FMCSA_FLEETSIZE_BANDS.find((b) => b.code === 'J');
  const bandR = FMCSA_FLEETSIZE_BANDS.find((b) => b.code === 'R');
  assert.ok(bandJ && bandJ.min === 24 && bandJ.max === 28);
  assert.ok(bandR && bandR.min === 201 && bandR.max === 300);
  const bands = selectFleetSizeBandCodes(25, 250);
  assert.ok(bands.includes('J') && bands.includes('R'));
  assert.equal(bands.includes('C'), false);

  // GovCon expiring award windows
  const now = new Date('2026-12-04T00:00:00Z');
  assert.equal(isFutureOrActiveEndDate('2027-09-30', now), true);
  assert.equal(isFutureOrActiveEndDate('2024-01-01', now), false);
  assert.equal(isExpiringInWindow('2027-09-30', now, 6, 18), true);
  assert.equal(isExpiringInWindow('2030-01-01', now, 6, 18), false);

  // Permits state routing
  assert.deepEqual(resolveMetrosFromArgs({ statesArg: 'TX,WA' }), ['austin', 'seattle']);

  // Form 5500 helpers + real streaming test with F_5500 + F_SCH_A + F_SCH_A_PART1
  assert.equal(
    deriveFundingType({ fundingIns: '1', fundingTrust: '0', fundingGenAsset: '1' }),
    'mixed_insured_and_self_funded',
  );
  assert.equal(
    deriveFundingType({ fundingIns: '1', fundingTrust: '0', fundingGenAsset: '' }),
    'fully_insured',
  );
  assert.equal(deriveRenewalMonth('2025-12-31'), 'January');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-5500-test-'));
  try {
    const f5500 = path.join(tmpDir, 'F_5500.csv');
    const schA = path.join(tmpDir, 'F_SCH_A.csv');
    const schAP1 = path.join(tmpDir, 'F_SCH_A_PART1.csv');
    const outCsv = path.join(tmpDir, 'out.csv');

    fs.writeFileSync(
      f5500,
      [
        'ACK_ID,SPONS_DFE_EIN,SPONSOR_DFE_NAME,SPONS_DFE_MAIL_US_CITY,SPONS_DFE_MAIL_US_STATE,TOT_ACTIVE_PARTCP_CNT,TYPE_WELFARE_BNFT_CODE,TYPE_PENSION_BNFT_CODE,FUNDING_INSURANCE_IND,FUNDING_GEN_ASSET_IND,FORM_PLAN_YEAR_END_DATE',
        'ACK_PENSION,123456789,ACME MANUFACTURING INC,CHICAGO,IL,400,,2E,0,0,2025-12-31',
        'ACK_WELFARE,123456789,ACME MANUFACTURING INC,CHICAGO,IL,260,4A,,1,0,2025-12-31',
      ].join('\n'),
    );
    fs.writeFileSync(
      schA,
      [
        'ACK_ID,INS_CARRIER_NAME',
        'ACK_WELFARE,BLUE CROSS BLUE SHIELD OF ILLINOIS',
      ].join('\n'),
    );
    fs.writeFileSync(
      schAP1,
      [
        'ACK_ID,INS_BROKER_NAME,INS_BROKER_COMM_PD_AMT',
        'ACK_WELFARE,LOCKTON COMPANIES LLC,85000',
      ].join('\n'),
    );

    execFileSync(process.execPath, [
      path.join(REPO_ROOT, 'pipelines/ingestors/ingest_benefits_form5500.mjs'),
      '--f5500', f5500,
      '--scha', schA,
      '--scha-part1', schAP1,
      '--states', 'IL',
      '--min-employees', '100',
      '--out', outCsv,
    ], { stdio: 'pipe' });

    const outContent = fs.readFileSync(outCsv, 'utf8');
    assert.ok(outContent.includes('sa_ein_123456789'), 'Must anchor ID on EIN');
    assert.ok(outContent.includes('welfare_health'), 'Welfare plan must beat 401(k) on EIN dedupe');
    assert.match(outContent, /Lockton Companies LLC/i, 'Must extract broker from F_SCH_A_PART1');
    assert.match(outContent, /Blue Cross Blue Shield Of Illinois/i, 'Must preserve insurance carrier');
    assert.ok(outContent.includes('fully_insured'), 'Must derive funding type');
    assert.ok(outContent.includes('January'), 'Must derive renewal month');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0 compute_crm_gap_scorecard and create_brief_link produce measured gaps and vertical-specific non-healthcare briefs', () => {
  const verifiedAccounts = [
    {
      external_account_id: 'sa_usdot_101',
      parent_company: 'Midwest Freight Lines LLC',
      domain: 'midwestfreight.com',
      hq_city: 'Chicago',
      hq_state: 'IL',
      operating_states: ['IL', 'OH'],
      location_count: 3,
      priority_score: 92,
      signal_events: ['large_commercial_fleet'],
      raw_fact: 'Operates 110 trucks across IL and OH.',
      fit_rule_passed: 'Active 110-truck commercial carrier.',
      source_url: 'https://safer.fmcsa.dot.gov/query.asp?query_param=USDOT&query_string=101',
      confidence_status: 'verified',
      record_status: 'active',
      custom_fit_fields: { power_units: 110, cargo_types: 'General Freight' },
    },
    {
      external_account_id: 'sa_usdot_102',
      parent_company: 'Heartland Cold Transport Inc',
      domain: 'heartlandcold.com',
      hq_city: 'Dallas',
      hq_state: 'TX',
      operating_states: ['TX', 'OK'],
      location_count: 2,
      priority_score: 88,
      signal_events: ['large_commercial_fleet'],
      raw_fact: 'Operates 65 refrigerated trucks in TX.',
      fit_rule_passed: 'Active 65-truck cold-chain carrier.',
      source_url: 'https://safer.fmcsa.dot.gov/query.asp?query_param=USDOT&query_string=102',
      confidence_status: 'verified',
      record_status: 'active',
      custom_fit_fields: { power_units: 65, cargo_types: 'Refrigerated Food' },
    },
  ];

  const crmRows = [
    { company_name: 'Midwest Freight Lines', website: 'https://www.midwestfreight.com' },
    { company_name: 'Midwest Freight Dup', website: 'midwestfreight.com' },
    { company_name: 'Old Dead Carrier', website: 'olddeadcarrier.example' },
  ];

  const scorecard = computeCrmGapScorecard({ verifiedAccounts, crmRows, acvUsd: 40000 });
  assert.equal(scorecard.verified_parent_accounts, 2);
  assert.equal(scorecard.crm_matched_count, 1);
  assert.equal(scorecard.missed_accounts_count, 1);
  assert.equal(scorecard.missed_by_current_stack_pct, 50);
  assert.equal(scorecard.crm_hygiene_gaps.unrolled_duplicate_rows_in_crm, 1);

  const { payload, fullAccounts } = buildBriefPayload({
    accounts: verifiedAccounts,
    clientName: 'FleetOps Telematics',
    vertical: 'COMMERCIAL_FLEETS',
    scorecard,
  });

  assert.equal(payload.crm_gap_measured, true);
  assert.equal(payload.metrics.missed_by_current_stack_pct, 50);
  assert.equal(fullAccounts.length, 2);
  assert.ok(payload.buying_signals.length >= 2);
  assert.ok(payload.account_briefs.length >= 2);
  assert.ok(payload.pilot_blueprint.length === 3);

  // Zero healthcare bleed in fleet brief!
  const serialized = JSON.stringify(payload.scope_bullets) + payload.signals_subtitle;
  assert.equal(/CMS|clinic|PHI/i.test(serialized), false, 'Fleet brief must not leak healthcare copy');

  // Offline signed token verification + tamper rejection
  const token = signBriefToken(payload, 'test-secret');
  assert.equal(verifyBriefToken(token, 'test-secret').valid, true);
  assert.equal(verifyBriefToken(`${token}tampered`, 'test-secret').valid, false);
});

test('P1 HubSpot & Salesforce connectors sync >8 custom fields, priority_score, snake_case keys, and selective Salesforce lookups', () => {
  const richAccount = {
    external_account_id: 'sa_test_rich_1',
    vertical: 'HEALTHCARE',
    parent_company: 'Summit Clinics LLC',
    domain: 'summitclinics.com',
    hq_city: 'Austin',
    hq_state: 'TX',
    operating_states: ['TX', 'CO'],
    location_count: 14,
    priority_score: 93,
    signal_events: ['de_novo_clinic_30d', 'active_hiring_page'],
    score_breakdown: { base_verified_fit: 50, de_novo_clinic_30d: 25, active_hiring_page: 18 },
    identifiers: { npi: '1234567890' },
    custom_fit_fields: {
      'EHR Software': { value: 'Athenahealth', proof_url: 'https://summitclinics.com' },
      'Ownership Type': 'independent',
      col_3: 'v3', col_4: 'v4', col_5: 'v5', col_6: 'v6',
      col_7: 'v7', col_8: 'v8', col_9: 'v9', col_10: 'v10',
      col_11: 'v11', col_12: 'v12',
    },
    raw_fact: 'Operates 14 clinics.',
    fit_rule_passed: 'Meets fit criteria.',
    source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1234567890',
    confidence_status: 'verified',
    record_status: 'active',
  };

  // HubSpot: >8 columns + requested first + snake_case lookup + priority_score/signals
  const hsKeys = collectHubSpotKeys([richAccount], { requestedColumns: ['EHR Software', 'Ownership Type'] });
  assert.equal(hsKeys.length, 12);
  assert.equal(hsKeys[0], 'ehr_software');
  assert.equal(hsKeys[1], 'ownership_type');
  const hsProps = buildHubSpotProps(richAccount, 'sa', hsKeys);
  assert.equal(hsProps.sa_fit_ehr_software, 'Athenahealth');
  assert.equal(hsProps.sa_fit_ownership_type, 'independent');
  assert.equal(hsProps.sa_priority_score, '93');
  assert.equal(hsProps.sa_signal_events, 'de_novo_clinic_30d, active_hiring_page');
  assert.equal(hsProps.sa_registry_ids, 'npi:1234567890');

  // Salesforce: >8 columns + snake_case lookup + priority_score/signals + selective Website IN & SOSL (NO leading LIKE wildcard!)
  const sfKeys = collectSalesforceKeys([richAccount], { requestedColumns: ['EHR Software'] });
  assert.equal(sfKeys.length, 12);
  assert.equal(sfKeys[0], 'ehr_software');
  const sfPayload = buildSalesforcePayload(richAccount, {
    prefix: 'SA',
    externalIdField: 'Sales_Autonomy_ID__c',
    customKeys: sfKeys,
  });
  assert.equal(sfPayload.SA_Fit_ehr_software__c, 'Athenahealth');
  assert.equal(sfPayload.SA_Priority_Score__c, 93);
  assert.equal(sfPayload.SA_Signal_Events__c, 'de_novo_clinic_30d, active_hiring_page');

  const variants = buildExactWebsiteVariants('summitclinics.com');
  assert.ok(variants.includes("'https://www.summitclinics.com'"));
  const sosl = buildSoslDomainSearch(['summitclinics.com'], 'Sales_Autonomy_ID__c');
  assert.match(sosl, /^FIND \{summitclinics\.com\} IN ALL FIELDS RETURNING Account\(/);

  const sfSrc = readRepoFile('pipelines/deliver_salesforce_upsert.mjs');
  assert.equal(sfSrc.includes("Website LIKE '%"), false, 'Salesforce lookup must not use non-selective leading wildcard LIKE');
});

test('P0/P1/P2 storefront routes, SQL migration, Sheets, and BYOK templates uphold readiness invariants', () => {
  const migration = readRepoFile('supabase/migrations/20261206000000_readiness_p0_p1_p2_schema.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.diagnostic_briefs/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.entity_research_cache/);
  assert.match(migration, /REVOKE ALL ON TABLE public\.diagnostic_briefs\s+FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /REVOKE ALL ON TABLE public\.entity_research_cache\s+FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.sum_tenant_monthly_credits/);

  const briefLib = readRepoFile('storefront/src/lib/brief-token.ts');
  assert.match(briefLib, /resolveBriefWithFullAccounts/);
  assert.equal(briefLib.includes('scopeBullets: DEMO_HEALTHCARE_BRIEF.pilotProposal.scopeBullets'), false);
  assert.equal(briefLib.includes('|| "https://www.salesautonomy.com/accuracy"'), false);

  const briefCsv = readRepoFile('storefront/src/app/api/brief/[token]/csv/route.ts');
  assert.ok(briefCsv.includes('[=+\\-@]'), 'Brief CSV route must neutralize spreadsheet formulas');
  assert.match(briefCsv, /private, no-store/);

  const clientAccounts = readRepoFile('storefront/src/lib/client-accounts.ts');
  assert.match(clientAccounts, /operating_states\.cs\./);
  assert.match(clientAccounts, /artifacts\.files/);

  const tenantAuth = readRepoFile('storefront/src/lib/tenant-auth.ts');
  assert.match(tenantAuth, /parseCreditsCharged/);
  assert.match(tenantAuth, /sum_tenant_monthly_credits/);

  const replayRoute = readRepoFile('storefront/src/app/api/v1/webhooks/[id]/replay/route.ts');
  assert.match(replayRoute, /contiguousSucceededCursor/);
  assert.match(replayRoute, /resolvedOriginalAttemptIds/);

  const connectRoute = readRepoFile('storefront/src/app/api/connect/[token]/route.ts');
  assert.match(connectRoute, /upsertDeliveryDestination/);
  assert.match(connectRoute, /connected_providers/);

  const kickoffRoute = readRepoFile('storefront/src/app/api/kickoff/route.ts');
  assert.match(kickoffRoute, /excluded_domains:\s*cleanExcluded/);
  assert.ok(
    kickoffRoute.indexOf("return 'permits_socrata'") < kickoffRoute.indexOf("return 'govcon_usaspending'"),
    'permits_socrata must match before govcon_usaspending so commercial contractors never misroute',
  );

  // www base URL across Sheets, n8n, and BYOK templates
  const sheetsGs = readRepoFile('pipelines/templates/sheets/SalesAutonomySync.gs');
  assert.ok(sheetsGs.includes('https://www.salesautonomy.com/api/v1'));
  assert.equal(sheetsGs.includes('https://salesautonomy.com/api/v1'), false);

  const clayByok = readRepoFile('pipelines/templates/clay/clay_byok_enrichment_template.json');
  assert.ok(clayByok.includes('https://www.salesautonomy.com/api/v1'));

  const n8nByok = readRepoFile('pipelines/templates/n8n/byok_enrichment_waterfall.json');
  assert.ok(n8nByok.includes('https://www.salesautonomy.com/api/v1'));

  // CI workflow matrix fan-out + Playwright browser cache + dry-run safety
  const ciWf = readRepoFile('.github/workflows/weekly_client_sync.yml');
  assert.match(ciWf, /discover-tenants:/);
  assert.match(ciWf, /sync-tenant:/);
  assert.match(ciWf, /actions\/cache@v4/);
  assert.match(ciWf, /ms-playwright/);
  assert.match(ciWf, /--replay-dlq/);
  assert.ok(
    ciWf.includes('"$RAW_JSON" "$INPUT_EVENT_NAME" "$INPUT_DELIVER"'),
    'CI matrix must pass $INPUT_DELIVER (never $INPUT_ALL_ACTIVE) so manual dry-runs never push live',
  );
});

test('Review hardening: carriedForward blocks duplicate domains, fast-path 30d cache skips network, and closed deltas sync to Supabase', async () => {
  // 1. carriedForward must NEVER resurrect a prior account whose domain is already active under a merged/reassigned current row
  const prior = [
    {
      external_account_id: 'sa_old_dup',
      parent_company: 'Old Regional Entity LLC',
      domain: 'sharedclinic.com',
      location_count: 3,
      operating_states: ['TX'],
      record_status: 'active',
      consecutive_misses: 0,
    },
  ];
  const current = [
    {
      external_account_id: 'sa_new_primary',
      parent_company: 'Shared Clinic Group LLC',
      domain: 'sharedclinic.com',
      location_count: 5,
      operating_states: ['TX'],
      record_status: 'active',
      payload_sha256: 'hash_new',
    },
  ];
  const diff = await computeWeeklyDeltas(current, prior, '2026-12-04');
  assert.equal(diff.carriedForward.length, 0, 'Must not carry forward a duplicate domain into accounts.json');

  // 2. Fast-path 30-day research cache skips live HTTP/Playwright/LLM on unchanged weekly accounts
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-fastpath-'));
  try {
    const seedCsv = path.join(tmpDir, 'seed.csv');
    const prevJson = path.join(tmpDir, 'prev.json');
    const outDir = path.join(tmpDir, 'out');
    const fitRules = 'Independent multi-site clinic groups';
    const colHash = computeColumnsHash({ vertical: 'HEALTHCARE', fitRules, requestedColumns: ['ownership_type'] });
    const cacheDir = path.resolve(REPO_ROOT, 'out/.cache');
    const cachePath = path.join(cacheDir, 'entity_research_cache.json');
    const priorCacheExisted = fs.existsSync(cachePath);
    const priorCacheBackup = priorCacheExisted ? fs.readFileSync(cachePath, 'utf8') : null;

    try {
      await setCachedResearch({
        domain: 'nonexistent-fastpath-test.invalid',
        columnsHash: colHash,
        contentSha256: 'sha_fastpath',
        researchPayload: {
          domain_matches_company: true,
          fit_passed: true,
          record_status: 'active',
          exclusion_reason: null,
          raw_fact: 'Cached verified outpatient group across 4 Texas clinics.',
          fit_rule_passed: 'Confirmed independent outpatient group.',
          confidence_status: 'verified',
          ownership_type: 'independent',
          custom_fit_fields: { ownership_type: 'independent' },
          custom_fit_evidence: {
            ownership_type: {
              value: 'independent',
              proof_url: 'https://nonexistent-fastpath-test.invalid/about',
              evidence_quote: 'Physician-owned clinics',
            },
          },
        },
        useSupabase: false,
      });

      fs.writeFileSync(
        seedCsv,
        [
          'external_account_id,company_name,domain,city,state,locations,source_url',
          'sa_nppes_fastpath_1,FastPath Clinics LLC,,Austin,TX,4,https://npiregistry.cms.hhs.gov/provider-view/1999999999',
        ].join('\n') + '\n',
      );
      fs.writeFileSync(
        prevJson,
        JSON.stringify([
          {
            external_account_id: 'sa_nppes_fastpath_1',
            parent_company: 'FastPath Clinics LLC',
            domain: 'nonexistent-fastpath-test.invalid',
            team_page_url: 'https://nonexistent-fastpath-test.invalid/about',
            hq_city: 'Austin',
            hq_state: 'TX',
            operating_states: ['TX'],
            location_count: 4,
            record_status: 'active',
            pipeline_meta: { website_live: true },
          },
        ]),
      );

      const stdout = execFileSync(
        process.execPath,
        [
          path.join(REPO_ROOT, 'pipelines/vertical_factory.mjs'),
          '--input', seedCsv,
          '--previous', prevJson,
          '--out-dir', outDir,
          '--vertical', 'HEALTHCARE',
          '--fit-rules', fitRules,
          '--columns', 'ownership_type',
          '--resolve-domains',
          '--research',
          '--offline-suppressions',
          '--offline-cache',
          '--allow-row-drop',
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );

      const summary = JSON.parse(stdout);
      assert.equal(summary.fast_path_scrape_skips, 1, 'Unchanged cached account must skip live scrape & LLM');
      const accounts = JSON.parse(fs.readFileSync(path.join(outDir, 'accounts.json'), 'utf8'));
      assert.equal(accounts[0].domain, 'nonexistent-fastpath-test.invalid');
      assert.equal(accounts[0].confidence_status, 'verified');
      assert.equal(accounts[0].custom_fit_fields.ownership_type, 'independent');
      assert.equal(accounts[0].pipeline_meta.research_cache_hit, true);
    } finally {
      if (priorCacheExisted && priorCacheBackup !== null) {
        fs.writeFileSync(cachePath, priorCacheBackup, 'utf8');
      } else if (!priorCacheExisted && fs.existsSync(cachePath)) {
        fs.unlinkSync(cachePath);
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Review hardening: batch DLQ replay, multi-state API scope, SQL plpgsql guard, Playwright pool, n8n expression, and copy alignment', () => {
  const migration = readRepoFile('supabase/migrations/20261206000000_readiness_p0_p1_p2_schema.sql');
  assert.match(migration, /LANGUAGE plpgsql/);
  assert.match(migration, /to_regclass\('public\.usage_logs'\)/);
  assert.match(migration, /metadata::jsonb/);

  const replayRoute = readRepoFile('storefront/src/app/api/v1/webhooks/[id]/replay/route.ts');
  assert.match(replayRoute, /batch_cursor_ids/);
  assert.match(replayRoute, /pendingCursorsByAttemptId/);

  const connectRoute = readRepoFile('storefront/src/app/api/connect/[token]/route.ts');
  assert.match(connectRoute, /\.neq\('id', existing\.id\)/);

  const clientAccounts = readRepoFile('storefront/src/lib/client-accounts.ts');
  assert.match(clientAccounts, /function applyTenantStateScope/);
  const scopeCalls = (clientAccounts.match(/applyTenantStateScope\(/g) || []).length;
  assert.ok(
    scopeCalls >= 6, // 1 declaration + 5 query paths (list, lookup, batch, enrich, dossier search)
    `Expected applyTenantStateScope across all 5 client_accounts query paths, found ${scopeCalls - 1}`,
  );

  const kickoffPage = readRepoFile('storefront/src/app/kickoff/page.tsx');
  assert.ok(kickoffPage.includes('"tech-stack"'), '/kickoff must map /use-cases tech-stack slug to K-12');

  const kickoffApi = readRepoFile('storefront/src/app/api/kickoff/route.ts');
  assert.match(kickoffApi, /parseScaledNumber/);
  assert.match(kickoffApi, /extractStateList/);

  const poolSrc = readRepoFile('pipelines/lib/playwright_pool.mjs');
  assert.ok(poolSrc.includes("stdio: ['pipe', 'pipe', 'ignore']"), 'Must ignore stderr to prevent 64KB pipe deadlock');
  assert.match(poolSrc, /this\.proc\.on\('error'/);
  assert.match(poolSrc, /parsed\.id !== this\.currentReqId/);

  const dispatchSrc = readRepoFile('pipelines/dispatch_deliveries.mjs');
  assert.match(dispatchSrc, /recordAttempt = true/);
  assert.match(dispatchSrc, /recordAttempt: false/);
  assert.match(dispatchSrc, /--requested-columns/);

  const loadSrc = readRepoFile('pipelines/load_to_supabase.mjs');
  assert.match(loadSrc, /closedFromDeltas/);

  const n8nByok = JSON.parse(readRepoFile('pipelines/templates/n8n/byok_enrichment_waterfall.json'));
  const pullNode = n8nByok.nodes.find((n) => n.id === 'http-pull-deltas');
  assert.ok(pullNode.parameters.url.startsWith('=https://www.salesautonomy.com/api/v1/sync/changes?after_cursor='), 'n8n URL expression must start with =');
  assert.ok(n8nByok.nodes.some((n) => n.name === 'Load Saved Cursor'), 'n8n BYOK template must load saved cursor via Code node');

  // Verify copy alignment on /terms and /pricing
  const termsPage = readRepoFile('storefront/src/app/terms/page.tsx');
  assert.match(termsPage, /ready catalog verticals/i);
  const pricingPage = readRepoFile('storefront/src/app/pricing/page.tsx');
  assert.equal(pricingPage.includes('Clay, and Postgres workspaces'), false);
});

test('FMCSA non-commercial exclusion filter blocks school districts, ISDs, government agencies, municipal transit, and .edu/.gov/.k12. domains while keeping commercial carriers', () => {
  // Exact live TX school district leak (USDOT 4447012)
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'EDINBURG CONSOLIDATED INDEPENDENT SCHOOL DISTRICT',
      dbaName: 'PUBLIC SCHOOL',
      domain: 'ecisd.us',
      classdef: 'AUTHORIZED FOR HIRE',
    }),
    true,
  );
  // Caught even if only DBA, legal name, domain, or classdef is present
  assert.equal(isExcludedNonCommercialFleet({ dbaName: 'Public School' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'AUSTIN INDEPENDENT SCHOOL DISTRICT' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'LAC QUI PARLE VALLEY - ISD 2853' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Katy ISD Transportation' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'SUMNER COUNTY SCHOOLS', classdef: 'LOCAL GOVERNMENT' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'CITY OF AUSTIN FLEET SERVICES' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'COUNTY OF SACRAMENTO', domain: 'saccounty.gov' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'TEXAS DEPARTMENT OF TRANSPORTATION' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'STATE OF OHIO FLEET' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'MORONGO BASIN TRANSIT AUTHORITY' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'HOUSATONIC AREA REGIONAL TRANSIT DISTRICT' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'SAN FRANCISCO MUNICIPAL TRANSIT' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'DALLAS AREA RAPID TRANSIT' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Generic Operations', classdef: 'STATE GOVERNMENT' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Generic Fleet', domain: 'utexas.edu' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Generic Fleet', domain: 'txdot.gov' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Generic Fleet', domain: 'parkrapids.k12.mn.us' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Generic Fleet', domain: 'ecisd.us' }), true);
  assert.equal(isExcludedNonCommercialFleet({ legalName: 'Generic Fleet', domain: 'dot.state.tx.us' }), true);

  // Commercial carriers MUST NOT be falsely excluded (including tricky names/domains!)
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'PREFERRED PUMP & EQUIPMENT LP',
      dbaName: 'PREFERRED PUMP',
      domain: 'preferredpump.com',
      classdef: 'PRIVATE PROPERTY',
    }),
    false,
  );
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'WCA WASTE CORPORATION',
      dbaName: 'GFL ENVIRONMENTAL',
      domain: 'gflenv.com',
      classdef: 'PRIVATE PROPERTY;AUTHORIZED FOR HIRE',
    }),
    false,
  );
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'MP TECHNOLOGIES LLC',
      domain: 'mpnexlevel.us',
      classdef: 'PRIVATE PROPERTY',
    }),
    false,
  );
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'COUNTY TRANSIT INC',
      domain: 'countymaterials.com',
      classdef: 'AUTHORIZED FOR HIRE',
    }),
    false,
  );
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'ALAMO CONCRETE PRODUCTS COMPANY',
      dbaName: 'DORSETT',
      domain: 'alamotransit.com',
      classdef: 'PRIVATE PROPERTY',
    }),
    false,
  );
  assert.equal(
    isExcludedNonCommercialFleet({
      legalName: 'CAPITOL TRANSIT INC',
      domain: 'capitoltransitfreight.com',
      classdef: 'AUTHORIZED FOR HIRE',
    }),
    false,
  );
});

test('create_brief_link excludes out_of_fit, closed, and legacy failed-fit prose rows from sample_accounts and fullAccounts', () => {
  const validActive = {
    external_account_id: 'sa_hc_valid_1',
    vertical: 'HEALTHCARE_GROUPS',
    parent_company: 'Action Behavior Centers LLC',
    domain: 'actionbehavior.com',
    hq_city: 'Austin',
    hq_state: 'TX',
    operating_states: ['TX', 'CO'],
    location_count: 118,
    priority_score: 98,
    raw_fact: 'Operates 118 ABA therapy clinics across TX and CO.',
    fit_rule_passed: 'Matches buyer criteria as a multi-site outpatient clinic group; hospital systems excluded from rollup.',
    source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1225951536',
    confidence_status: 'verified',
    record_status: 'active',
  };

  const validAcquired = {
    external_account_id: 'sa_hc_valid_2',
    vertical: 'HEALTHCARE_GROUPS',
    parent_company: 'Architech Sports and Physical Therapy LLC',
    domain: 'architechsports.com',
    hq_city: 'Indian Trail',
    hq_state: 'NC',
    operating_states: ['NC', 'SC'],
    location_count: 9,
    priority_score: 91,
    raw_fact: 'Operates 9 outpatient physical therapy clinics across NC and SC.',
    fit_rule_passed: 'Meets buyer criteria as a multi-site outpatient PT group.',
    source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1942063466',
    confidence_status: 'verified',
    record_status: 'acquired',
  };

  const legacyFailedDoesNotMeet = {
    external_account_id: 'sa_1909b5ffd50b',
    vertical: 'HEALTHCARE_GROUPS',
    parent_company: '1 Home Care Services',
    domain: '1homecareservices.com',
    hq_city: 'Boca Raton',
    hq_state: 'FL',
    operating_states: ['FL'],
    location_count: 8,
    priority_score: 94,
    raw_fact: 'Nurse registry providing private home care.',
    fit_rule_passed:
      'Does not meet the buyer fit criteria as it operates as a home care/nurse registry service rather than a multi-location outpatient healthcare clinic group.',
    source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1740190925',
    confidence_status: 'verified',
    record_status: 'active',
  };

  const legacyFailedOutOfFitProse = {
    ...validActive,
    external_account_id: 'sa_hc_bad_oof_prose',
    parent_company: 'Solo Clinic LLC',
    domain: 'soloclinic.example',
    fit_rule_passed: 'Out of fit: single-location clinic only.',
  };

  const legacyFailedExcludedProse = {
    ...validActive,
    external_account_id: 'sa_hc_bad_excl_prose',
    parent_company: 'Regional Medical Center',
    domain: 'regionalmed.example',
    fit_rule_passed: 'Excluded: acute hospital system.',
  };

  const explicitOutOfFit = {
    ...validActive,
    external_account_id: 'sa_hc_oof_status',
    parent_company: 'Hospital Network Inc',
    domain: 'hospitalnetwork.example',
    record_status: 'out_of_fit',
    fit_rule_passed: 'Meets size only',
  };

  const explicitClosed = {
    ...validActive,
    external_account_id: 'sa_hc_closed_status',
    parent_company: 'Shut Down Clinics LLC',
    domain: 'shutdownclinics.example',
    record_status: 'closed',
    fit_rule_passed: 'Previously active',
  };

  assert.equal(isEligibleBriefAccount(validActive), true);
  assert.equal(isEligibleBriefAccount(validAcquired), true);
  assert.equal(isEligibleBriefAccount(legacyFailedDoesNotMeet), false);
  assert.equal(isEligibleBriefAccount(legacyFailedOutOfFitProse), false);
  assert.equal(isEligibleBriefAccount(legacyFailedExcludedProse), false);
  assert.equal(isEligibleBriefAccount(explicitOutOfFit), false);
  assert.equal(isEligibleBriefAccount(explicitClosed), false);

  const { payload, fullAccounts } = buildBriefPayload({
    accounts: [
      validActive,
      validAcquired,
      legacyFailedDoesNotMeet,
      legacyFailedOutOfFitProse,
      legacyFailedExcludedProse,
      explicitOutOfFit,
      explicitClosed,
    ],
    clientName: 'Acme Health',
    vertical: 'HEALTHCARE_GROUPS',
  });

  const sampleNames = payload.sample_accounts.map((a) => a.parent_company);
  const fullNames = fullAccounts.map((a) => a.parent_company);
  assert.equal(payload.sample_accounts.length, 2);
  assert.equal(fullAccounts.length, 2);
  assert.equal(payload.metrics.total_exportable_accounts, 2);
  assert.deepEqual(sampleNames.sort(), [
    'Action Behavior Centers LLC',
    'Architech Sports and Physical Therapy LLC',
  ]);
  assert.deepEqual(fullNames.sort(), [
    'Action Behavior Centers LLC',
    'Architech Sports and Physical Therapy LLC',
  ]);
  assert.equal(sampleNames.includes('1 Home Care Services'), false);
  assert.equal(
    payload.buying_signals.some((s) => s.parent_company === '1 Home Care Services'),
    false,
  );
  assert.equal(
    payload.account_briefs.some((b) => b.parent_company === '1 Home Care Services'),
    false,
  );

  // Must fail closed if ALL accounts are ineligible (never fall back to emitting disqualified rows)
  assert.throws(
    () =>
      buildBriefPayload({
        accounts: [legacyFailedDoesNotMeet, explicitOutOfFit, explicitClosed],
        clientName: 'Acme Health',
        vertical: 'HEALTHCARE_GROUPS',
      }),
    /zero eligible in-fit active accounts/i,
  );
});

test('Canonical www URLs and bounded workspace cache invariant hold across trust attestation, n8n manifest, and tenant-auth', () => {
  const genAttest = readRepoFile('pipelines/generate_trust_attestation.mjs');
  assert.ok(genAttest.includes('https://www.salesautonomy.com/.well-known/salesautonomy-trust.pub'));
  assert.equal(genAttest.includes('https://salesautonomy.com/.well-known/salesautonomy-trust.pub'), false);

  const attestJson = JSON.parse(readRepoFile('storefront/src/lib/trust-attestation.json'));
  assert.equal(attestJson.public_key_url, 'https://www.salesautonomy.com/.well-known/salesautonomy-trust.pub');

  // Verify Ed25519 signature over corePayload remains valid against published public key
  const pubKeyPem = readRepoFile('storefront/public/.well-known/salesautonomy-trust.pub');
  const {
    payload_sha256,
    signature_algorithm,
    signature_key_source,
    signature_verified_on_build,
    signature_base64,
    public_key_url,
    ...corePayload
  } = attestJson;
  assert.equal(signature_algorithm, 'ed25519');
  assert.equal(signature_verified_on_build, true);
  assert.ok(signature_key_source && public_key_url);
  const canonicalJson = JSON.stringify(corePayload);
  const digest = crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
  assert.equal(digest, payload_sha256);
  const sigOk = crypto.verify(
    null,
    Buffer.from(canonicalJson, 'utf8'),
    crypto.createPublicKey(pubKeyPem),
    Buffer.from(signature_base64, 'base64'),
  );
  assert.equal(sigOk, true, 'Ed25519 signature must verify cleanly against salesautonomy-trust.pub');

  const n8nPkg = JSON.parse(readRepoFile('packages/n8n-nodes-salesautonomy/package.json'));
  assert.equal(n8nPkg.homepage, 'https://www.salesautonomy.com');

  const tenantAuth = readRepoFile('storefront/src/lib/tenant-auth.ts');
  assert.match(tenantAuth, /workspaceConfigCache\.size\s*>=\s*MAX_WORKSPACE_CACHE_ENTRIES/);
});
