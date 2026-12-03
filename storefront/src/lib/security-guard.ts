import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

const MAX_RATE_BUCKETS = 4000;
const rateBuckets = new Map<string, number[]>();

const ALLOWED_PUBLIC_HOSTS = new Set([
  'www.salesautonomy.com',
  'salesautonomy.com',
]);

/**
 * Resolves the real client IP behind trusted reverse proxies (Railway / Cloudflare).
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

/**
 * Bounded LRU sliding-window rate limiter safe against map-exhaustion OOM DoS.
 */
export function checkBoundedRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
} {
  const nowMs = params.nowMs ?? Date.now();
  const windowStart = nowMs - params.windowMs;

  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    // First evict stale entries, then evict oldest insertion entries if still full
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
    };
  }

  active.push(nowMs);
  // Refresh LRU position on write
  rateBuckets.delete(params.key);
  rateBuckets.set(params.key, active);

  const oldest = active[0] ?? nowMs;
  return {
    allowed: true,
    limit: params.limit,
    remaining: Math.max(0, params.limit - active.length),
    resetAt: Math.ceil((oldest + params.windowMs) / 1000),
    retryAfterSeconds: 0,
  };
}

export function enforcePublicRateLimit(
  req: NextRequest,
  namespace: string,
  limit: number,
  windowMs = 15 * 60_000,
  extraKey?: string,
): { ok: true } | { ok: false; response: NextResponse } {
  const ip = getTrustedClientIp(req);
  const key = extraKey ? `${namespace}:${ip}:${extraKey}` : `${namespace}:${ip}`;
  const res = checkBoundedRateLimit({ key, limit, windowMs });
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
      'Content-Type, Authorization, X-API-Key, Mcp-Session-Id, If-None-Match',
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

  // Reject explicit non-http(s) schemes immediately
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
