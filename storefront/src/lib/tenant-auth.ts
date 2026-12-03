import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeHeaderPrefix } from '@/lib/crypto-vault';

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: number;
}

export interface WhiteLabelConfig {
  header_prefix: string | null;
  brand_name: string | null;
  source_tag: string | null;
}

export interface TenantContext {
  authenticated: boolean;
  isSandbox: boolean;
  tenantId: string;
  customerId: string | null;
  apiKeyId: string | null;
  organizationName: string;
  planTier: 'sandbox' | 'custom_build' | 'weekly_sync' | 'agency_partner';
  allowedVerticals: string[];
  allowedStates: string[];
  canUnmaskContacts: boolean;
  monthlyLimit: number;
  customFitFields: string[];
  rateLimit: RateLimitInfo;
  whiteLabelConfig: WhiteLabelConfig | null;
}

export type TenantAuthError = {
  ok: false;
  status: number;
  error: string;
  retryAfterSeconds?: number;
  rateLimit?: RateLimitInfo;
};

export type TenantAuthResult =
  | { ok: true; tenant: TenantContext }
  | TenantAuthError;

export interface TenantUsageSummary {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
  source: 'supabase_live' | 'fail_open_local';
}

export interface QuotaCheckResult extends TenantUsageSummary {
  allowed: boolean;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-API-Key, Mcp-Session-Id, If-None-Match',
  'Access-Control-Expose-Headers':
    'ETag, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, Deprecation, Link',
  'Access-Control-Max-Age': '86400',
};

export function getCorsHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    ...CORS_HEADERS,
    ...extra,
  };
}

export function getCreditHeaders(params: {
  limit: number;
  remaining: number;
  charged: number;
}): Record<string, string> {
  return {
    'X-Credits-Limit': String(Math.max(0, Math.floor(params.limit))),
    'X-Credits-Remaining': String(Math.max(0, Math.floor(params.remaining))),
    'X-Credits-Charged': String(Math.max(0, Math.floor(params.charged))),
  };
}

export function createCorsPreflightResponse(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(),
  });
}

/**
 * Builds standard tenant, white-label, rate-limit, and CORS headers.
 */
export function buildTenantHeaders(
  tenant: TenantContext,
  dataSource: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  const prefix = tenant.whiteLabelConfig?.header_prefix
    ? sanitizeHeaderPrefix(tenant.whiteLabelConfig.header_prefix)
    : 'X-SalesAutonomy';

  return {
    ...CORS_HEADERS,
    [`${prefix}-Tenant`]: tenant.tenantId,
    [`${prefix}-Data-Source`]: dataSource,
    'X-RateLimit-Limit': String(tenant.rateLimit.limit),
    'X-RateLimit-Remaining': String(tenant.rateLimit.remaining),
    'X-RateLimit-Reset': String(tenant.rateLimit.resetAt),
    ...extra,
  };
}

/**
 * Formats an auth/rate-limit failure into a NextResponse with proper HTTP status,
 * Retry-After, X-RateLimit-*, and CORS headers.
 */
export function createAuthErrorResponse(
  auth: TenantAuthError,
  extraHeaders: Record<string, string> = {},
): NextResponse {
  const headers: Record<string, string> = {
    ...CORS_HEADERS,
    ...extraHeaders,
  };

  if (typeof auth.retryAfterSeconds === 'number' && auth.retryAfterSeconds > 0) {
    headers['Retry-After'] = String(Math.ceil(auth.retryAfterSeconds));
  }
  if (auth.rateLimit) {
    headers['X-RateLimit-Limit'] = String(auth.rateLimit.limit);
    headers['X-RateLimit-Remaining'] = String(auth.rateLimit.remaining);
    headers['X-RateLimit-Reset'] = String(auth.rateLimit.resetAt);
  }

  return NextResponse.json(
    {
      status: 'error',
      error: auth.error,
      ...(auth.retryAfterSeconds ? { retry_after_seconds: auth.retryAfterSeconds } : {}),
    },
    {
      status: auth.status,
      headers,
    },
  );
}

