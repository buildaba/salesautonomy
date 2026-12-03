import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

const MAX_RATE_BUCKETS = 4000;
const rateBuckets = new Map<string, number[]>();
const localDenyUntil = new Map<string, number>();

const ALLOWED_PUBLIC_HOSTS = new Set([
  'www.salesautonomy.com',
  'salesautonomy.com',
]);

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminKeySig = '';

function getSharedSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceKey || url.includes('localhost:54321')) {
    return null;
  }
  const sig = `${url}|${serviceKey.slice(0, 12)}`;
  if (cachedAdminClient && cachedAdminKeySig === sig) {
    return cachedAdminClient;
  }
  cachedAdminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedAdminKeySig = sig;
  return cachedAdminClient;
}

/**
 * Resolves the real client IP behind trusted reverse proxies (Cloudflare / Railway).
 * Never trusts the attacker-controlled leftmost entry of `X-Forwarded-For`!
 * Uses `cf-connecting-ip`, then `x-real-ip`, then the RIGHTMOST entry of `x-forwarded-for`.
 */
export function getTrustedClientIp(req: NextRequest): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp && cfIp.length <= 64) return cfIp;

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp && realIp.length <= 64) return realIp;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost && rightmost.length <= 64) {
      return rightmost;
    }
  }

  return 'local';
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  backend?: 'supabase_shared' | 'local_deny_cache' | 'memory_fallback';
}

/**
 * Bounded LRU sliding-window in-memory rate limiter safe against map-exhaustion OOM DoS.
 * Used as a resilient fallback when Supabase shared storage is unavailable locally.
 */
export function checkBoundedRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const nowMs = params.nowMs ?? Date.now();
  const windowStart = nowMs - params.windowMs;

  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.length === 0 || list[list.length - 1] <= windowStart) {
        rateBuckets.delete(k);
      }
    }
    while (rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey === undefined) break;
      rateBuckets.delete(oldestKey);
    }
  }

  const existing = rateBuckets.get(params.key) || [];
  const active = existing.filter((ts) => ts > windowStart);

  if (active.length >= params.limit) {
    rateBuckets.set(params.key, active);
    const oldest = active[0] ?? nowMs;
    const resetMs = oldest + params.windowMs;
    return {
      allowed: false,
      limit: params.limit,
      remaining: 0,
      resetAt: Math.ceil(resetMs / 1000),
      retryAfterSeconds: Math.max(1, Math.ceil((resetMs - nowMs) / 1000)),
      backend: 'memory_fallback',
    };
  }

  active.push(nowMs);
  rateBuckets.delete(params.key);
  rateBuckets.set(params.key, active);

  const oldest = active[0] ?? nowMs;
  return {
    allowed: true,
    limit: params.limit,
    remaining: Math.max(0, params.limit - active.length),
    resetAt: Math.ceil((oldest + params.windowMs) / 1000),
    retryAfterSeconds: 0,
    backend: 'memory_fallback',
  };
}

function recordLocalDeny(key: string, resetAtMs: number): void {
  if (localDenyUntil.size >= MAX_RATE_BUCKETS) {
    const now = Date.now();
    for (const [k, exp] of localDenyUntil.entries()) {
      if (exp <= now) localDenyUntil.delete(k);
    }
    while (localDenyUntil.size >= MAX_RATE_BUCKETS) {
      const oldest = localDenyUntil.keys().next().value;
      if (oldest === undefined) break;
      localDenyUntil.delete(oldest);
    }
  }
  localDenyUntil.delete(key);
  localDenyUntil.set(key, resetAtMs);
}

/**
 * Shared atomic distributed rate limiter backed by Supabase Postgres (`public.consume_rate_limit`).
 * Survives container restarts and synchronizes counters across all Railway replicas.
 * Includes a local deny-cache fast-path so repeat floods are blocked in <0.1ms without hammering Postgres,
 * plus automatic fallback to `checkBoundedRateLimit` if Supabase is unreachable.
 */
