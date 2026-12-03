/**
 * Sales Autonomy — Encrypted Credential Vault, Webhook Signing & SSRF Guard
 *
 * Pure Node.js standard library (`node:crypto`, `node:dns/promises`, `node:net`).
 * Zero external dependencies.
 *
 * Exports:
 *   - encryptSecret(plaintext, masterKey?)
 *   - decryptSecret(ciphertext, masterKey?, opts?)
 *   - encryptJson(value, masterKey?)
 *   - decryptJson(ciphertext, masterKey?, opts?)
 *   - generateWebhookSecret()
 *   - signWebhookPayload(rawBody, secret, timestampSec?)
 *   - verifyWebhookSignature(rawBody, secret, headerValue, toleranceSec?)
 *   - assertSafeWebhookUrl(rawUrl)
 *   - buildWebhookHeaders({ eventType, eventId, idempotencyKey, signatureHeader, headerPrefix, customHeaders })
 */

import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

const ENC_PREFIX = 'enc:v1:';

function deriveKey(masterKey) {
  const keyStr = masterKey ?? process.env.SA_VAULT_MASTER_KEY;
  if (!keyStr || typeof keyStr !== 'string' || keyStr.trim().length === 0) {
    throw new Error('Missing SA_VAULT_MASTER_KEY for vault encryption/decryption.');
  }
  return crypto.createHash('sha256').update(keyStr, 'utf8').digest();
}

/**
 * Encrypt plaintext with AES-256-GCM.
 * Format: enc:v1:<iv_b64url>:<tag_b64url>:<cipher_b64url>
 */