const SANDBOX_KEYS = new Set([
  'sa_demo_preview',
  'sa_pilot_2026_demo',
  'sa_sandbox_preview_local',
]);

// Sliding-window in-memory rate limit state (60s window)
const RATE_LIMIT_WINDOW_MS = 60_000;
const SANDBOX_RPM_LIMIT = 60;
const LIVE_RPM_LIMIT = 300;
const rateLimitBuckets = new Map<string, number[]>();

// 60-second in-memory monthly usage cache to avoid hitting Postgres on every request
const MONTHLY_USAGE_CACHE_TTL_MS = 60_000;
interface MonthlyUsageCacheEntry {
  used: number;
  monthKey: string;
  fetchedAt: number;
  source: 'supabase_live' | 'fail_open_local';
}
const monthlyUsageCache = new Map<string, MonthlyUsageCacheEntry>();

// 30-second in-memory workspace white-label cache
const WORKSPACE_CACHE_TTL_MS = 30_000;
interface WorkspaceCacheEntry {
  whiteLabelConfig: WhiteLabelConfig | null;
  fetchedAt: number;
}
const workspaceConfigCache = new Map<string, WorkspaceCacheEntry>();

function getClientBucketSuffix(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local';
}

function checkSlidingWindowRateLimit(
  bucketKey: string,
  limit: number,
  nowMs = Date.now(),
): { allowed: boolean; rateLimit: RateLimitInfo; retryAfterSeconds: number } {
  // Periodic eviction to keep memory bounded
  if (rateLimitBuckets.size > 5000) {
    const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
    for (const [k, list] of rateLimitBuckets.entries()) {
      if (list.length === 0 || list[list.length - 1] < cutoff) {
        rateLimitBuckets.delete(k);
      }
    }
  }

  const windowStart = nowMs - RATE_LIMIT_WINDOW_MS;
  const existing = rateLimitBuckets.get(bucketKey) || [];
  const active = existing.filter((ts) => ts > windowStart);

  if (active.length >= limit) {
    rateLimitBuckets.set(bucketKey, active);
    const oldest = active[0] ?? nowMs;
    const resetMs = oldest + RATE_LIMIT_WINDOW_MS;
    const resetAt = Math.ceil(resetMs / 1000);
    const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
    return {
      allowed: false,
      rateLimit: { limit, remaining: 0, resetAt },
      retryAfterSeconds,
    };
  }

  active.push(nowMs);
  rateLimitBuckets.set(bucketKey, active);
  const oldest = active[0] ?? nowMs;
  const resetAt = Math.ceil((oldest + RATE_LIMIT_WINDOW_MS) / 1000);

  return {
    allowed: true,
    rateLimit: {
      limit,
      remaining: Math.max(0, limit - active.length),
      resetAt,
    },
    retryAfterSeconds: 0,
  };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || url.includes('localhost:54321')) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Reads API keys strictly from HTTP headers (`x-api-key` or `Authorization: Bearer`).
 * Query-string `?api_key=` is intentionally never accepted.
 */
export function extractRawApiKey(req: NextRequest): string | null {
  const headerKey = req.headers.get('x-api-key');
  if (headerKey && headerKey.trim()) return headerKey.trim();

  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  return null;
}

const DEFAULT_CUSTOM_FIT_FIELDS = [
  'parent_company_rollup',
  'location_count',
  'ownership_type',
  'why_they_qualify',
  'source_url',
];

function createSandboxTenant(rateLimit: RateLimitInfo): TenantContext {
  return {
    authenticated: false,
    isSandbox: true,
    tenantId: 'sandbox_preview',
    customerId: null,
    apiKeyId: null,
    organizationName: 'Sales Autonomy Sandbox Preview',
    planTier: 'sandbox',
    allowedVerticals: ['ALL'],
    allowedStates: ['ALL'],
    canUnmaskContacts: false,
    monthlyLimit: 50,
    customFitFields: DEFAULT_CUSTOM_FIT_FIELDS,
    rateLimit,
    whiteLabelConfig: null,
  };
}

function parseStringArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val) || val.length === 0) return fallback;
  return val.map((item) => String(item).trim().toUpperCase()).filter(Boolean);
}

function parseWhiteLabelConfig(raw: unknown): WhiteLabelConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const headerPrefix =
    typeof obj.header_prefix === 'string' && obj.header_prefix.trim()
      ? sanitizeHeaderPrefix(obj.header_prefix)
      : null;
  const brandName =
    typeof obj.brand_name === 'string' && obj.brand_name.trim()
      ? obj.brand_name.trim().slice(0, 120)
      : null;
  const sourceTag =
    typeof obj.source_tag === 'string' && obj.source_tag.trim()
      ? obj.source_tag.trim().slice(0, 80)
      : null;

  if (!headerPrefix && !brandName && !sourceTag) return null;
  return {
    header_prefix: headerPrefix,
    brand_name: brandName,
    source_tag: sourceTag,
  };
}

async function loadWorkspaceWhiteLabel(
  admin: SupabaseClient,
  tenantId: string,
): Promise<WhiteLabelConfig | null> {
  const cached = workspaceConfigCache.get(tenantId);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < WORKSPACE_CACHE_TTL_MS) {
    return cached.whiteLabelConfig;
  }

  try {
    const { data, error } = await admin
      .from('workspaces')
      .select('white_label_config')
      .eq('tenant_id', tenantId)
      .maybeSingle();

    const config =
      !error && data ? parseWhiteLabelConfig(data.white_label_config) : null;
    workspaceConfigCache.set(tenantId, { whiteLabelConfig: config, fetchedAt: now });
    return config;
  } catch {
    // Non-fatal if workspaces table does not exist or has no row
    return null;
  }
}

function getUtcMonthWindow(now = new Date()): {
  monthKey: string;
  monthStart: string;
  resetAt: string;
  retryAfterSeconds: number;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthStartDate = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const nextMonthDate = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
  const retryAfterSeconds = Math.max(
    60,
    Math.ceil((nextMonthDate.getTime() - now.getTime()) / 1000),
  );
  return {
    monthKey,
    monthStart: monthStartDate.toISOString(),
    resetAt: nextMonthDate.toISOString(),
    retryAfterSeconds,
  };
}

async function getCachedMonthlyUsageCount(params: {
  admin: SupabaseClient;
  apiKeyId: string | null;
  customerId: string | null;
  tenantId: string;
}): Promise<{ used: number; source: 'supabase_live' | 'fail_open_local' }> {
  const cacheKey = params.apiKeyId || params.customerId || params.tenantId;
  const { monthKey, monthStart } = getUtcMonthWindow();
  const now = Date.now();

  const cached = monthlyUsageCache.get(cacheKey);
  if (
    cached &&
    cached.monthKey === monthKey &&
    now - cached.fetchedAt < MONTHLY_USAGE_CACHE_TTL_MS
  ) {
    return { used: cached.used, source: cached.source };
  }

  try {
    let query = params.admin
      .from('usage_logs')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', monthStart)
      .lt('status_code', 400);

    if (params.apiKeyId) {
      query = query.eq('api_key_id', params.apiKeyId);
    } else if (params.customerId) {
      query = query.eq('customer_id', params.customerId);
    }

    const { count, error } = await query;
    if (error || typeof count !== 'number') {
      return { used: 0, source: 'fail_open_local' };
    }

    monthlyUsageCache.set(cacheKey, {
      used: count,
      monthKey,
      fetchedAt: now,
      source: 'supabase_live',
    });
    return { used: count, source: 'supabase_live' };
  } catch {
    return { used: 0, source: 'fail_open_local' };
  }
}

