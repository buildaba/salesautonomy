import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  encryptSecret,
  decryptSecret,
  encryptJson,
  decryptJson,
  generateWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
  assertSafeWebhookUrl,
} from '../../pipelines/lib/crypto_vault.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

const TEST_MASTER_KEY = 'sa_compliance_test_master_key_32_bytes_min';

test('AES-256-GCM vault encrypts with random IV, decrypts cleanly, and fails on tamper or missing key', () => {
  const secretPayload = { access_token: 'pat-na1-live-token-xyz', refresh_token: 'ref-999' };
  const encA = encryptJson(secretPayload, TEST_MASTER_KEY);
  const encB = encryptJson(secretPayload, TEST_MASTER_KEY);

  assert.ok(encA.startsWith('enc:v1:'));
  assert.notEqual(encA, encB, 'Identical plaintexts must produce distinct IV ciphertexts');
  assert.deepEqual(decryptJson(encA, TEST_MASTER_KEY), secretPayload);

  // Wrong master key must throw
  assert.throws(() => decryptSecret(encA, 'wrong_master_key_for_decryption_test'));

  // Missing master key must throw loudly (fail-closed)
  const prevKey = process.env.SA_VAULT_MASTER_KEY;
  delete process.env.SA_VAULT_MASTER_KEY;
  try {
    assert.throws(() => encryptSecret('secret', undefined), /SA_VAULT_MASTER_KEY/);
  } finally {
    if (prevKey !== undefined) process.env.SA_VAULT_MASTER_KEY = prevKey;
  }

  // Tampered auth tag must throw (flip byte 0 deterministically, never base64url padding bits)
  const parts = encA.split(':');
  const tagBuf = Buffer.from(parts[3], 'base64url');
  tagBuf[0] ^= 0xff;
  const tampered = [parts[0], parts[1], parts[2], tagBuf.toString('base64url'), parts[4]].join(':');
  assert.throws(() => decryptSecret(tampered, TEST_MASTER_KEY));

  // Plaintext passthrough must be rejected by default
  assert.throws(() => decryptSecret('raw-plaintext-token', TEST_MASTER_KEY, { allowPlaintext: false }));
});

test('storefront crypto-vault.ts has zero hardcoded dev fallback keys or cross-purpose key reuse', () => {
  const tsVault = fs.readFileSync(path.join(REPO_ROOT, 'storefront/src/lib/crypto-vault.ts'), 'utf8');
  assert.equal(/dev_fallback_key/i.test(tsVault), false, 'Found insecure dev_fallback_key in crypto-vault.ts');
  assert.equal(/SUPABASE_SERVICE_ROLE_KEY/.test(tsVault), false, 'Found cross-purpose SUPABASE_SERVICE_ROLE_KEY fallback');
  assert.match(tsVault, /SA_VAULT_MASTER_KEY/);
});

test('HMAC-SHA256 webhook signatures enforce payload integrity and 300-second anti-replay window', () => {
  const secret = generateWebhookSecret();
  assert.match(secret, /^whsec_[0-9a-f]{48}$/);

  const body = JSON.stringify({ event_id: 'evt_01', parent_company: 'Acme Corp' });
  const nowSec = Math.floor(Date.now() / 1000);
  const signed = signWebhookPayload(body, secret, nowSec);

  assert.equal(verifyWebhookSignature(body, secret, signed.headerValue, 300), true);
  assert.equal(verifyWebhookSignature(`${body} `, secret, signed.headerValue, 300), false, 'Tampered body accepted');
  assert.equal(verifyWebhookSignature(body, 'whsec_wrong_secret', signed.headerValue, 300), false, 'Wrong secret accepted');

  // Expired replay (>300s old) must fail
  const stale = signWebhookPayload(body, secret, nowSec - 600);
  assert.equal(verifyWebhookSignature(body, secret, stale.headerValue, 300), false, 'Expired replay accepted');

  // Far-future timestamp (>300s ahead) must fail
  const future = signWebhookPayload(body, secret, nowSec + 600);
  assert.equal(verifyWebhookSignature(body, secret, future.headerValue, 300), false, 'Future-skewed timestamp accepted');
});

test('SSRF guard blocks plaintext HTTP, credentials, loopback, RFC1918, CGNAT, cloud metadata, and IPv6 local ranges', async () => {
  const blockedUrls = [
    'http://hooks.example.com/webhook',
    'https://user:pass@hooks.example.com/webhook',
    'https://localhost/hook',
    'https://sub.localhost/hook',
    'https://service.internal/hook',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://127.0.0.1/hook',
    'https://127.0.0.53/hook',
    'https://10.0.0.1/hook',
    'https://172.16.0.1/hook',
    'https://172.31.255.254/hook',
    'https://192.168.1.1/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://100.64.0.1/hook',
    'https://0.0.0.0/hook',
    'https://[::1]/hook',
    'https://[::ffff:169.254.169.254]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://[fc00::1]/hook',
    'https://[fe80::1]/hook',
  ];

  for (const url of blockedUrls) {
    await assert.rejects(
      () => assertSafeWebhookUrl(url),
      `SSRF guard failed to reject unsafe URL: ${url}`,
    );
  }
});

test('all outbound webhook dispatchers enforce redirect: manual to block 302 SSRF bounces', () => {
  const files = [
    'storefront/src/lib/crypto-vault.ts',
    'pipelines/dispatch_deliveries.mjs',
    'pipelines/deliver_clay_webhook.mjs',
  ];

  for (const rel of files) {
    const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.match(src, /redirect:\s*['"]manual['"]/, `Missing redirect: 'manual' in ${rel}`);
  }
});