export function encryptSecret(plaintext, masterKey = process.env.SA_VAULT_MASTER_KEY) {
  if (typeof plaintext !== 'string') {
    throw new Error('encryptSecret expects a UTF-8 string.');
  }
  const key = deriveKey(masterKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypt an `enc:v1:...` AES-256-GCM payload.
 * Plaintext passthrough is rejected unless explicitly enabled for local dev
 * (`opts.allowPlaintext === true` or `process.env.SA_ALLOW_PLAINTEXT_DEV === 'true'`).
 */
export function decryptSecret(
  ciphertext,
  masterKey = process.env.SA_VAULT_MASTER_KEY,
  { allowPlaintext = process.env.SA_ALLOW_PLAINTEXT_DEV === 'true' } = {},
) {
  if (typeof ciphertext !== 'string' || ciphertext.length === 0) {
    throw new Error('decryptSecret expects a non-empty string.');
  }

  if (!ciphertext.startsWith(ENC_PREFIX)) {
    if (allowPlaintext) {
      return ciphertext;
    }
    throw new Error('Malformed encrypted secret: missing enc:v1: prefix.');
  }

  const parts = ciphertext.split(':');
  if (parts.length !== 5 || parts[0] !== 'enc' || parts[1] !== 'v1') {
    throw new Error('Malformed encrypted secret: invalid segment structure.');
  }

  const iv = Buffer.from(parts[2], 'base64url');
  const tag = Buffer.from(parts[3], 'base64url');
  const data = Buffer.from(parts[4], 'base64url');

  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Malformed encrypted secret: invalid IV or authentication tag length.');
  }

  const key = deriveKey(masterKey);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptJson(value, masterKey = process.env.SA_VAULT_MASTER_KEY) {
  return encryptSecret(JSON.stringify(value), masterKey);
}

export function decryptJson(ciphertext, masterKey = process.env.SA_VAULT_MASTER_KEY, opts = {}) {
  const raw = decryptSecret(ciphertext, masterKey, opts);
  return JSON.parse(raw);
}

/** Generate a cryptographically secure webhook signing secret (`whsec_<48 hex chars>`). */
export function generateWebhookSecret() {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}

/**
 * Sign a raw webhook payload using anti-replay HMAC-SHA256:
 *   v1 = HMAC-SHA256(secret, `${timestampSec}.${rawBody}`)
 *   headerValue = `t=${timestampSec},v1=${v1}`
 */
export function signWebhookPayload(
  rawBody,
  secret,
  timestampSec = Math.floor(Date.now() / 1000),
) {
  if (!secret || typeof secret !== 'string') {
    throw new Error('signWebhookPayload requires a non-empty signing secret.');
  }
  const ts = Number.isFinite(Number(timestampSec))
    ? Math.floor(Number(timestampSec))
    : Math.floor(Date.now() / 1000);
  const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
  const signature = crypto.createHmac('sha256', secret).update(`${ts}.${bodyStr}`, 'utf8').digest('hex');
  return {
    timestamp: ts,
    signature,
    headerValue: `t=${ts},v1=${signature}`,
  };
}

/** Constant-time verification helper for `t=<ts>,v1=<hex>` webhook signatures. */
export function verifyWebhookSignature(rawBody, secret, headerValue, toleranceSec = 300) {
  if (!headerValue || typeof headerValue !== 'string' || !secret) return false;
  const parts = Object.fromEntries(
    headerValue
      .split(',')
      .map((kv) => kv.trim().split('='))
      .filter((pair) => pair.length === 2),
  );
  const ts = Number.parseInt(parts.t || '', 10);
  const sig = parts.v1 || '';
  if (!Number.isFinite(ts) || !/^[0-9a-f]{64}$/i.test(sig)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (toleranceSec > 0 && Math.abs(nowSec - ts) > toleranceSec) return false;

  const expected = signWebhookPayload(rawBody, secret, ts).signature;
  return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
}

function parseIpv4(ip) {
  const octets = ip.split('.');
  if (octets.length !== 4) return null;
  const nums = [];
  for (const part of octets) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function isBlockedIpv4(nums) {
  if (!nums || nums.length !== 4) return true;
  const [a, b, c] = nums;
  if (a === 0) return true; // 0.0.0.0/8 unspecified
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24 6to4 relay
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function expandIpv6Groups(rawIp) {
  const ip = rawIp.split('%')[0].toLowerCase();
  // Handle embedded IPv4 tail (e.g., ::ffff:127.0.0.1)
  let normalized = ip;
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
    const v4 = parseIpv4(ip.slice(lastColon + 1));
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    normalized = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];

  let groups;
  if (halves.length === 1) {
    if (left.length !== 8) return null;
    groups = left;
  } else {
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array(missing).fill('0'), ...right];
  }

  if (groups.length !== 8) return null;
  const nums = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    nums.push(Number.parseInt(g, 16));
  }
  return nums;
}

function isBlockedIpv6(ip) {
  const g = expandIpv6Groups(ip);
  if (!g) return true;

  // :: unspecified
  if (g.every((n) => n === 0)) return true;
  // ::1 loopback
  if (g.slice(0, 7).every((n) => n === 0) && g[7] === 1) return true;
  // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  // fc00::/7 ULA (includes fc00::/8 and fd00::/8)
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  // ff00::/8 multicast
  if ((g[0] & 0xff00) === 0xff00) return true;

  // ::ffff:0:0/96 IPv4-mapped IPv6
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    const v4 = [(g[6] >> 8) & 0xff, g[6] & 0xff, (g[7] >> 8) & 0xff, g[7] & 0xff];
    return isBlockedIpv4(v4);
  }

  // 64:ff9b::/96 NAT64 well-known prefix
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    const v4 = [(g[6] >> 8) & 0xff, g[6] & 0xff, (g[7] >> 8) & 0xff, g[7] & 0xff];
    return isBlockedIpv4(v4);
  }

  // Allow ONLY public global unicast IPv6 (2000::/3) minus Teredo/Benchmarking/Docs/6to4
  if ((g[0] & 0xe000) !== 0x2000) return true;
  if (g[0] === 0x2001 && g[1] === 0x0000) return true;
  if (g[0] === 0x2001 && g[1] === 0x0002 && g[2] === 0x0000) return true;
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;
  if (g[0] === 0x2002) return true;

  return false;
}

export function isPrivateOrBlockedIp(address) {
  const family = net.isIP(address);
  if (family === 4) return isBlockedIpv4(parseIpv4(address));
  if (family === 6) return isBlockedIpv6(address);
  return true;
}