/**
 * Resolves a request's API key against the live Supabase `api_keys` table,
 * blocks insecure `?api_key=` query parameters, and enforces sliding-window
 * per-key rate limits and monthly usage caps.
 */
export async function resolveTenantContext(req: NextRequest): Promise<TenantAuthResult> {
  const rawKey = extractRawApiKey(req);

  // Security hardening: reject API keys passed in URL query strings
  if (!rawKey) {
    const parsedUrl = new URL(req.url);
    if (parsedUrl.searchParams.has('api_key')) {
      return {
        ok: false,
        status: 400,
        error:
          'Passing API keys in URL query parameters is disabled for security. Pass your key in the x-api-key or Authorization: Bearer header instead.',
      };
    }
  }

  if (!rawKey || SANDBOX_KEYS.has(rawKey)) {
    const bucketKey = `sandbox:${rawKey || 'anon'}:${getClientBucketSuffix(req)}`;
    const rl = checkSlidingWindowRateLimit(bucketKey, SANDBOX_RPM_LIMIT);
    if (!rl.allowed) {
      return {
        ok: false,
        status: 429,
        error:
          'Sandbox rate limit reached (60 requests per minute). Wait for the reset window or use a live client key.',
        retryAfterSeconds: rl.retryAfterSeconds,
        rateLimit: rl.rateLimit,
      };
    }
    return { ok: true, tenant: createSandboxTenant(rl.rateLimit) };
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid API key. Use a live client key or omit the key for sandbox preview.',
    };
  }

  const keyHash = hashApiKey(rawKey);
  const { data: keyRow, error } = await admin
    .from('api_keys')
    .select(
      'id, customer_id, name, scopes, environment, is_active, monthly_limit, expires_at, metadata',
    )
    .eq('key_hash', keyHash)
    .maybeSingle();

  if (error || !keyRow) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid API key. Check your x-api-key or Authorization: Bearer header.',
    };
  }

  if (!keyRow.is_active) {
    return {
      ok: false,
      status: 401,
      error: 'This API key is inactive or revoked. Contact Sales Autonomy for a new key.',
    };
  }

  if (keyRow.expires_at && new Date(keyRow.expires_at).getTime() < Date.now()) {
    return {
      ok: false,
      status: 401,
      error: 'This API key has expired. Contact Sales Autonomy to renew access.',
    };
  }

  const metadata = (keyRow.metadata as Record<string, unknown>) || {};
  const scopes = (keyRow.scopes as Record<string, unknown>) || {};
  const isLiveEnv = keyRow.environment === 'live';
  const tenantId = String(metadata.tenant_id || keyRow.customer_id || keyRow.id);
  const monthlyLimit = Math.max(0, Math.floor(Number(keyRow.monthly_limit || 5000)));

  // Enforce sliding-window per-key rate limit
  const rpmLimit = isLiveEnv ? LIVE_RPM_LIMIT : SANDBOX_RPM_LIMIT;
  const rl = checkSlidingWindowRateLimit(`key:${keyRow.id}`, rpmLimit);
  if (!rl.allowed) {
    return {
      ok: false,
      status: 429,
      error: `Rate limit reached (${rpmLimit} requests per minute). Retry after the reset window.`,
      retryAfterSeconds: rl.retryAfterSeconds,
      rateLimit: rl.rateLimit,
    };
  }

  // Enforce monthly usage cap for live keys using cached usage_logs count
  if (isLiveEnv && monthlyLimit > 0) {
    const monthlyUsage = await getCachedMonthlyUsageCount({
      admin,
      apiKeyId: keyRow.id,
      customerId: keyRow.customer_id || null,
      tenantId,
    });

    if (monthlyUsage.source === 'supabase_live' && monthlyUsage.used >= monthlyLimit) {
      const monthWindow = getUtcMonthWindow();
      return {
        ok: false,
        status: 429,
        error: `Monthly API request limit (${monthlyLimit.toLocaleString()}) reached. Contact Sales Autonomy to raise your cap.`,
        retryAfterSeconds: monthWindow.retryAfterSeconds,
        rateLimit: rl.rateLimit,
      };
    }
  }

  let customerCompany: string | null = null;
  if (keyRow.customer_id) {
    try {
      const { data: customer } = await admin
        .from('customers')
        .select('company_name, full_name, plan_tier')
        .eq('id', keyRow.customer_id)
        .maybeSingle();
      customerCompany = customer?.company_name || customer?.full_name || null;
    } catch {
      customerCompany = null;
    }
  }

  // Non-fatal optional workspace white-label lookup
  const whiteLabelConfig = isLiveEnv
    ? await loadWorkspaceWhiteLabel(admin, tenantId)
    : null;

  const rawPlan = String(metadata.plan_tier || 'custom_build').toLowerCase();
  const planTier: TenantContext['planTier'] =
    rawPlan === 'weekly_sync' || rawPlan === 'agency_partner' || rawPlan === 'sandbox'
      ? rawPlan
      : 'custom_build';

  // Touch last_used_at asynchronously without blocking the API response
  void admin
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', keyRow.id);

  return {
    ok: true,
    tenant: {
      authenticated: true,
      isSandbox: !isLiveEnv,
      tenantId,
      customerId: keyRow.customer_id || null,
      apiKeyId: keyRow.id,
      organizationName: String(
        whiteLabelConfig?.brand_name ||
          metadata.organization_name ||
          customerCompany ||
          keyRow.name ||
          'Client Workspace',
      ),
      planTier,
      allowedVerticals: parseStringArray(
        metadata.allowed_verticals ?? scopes.verticals,
        ['ALL'],
      ),
      allowedStates: parseStringArray(metadata.allowed_states ?? scopes.states, ['ALL']),
      canUnmaskContacts: false,
      monthlyLimit,
      customFitFields: Array.isArray(metadata.custom_fit_fields)
        ? metadata.custom_fit_fields.map(String)
        : DEFAULT_CUSTOM_FIT_FIELDS,
      rateLimit: rl.rateLimit,
      whiteLabelConfig,
    },
  };
}