export async function checkDistributedRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): Promise<RateLimitResult> {
  const nowMs = params.nowMs ?? Date.now();
  const safeKey = params.key.slice(0, 200);

  // Fast-path deny cache: already rate-limited keys are blocked locally without hitting Postgres
  const deniedUntil = localDenyUntil.get(safeKey);
  if (deniedUntil && deniedUntil > nowMs) {
    return {
      allowed: false,
      limit: params.limit,
      remaining: 0,
      resetAt: Math.ceil(deniedUntil / 1000),
      retryAfterSeconds: Math.max(1, Math.ceil((deniedUntil - nowMs) / 1000)),
      backend: 'local_deny_cache',
    };
  }
  if (deniedUntil) {
    localDenyUntil.delete(safeKey);
  }

  const admin = getSharedSupabaseAdmin();
  if (!admin) {
    return checkBoundedRateLimit({ ...params, key: safeKey, nowMs });
  }

  const windowSeconds = Math.max(1, Math.min(86400, Math.ceil(params.windowMs / 1000)));

  try {
    const rpcPromise = admin.rpc('consume_rate_limit', {
      p_bucket_key: safeKey,
      p_limit: params.limit,
      p_window_seconds: windowSeconds,
    });

    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), 1500),
    );

    const outcome = await Promise.race([rpcPromise, timeoutPromise]);
    if (!outcome || outcome.error) {
      return checkBoundedRateLimit({ ...params, key: safeKey, nowMs });
    }

    const row = Array.isArray(outcome.data) ? outcome.data[0] : outcome.data;
    if (!row || typeof row.allowed !== 'boolean') {
      return checkBoundedRateLimit({ ...params, key: safeKey, nowMs });
    }

    const resetAt = Number(row.reset_at) || Math.ceil((nowMs + params.windowMs) / 1000);
    const retryAfterSeconds = row.allowed
      ? 0
      : Math.max(1, Number(row.retry_after_seconds) || 1);

    if (!row.allowed) {
      recordLocalDeny(safeKey, resetAt * 1000);
    }

    return {
      allowed: row.allowed,
      limit: params.limit,
      remaining: Math.max(0, Number(row.remaining) || 0),
      resetAt,
      retryAfterSeconds,
      backend: 'supabase_shared',
    };
  } catch {
    return checkBoundedRateLimit({ ...params, key: safeKey, nowMs });
  }
}

export async function enforcePublicRateLimit(
  req: NextRequest,
  namespace: string,
  limit: number,
  windowMs = 15 * 60_000,
  extraKey?: string,
  extraHeaders: Record<string, string> = {},
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const ip = getTrustedClientIp(req);
  const key = extraKey ? `${namespace}:${ip}:${extraKey}` : `${namespace}:${ip}`;
  const res = await checkDistributedRateLimit({ key, limit, windowMs });
  if (res.allowed) return { ok: true };

  return {
    ok: false,
    response: NextResponse.json(
      {
        ok: false,
        status: 'error',
        error: 'Too many requests from this network. Wait a few minutes and try again.',
        retry_after_seconds: res.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          ...extraHeaders,
          'Retry-After': String(res.retryAfterSeconds),
          'X-RateLimit-Limit': String(res.limit),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(res.resetAt),
        },
      },
    ),
  };
}

/**
 * Canonical server-side Cloudflare Turnstile Siteverify check.
 * Fails closed (`403`) whenever Turnstile is configured (`TURNSTILE_SECRET` or
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` present), validating:
 *  1. `success === true`
 *  2. `result.action === expectedAction`
 *  3. `expectedHostnames.has(result.hostname)` (strictly production hostnames in prod)
 */