/**
 * Enforce HTTPS and DNS-resolved SSRF protections on outbound webhook URLs.
 * Rejects loopback, RFC1918, link-local/metadata, and IPv6 ULA ranges.
 * Allows `http://localhost` ONLY when `process.env.SA_ALLOW_LOCAL_WEBHOOKS === 'true'`.
 */
export async function assertSafeWebhookUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Webhook URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Webhook URL is not a valid URL.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Webhook URL must not contain embedded credentials.');
  }

  const allowLocal = process.env.SA_ALLOW_LOCAL_WEBHOOKS === 'true';
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

  if (!host) {
    throw new Error('Webhook URL is missing a hostname.');
  }

  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  if (parsed.protocol === 'http:') {
    if (!(allowLocal && isLocalHost)) {
      throw new Error('Webhook URL must use https://.');
    }
    return { url: parsed.toString(), hostname: host, addresses: [host === 'localhost' ? '127.0.0.1' : host] };
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(`Unsupported webhook protocol "${parsed.protocol}". Use https://.`);
  }

  if (allowLocal && isLocalHost) {
    return { url: parsed.toString(), hostname: host, addresses: [host === 'localhost' ? '127.0.0.1' : host] };
  }

  if (parsed.port && parsed.port !== '443') {
    throw new Error('Webhook URL must use the standard HTTPS port (443).');
  }

  if (
    isLocalHost ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error(`Blocked internal webhook hostname "${host}".`);
  }

  const literalFamily = net.isIP(host);
  if (literalFamily !== 0) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error(`Blocked private or reserved webhook IP "${host}".`);
    }
    return { url: parsed.toString(), hostname: host, addresses: [host] };
  }

  let records;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch (err) {
    throw new Error(`Could not resolve webhook hostname "${host}": ${err.message}`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`Webhook hostname "${host}" resolved to no IP addresses.`);
  }

  for (const rec of records) {
    if (isPrivateOrBlockedIp(rec.address)) {
      throw new Error(`Blocked webhook URL "${host}": resolves to private or reserved IP ${rec.address}.`);
    }
  }

  return {
    url: parsed.toString(),
    hostname: host,
    addresses: records.map((r) => r.address),
  };
}

/**
 * Build outbound webhook HTTP headers with white-label prefix support.
 */
export function buildWebhookHeaders({
  eventType,
  eventId,
  idempotencyKey,
  signatureHeader,
  headerPrefix = 'X-SalesAutonomy',
  customHeaders = {},
} = {}) {
  const cleanPrefix =
    String(headerPrefix || 'X-SalesAutonomy')
      .trim()
      .replace(/[^a-zA-Z0-9-]/g, '')
      .replace(/-+$/, '') || 'X-SalesAutonomy';

  const isDefaultBrand = cleanPrefix.toLowerCase() === 'x-salesautonomy';
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': isDefaultBrand ? 'SalesAutonomy-Webhook/1.0' : 'AccountSync-Webhook/1.0',
  };

  if (customHeaders && typeof customHeaders === 'object') {
    for (const [rawKey, rawVal] of Object.entries(customHeaders)) {
      const k = String(rawKey || '').trim();
      const v = rawVal === null || rawVal === undefined ? '' : String(rawVal);
      if (!k || /[\r\n]/.test(k) || /[\r\n]/.test(v)) continue;
      if (k.toLowerCase() === 'content-type') continue;
      headers[k] = v;
    }
  }

  if (eventType) headers[`${cleanPrefix}-Event`] = String(eventType);
  if (eventId) headers[`${cleanPrefix}-Event-Id`] = String(eventId);
  if (idempotencyKey) {
    headers[`${cleanPrefix}-Idempotency-Key`] = String(idempotencyKey);
    headers['Idempotency-Key'] = String(idempotencyKey);
  }
  if (signatureHeader) {
    headers[`${cleanPrefix}-Signature`] = String(signatureHeader);
  }

  return headers;
}
