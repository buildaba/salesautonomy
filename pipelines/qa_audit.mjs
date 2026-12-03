#!/usr/bin/env node
/**
 * Sales Autonomy — Mandatory Pre-Delivery QA Gate & 20-Row Spot-Check Generator
 *
 * Runs before ANY 50-account sample or client CRM/Clay sync leaves the pipeline.
 * Fails with exit code 1 if ANY hard quality gate is broken:
 *   1. Zero personal PII keys or raw email addresses anywhere in the dataset.
 *   2. Zero duplicate normalized domains or canonical parent names.
 *   3. 100% of `verified` accounts carry a non-empty `source_url` and `raw_fact`.
 *   4. Optional `--check-live-domains` verifies HTTP reachability on domains.
 *
 * Always writes:
 *   - `qa_report.json` (machine-readable audit metrics)
 *   - `qa_spotcheck.md` (20 random accounts with clickable links for 5-minute human review)
 *
 * Usage:
 *   node pipelines/qa_audit.mjs --input ./out/run_01/accounts.json [--out-dir ./out/run_01] [--check-live-domains]
 */

import fs from 'node:fs';
import path from 'node:path';
import { cleanRootDomain, verifyLiveDomain } from './lib/domain_resolver.mjs';

const FORBIDDEN_PII_KEY_RE =
  /^(email|work_email|personal_email|contact_email|phone|direct_phone|mobile|cell|ssn|first_name|last_name|full_name|contact_name|person_name)$/i;
const EMAIL_VALUE_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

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

function canonicalName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(llc|inc|corp|corporation|co|ltd|pllc|pc|pa|lp|llp)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function scanObjectForPii(obj, prefix = '') {
  const hits = [];
  if (!obj || typeof obj !== 'object') return hits;
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (FORBIDDEN_PII_KEY_RE.test(k)) {
      hits.push(`Forbidden PII key: ${fullKey}`);
    }
    if (typeof v === 'string' && EMAIL_VALUE_RE.test(v)) {
      hits.push(`Raw email value detected in ${fullKey}`);
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      hits.push(...scanObjectForPii(v, fullKey));
    }
  }
  return hits;
}

function pickRandomSample(arr, count) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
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
    console.error('Usage: node pipelines/qa_audit.mjs --input <accounts.json> [--out-dir <dir>] [--check-live-domains]');
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  const outDir = path.resolve(args['out-dir'] || path.dirname(inputPath));
  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const accounts = Array.isArray(raw) ? raw : raw.accounts || [];

  const failures = [];
  const piiViolations = [];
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
      piiViolations.push({ account: a.parent_company, issues: pii });
    }

    const dom = cleanRootDomain(a.domain);
    if (dom) {
      withDomain += 1;
      if (seenDomains.has(dom)) {
        duplicateDomains.push({ domain: dom, first: seenDomains.get(dom), duplicate: a.parent_company });
      } else {
        seenDomains.set(dom, a.parent_company);
      }
    }

    const cname = canonicalName(a.parent_company);
    if (cname) {
      if (seenNames.has(cname)) {
        duplicateNames.push({ name: cname, first: seenNames.get(cname), duplicate: a.parent_company });
      } else {
        seenNames.set(cname, a.parent_company);
      }
    }

    if (a.confidence_status === 'verified') {
      verifiedCount += 1;
      if (!a.source_url || !a.raw_fact) {
        missingSourceOnVerified.push(a.parent_company);
      }
    }
  }

  let liveDomainChecks = null;
  if (args['check-live-domains']) {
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
  }

  if (accounts.length === 0) failures.push('Zero accounts in dataset.');
  if (piiViolations.length > 0) failures.push(`${piiViolations.length} personal PII violations found.`);
  if (duplicateDomains.length > 0) failures.push(`${duplicateDomains.length} duplicate root domains found.`);
  if (duplicateNames.length > 0) failures.push(`${duplicateNames.length} duplicate parent company names found.`);
  if (missingSourceOnVerified.length > 0) {
    failures.push(`${missingSourceOnVerified.length} verified rows are missing source_url or raw_fact.`);
  }

  const report = {
    passed: failures.length === 0,
    audited_at: new Date().toISOString(),
    total_accounts: accounts.length,
    with_domain_count: withDomain,
    domain_coverage_pct: accounts.length ? Math.round((withDomain / accounts.length) * 100) : 0,
    verified_count: verifiedCount,
    verified_rate_pct: accounts.length ? Math.round((verifiedCount / accounts.length) * 100) : 0,
    pii_violations: piiViolations,
    duplicate_domains: duplicateDomains,
    duplicate_names: duplicateNames,
    missing_source_on_verified: missingSourceOnVerified,
    live_domain_checks: liveDomainChecks,
    failures,
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'qa_report.json'), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'qa_spotcheck.md'), buildSpotcheckMarkdown(accounts, report));

  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exit(1);
}

main().catch((err) => {
  console.error('QA Audit failed:', err.message);
  process.exit(1);
});
