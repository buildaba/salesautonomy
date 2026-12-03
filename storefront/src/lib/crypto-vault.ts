import crypto from 'crypto';
import dns from 'dns';
import net from 'net';

const VAULT_PREFIX = 'enc:v1:';

function deriveVaultKey(): Buffer {
  const raw = process.env.SA_VAULT_MASTER_KEY?.trim();
  if (!raw || raw.length < 16) {
    throw new Error(
      'SA_VAULT_MASTER_KEY is missing or shorter than 16 characters. Set a dedicated vault master key before encrypting or decrypting credentials.',
    );
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts a plaintext secret using AES-256-GCM.
 * Wire format matches pipelines/lib/crypto_vault.mjs 100%:
 *   enc:v1:<iv_b64url>:<tag_b64url>:<cipher_b64url>
 */
export function encryptSecret(plaintext: string): string {
  if (typeof plaintext !== 'string') {
    throw new Error('Secret plaintext must be a string.');
  }
  const key = deriveVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${VAULT_PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a secret produced by encryptSecret().
 */
export function decryptSecret(ciphertext: string): string {
  if (typeof ciphertext !== 'string' || !ciphertext.startsWith(VAULT_PREFIX)) {
    throw new Error('Invalid encrypted secret format.');
  }
  const parts = ciphertext.split(':');
  if (parts.length !== 5 || parts[0] !== 'enc' || parts[1] !== 'v1') {
    throw new Error('Malformed encrypted secret payload.');
  }
  const [, , ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(dataB64, 'base64url');

  if (iv.length !== 12 || authTag.length !== 16) {
    throw new Error('Invalid encrypted secret nonce or authentication tag.');
  }

  const key = deriveVaultKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Generates a high-entropy webhook signing secret prefixed with `whsec_`.
 */
export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}

export interface SignedWebhookResult {
  timestamp: number;
  signature: string;
  headerValue: string;
}

/**
 * Signs a raw webhook JSON body using HMAC-SHA256 over `${ts}.${rawBody}`.
 * Matches pipelines/lib/crypto_vault.mjs signature format: `t=<ts>,v1=<hex>`.
 */
export function signWebhookPayload(
  rawBody: string,
  secret: string,
  ts?: number,
): SignedWebhookResult {
  const timestamp =
    typeof ts === 'number' && Number.isFinite(ts)
      ? Math.floor(ts)
      : Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');

  return {
    timestamp,
    signature,
    headerValue: `t=${timestamp},v1=${signature}`,
  };
}

/**
 * Verifies a webhook `t=<ts>,v1=<hex>` signature header in constant time.
 */
export function verifyWebhookSignature(
  rawBody: string,
  headerValue: string,
  secret: string,
  toleranceSeconds = 300,
): boolean {
  const parts = Object.fromEntries(
    headerValue
      .split(',')
      .map((part) => part.trim().split('='))
      .filter((pair) => pair.length === 2),
  );

  const ts = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(ts) || !v1) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (toleranceSeconds > 0 && Math.abs(nowSec - ts) > toleranceSeconds) {
    return false;
  }

  const expected = signWebhookPayload(rawBody, secret, ts).signature;
  const a = Buffer.from(v1, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Normalizes a URL or domain string to a clean lowercase root hostname.
 * Strips scheme, `www.`, ports, paths, query strings, and hashes.
 */
export function normalizeRootDomain(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;
  let cleaned = input.trim().toLowerCase();
  if (!cleaned) return null;

  // Strip protocol or protocol-relative prefix
  cleaned = cleaned.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  cleaned = cleaned.replace(/^\/\//, '');

  // Strip path, query string, or fragment
  cleaned = cleaned.split(/[/?#]/)[0] || '';

  // Strip userinfo if accidentally included (e.g. user@example.com -> example.com)
  if (cleaned.includes('@')) {
    cleaned = cleaned.split('@').pop() || '';
  }

  // Strip port
  cleaned = cleaned.split(':')[0] || '';

  // Strip leading www. prefixes and trailing dot
  while (cleaned.startsWith('www.')) {
    cleaned = cleaned.slice(4);
  }
  cleaned = cleaned.replace(/\.+$/, '');

  if (!cleaned || cleaned.length > 253 || !cleaned.includes('.')) {
    return null;
  }

  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
    return null;
  }

  return cleaned;
}

function ipv4ToUint32(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

function isBlockedIpv4(ip: string): boolean {
  const num = ipv4ToUint32(ip);
  if (num === null) return true;

  const first = (num >>> 24) & 0xff;
  const second = (num >>> 16) & 0xff;
  const third = (num >>> 8) & 0xff;

  if (first === 0) return true; // 0.0.0.0/8
  if (first === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (first === 100 && second >= 64 && second <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (first === 127) return true; // 127.0.0.0/8 (loopback)
  if (first === 169 && second === 254) return true; // 169.254.0.0/16 (link-local / metadata)
  if (first === 172 && second >= 16 && second <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (first === 192 && second === 0 && third === 0) return true; // 192.0.0.0/24 (IETF protocol assignments)
  if (first === 192 && second === 0 && third === 2) return true; // 192.0.2.0/24 (RFC 5737 TEST-NET-1)
  if (first === 192 && second === 88 && third === 99) return true; // 192.88.99.0/24 (6to4 relay)
  if (first === 192 && second === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (first === 198 && (second === 18 || second === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (first === 198 && second === 51 && third === 100) return true; // 198.51.100.0/24 (RFC 5737 TEST-NET-2)
  if (first === 203 && second === 0 && third === 113) return true; // 203.0.113.0/24 (RFC 5737 TEST-NET-3)
  if (first >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved

  return false;
}

function expandIpv6ToGroups(rawIp: string): number[] | null {
  // Strip IPv6 zone ID if present (e.g., fe80::1%en0)
  const ip = rawIp.split('%')[0].toLowerCase();

  // Convert trailing embedded IPv4 if present (e.g., ::ffff:127.0.0.1)
  let working = ip;
  const lastColon = working.lastIndexOf(':');
  if (lastColon !== -1 && working.slice(lastColon + 1).includes('.')) {
    const ipv4Num = ipv4ToUint32(working.slice(lastColon + 1));
    if (ipv4Num === null) return null;
    const high = ((ipv4Num >>> 16) & 0xffff).toString(16);
    const low = (ipv4Num & 0xffff).toString(16);
    working = `${working.slice(0, lastColon)}:${high}:${low}`;
  }

  const doubleColonParts = working.split('::');
  if (doubleColonParts.length > 2) return null;

  const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
  const right =
    doubleColonParts.length === 2 && doubleColonParts[1]
      ? doubleColonParts[1].split(':')
      : [];

  if (doubleColonParts.length === 1 && left.length !== 8) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;

  const full =
    doubleColonParts.length === 2
      ? [...left, ...Array<string>(missing).fill('0'), ...right]
      : left;

  if (full.length !== 8) return null;

  const groups: number[] = [];
  for (const hex of full) {
    if (!/^[0-9a-f]{1,4}$/.test(hex)) return null;
    groups.push(parseInt(hex, 16));
  }
  return groups;
}

function isBlockedIpv6(ip: string): boolean {
  const groups = expandIpv6ToGroups(ip);
  if (!groups) return true;

  // Unspecified ::
  if (groups.every((g) => g === 0)) return true;

  // Loopback ::1
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true;

  // IPv4-mapped IPv6 (::ffff:0:0/96)
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    const embedded = [
      (groups[6] >>> 8) & 0xff,
      groups[6] & 0xff,
      (groups[7] >>> 8) & 0xff,
      groups[7] & 0xff,
    ].join('.');
    return isBlockedIpv4(embedded);
  }

  // NAT64 well-known prefix (64:ff9b::/96)
  if (
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0
  ) {
    const embedded = [
      (groups[6] >>> 8) & 0xff,
      groups[6] & 0xff,
      (groups[7] >>> 8) & 0xff,
      groups[7] & 0xff,
    ].join('.');
    return isBlockedIpv4(embedded);
  }

  // Unique local addresses (fc00::/7 — includes fc00::/8 and fd00::/8)
  if ((groups[0] & 0xfe00) === 0xfc00) return true;

  // Link-local addresses (fe80::/10)
  if ((groups[0] & 0xffc0) === 0xfe80) return true;

  // Site-local deprecated (fec0::/10)
  if ((groups[0] & 0xffc0) === 0xfec0) return true;

  // Multicast (ff00::/8)
  if ((groups[0] & 0xff00) === 0xff00) return true;

  // Allow ONLY public global unicast IPv6 (2000::/3), rejecting all unassigned/reserved ranges
  if ((groups[0] & 0xe000) !== 0x2000) return true;

  // Reject special-purpose subnets inside 2000::/3:
  // Teredo (2001:0000::/32), Benchmarking (2001:0002::/48), Documentation (2001:0db8::/32), 6to4 (2002::/16)
  if (groups[0] === 0x2001 && groups[1] === 0x0000) return true;
  if (groups[0] === 0x2001 && groups[1] === 0x0002 && groups[2] === 0x0000) return true;
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;
  if (groups[0] === 0x2002) return true;

  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) return isBlockedIpv4(ip);
  if (ipVersion === 6) return isBlockedIpv6(ip);
  return true;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
]);

/**
 * Validates that a webhook destination URL is HTTPS and resolves exclusively
 * to public, non-loopback, non-RFC1918, non-link-local, non-ULA IP addresses.
 */
export async function assertSafeWebhookUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Webhook URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Webhook URL is not valid. Use a full https:// URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Webhook URL must use https://.');
  }

  if (parsed.port && parsed.port !== '443') {
    throw new Error('Webhook URL must use the standard HTTPS port (443).');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Webhook URL cannot include embedded username or password credentials.');
  }

  const bareHost = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!bareHost) {
    throw new Error('Webhook URL must include a hostname.');
  }

  if (
    BLOCKED_HOSTNAMES.has(bareHost) ||
    bareHost.endsWith('.localhost') ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal')
  ) {
    throw new Error('Webhook URL points to a blocked local or internal hostname.');
  }

  const literalIpVersion = net.isIP(bareHost);
  if (literalIpVersion !== 0) {
    if (isBlockedIpAddress(bareHost)) {
      throw new Error('Webhook URL points to a private, loopback, or metadata IP address.');
    }
    return parsed;
  }

  let records: dns.LookupAddress[];
  try {
    records = await dns.promises.lookup(bareHost, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve DNS for webhook host "${bareHost}".`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`No DNS records found for webhook host "${bareHost}".`);
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error(
        `Webhook host "${bareHost}" resolves to a private or reserved network address.`,
      );
    }
  }

  return parsed;
}

export type WebhookPayloadMode = 'flat_record' | 'envelope_single' | 'envelope_batch';

export interface WebhookEventEnvelopeInput {
  event_id: string;
  event_type: string;
  created_at: string;
  tenant_id: string;
  cursor_id?: number | null;
  run_id?: string | null;
  idempotency_key: string;
  payload: Record<string, unknown>;
  changed_fields?: Record<string, unknown>;
  test?: boolean;
}

/**
 * Formats one or more canonical events into the destination's requested payload mode.
 * Zero personal PII is added or inferred.
 */
export function formatWebhookBody(
  mode: WebhookPayloadMode,
  events: WebhookEventEnvelopeInput[],
  meta: { tenantId: string; sourceTag?: string | null },
): Record<string, unknown> {
  if (mode === 'envelope_batch') {
    return {
      batch_id: crypto.randomUUID(),
      source: meta.sourceTag || 'salesautonomy',
      tenant_id: meta.tenantId,
      sent_at: new Date().toISOString(),
      count: events.length,
      events: events.map((ev) => ({
        event_id: ev.event_id,
        event_type: ev.event_type,
        cursor_id: ev.cursor_id ?? null,
        run_id: ev.run_id ?? null,
        idempotency_key: ev.idempotency_key,
        created_at: ev.created_at,
        test: Boolean(ev.test),
        changed_fields: ev.changed_fields ?? {},
        data: ev.payload,
      })),
    };
  }

  const single = events[0];
  if (!single) {
    return {
      source: meta.sourceTag || 'salesautonomy',
      tenant_id: meta.tenantId,
      sent_at: new Date().toISOString(),
    };
  }

  if (mode === 'envelope_single') {
    return {
      event_id: single.event_id,
      event_type: single.event_type,
      cursor_id: single.cursor_id ?? null,
      run_id: single.run_id ?? null,
      idempotency_key: single.idempotency_key,
      source: meta.sourceTag || 'salesautonomy',
      tenant_id: meta.tenantId,
      created_at: single.created_at,
      test: Boolean(single.test),
      changed_fields: single.changed_fields ?? {},
      data: single.payload,
    };
  }

  // flat_record (optimized for Clay HTTP webhooks, Zapier, Make, n8n)
  const payload = single.payload || {};
  const customFit =
    payload.custom_fit_fields && typeof payload.custom_fit_fields === 'object'
      ? (payload.custom_fit_fields as Record<string, unknown>)
      : {};
  const enrichmentReady =
    payload.enrichment_ready && typeof payload.enrichment_ready === 'object'
      ? (payload.enrichment_ready as Record<string, unknown>)
      : {};

  return {
    event_id: single.event_id,
    event_type: single.event_type,
    cursor_id: single.cursor_id ?? null,
    idempotency_key: single.idempotency_key,
    source: meta.sourceTag || 'salesautonomy',
    tenant_id: meta.tenantId,
    created_at: single.created_at,
    test: Boolean(single.test),
    account_id: payload.account_id ?? payload.external_account_id ?? null,
    vertical: payload.vertical ?? null,
    parent_company: payload.parent_company ?? null,
    domain: payload.domain ?? null,
    hq_city: payload.hq_city ?? null,
    hq_state: payload.hq_state ?? null,
    operating_states: Array.isArray(payload.operating_states)
      ? payload.operating_states.join(', ')
      : null,
    location_count: payload.location_count ?? null,
    team_page_url: enrichmentReady.team_page_url ?? payload.team_page_url ?? null,
    target_buyer_titles: Array.isArray(enrichmentReady.target_buyer_titles)
      ? enrichmentReady.target_buyer_titles.join(' | ')
      : Array.isArray(payload.target_buyer_titles)
        ? payload.target_buyer_titles.join(' | ')
        : null,
    raw_fact: payload.raw_fact ?? null,
    fit_rule_passed: payload.fit_rule_passed ?? payload.why_it_matters ?? null,
    source_url: payload.source_url ?? null,
    confidence_status: payload.confidence_status ?? null,
    record_status: payload.record_status ?? null,
    priority_score: payload.priority_score ?? null,
    last_checked_at: payload.last_checked_at ?? null,
    changed_fields_json: JSON.stringify(single.changed_fields ?? {}),
    ...customFit,
  };
}

const FORBIDDEN_CUSTOM_HEADERS = new Set([
  'host',
  'content-length',
  'content-type',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'upgrade',
  'proxy-authorization',
  'user-agent',
  'cookie',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-real-ip',
]);

export function sanitizeCustomHeaders(
  input: unknown,
): { ok: true; headers: Record<string, string> } | { ok: false; error: string } {
  if (input === undefined || input === null) {
    return { ok: true, headers: {} };
  }
  if (typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'custom_headers must be a key-value JSON object.' };
  }

  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > 20) {
    return { ok: false, error: 'custom_headers cannot exceed 20 headers.' };
  }

  const headers: Record<string, string> = {};
  const seenLower = new Set<string>();
  for (const [rawKey, rawVal] of entries) {
    const key = rawKey.trim();
    const lowerKey = key.toLowerCase();
    if (!/^[A-Za-z0-9-]+$/.test(key) || key.length > 64) {
      return { ok: false, error: `Invalid custom header name "${rawKey}".` };
    }
    if (
      FORBIDDEN_CUSTOM_HEADERS.has(lowerKey) ||
      lowerKey.startsWith('x-salesautonomy-')
    ) {
      return { ok: false, error: `Header "${key}" cannot be overridden.` };
    }
    if (seenLower.has(lowerKey)) {
      return { ok: false, error: `Duplicate custom header "${key}".` };
    }
    if (typeof rawVal !== 'string' || rawVal.length > 1024 || /[\r\n\x00]/.test(rawVal)) {
      return { ok: false, error: `Invalid value for custom header "${key}".` };
    }
    seenLower.add(lowerKey);
    headers[key] = rawVal;
  }

  return { ok: true, headers };
}

export function sanitizeHeaderPrefix(prefix: string | null | undefined): string {
  if (!prefix || typeof prefix !== 'string') return 'X-SalesAutonomy';
  const cleaned = prefix.trim().replace(/[^A-Za-z0-9-]/g, '').replace(/-+$/g, '');
  if (!cleaned || cleaned.length > 48) return 'X-SalesAutonomy';
  if (!/^X-[A-Za-z0-9][A-Za-z0-9-]*$/i.test(cleaned)) {
    const normalized = `X-${cleaned.replace(/^[^A-Za-z0-9]+/, '')}`.slice(0, 48);
    return normalized.length >= 3 ? normalized : 'X-SalesAutonomy';
  }
  return cleaned;
}

export interface DispatchSignedWebhookResult {
  delivered: boolean;
  httpStatus: number | null;
  responseExcerpt: string | null;
  errorMessage: string | null;
}

/**
 * Performs an SSRF-checked, HMAC-SHA256-signed HTTP POST to a destination URL.
 * Disables automatic redirects (`redirect: 'manual'`) so targets cannot bounce into internal IPs.
 */
export async function dispatchSignedWebhook(params: {
  targetUrl: string;
  body: Record<string, unknown>;
  signingSecret: string;
  eventType: string;
  eventId: string;
  idempotencyKey: string;
  headerPrefix?: string | null;
  customHeaders?: Record<string, string>;
  timeoutMs?: number;
}): Promise<DispatchSignedWebhookResult> {
  const safeUrl = await assertSafeWebhookUrl(params.targetUrl);
  const rawBody = JSON.stringify(params.body);
  const signed = signWebhookPayload(rawBody, params.signingSecret);
  const prefix = sanitizeHeaderPrefix(params.headerPrefix);
  const prefixLower = `${prefix.toLowerCase()}-`;

  const filteredCustom: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.customHeaders || {})) {
    const lower = k.trim().toLowerCase();
    if (
      !lower ||
      FORBIDDEN_CUSTOM_HEADERS.has(lower) ||
      lower.startsWith(prefixLower) ||
      lower.startsWith('x-salesautonomy-')
    ) {
      continue;
    }
    filteredCustom[k.trim()] = v;
  }

  const headers: Record<string, string> = {
    ...filteredCustom,
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'SalesAutonomy-Webhook/2026.12',
    [`${prefix}-Signature`]: signed.headerValue,
    [`${prefix}-Timestamp`]: String(signed.timestamp),
    [`${prefix}-Event`]: params.eventType,
    [`${prefix}-Event-Id`]: params.eventId,
    [`${prefix}-Idempotency-Key`]: params.idempotencyKey,
  };

  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers,
      body: rawBody,
      redirect: 'manual',
      signal: AbortSignal.timeout(params.timeoutMs ?? 10000),
    });

    const text = await res.text().catch(() => '');
    const delivered = res.status >= 200 && res.status < 300;
    const excerpt = delivered && text ? text.slice(0, 300) : null;

    return {
      delivered,
      httpStatus: res.status,
      responseExcerpt: excerpt,
      errorMessage: delivered
        ? null
        : res.status >= 300 && res.status < 400
          ? `Destination returned redirect HTTP ${res.status}. Point directly to the final HTTPS endpoint.`
          : `Destination responded with HTTP ${res.status}.`,
    };
  } catch (err: unknown) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return {
      delivered: false,
      httpStatus: null,
      responseExcerpt: null,
      errorMessage: isTimeout
        ? 'Destination timed out before responding.'
        : 'Webhook network delivery failed.',
    };
  }
}
