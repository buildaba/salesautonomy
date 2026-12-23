#!/usr/bin/env node
/**
 * Sales Autonomy — Mandatory Pre-Delivery QA Gate & 20-Row Spot-Check Generator
 *
 * Runs before ANY 50-account sample or client CRM/Clay sync leaves the pipeline.
 * Fails with exit code 1 if ANY hard quality or compliance gate is broken:
 *   1. Zero personal PII keys, emails, phones, SSNs, LinkedIn /in/ URLs, personal
 *      webmail domains, or officer-name leaks anywhere in the dataset (including arrays).
 *   2. Zero opted-out / suppressed corporate domains from BOTH local `domain_suppressions.json`
 *      AND live Supabase `public.domain_suppressions`.
 *   3. Zero duplicate normalized domains or canonical parent names.
 *   4. 100% of `verified` accounts carry a non-empty `source_url`, `raw_fact`, and `domain`.
 *   5. Zero raw prompt leaks in `fit_rule_passed` and zero failed-fit accounts left `active`.
 *   6. Custom-column fill rate & evidence proof-URL grounding telemetry.
 *   7. Parallel `--check-live-domains` (`concurrency=10`) verifying HTTP reachability.
 *
 * Always writes:
 *   - `qa_report.json` (machine-readable audit metrics)
 *   - `qa_spotcheck.md` (20 random accounts with clickable links for 5-minute human review)
 *
 * Usage:
 *   node pipelines/qa_audit.mjs --input ./out/run_01/accounts.json [--out-dir ./out/run_01] [--suppression-file ./pipelines/domain_suppressions.json] [--check-live-domains] [--strict-live-domains] [--live-concurrency 10]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cleanRootDomain, verifyLiveDomain } from './lib/domain_resolver.mjs';
import {
  DEFAULT_SUPPRESSION_FILE,
  isDomainSuppressed,
  loadAuthoritativeSuppressions,
  parseSuppressionFile,
} from './lib/suppressions.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const FORBIDDEN_PII_KEY_RE =
  /^(email|work_email|personal_email|contact_email|phone|direct_phone|home_phone|mobile|mobile_phone|cell|cell_phone|ssn|dob|date_of_birth|first_name|last_name|full_name|contact_name|person_name|decision_maker_name|officer_name|owner_name|authorized_official|linkedin_url|contacts|buying_committee)$/i;

export const EMAIL_VALUE_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
export const SSN_VALUE_RE = /\b\d{3}-\d{2}-\d{4}\b/;
export const PHONE_VALUE_RE =
  /(?:^|[^\d])(?:\+?1[-.\s])?(?:\(\d{3}\)[-.\s]?\d{3}[-.\s]\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4})(?:[^\d]|$)/;
export const LINKEDIN_PERSON_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-z0-9_%-]+/i;
export const OFFICER_LEAK_RE = /\b(?:Verified\s+Authorized\s+Official|Authorized\s+Official|Verified\s+Officer)\s*:/i;

const PROMPT_LEAK_RE =
  /\b(?:Target geography:|Hard exclusions:|Size rule:|Buyer Fit Rules:|Buyer Criteria:|Extract ONLY these\b|Skip giant hospital\b|Skip single-location\b|Exclude national\b|Exclude hospital\b)/i;

const FAILED_FIT_ACTIVE_RE =
  /\b(?:fails?\s+(?:buyer\s+)?fit|does\s+not\s+(?:meet|match|qualify)|disqualified|excluded\s+under|not\s+a\s+(?:qualifying\s+)?fit|out\s+of\s+fit)\b/i;

export const PERSONAL_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
  'live.com',
  'msn.com',
  'me.com',
  'ymail.com',
]);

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

export function canonicalName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(llc|inc|corp|corporation|co|ltd|pllc|pc|pa|lp|llp)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function scanStringForPii(val, fullKey) {
  const hits = [];
  if (EMAIL_VALUE_RE.test(val)) {
    hits.push(`Raw email value detected in ${fullKey}`);
  }
  if (SSN_VALUE_RE.test(val)) {
    hits.push(`SSN pattern detected in ${fullKey}`);
  }
  if (PHONE_VALUE_RE.test(val)) {
    hits.push(`Phone number pattern detected in ${fullKey}`);
  }
  if (LINKEDIN_PERSON_RE.test(val)) {
    hits.push(`Personal LinkedIn /in/ URL detected in ${fullKey}`);
  }
  if (OFFICER_LEAK_RE.test(val)) {
    hits.push(`Individual officer/official name prefix detected in ${fullKey}`);
  }
  if (/(?:^|\.)(?:domain|website|team_page_url)$/i.test(fullKey)) {
    const root = cleanRootDomain(val);
    if (root && PERSONAL_WEBMAIL_DOMAINS.has(root)) {
      hits.push(`Personal webmail domain (${root}) detected in ${fullKey}`);
    }
  }
  return hits;
}

export function scanObjectForPii(obj, prefix = '') {
  const hits = [];
  if (obj === null || obj === undefined) return hits;

  if (typeof obj === 'string') {
    return scanStringForPii(obj, prefix || 'value');
  }

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      const itemPath = `${prefix}[${i}]`;
      hits.push(...scanObjectForPii(obj[i], itemPath));
    }
    return hits;
  }

  if (typeof obj !== 'object') return hits;

  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (FORBIDDEN_PII_KEY_RE.test(k)) {
      const isEmptyRetiredArray =
        (k.toLowerCase() === 'contacts' || k.toLowerCase() === 'buying_committee') &&
        Array.isArray(v) &&
        v.length === 0;
      if (!isEmptyRetiredArray) {
        hits.push(`Forbidden PII key: ${fullKey}`);
      }
    }
    if (typeof v === 'string') {
      hits.push(...scanStringForPii(v, fullKey));
    } else if (v && typeof v === 'object') {
      hits.push(...scanObjectForPii(v, fullKey));
    }
  }
  return hits;
}

export function loadSuppressedDomains(filePath = DEFAULT_SUPPRESSION_FILE) {
  return parseSuppressionFile(filePath);
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => next());
  await Promise.all(workers);
  return results;
}

function pickRandomSample(arr, count) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function isValidHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function auditAccounts(accounts, options = {}) {
  let suppressedDomains;
  let suppressionSource = 'explicit_set';
  if (options.suppressedDomains instanceof Set) {
    suppressedDomains = options.suppressedDomains;
  } else {
    const loaded = await loadAuthoritativeSuppressions({
      suppressionFile: options.suppressionFile ?? DEFAULT_SUPPRESSION_FILE,
      includeLiveSupabase: options.includeLiveSupabase !== false,
    });
    suppressedDomains = loaded.domains;
    suppressionSource = loaded.liveMeta.source;
  }

  const failures = [];
  const warnings = [];
  const piiViolations = [];
  const suppressionViolations = [];
  const seenDomains = new Map();
  const seenNames = new Map();
  const duplicateDomains = [];
  const duplicateNames = [];
  const missingSourceOnVerified = [];
  const verifiedMissingDomain = [];
  const promptLeakViolations = [];
  const failedFitActiveViolations = [];
  const invalidEvidenceUrls = [];

  let withDomain = 0;
  let verifiedCount = 0;
  let totalCustomFieldSlots = 0;
  let populatedCustomFieldSlots = 0;
  let groundedEvidenceSlots = 0;

  for (const a of accounts) {
    const label = a.parent_company || a.parentCompany || 'unknown';
    const pii = scanObjectForPii(a);
    if (pii.length > 0) {
      piiViolations.push({ account: label, issues: pii });
    }

    const dom = cleanRootDomain(a.domain);
    if (dom) {
      withDomain += 1;
      if (isDomainSuppressed(dom, suppressedDomains)) {
        suppressionViolations.push({ account: label, domain: dom });
      }
      if (seenDomains.has(dom)) {
        duplicateDomains.push({
          domain: dom,
          first: seenDomains.get(dom),
          duplicate: label,
        });
      } else {
        seenDomains.set(dom, label);
      }
    }

    const cname = canonicalName(label);
    if (cname) {
      if (seenNames.has(cname)) {
        duplicateNames.push({
          name: cname,
          first: seenNames.get(cname),
          duplicate: label,
        });
      } else {
        seenNames.set(cname, label);
      }
    }

    const conf = a.confidence_status || a.confidence;
    if (conf === 'verified') {
      verifiedCount += 1;
      const srcUrl = a.source_url || a.sourceUrl;
      const fact = a.raw_fact || a.rawFact;
      if (!srcUrl || !fact) {
        missingSourceOnVerified.push(label);
      }
      if (!dom) {
        verifiedMissingDomain.push(label);
      }
    }

    const fitText = String(a.fit_rule_passed || '').trim();
    if (fitText && PROMPT_LEAK_RE.test(fitText)) {
      promptLeakViolations.push({ account: label, fit_rule_passed: fitText.slice(0, 120) });
    }

    const recStatus = String(a.record_status || 'active').toLowerCase();
    if (recStatus === 'active' && (a.fit_passed === false || (fitText && FAILED_FIT_ACTIVE_RE.test(fitText)))) {
      failedFitActiveViolations.push({ account: label, fit_rule_passed: fitText.slice(0, 120) });
    }

    // Measure custom-field fill rate and evidence URL grounding
    const fitObj = a.custom_fit_fields && typeof a.custom_fit_fields === 'object' ? a.custom_fit_fields : {};
    const evObj = a.custom_fit_evidence && typeof a.custom_fit_evidence === 'object' ? a.custom_fit_evidence : {};
    for (const [k, rawVal] of Object.entries(fitObj)) {
      totalCustomFieldSlots += 1;
      const val =
        rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal) && 'value' in rawVal
          ? rawVal.value
          : rawVal;
      const strVal = val === null || val === undefined ? '' : String(val).trim().toLowerCase();
      if (strVal && !['not_verified', 'unknown', 'none', 'n/a', 'not_listed_in_scha'].includes(strVal)) {
        populatedCustomFieldSlots += 1;
        const proofUrl =
          evObj[k]?.proof_url ||
          (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal) ? rawVal.proof_url : null);
        if (proofUrl) {
          if (isValidHttpUrl(proofUrl)) {
            groundedEvidenceSlots += 1;
          } else {
            invalidEvidenceUrls.push({ account: label, field: k, proof_url: String(proofUrl).slice(0, 80) });
          }
        }
      }
    }
  }

  let liveDomainChecks = null;
  if (options.checkLiveDomains) {
    const domainsToTest = accounts.map((a) => cleanRootDomain(a.domain)).filter(Boolean);
    const liveConcurrency = Math.max(1, Math.min(20, Number(options.liveConcurrency || 10) || 10));
    const results = await runWithConcurrency(domainsToTest, liveConcurrency, async (d) => {
      const res = await verifyLiveDomain(d);
      return { domain: d, live: res.live };
    });
    const dead = results.filter((r) => !r.live).map((r) => r.domain);
    const liveOk = results.length - dead.length;
    liveDomainChecks = {
      tested: domainsToTest.length,
      reachable: liveOk,
      reachability_pct: domainsToTest.length ? Math.round((liveOk / domainsToTest.length) * 100) : 0,
      unreachable_domains: dead,
      concurrency: liveConcurrency,
    };
    if (options.strictLiveDomains && dead.length > 0) {
      failures.push(`${dead.length} domain(s) failed live HTTP reachability check.`);
    }
  }

  const domainCoveragePct = accounts.length ? Math.round((withDomain / accounts.length) * 100) : 0;
  const verifiedRatePct = accounts.length ? Math.round((verifiedCount / accounts.length) * 100) : 0;
  const customFieldFillRatePct = totalCustomFieldSlots
    ? Math.round((populatedCustomFieldSlots / totalCustomFieldSlots) * 100)
    : 100;
  const groundedEvidenceRatePct = populatedCustomFieldSlots
    ? Math.round((groundedEvidenceSlots / populatedCustomFieldSlots) * 100)
    : 100;

  if (accounts.length === 0) failures.push('Zero accounts in dataset.');
  if (piiViolations.length > 0) failures.push(`${piiViolations.length} personal PII violations found.`);
  if (suppressionViolations.length > 0) {
    failures.push(`${suppressionViolations.length} opted-out/suppressed corporate domain(s) found.`);
  }
  if (duplicateDomains.length > 0) failures.push(`${duplicateDomains.length} duplicate root domains found.`);
  if (duplicateNames.length > 0) failures.push(`${duplicateNames.length} duplicate parent company names found.`);
  if (missingSourceOnVerified.length > 0) {
    failures.push(`${missingSourceOnVerified.length} verified rows are missing source_url or raw_fact.`);
  }
  if (verifiedMissingDomain.length > 0) {
    failures.push(`${verifiedMissingDomain.length} verified rows have no resolved corporate domain.`);
  }
  if (promptLeakViolations.length > 0) {
    failures.push(`${promptLeakViolations.length} row(s) leaked raw CLI fit-rules prompt text into fit_rule_passed.`);
  }
  if (failedFitActiveViolations.length > 0) {
    failures.push(`${failedFitActiveViolations.length} failed-fit account(s) remained record_status="active".`);
  }
  if (invalidEvidenceUrls.length > 0) {
    failures.push(`${invalidEvidenceUrls.length} custom column evidence link(s) are not valid HTTP(S) URLs.`);
  }

  const minDomainCoverage = Number(options.minDomainCoverage || 0);
  if (minDomainCoverage > 0 && domainCoveragePct < minDomainCoverage) {
    failures.push(`Domain coverage (${domainCoveragePct}%) is below required threshold (${minDomainCoverage}%).`);
  } else if (accounts.length >= 5 && domainCoveragePct < 60) {
    warnings.push(`Low domain coverage (${domainCoveragePct}%). Review domain resolution before shipping.`);
  }

  if (totalCustomFieldSlots > 0 && customFieldFillRatePct < 35) {
    warnings.push(`Low custom-column fill rate (${customFieldFillRatePct}%).`);
  }

  return {
    passed: failures.length === 0,
    audited_at: new Date().toISOString(),
    suppression_source: suppressionSource,
    total_accounts: accounts.length,
    with_domain_count: withDomain,
    domain_coverage_pct: domainCoveragePct,
    verified_count: verifiedCount,
    verified_rate_pct: verifiedRatePct,
    custom_field_fill_rate_pct: customFieldFillRatePct,
    grounded_evidence_rate_pct: groundedEvidenceRatePct,
    pii_violations: piiViolations,
    suppression_violations: suppressionViolations,
    duplicate_domains: duplicateDomains,
    duplicate_names: duplicateNames,
    missing_source_on_verified: missingSourceOnVerified,
    verified_missing_domain: verifiedMissingDomain,
    prompt_leak_violations: promptLeakViolations,
    failed_fit_active_violations: failedFitActiveViolations,
    invalid_evidence_urls: invalidEvidenceUrls,
    live_domain_checks: liveDomainChecks,
    warnings,
    failures,
  };
}

function buildSpotcheckMarkdown(accounts, report) {
  const sample = pickRandomSample(accounts, 20);
  const lines = [
    '# Sales Autonomy — Pre-Delivery 20-Row Human Spot-Check',
    '',
    `- **QA Gate Status:** ${report.passed ? 'PASS' : 'FAIL — DO NOT SEND'}`,
    `- **Total Accounts Audited:** ${report.total_accounts}`,
    `- **Verified Confidence Rate:** ${report.verified_rate_pct}% (${report.verified_count}/${report.total_accounts})`,
    `- **Domain Coverage Rate:** ${report.domain_coverage_pct}% (${report.with_domain_count}/${report.total_accounts})`,
    `- **Custom Column Fill Rate:** ${report.custom_field_fill_rate_pct}% (Grounded proof links: ${report.grounded_evidence_rate_pct}%)`,
    `- **Duplicate Domains / Names:** ${report.duplicate_domains.length} / ${report.duplicate_names.length}`,
    `- **PII Violations:** ${report.pii_violations.length}`,
    `- **Suppressed Domain Violations:** ${report.suppression_violations.length} (source: ${report.suppression_source})`,
    `- **Prompt Leaks / Failed-Fit Active:** ${report.prompt_leak_violations.length} / ${report.failed_fit_active_violations.length}`,
    '',
  ];

  if (report.failures.length > 0) {
    lines.push('## Hard Failures Blocking Delivery', '');
    for (const f of report.failures) lines.push(`- ${f}`);
    lines.push('');
  }

  if (report.warnings?.length > 0) {
    lines.push('## Warnings', '');
    for (const w of report.warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  lines.push('## 20-Row Random Spot-Check Table', '');
  lines.push('| # | Parent Company | HQ | Sites | Domain | Status | Confidence | Observed Fact | Source |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |');

  sample.forEach((a, idx) => {
    const hq = [a.hq_city, a.hq_state].filter(Boolean).join(', ') || '—';
    const domLink = a.domain ? `[${a.domain}](https://${a.domain})` : '—';
    const recStatus = a.record_status || 'active';
    const srcLink = a.source_url ? `[Proof](${a.source_url})` : '—';
    const fact = String(a.raw_fact || '').replace(/\|/g, '/').slice(0, 110);
    lines.push(
      `| ${idx + 1} | ${a.parent_company} | ${hq} | ${a.location_count} | ${domLink} | ${recStatus} | ${a.confidence_status} | ${fact} | ${srcLink} |`,
    );
  });

  lines.push('');
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error(
      'Usage: node pipelines/qa_audit.mjs --input <accounts.json> [--out-dir <dir>] [--suppression-file <path>] [--check-live-domains] [--strict-live-domains] [--live-concurrency 10] [--min-domain-coverage 0]',
    );
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  const outDir = path.resolve(args['out-dir'] || path.dirname(inputPath));
  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const accounts = Array.isArray(raw) ? raw : raw.accounts || [];

  const report = await auditAccounts(accounts, {
    suppressionFile: args['suppression-file'] || DEFAULT_SUPPRESSION_FILE,
    includeLiveSupabase: !args['offline-suppressions'],
    checkLiveDomains: Boolean(args['check-live-domains']),
    strictLiveDomains: Boolean(args['strict-live-domains']),
    liveConcurrency: args['live-concurrency'] ? Number(args['live-concurrency']) : 10,
    minDomainCoverage: args['min-domain-coverage'] ? Number(args['min-domain-coverage']) : 0,
  });

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'qa_report.json'), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'qa_spotcheck.md'), buildSpotcheckMarkdown(accounts, report));

  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('QA Audit failed:', err.message);
    process.exit(1);
  });
}