/**
 * Returns monthly usage summary for a tenant from `usage_logs`.
 * Uses a short 60s in-memory cache and fails open safely if Supabase admin is unavailable.
 */
export async function getTenantUsageSummary(
  tenant: TenantContext,
): Promise<TenantUsageSummary> {
  const limit = Math.max(0, Math.floor(Number(tenant.monthlyLimit || 0)));
  const { resetAt, retryAfterSeconds } = getUtcMonthWindow();

  if (!tenant.authenticated || !tenant.apiKeyId) {
    return {
      used: 0,
      limit,
      remaining: limit,
      resetAt,
      retryAfterSeconds,
      source: 'fail_open_local',
    };
  }

  const admin = getSupabaseAdmin();
  if (!admin || (!tenant.apiKeyId && !tenant.customerId)) {
    return {
      used: 0,
      limit,
      remaining: limit,
      resetAt,
      retryAfterSeconds,
      source: 'fail_open_local',
    };
  }

  const { used, source } = await getCachedMonthlyUsageCount({
    admin,
    apiKeyId: tenant.apiKeyId,
    customerId: tenant.customerId,
    tenantId: tenant.tenantId,
  });

  if (source === 'fail_open_local') {
    return {
      used: 0,
      limit,
      remaining: limit,
      resetAt,
      retryAfterSeconds,
      source: 'fail_open_local',
    };
  }

  const remaining = Math.max(0, limit - used);
  return {
    used,
    limit,
    remaining,
    resetAt,
    retryAfterSeconds,
    source: 'supabase_live',
  };
}

/**
 * Enforces monthly usage quota for a tenant.
 * Fails open safely when Supabase admin is unavailable in local/sandbox dev.
 */
