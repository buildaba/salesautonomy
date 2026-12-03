#!/usr/bin/env node
/**
 * Sales Autonomy — Mandatory Pre-Delivery QA Gate & 20-Row Spot-Check Generator
 *
 * Runs before ANY 50-account sample or client CRM/Clay sync leaves the pipeline.
 * Fails with exit code 1 if ANY hard quality or compliance gate is broken:
 *   1. Zero personal PII keys, emails, phones, SSNs, LinkedIn /in/ URLs, personal
 *      webmail domains, or officer-name leaks anywhere in the dataset (including arrays).
 *   2. Zero opted-out / suppressed corporate domains from `domain_suppressions.json`.
 *   3. Zero duplicate normalized domains or canonical parent names.
 *   4. 100% of `verified` accounts carry a non-empty `source_url` and `raw_fact`.
 *   5. Optional `--check-live-domains` verifies HTTP reachability on domains.
 *
 * Always writes:
 *   - `qa_report.json` (machine-readable audit metrics)
 *   - `qa_spotcheck.md` (20 random accounts with clickable links for 5-minute human review)
 *
 * Usage:
 *   node pipelines/qa_audit.mjs --input ./out/run_01/accounts.json [--out-dir ./out/run_01] [--suppression-file ./pipelines/domain_suppressions.json] [--check-live-domains] [--strict-live-domains]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cleanRootDomain, verifyLiveDomain } from './lib/domain_resolver.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SUPPRESSION_FILE = path.join(__dirname, 'domain_suppressions.json');

export const FORBIDDEN_PII_KEY_RE =
  /^(email|work_email|personal_email|contact_email|phone|direct_phone|home_phone|mobile|mobile_phone|cell|cell_phone|ssn|dob|date_of_birth|first_name|last_name|full_name|contact_name|person_name|decision_maker_name|officer_name|owner_name|authorized_official|linkedin_url|contacts|buying_committee)$/i;

export const EMAIL_VALUE_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
export const SSN_VALUE_RE = /\b\d{3}-\d{2}-\d{4}\b/;
export const PHONE_VALUE_RE =
  /(?:^|[^\d])(?:\+?1[-.\s])?(?:\(\d{3}\)[-.\s]?\d{3}[-.\s]\d{4}|\d{3}[-.\s]\d{3}[-.\s]\d{4})(?:[^\d]|$)/;
export const LINKEDIN_PERSON_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-z0-9_%-]+/i;
export const OFFICER_LEAK_RE = /\b(?:Verified\s+Authorized\s+Official|Authorized\s+Official|Verified\s+Officer)\s*:/i;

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
  const suppressed = new Set();
  if (!filePath) return suppressed;
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) return suppressed;

  const raw = fs.readFileSync(resolved, 'utf8');
  if (resolved.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.suppressed_domains)
        ? parsed.suppressed_domains
        : Array.isArray(parsed.domains)
          ? parsed.domains
          : [];
    for (const item of items) {
      const val = typeof item === 'string' ? item : item?.root_domain || item?.domain || '';
      const d = cleanRootDomain(val);
      if (d) suppressed.add(d);
    }
    return suppressed;
  }

  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line.trim();
    if (!cleaned || cleaned.startsWith('#')) continue;
    const d = cleanRootDomain(cleaned.split(',')[0]);
    if (d) suppressed.add(d);
  }
  return suppressed;
}

function pickRandomSample(arr, count) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export async function auditAccounts(accounts, options = {}) {
  const suppressedDomains =
    options.suppressedDomains instanceof Set
      ? options.suppressedDomains
      : loadSuppressedDomains(options.suppressionFile ?? DEFAULT_SUPPRESSION_FILE);

  const failures = [];
  const piiViolations = [];
  const suppressionViolations = [];
  const seenDomains = new Map();
  const seenNames = new Map();
  const duplicateDomains = [];
  const duplicateNames = [];
  const missingSourceOnVerified = [];

  let withDomain = 0;
  let verifiedCount = 0;

  for (const a of accounts) {
    const pii = scanObjectForPii(a);
    if (pii.length > 0) {
      piiViolations.push({ account: a.parent_company || a.parentCompany || 'unknown', issues: pii });
    }

    const dom = cleanRootDomain(a.domain);
    if (dom) {
      withDomain += 1;
      if (suppressedDomains.has(dom)) {
        suppressionViolations.push({
          account: a.parent_company || a.parentCompany || 'unknown',
          domain: dom,
        });
      }
      if (seenDomains.has(dom)) {
        duplicateDomains.push({
          domain: dom,
          first: seenDomains.get(dom),
          duplicate: a.parent_company || a.parentCompany,
        });
      } else {
        seenDomains.set(dom, a.parent_company || a.parentCompany);
      }
    }

    const cname = canonicalName(a.parent_company || a.parentCompany);
    if (cname) {
      if (seenNames.has(cname)) {
        duplicateNames.push({
          name: cname,
          first: seenNames.get(cname),
          duplicate: a.parent_company || a.parentCompany,
        });
      } else {
        seenNames.set(cname, a.parent_company || a.parentCompany);
      }
    }

    const conf = a.confidence_status || a.confidence;
    if (conf === 'verified') {
      verifiedCount += 1;
      const srcUrl = a.source_url || a.sourceUrl;
      const fact = a.raw_fact || a.rawFact;
      if (!srcUrl || !fact) {
        missingSourceOnVerified.push(a.parent_company || a.parentCompany || 'unknown');
      }
    }
  }

  let liveDomainChecks = null;
  if (options.checkLiveDomains) {
    const domainsToTest = accounts.map((a) => cleanRootDomain(a.domain)).filter(Boolean);
    let liveOk = 0;
    const dead = [];
    for (const d of domainsToTest) {
      const res = await verifyLiveDomain(d);
      if (res.live) liveOk += 1;
      else dead.push(d);
    }
    liveDomainChecks = {
      tested: domainsToTest.length,
      reachable: liveOk,
      reachability_pct: domainsToTest.length ? Math.round((liveOk / domainsToTest.length) * 100) : 0,
      unreachable_domains: dead,
    };
    if (options.strictLiveDomains && dead.length > 0) {
      failures.push(`${dead.length} domain(s) failed live HTTP reachability check.`);
    }
  }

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

  return {
    passed: failures.length === 0,
    audited_at: new Date().toISOString(),
    total_accounts: accounts.length,
    with_domain_count: withDomain,
    domain_coverage_pct: accounts.length ? Math.round((withDomain / accounts.length) * 100) : 0,
    verified_count: verifiedCount,
    verified_rate_pct: accounts.length ? Math.round((verifiedCount / accounts.length) * 100) : 0,
    pii_violations: piiViolations,
    suppression_violations: suppressionViolations,
    duplicate_domains: duplicateDomains,
    duplicate_names: duplicateNames,
    missing_source_on_verified: missingSourceOnVerified,
    live_domain_checks: liveDomainChecks,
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
    `- **Duplicate Domains / Names:** ${report.duplicate_domains.length} / ${report.duplicate_names.length}`,
    `- **PII Violations:** ${report.pii_violations.length}`,
    `- **Suppressed Domain Violations:** ${report.suppression_violations.length}`,
    '',
  ];

  if (report.failures.length > 0) {
    lines.push('## Hard Failures Blocking Delivery', '');
    for (const f of report.failures) lines.push(`- ${f}`);
    lines.push('');
  }

  lines.push('## 20-Row Random Spot-Check Table', '');
  lines.push('| # | Parent Company | HQ | Sites | Domain | Ownership | Confidence | Observed Fact | Source |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |');

  sample.forEach((a, idx) => {
    const hq = [a.hq_city, a.hq_state].filter(Boolean).join(', ') || '—';
    const domLink = a.domain ? `[${a.domain}](https://${a.domain})` : '—';
    const own = a.custom_fit_fields?.ownership_type || '—';
    const srcLink = a.source_url ? `[Proof](${a.source_url})` : '—';
    const fact = String(a.raw_fact || '').replace(/\|/g, '/').slice(0, 110);
    lines.push(
      `| ${idx + 1} | ${a.parent_company} | ${hq} | ${a.location_count} | ${domLink} | ${own} | ${a.confidence_status} | ${fact} | ${srcLink} |`,
    );
  });

  lines.push('');
  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error(
      'Usage: node pipelines/qa_audit.mjs --input <accounts.json> [--out-dir <dir>] [--suppression-file <path>] [--check-live-domains] [--strict-live-domains]',
    );
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  const outDir = path.resolve(args['out-dir'] || path.dirname(inputPath));
  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const accounts = Array.isArray(raw) ? raw : raw.accounts || [];

  const report = await auditAccounts(accounts, {
    suppressionFile: args['suppression-file'] || DEFAULT_SUPPRESSION_FILE,
    checkLiveDomains: Boolean(args['check-live-domains']),
    strictLiveDomains: Boolean(args['strict-live-domains']),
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