export async function verifyTurnstileRequest(params: {
  req: NextRequest;
  body: Record<string, unknown> | null | undefined;
  expectedAction: string;
  headers?: Record<string, string>;
}): Promise<{ ok: true; skipped?: boolean } | { ok: false; response: NextResponse }> {
  const secret = process.env.TURNSTILE_SECRET?.trim() || '';
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || '';

  // Allow local offline dev/test runs when Turnstile is intentionally unconfigured
  if (!secret && !siteKey) {
    return { ok: true, skipped: true };
  }

  const fail = (message = 'Security verification failed. Refresh the check and try again.') => ({
    ok: false as const,
    response: NextResponse.json(
      {
        ok: false,
        status: 'error',
        error: message,
      },
      {
        status: 403,
        headers: params.headers,
      },
    ),
  });

  const expectedHostnames = new Set(
    (process.env.TURNSTILE_HOSTNAMES ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );

  // Fail closed if Turnstile is enabled on the frontend or backend without complete server config
  if (!secret || expectedHostnames.size === 0) {
    return fail('Security verification is temporarily unavailable. Try again shortly.');
  }

  const rawBody = params.body && typeof params.body === 'object' ? params.body : {};
  const tokenCandidate =
    rawBody['cf-turnstile-response'] ??
    rawBody.turnstileToken ??
    params.req.headers.get('x-turnstile-token');

  if (
    typeof tokenCandidate !== 'string' ||
    tokenCandidate.trim().length === 0 ||
    tokenCandidate.trim().length > 2048
  ) {
    return fail('Complete the security check before submitting.');
  }

  const clientIp = getTrustedClientIp(params.req);
  const form = new URLSearchParams({
    secret,
    response: tokenCandidate.trim(),
    ...(clientIp && clientIp !== 'local' ? { remoteip: clientIp } : {}),
  });

  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!r.ok) {
      return fail();
    }

    const result = (await r.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };

    const verifiedHost =
      typeof result.hostname === 'string' ? result.hostname.trim().toLowerCase() : '';

    if (
      result.success !== true ||
      result.action !== params.expectedAction ||
      !expectedHostnames.has(verifiedHost)
    ) {
      return fail();
    }

    return { ok: true };
  } catch {
    // Network error, timeout, or non-JSON response from siteverify: fail closed.
    return fail();
  }
}

/**
 * Returns strict origin-scoped CORS headers for sensitive/mutating routes.
 * Only echoes back verified first-party origins (never wildcard `*`).
 */
export function getRestrictedCorsHeaders(
  req?: NextRequest,
  extra: Record<string, string> = {},
): Record<string, string> {
  const canonicalOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL || 'https://www.salesautonomy.com'
  ).replace(/\/+$/, '');

  const reqOrigin = req?.headers.get('origin')?.trim() || '';
  let allowedOrigin = canonicalOrigin;
  if (reqOrigin) {
    try {
      const parsed = new URL(reqOrigin);
      const host = parsed.hostname.toLowerCase();
      const isAllowedProd =
        parsed.protocol === 'https:' && ALLOWED_PUBLIC_HOSTS.has(host);
      const isAllowedDev =
        process.env.NODE_ENV !== 'production' &&
        (host === 'localhost' || host === '127.0.0.1');
      if (isAllowedProd || isAllowedDev) {
        allowedOrigin = parsed.origin;
      }
    } catch {
      // Keep canonical origin
    }
  }

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, X-API-Key, Mcp-Session-Id, If-None-Match, X-Turnstile-Token',
    'Access-Control-Max-Age': '86400',
    ...extra,
  };
}

/**
 * Validates and normalizes an external HTTP/HTTPS URL, strictly rejecting
 * `javascript:`, `data:`, `vbscript:`, `file:`, and malformed schemes.
 */
export function sanitizeSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Prevents Slack / Discord webhook mass-mention abuse (`@everyone`, `<!channel>`, etc.).
 */
export function sanitizeAlertText(raw: string, maxLen = 1200): string {
  return String(raw || '')
    .replace(/<!(?:channel|here|everyone)>/gi, '[mention]')
    .replace(/@(?:everyone|here|channel)\b/gi, '[mention]')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Hashes sensitive strings (e.g., emails) for safe non-PII operational logs.
 */
export function shortSha256(val: string): string {
  return crypto.createHash('sha256').update(val.trim().toLowerCase(), 'utf8').digest('hex').slice(0, 12);
}
