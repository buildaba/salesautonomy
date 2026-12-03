import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  scanObjectForPii,
  auditAccounts,
} from '../../pipelines/qa_audit.mjs';
import { assertEntityOnly } from '../../pipelines/load_to_supabase.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function makeCleanAccount(overrides = {}) {
  return {
    external_account_id: 'acc_clean_001',
    vertical: 'HEALTHCARE',
    parent_company: 'Apex Multi-Site Clinics LLC',
    domain: 'apexclinics.com',
    hq_city: 'Austin',
    hq_state: 'TX',
    operating_states: ['TX', 'OK'],
    location_count: 12,
    team_page_url: 'https://apexclinics.com/about',
    target_buyer_titles: ['Practice Administrator', 'Director of Operations'],
    custom_fit_fields: {
      ownership_type: 'independent',
      specialty: 'Outpatient Physical Therapy',
    },
    raw_fact: 'Operates 12 CMS NPPES Type-2 outpatient locations across TX and OK.',
    fit_rule_passed: 'Multi-site independent clinic group (10+ locations).',
    source_url: 'https://npiregistry.cms.hhs.gov/provider-view/1053212449',
    confidence_status: 'verified',
    record_status: 'active',
    priority_score: 92,
    last_checked_at: '2026-12-03T00:00:00.000Z',
    ...overrides,
  };
}

test('accepts a clean pure-corporate account with zero PII violations', async () => {
  const clean = makeCleanAccount();
  assert.deepEqual(scanObjectForPii(clean), []);
  assert.doesNotThrow(() => assertEntityOnly([clean]));

  const report = await auditAccounts([clean], { suppressedDomains: new Set() });
  assert.equal(report.passed, true);
  assert.equal(report.pii_violations.length, 0);
  assert.equal(report.suppression_violations.length, 0);
});

test('blocks all adversarial PII vectors across flat fields, nested objects, and arrays', () => {
  const adversarialPayloads = [
    { label: 'direct email key', obj: makeCleanAccount({ work_email: 'jane@apexclinics.com' }) },
    { label: 'direct phone key', obj: makeCleanAccount({ direct_phone: '512-555-0199' }) },
    { label: 'mobile_phone key', obj: makeCleanAccount({ mobile_phone: '+1 512 555 0199' }) },
    { label: 'first_name key', obj: makeCleanAccount({ first_name: 'Jane' }) },
    { label: 'officer_name key', obj: makeCleanAccount({ officer_name: 'Jane Doe' }) },
    { label: 'decision_maker_name key', obj: makeCleanAccount({ decision_maker_name: 'John Smith' }) },
    { label: 'linkedin_url key', obj: makeCleanAccount({ linkedin_url: 'https://linkedin.com/in/janedoe' }) },
    { label: 'dob key', obj: makeCleanAccount({ dob: '1984-05-12' }) },
    { label: 'non-empty contacts array', obj: makeCleanAccount({ contacts: [{ title: 'CEO' }] }) },
    {
      label: 'email hidden inside array of objects (array bypass regression)',
      obj: makeCleanAccount({ nested_records: [{ note: 'Contact jane.doe@apexclinics.com' }] }),
    },
    {
      label: 'email hidden inside array of strings (array bypass regression)',
      obj: makeCleanAccount({ operating_notes: ['Primary contact: owner@apexclinics.com'] }),
    },
    {
      label: 'raw US phone number in raw_fact',
      obj: makeCleanAccount({ raw_fact: 'Clinic front desk (512) 555-0148 verified active.' }),
    },
    {
      label: 'SSN pattern in nested custom field',
      obj: makeCleanAccount({ custom_fit_fields: { tax_note: '123-45-6789' } }),
    },
    {
      label: 'personal LinkedIn /in/ profile URL in text',
      obj: makeCleanAccount({ fit_rule_passed: 'Founder profile: https://www.linkedin.com/in/jane-doe-99' }),
    },
    {
      label: 'Verified Authorized Official name leak in text',
      obj: makeCleanAccount({
        fit_rule_passed: 'Live CMS record. Verified Authorized Official: COLLEEN SEVILLA (Managing Member).',
      }),
    },
    {
      label: 'Verified Officer name leak in text',
      obj: makeCleanAccount({
        raw_fact: 'DOT Carrier record. Verified Officer: STACEY COMBS.',
      }),
    },
    {
      label: 'personal webmail domain (gmail.com)',
      obj: makeCleanAccount({ domain: 'gmail.com' }),
    },
    {
      label: 'personal webmail domain (yahoo.com)',
      obj: makeCleanAccount({ domain: 'yahoo.com' }),
    },
    {
      label: 'personal webmail domain (icloud.com) in team_page_url',
      obj: makeCleanAccount({ team_page_url: 'https://icloud.com/team' }),
    },
  ];

  for (const { label, obj } of adversarialPayloads) {
    const qaHits = scanObjectForPii(obj);
    assert.ok(qaHits.length > 0, `qa_audit failed to catch adversarial vector: ${label}`);
    assert.throws(
      () => assertEntityOnly([obj]),
      `load_to_supabase assertEntityOnly failed to block adversarial vector: ${label}`,
    );
  }
});