export async function checkAndEnforceQuota(
  tenant: TenantContext,
  requestedCredits = 1,
): Promise<QuotaCheckResult> {
  const summary = await getTenantUsageSummary(tenant);

  if (summary.source === 'fail_open_local') {
    return {
      ...summary,
      allowed: true,
    };
  }

  const needed = Math.max(0, Math.floor(requestedCredits));
  const allowed =
    summary.used < summary.limit &&
    (needed === 0 || summary.used + needed <= summary.limit);

  return {
    ...summary,
    allowed,
  };
}

/**
 * Best-effort usage telemetry writer to `usage_logs` for authenticated client keys.
 */
export async function logTenantApiUsage(params: {
  tenant: TenantContext;
  endpoint: string;
  method: string;
  statusCode: number;
  responseMs: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!params.tenant.authenticated || !params.tenant.customerId) return;

  // Increment in-memory monthly usage counter immediately for burst accuracy
  if (params.statusCode < 400) {
    const cacheKey =
      params.tenant.apiKeyId || params.tenant.customerId || params.tenant.tenantId;
    const cached = monthlyUsageCache.get(cacheKey);
    if (cached && cached.source === 'supabase_live') {
      cached.used += 1;
    }
  }

  const admin = getSupabaseAdmin();
  if (!admin) return;

  try {
    await admin.from('usage_logs').insert([
      {
        customer_id: params.tenant.customerId,
        api_key_id: params.tenant.apiKeyId,
        endpoint: params.endpoint,
        method: params.method,
        status_code: params.statusCode,
        response_ms: params.responseMs,
        metadata: {
          tenant_id: params.tenant.tenantId,
          ...(params.metadata || {}),
        },
      },
    ]);
  } catch {
    // Non-fatal telemetry failure
  }
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const [local, domain] = email.split('@');
  if (!domain) return '***@domain.com';
  return `${local.slice(0, 1)}***@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***-***-****';
  return `(***) ***-${digits.slice(-4)}`;
}

export function isVerticalAllowed(tenant: TenantContext, vertical: string): boolean {
  if (tenant.allowedVerticals.includes('ALL')) return true;
  return tenant.allowedVerticals.includes(vertical.toUpperCase());
}

export function isStateAllowed(tenant: TenantContext, state: string | null | undefined): boolean {
  if (tenant.allowedStates.includes('ALL')) return true;
  if (!state) return false;
  return tenant.allowedStates.includes(state.trim().toUpperCase());
}

const DEFAULT_PUBLIC_ORIGIN = 'https://www.salesautonomy.com';

function isInternalBindHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower.startsWith('0.0.0.0') ||
    lower.startsWith('127.0.0.1') ||
    lower.startsWith('[::]') ||
    lower.startsWith('[::1]')
  );
}

/**
 * Resolves the public-facing HTTPS origin behind reverse proxies (Railway, Cloudflare, Vercel).
 * Never emits internal container bind addresses such as `https://0.0.0.0:8080`.
 */
export function resolvePublicOrigin(req: NextRequest): string {
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hostHeader = req.headers.get('host')?.split(',')[0]?.trim();
  const rawHost = forwardedHost || hostHeader || '';

  if (rawHost && !isInternalBindHost(rawHost)) {
    const isLocalhost = rawHost.toLowerCase().startsWith('localhost');
    const forwardedProto = req.headers
      .get('x-forwarded-proto')
      ?.split(',')[0]
      ?.trim()
      .toLowerCase();
    const proto =
      forwardedProto === 'http' || forwardedProto === 'https'
        ? forwardedProto
        : isLocalhost
          ? 'http'
          : 'https';
    return `${proto}://${rawHost}`;
  }

  try {
    const parsed = new URL(req.url);
    if (parsed.host && !isInternalBindHost(parsed.host)) {
      return parsed.origin;
    }
  } catch {
    // Fall through to env / canonical origin
  }

  return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_PUBLIC_ORIGIN).replace(/\/+$/, '');
}
