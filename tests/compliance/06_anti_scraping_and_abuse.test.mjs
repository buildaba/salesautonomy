import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeCsvCell } from '../../pipelines/ingestors/csv_utils.mjs';
import { assertSafeWebhookUrl } from '../../pipelines/lib/crypto_vault.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

test('rate limiting uses trusted rightmost client IP, bounded LRU buckets, and strict Host allowlist', () => {
  const guard = readRepoFile('storefront/src/lib/security-guard.ts');
  const auth = readRepoFile('storefront/src/lib/tenant-auth.ts');

  // Rightmost X-Forwarded-For (never attacker-spoofed leftmost parts[0])
  assert.match(guard, /parts\[parts\.length - 1\]/);
  assert.equal(/forwarded\.split\(\s*['"],['"]\s*\)\[0\]/.test(auth), false, 'Must not trust leftmost X-Forwarded-For');
  assert.match(guard, /MAX_RATE_BUCKETS/);

  // resolvePublicOrigin must strictly allowlist first-party hostnames
  assert.match(auth, /ALLOWED_PUBLIC_HOSTNAMES/);
  assert.match(auth, /www\.salesautonomy\.com/);
  assert.match(auth, /getTrustedClientIp/);

  // Monthly usage must sum credits_charged, not just count usage_logs rows
  assert.match(auth, /credits_charged/);
  assert.match(auth, /requiredScope/);
});

test('sandbox preview catalog is hard-capped at 10 fixed rows across list, lookup, batch, and enrich', () => {
  const accountsLib = readRepoFile('storefront/src/lib/client-accounts.ts');
  const batchRoute = readRepoFile('storefront/src/app/api/v1/accounts/batch/route.ts');

  assert.match(accountsLib, /SANDBOX_PREVIEW_MAX_RECORDS\s*=\s*10/);
  assert.match(accountsLib, /function getSandboxPreviewSignals\(/);
  assert.match(accountsLib, /MAX_LIVE_OFFSET\s*=\s*5000/);
  assert.match(accountsLib, /isSyncEventWithinTenantScope/);
  assert.match(accountsLib, /normalizedPath\.startsWith\(tenantPrefix\)/);

  // Batch endpoint must reject unauthenticated callers
  assert.match(batchRoute, /if\s*\(\s*!tenant\.authenticated\s*\)/);
  assert.match(batchRoute, /status:\s*401/);
});

test('CSV exports neutralize spreadsheet formula injection (=, +, -, @, tab, CR) across pipelines and storefront', () => {
  const payloads = [
    '=CMD|\'/C calc\'!A0',
    '+1+1',
    '-2+3',
    '@SUM(1+1)',
    '  =HYPERLINK("http://evil.example")',
    '\t=1+1',
  ];

  for (const payload of payloads) {
    const escaped = escapeCsvCell(payload);
    const stripped = escaped.startsWith('"') && escaped.endsWith('"') ? escaped.slice(1, -1) : escaped;
    assert.ok(
      stripped.startsWith("'"),
      `escapeCsvCell failed to neutralize formula payload "${payload}" -> "${escaped}"`,
    );
  }

  // Normal corporate values must stay untouched
  assert.equal(escapeCsvCell('Meridian Health LLC'), 'Meridian Health LLC');
  assert.equal(escapeCsvCell('Acme, Inc.'), '"Acme, Inc."');

  // Verify storefront CSV exporters also carry formula-injection protection
  for (const rel of [
    'storefront/src/lib/client-accounts.ts',
    'pipelines/vertical_factory.mjs',
    'storefront/src/app/sample/page.tsx',
    'storefront/src/app/api/brief/[token]/csv/route.ts',
  ]) {
    const src = readRepoFile(rel);
    assert.ok(
      src.includes('[=+\\-@]'),
      `Missing CSV formula neutralization in ${rel}`,
    );
  }
});

test('SSRF guards reject non-443 ports, RFC 5737 TEST-NETs, non-global IPv6, and second-hop CRM bounces', async () => {
  const extraBlocked = [
    'https://8.8.8.8:8443/hook',
    'https://8.8.8.8:6379/hook',
    'https://192.0.2.1/hook',
    'https://198.51.100.5/hook',
    'https://203.0.113.9/hook',
    'https://[2001:db8::1]/hook',
    'https://[2002:7f00:1::1]/hook',
    'https://[100::1]/hook',
  ];

  for (const url of extraBlocked) {
    await assert.rejects(() => assertSafeWebhookUrl(url), `Failed to block SSRF URL: ${url}`);
  }

  const connectRoute = readRepoFile('storefront/src/app/api/connect/[token]/route.ts');
  assert.match(connectRoute, /assertSafeWebhookUrl/);
  assert.match(connectRoute, /redirect:\s*['"]manual['"]/);
  assert.match(connectRoute, /claimConnectTokenAtomically/);
  assert.match(connectRoute, /enforcePublicRateLimit/);
});

test('public lead-intake, sandbox-keys, and partner routes block takeover, spam, open redirects, and scheme injection', () => {
  const sandboxKeys = readRepoFile('storefront/src/app/api/v1/sandbox-keys/route.ts');
  const kickoffApi = readRepoFile('storefront/src/app/api/kickoff/route.ts');
  const kickoffPage = readRepoFile('storefront/src/app/kickoff/page.tsx');
  const sampleApi = readRepoFile('storefront/src/app/api/sample-request/route.ts');
  const partnersApi = readRepoFile('storefront/src/app/api/partners/apply/route.ts');

  // Sandbox keys: no auto-confirming victim emails, no overwriting existing non-sandbox customers, restricted CORS
  assert.match(sandboxKeys, /email_confirm:\s*false/);
  assert.match(sandboxKeys, /plan_tier !== ['"]sandbox['"]/);
  assert.match(sandboxKeys, /getRestrictedCorsHeaders/);
  assert.equal(/\.upsert\(/.test(sandboxKeys), false, 'sandbox-keys must not overwrite existing customer rows');

  // Kickoff: rate limited, never writes status: 'won' unauthenticated, caps excludedDomains <= 500
  assert.match(kickoffApi, /enforcePublicRateLimit/);
  assert.equal(/status:\s*['"]won['"]/.test(kickoffApi), false, 'Unauthenticated kickoff must not write status: won');
  assert.match(kickoffApi, /\.max\(500\)/);
  assert.match(kickoffPage, /startsWith\(["']\/connect\/["']\)/);

  // Sample request & partners: rate limited + safe HTTP URL validation
  assert.match(sampleApi, /enforcePublicRateLimit/);
  assert.match(sampleApi, /sanitizeSafeHttpUrl/);
  assert.match(partnersApi, /enforcePublicRateLimit/);
  assert.match(partnersApi, /sanitizeSafeHttpUrl/);
  assert.match(partnersApi, /getRestrictedCorsHeaders/);
});

test('container runs non-root, CSP narrows connect-src, legacy /room is retired, and seed strips project URLs', () => {
  const dockerfile = readRepoFile('storefront/Dockerfile');
  const proxySrc = readRepoFile('storefront/src/proxy.ts');
  const roomPage = readRepoFile('storefront/src/app/room/[roomId]/page.tsx');

  assert.match(dockerfile, /^USER node$/m);
  assert.equal(proxySrc.includes('*.supabase.co'), false, 'CSP connect-src must not allow wildcard *.supabase.co');
  assert.equal(proxySrc.includes('api.resend.com'), false, 'CSP connect-src must not expose server-only api.resend.com');
  assert.match(roomPage, /notFound\(\)/);

  for (const seedRel of [
    'services/compliance-engine/data/live_ingested_seed.json',
    'storefront/services/compliance-engine/data/live_ingested_seed.json',
  ]) {
    const seed = JSON.parse(readRepoFile(seedRel));
    assert.equal(
      seed?.supabase_sync?.project_url,
      undefined,
      `Seed file ${seedRel} must not expose hardcoded supabase_sync.project_url`,
    );
  }
});

test('distributed Supabase rate limits and Cloudflare Turnstile Siteverify are wired fail-closed', () => {
  const migration = readRepoFile('supabase/migrations/20261205020000_shared_distributed_rate_limits.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.api_rate_limits/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON TABLE public\.api_rate_limits FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.consume_rate_limit/);
  assert.match(migration, /SET search_path = public/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.consume_rate_limit.*FROM PUBLIC, anon, authenticated/);

  const guard = readRepoFile('storefront/src/lib/security-guard.ts');
  assert.match(guard, /consume_rate_limit/);
  assert.match(guard, /localDenyUntil/);
  assert.match(guard, /https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);
  assert.match(guard, /TURNSTILE_HOSTNAMES/);
  assert.match(guard, /result\.action !== params\.expectedAction/);

  const pairs = [
    ['storefront/src/app/api/quiz/submit/route.ts', 'storefront/src/components/AdaptiveQuizFunnel.tsx', 'quiz_submit'],
    ['storefront/src/app/api/kickoff/route.ts', 'storefront/src/app/kickoff/page.tsx', 'kickoff'],
    ['storefront/src/app/api/partners/apply/route.ts', 'storefront/src/components/PartnerProgramClient.tsx', 'partner_apply'],
    ['storefront/src/app/api/privacy/request/route.ts', 'storefront/src/app/privacy/page.tsx', 'privacy_request'],
    ['storefront/src/app/api/v1/sandbox-keys/route.ts', 'storefront/src/app/dashboard/page.tsx', 'sandbox_key'],
  ];
  for (const [apiRel, uiRel, action] of pairs) {
    const apiSrc = readRepoFile(apiRel);
    const uiSrc = readRepoFile(uiRel);
    assert.match(apiSrc, /verifyTurnstileRequest/, `Missing Turnstile verify in ${apiRel}`);
    assert.ok(
      apiSrc.includes(`'${action}'`) || apiSrc.includes(`"${action}"`),
      `Missing action '${action}' in ${apiRel}`,
    );
    assert.match(uiSrc, /TurnstileWidget/, `Missing TurnstileWidget in ${uiRel}`);
    assert.ok(uiSrc.includes(`"${action}"`), `Missing action "${action}" in ${uiRel}`);
  }

  // Legacy sample-request endpoint also keeps Turnstile Siteverify enforced fail-closed
  const legacySampleApi = readRepoFile('storefront/src/app/api/sample-request/route.ts');
  assert.match(legacySampleApi, /verifyTurnstileRequest/);
  assert.ok(legacySampleApi.includes("'sample_request'"));

  const dockerfile = readRepoFile('storefront/Dockerfile');
  assert.match(dockerfile, /ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
  assert.equal(dockerfile.includes('TURNSTILE_SECRET'), false, 'Dockerfile must NEVER expose TURNSTILE_SECRET as a build ARG');

  const layout = readRepoFile('storefront/src/app/layout.tsx');
  assert.match(layout, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit/);
  assert.match(layout, /nonce=\{nonce\}/);
});

test('live HTTP anti-scraping and abuse probes pass when SA_LIVE_BASE_URL is provided', async (t) => {
  const baseUrl = process.env.SA_LIVE_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl) {
    t.skip('SA_LIVE_BASE_URL not set; static and unit assertions already verified above.');
    return;
  }

  // 1. Unauthenticated POST /api/v1/accounts/batch must return 401
  const batchRes = await fetch(`${baseUrl}/api/v1/accounts/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ domains: ['example.com'] }),
  });
  assert.equal(batchRes.status, 401);

  // 2. Sandbox /api/v1/accounts?offset=50 must stay capped at <= 10 fixed rows with has_more: false
  const offsetRes = await fetch(`${baseUrl}/api/v1/accounts?limit=50&offset=50`);
  assert.equal(offsetRes.status, 200);
  const offsetJson = await offsetRes.json();
  assert.ok(Array.isArray(offsetJson.accounts));
  assert.ok(offsetJson.accounts.length <= 10, `Expected <= 10 sandbox rows, got ${offsetJson.accounts.length}`);
  assert.equal(offsetJson.has_more, false);
  assert.equal(offsetJson.next_cursor, null);
  assert.equal(offsetJson.pagination?.next_offset ?? null, null);
  assert.equal(offsetJson.pagination?.offset ?? 0, 0);

  // 3. Double-encoded malformed sequence passed to decodeURIComponent in /api/v1/accounts/[id] must return 400 (not 500)
  const badEncRes = await fetch(`${baseUrl}/api/v1/accounts/%25E0%25A4%25A`);
  assert.equal(badEncRes.status, 400);

  // 4. Spoofed X-Forwarded-Host must NOT poison /llms.txt
  const llmsRes = await fetch(`${baseUrl}/llms.txt`, {
    headers: { 'x-forwarded-host': 'evil.attacker.test' },
  });
  assert.equal(llmsRes.status, 200);
  const llmsBody = await llmsRes.text();
  assert.equal(llmsBody.includes('evil.attacker.test'), false, '/llms.txt reflected spoofed X-Forwarded-Host');

  // 5. Retired /room/test-room must return 404
  const roomRes = await fetch(`${baseUrl}/room/test-room`);
  assert.equal(roomRes.status, 404);

  // 6. Tightened CSP connect-src must not contain wildcard *.supabase.co or api.resend.com
  const trustRes = await fetch(`${baseUrl}/trust`);
  const csp = trustRes.headers.get('content-security-policy') || '';
  assert.equal(csp.includes('*.supabase.co'), false, 'Live CSP still contains wildcard *.supabase.co');
  assert.equal(csp.includes('api.resend.com'), false, 'Live CSP still contains api.resend.com');

  // 7. Partner apply must reject javascript: URLs with 400 and never echo wildcard CORS
  const badPartnerRes = await fetch(`${baseUrl}/api/partners/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({
      track: 'builder_bounty',
      name: 'Test User',
      email: 'test@example.com',
      workflow_url: 'javascript:alert(1)',
    }),
  });
  assert.equal(badPartnerRes.status, 400);
  assert.notEqual(badPartnerRes.headers.get('access-control-allow-origin'), '*');
});