test('enforces corporate domain suppression opt-out list in qa_audit', async () => {
  const accounts = [
    makeCleanAccount({ parent_company: 'Allowed Clinics LLC', domain: 'allowedclinics.com' }),
    makeCleanAccount({ parent_company: 'Opted Out Clinics LLC', domain: 'optedoutclinic.com' }),
  ];

  const report = await auditAccounts(accounts, {
    suppressedDomains: new Set(['optedoutclinic.com']),
  });

  assert.equal(report.passed, false);
  assert.equal(report.suppression_violations.length, 1);
  assert.equal(report.suppression_violations[0].domain, 'optedoutclinic.com');
  assert.ok(report.failures.some((f) => /suppressed/i.test(f)));
});

test('blocks verified rows missing source_url or raw_fact and duplicate domains', async () => {
  const missingProof = makeCleanAccount({ source_url: null });
  const r1 = await auditAccounts([missingProof], { suppressedDomains: new Set() });
  assert.equal(r1.passed, false);
  assert.equal(r1.missing_source_on_verified.length, 1);

  const dupA = makeCleanAccount({ parent_company: 'Alpha Medical Group', domain: 'dupclinic.com' });
  const dupB = makeCleanAccount({ parent_company: 'Beta Medical Group', domain: 'https://www.dupclinic.com/' });
  const r2 = await auditAccounts([dupA, dupB], { suppressedDomains: new Set() });
  assert.equal(r2.passed, false);
  assert.equal(r2.duplicate_domains.length, 1);
});

test('production seed JSON files contain zero emails, zero officer leaks, and zero contacts', () => {
  const seedPaths = [
    path.join(REPO_ROOT, 'services/compliance-engine/data/live_ingested_seed.json'),
    path.join(REPO_ROOT, 'storefront/services/compliance-engine/data/live_ingested_seed.json'),
  ];

  for (const seedPath of seedPaths) {
    assert.ok(fs.existsSync(seedPath), `Missing seed file: ${seedPath}`);
    const rawText = fs.readFileSync(seedPath, 'utf8');
    const parsed = JSON.parse(rawText);

    assert.equal(
      (rawText.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || []).length,
      0,
      `Raw email found in ${seedPath}`,
    );
    assert.equal(
      (rawText.match(/\bVerified\s+(?:Authorized\s+Official|Officer)\s*:/gi) || []).length,
      0,
      `Individual officer leak found in ${seedPath}`,
    );

    const signals = Array.isArray(parsed.signals) ? parsed.signals : [];
    assert.ok(signals.length > 0, `Expected corporate signals in ${seedPath}`);
    for (const sig of signals) {
      assert.ok(
        !sig.buying_committee || sig.buying_committee.length === 0,
        `Non-empty buying_committee found in ${seedPath} (${sig.id})`,
      );
    }
  }
});

test('live healthcare storefront sample has zero PII and accurate nonprofit health system tags', () => {
  const sampleFile = path.join(REPO_ROOT, 'storefront/src/lib/live-healthcare-sample.ts');
  const src = fs.readFileSync(sampleFile, 'utf8');

  assert.equal((src.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || []).length, 0);
  assert.equal((src.match(/\b\d{3}-\d{2}-\d{4}\b/g) || []).length, 0);
  assert.equal((src.match(/linkedin\.com\/in\//gi) || []).length, 0);

  // Confirm Duke & Atrium are no longer mislabeled as pe_or_chain
  const dukeBlock = src.slice(src.indexOf('Duke University Affiliated'), src.indexOf('Duke University Affiliated') + 350);
  assert.match(dukeBlock, /"ownership":\s*"public_entity"/);

  const atriumBlock = src.slice(src.indexOf('Atrium Health Specialty'), src.indexOf('Atrium Health Specialty') + 350);
  assert.match(atriumBlock, /"ownership":\s*"public_entity"/);
});
