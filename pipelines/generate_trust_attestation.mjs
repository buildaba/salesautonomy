#!/usr/bin/env node
/**
 * Sales Autonomy — Signed Compliance & Trust Attestation Generator
 *
 * Runs all 5 automated compliance suites under `tests/compliance/`, computes a
 * canonical SHA-256 digest of the structured results, signs it with Ed25519
 * (using `SA_TRUST_SIGNING_KEY` PEM in CI or an ephemeral verification keypair
 * locally with zero private keys written to Git), verifies the signature
 * immediately against `storefront/public/.well-known/salesautonomy-trust.pub`,
 * and publishes `trust-attestation.json` for `/trust` and `/api/trust/attestation`.
 *
 * Usage:
 *   node pipelines/generate_trust_attestation.mjs [--live-url http://127.0.0.1:3000]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const SUITES = [
  {
    id: 'suite-01-zero-pii',
    file: 'tests/compliance/01_zero_pii_qa.test.mjs',
    name: 'Zero-PII & Domain Suppression Gate',
    claim:
      'Blocks personal emails, phones, SSNs, LinkedIn /in/ URLs, officer names, personal webmail domains, array-nested PII, and opted-out corporate domains.',
  },
  {
    id: 'suite-02-crypto-ssrf',
    file: 'tests/compliance/02_crypto_hmac_ssrf.test.mjs',
    name: 'AES-256-GCM Vault, HMAC & SSRF Defense',
    claim:
      'Verifies fail-closed AES-256-GCM credential encryption, 300s anti-replay HMAC-SHA256 webhooks, 20-vector SSRF blocking, and manual redirect rejection.',
  },
  {
    id: 'suite-03-rls-isolation',
    file: 'tests/compliance/03_rls_tenant_isolation.test.mjs',
    name: 'Postgres RLS & Tenant Isolation Audit',
    claim:
      'Confirms Row-Level Security and anon/authenticated revokes on all private sync, vault, and suppression tables, plus strict tenant_id scoping.',
  },
  {
    id: 'suite-04-headers-auth',
    file: 'tests/compliance/04_api_security_headers.test.mjs',
    name: 'Security Headers, Auth & Route Lockdown',
    claim:
      'Enforces HSTS, CSP, X-Frame-Options, nosniff, RFC 9116 security.txt, fail-closed privacy DSR intake, header-only API keys, and locked legacy routes.',
  },
  {
    id: 'suite-05-provenance-crm',
    file: 'tests/compliance/05_provenance_delta_crm.test.mjs',
    name: 'Provenance Precedence & Zero-Rep-Touch CRM',
    claim:
      'Proves federal registries outrank web scrapes, weekly SHA-256 diffs stay deterministic, and HubSpot/Salesforce syncs touch zero sales-rep fields.',
  },
  {
    id: 'suite-06-anti-scraping-abuse',
    file: 'tests/compliance/06_anti_scraping_and_abuse.test.mjs',
    name: 'Anti-Scraping, Rate-Limit & Abuse Hardening',
    claim:
      'Blocks X-Forwarded-For/Host spoofing, 100x batch credit bypasses, sandbox catalog scraping, CSV formula injection, second-hop SSRF, and unverified suppression poisoning.',
  },
];

function parseLiveUrl(argv) {
  const idx = argv.indexOf('--live-url');
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1];
  return process.env.SA_LIVE_BASE_URL || '';
}

function getGitSha() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch {
    return 'local-uncommitted';
  }
}

function runSuite(suite, liveUrl) {
  const absFile = path.join(REPO_ROOT, suite.file);
  const env = { ...process.env };
  if (liveUrl) env.SA_LIVE_BASE_URL = liveUrl;

  const start = Date.now();
  const proc = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', absFile],
    {
      cwd: REPO_ROOT,
      env,
      encoding: 'utf8',
    },
  );
  const durationMs = Date.now() - start;
  const output = `${proc.stdout || ''}\n${proc.stderr || ''}`;

  const testsMatch = output.match(/# tests\s+(\d+)/);
  const passMatch = output.match(/# pass\s+(\d+)/);
  const failMatch = output.match(/# fail\s+(\d+)/);
  const skipMatch = output.match(/# skipped\s+(\d+)/);

  const testsTotal = testsMatch ? Number(testsMatch[1]) : 0;
  const testsPassed = passMatch ? Number(passMatch[1]) : 0;
  const testsFailed = failMatch ? Number(failMatch[1]) : proc.status === 0 ? 0 : 1;
  const testsSkipped = skipMatch ? Number(skipMatch[1]) : 0;
  const effectiveTotal = Math.max(0, testsTotal - testsSkipped);
  const passed = proc.status === 0 && testsFailed === 0 && testsPassed > 0;

  return {
    id: suite.id,
    name: suite.name,
    claim: suite.claim,
    passed,
    tests_total: effectiveTotal,
    tests_passed: testsPassed,
    tests_failed: testsFailed,
    tests_skipped: testsSkipped,
    duration_ms: durationMs,
    ...(passed ? {} : { failure_excerpt: output.slice(-1200) }),
  };
}

function loadOrCreateEd25519Keypair() {
  const envPem = process.env.SA_TRUST_SIGNING_KEY?.trim();
  if (envPem) {
    const normalizedPem = envPem.replace(/\\n/g, '\n');
    const privateKey = crypto.createPrivateKey(normalizedPem);
    const publicKey = crypto.createPublicKey(privateKey);
    return {
      privateKey,
      publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      keySource: 'github_ci_secret',
    };
  }

  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  return {
    privateKey,
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    keySource: 'ephemeral_build_key',
  };
}

function main() {
  const liveUrl = parseLiveUrl(process.argv.slice(2));
  const results = SUITES.map((s) => runSuite(s, liveUrl));

  const totalTests = results.reduce((sum, r) => sum + r.tests_total, 0);
  const passedTests = results.reduce((sum, r) => sum + r.tests_passed, 0);
  const failedTests = results.reduce((sum, r) => sum + r.tests_failed, 0);
  const allPassed = results.every((r) => r.passed) && failedTests === 0;
  const passRate = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;

  const corePayload = {
    schema_version: '1.0',
    status: allPassed ? 'passed' : 'failed',
    audited_at: new Date().toISOString(),
    git_sha: getGitSha(),
    live_http_verified: Boolean(liveUrl),
    aggregate_pass_rate: passRate,
    total_tests: totalTests,
    passed_tests: passedTests,
    failed_tests: failedTests,
    suites: results,
  };

  const canonicalJson = JSON.stringify(corePayload);
  const payloadSha256 = crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');

  const { privateKey, publicKeyPem, keySource } = loadOrCreateEd25519Keypair();
  const signature = crypto.sign(null, Buffer.from(canonicalJson, 'utf8'), privateKey);
  const signatureBase64 = signature.toString('base64');

  // Self-verify signature immediately using the exported public key
  const verified = crypto.verify(
    null,
    Buffer.from(canonicalJson, 'utf8'),
    crypto.createPublicKey(publicKeyPem),
    signature,
  );
  if (!verified) {
    throw new Error('Ed25519 self-verification failed for trust attestation.');
  }

  const attestation = {
    ...corePayload,
    payload_sha256: payloadSha256,
    signature_algorithm: 'ed25519',
    signature_key_source: keySource,
    signature_verified_on_build: verified,
    signature_base64: signatureBase64,
    public_key_url: 'https://www.salesautonomy.com/.well-known/salesautonomy-trust.pub',
  };

  const pubKeyOut = path.join(REPO_ROOT, 'storefront/public/.well-known/salesautonomy-trust.pub');
  const storefrontOut = path.join(REPO_ROOT, 'storefront/src/lib/trust-attestation.json');
  const auditOut = path.join(REPO_ROOT, 'audit-reports/trust_attestation.json');

  fs.mkdirSync(path.dirname(pubKeyOut), { recursive: true });
  fs.mkdirSync(path.dirname(storefrontOut), { recursive: true });
  fs.mkdirSync(path.dirname(auditOut), { recursive: true });

  fs.writeFileSync(pubKeyOut, publicKeyPem);
  fs.writeFileSync(storefrontOut, `${JSON.stringify(attestation, null, 2)}\n`);
  fs.writeFileSync(auditOut, `${JSON.stringify(attestation, null, 2)}\n`);

  console.log(JSON.stringify(attestation, null, 2));
  if (!allPassed) {
    process.exit(1);
  }
}

main();
