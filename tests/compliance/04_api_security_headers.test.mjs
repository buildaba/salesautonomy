import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

test('next.config.ts and src/proxy.ts enforce all 6 HTTP security headers with per-request nonce strict-dynamic CSP', () => {
  const cfg = fs.readFileSync(path.join(REPO_ROOT, 'storefront/next.config.ts'), 'utf8');
  const proxySrc = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/proxy.ts'), 'utf8');
  assert.match(cfg, /poweredByHeader:\s*false/);

  const requiredHeaders = [
    'Strict-Transport-Security',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Content-Security-Policy',
  ];
  for (const h of requiredHeaders) {
    assert.ok(cfg.includes(h), `Missing required security header in next.config.ts: ${h}`);
  }

  // Strict per-request nonce CSP in proxy.ts with zero 'unsafe-inline' in script-src
  assert.match(proxySrc, /crypto\.randomUUID\(\)/);
  assert.match(proxySrc, /script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic'/);
  assert.equal(/script-src[^;\n]*'unsafe-inline'/.test(proxySrc), false, 'script-src must not allow unsafe-inline');
  assert.equal(/script-src[^;\n]*'unsafe-inline'/.test(cfg), false, 'next.config.ts must not emit unsafe-inline script-src');
});

test('RFC 9116 /.well-known/security.txt exists with valid Contact, Expires, Canonical, and Policy', () => {
  const secPath = path.join(REPO_ROOT, 'storefront/public/.well-known/security.txt');
  assert.ok(fs.existsSync(secPath), 'Missing storefront/public/.well-known/security.txt');
  const txt = fs.readFileSync(secPath, 'utf8');
  assert.match(txt, /^Contact:\s*mailto:security@salesautonomy\.com/m);
  assert.match(txt, /^Expires:\s*\d{4}-\d{2}-\d{2}T/m);
  assert.match(txt, /^Policy:\s*https:\/\/salesautonomy\.com\/trust/m);
  assert.match(txt, /^Canonical:\s*https:\/\/salesautonomy\.com\/\.well-known\/security\.txt/m);
});

test('legacy /api/rooms and /api/parse-profile routes are locked down and fail closed', () => {
  const roomsIndex = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/app/api/rooms/route.ts'), 'utf8');
  const roomsId = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/app/api/rooms/[roomId]/route.ts'), 'utf8');
  const parseProfile = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/app/api/parse-profile/route.ts'), 'utf8');

  assert.match(roomsIndex, /SA_INTERNAL_ADMIN_TOKEN/);
  assert.match(roomsIndex, /timingSafeEqual/);
  assert.match(roomsIndex, /status:\s*401/);

  assert.match(roomsId, /SA_INTERNAL_ADMIN_TOKEN/);
  assert.match(roomsId, /timingSafeEqual/);
  assert.match(roomsId, /UUID_RE/);
  assert.match(roomsId, /\.strict\(\)/);

  assert.match(parseProfile, /status:\s*410/);
});

test('privacy request API fails closed (503), rate-limits, avoids unverified suppression poisoning, and logs zero personal emails', () => {
  const privacyApi = fs.readFileSync(
    path.join(REPO_ROOT, 'storefront/src/app/api/privacy/request/route.ts'),
    'utf8',
  );
  assert.match(privacyApi, /privacy_requests/);
  assert.match(privacyApi, /enforcePublicRateLimit/);
  assert.match(privacyApi, /status:\s*503/);
  assert.equal(/\.from\(\s*['"]domain_suppressions['"]\s*\)/.test(privacyApi), false, 'Must not auto-upsert domain_suppressions on unverified anonymous POST');
  assert.equal(/contact_email\s*:/.test(privacyApi), false, 'Must not log raw contact_email');

  const privacyPage = fs.readFileSync(
    path.join(REPO_ROOT, 'storefront/src/app/privacy/page.tsx'),
    'utf8',
  );
  assert.match(privacyPage, /fetch\(\s*["']\/api\/privacy\/request["']/);
  assert.equal(privacyPage.includes('/api/sample-request'), false);
});

test('zero hardcoded personal Gmail fallback addresses remain across storefront API routes', () => {
  const apiDir = path.join(REPO_ROOT, 'storefront/src/app/api');
  const walk = (dir) => {
    const files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) files.push(...walk(full));
      else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) files.push(full);
    }
    return files;
  };
  for (const file of walk(apiDir)) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(
      /ryandeniswalker@gmail\.com/i.test(src),
      false,
      `Hardcoded personal Gmail fallback found in ${file}`,
    );
  }
});

test('tenant-auth.ts hashes API keys via SHA-256 and rejects ?api_key= query strings', () => {
  const auth = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/lib/tenant-auth.ts'), 'utf8');
  assert.match(auth, /createHash\(\s*['"]sha256['"]\s*\)/);
  assert.match(auth, /api_key/);
  assert.match(auth, /status:\s*400|400/);
});

test('live HTTP verification against running storefront when SA_LIVE_BASE_URL is provided', async (t) => {
  const baseUrl = process.env.SA_LIVE_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl) {
    t.skip('SA_LIVE_BASE_URL not set; static assertions already verified above.');
    return;
  }

  // 1. Check security headers & strict per-request nonce CSP on /trust
  const trustRes = await fetch(`${baseUrl}/trust`);
  assert.equal(trustRes.status, 200);
  for (const header of [
    'strict-transport-security',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'permissions-policy',
    'content-security-policy',
  ]) {
    assert.ok(trustRes.headers.get(header), `Live /trust missing header: ${header}`);
  }
  const cspA = trustRes.headers.get('content-security-policy') || '';
  assert.match(cspA, /script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  assert.equal(/script-src[^;]*'unsafe-inline'/.test(cspA), false, 'Live script-src must not contain unsafe-inline');
  const trustRes2 = await fetch(`${baseUrl}/trust`);
  const cspB = trustRes2.headers.get('content-security-policy') || '';
  assert.notEqual(cspA, cspB, 'CSP nonce must be freshly generated per HTTP request');
  assert.equal(trustRes.headers.get('x-powered-by'), null, 'X-Powered-By header must be stripped');

  // 2. Check RFC 9116 security.txt
  const secRes = await fetch(`${baseUrl}/.well-known/security.txt`);
  assert.equal(secRes.status, 200);
  const secText = await secRes.text();
  assert.match(secText, /security@salesautonomy\.com/);

  // 3. Check /api/health
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.status, 'ok');

  // 4. Confirm /api/rooms is locked (401) and /api/parse-profile is retired (410)
  const roomsRes = await fetch(`${baseUrl}/api/rooms`);
  assert.equal(roomsRes.status, 401);

  const parseRes = await fetch(`${baseUrl}/api/parse-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Jane Doe jane@example.com' }),
  });
  assert.equal(parseRes.status, 410);

  // 5. Confirm ?api_key= query string is rejected with 400
  const queryKeyRes = await fetch(`${baseUrl}/api/v1/accounts?api_key=sa_test_bad`);
  assert.equal(queryKeyRes.status, 400);

  // 6. Confirm live sandbox /api/v1/accounts returns 200 with ZERO leaked personal emails or official names
  const accountsRes = await fetch(`${baseUrl}/api/v1/accounts?limit=25`);
  assert.equal(accountsRes.status, 200);
  const accountsBody = await accountsRes.text();
  assert.equal(
    (accountsBody.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || []).length,
    0,
    'Live /api/v1/accounts leaked a raw email address',
  );
  assert.equal(
    (accountsBody.match(/Verified\s+(?:Authorized\s+Official|Officer)\s*:/gi) || []).length,
    0,
    'Live /api/v1/accounts leaked an individual officer name',
  );
});
