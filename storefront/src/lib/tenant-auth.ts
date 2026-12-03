import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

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
}

export type TenantAuthResult =
  | { ok: true; tenant: TenantContext }
  | { ok: false; status: number; error: string };

const SANDBOX_KEYS = new Set(['sa_demo_preview', 'sa_pilot_2026_demo']);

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

export function extractRawApiKey(req: NextRequest): string | null {
  const headerKey = req.headers.get('x-api-key');
  if (headerKey && headerKey.trim()) return headerKey.trim();

  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const queryKey = new URL(req.url).searchParams.get('api_key');
  if (queryKey && queryKey.trim()) return queryKey.trim();

  return null;
}

const DEFAULT_SANDBOX_TENANT: TenantContext = {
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
  customFitFields: [
    'parent_company_rollup',
    'location_count',
    'ownership_type',
    'why_they_qualify',
    'source_url',
  ],
};

function parseStringArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val) || val.length === 0) return fallback;
  return val.map((item) => String(item).trim().toUpperCase()).filter(Boolean);
}

/**
 * Resolves a request's API key against the live Supabase `api_keys` table.
 * - No key or known demo key -> read-only Sandbox Preview (masked contacts).
 * - Valid active key in `api_keys` -> scoped live TenantContext (unmasked contacts).
 * - Invalid / revoked / expired key -> strict 401 Unauthorized.
 */
export async function resolveTenantContext(req: NextRequest): Promise<TenantAuthResult> {
  const rawKey = extractRawApiKey(req);

  if (!rawKey || SANDBOX_KEYS.has(rawKey)) {
    return { ok: true, tenant: DEFAULT_SANDBOX_TENANT };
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
      error: 'Invalid API key. Check your x-api-key or Authorization Bearer header.',
    };
  }

  if (!keyRow.is_active) {
    return {
      ok: false,
      status: 401,
      error: 'This API key is inactive or revoked. Contact Sales Autonomy for a replacement key.',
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

  let customerCompany: string | null = null;
  if (keyRow.customer_id) {
    const { data: customer } = await admin
      .from('customers')
      .select('company_name, full_name, plan_tier')
      .eq('id', keyRow.customer_id)
      .maybeSingle();
    customerCompany = customer?.company_name || customer?.full_name || null;
  }

  const rawPlan = String(metadata.plan_tier || 'custom_build').toLowerCase();
  const planTier: TenantContext['planTier'] =
    rawPlan === 'weekly_sync' || rawPlan === 'agency_partner' || rawPlan === 'sandbox'
      ? rawPlan
      : 'custom_build';

  const isLiveEnv = keyRow.environment === 'live';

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
      tenantId: String(metadata.tenant_id || keyRow.customer_id || keyRow.id),
      customerId: keyRow.customer_id || null,
      apiKeyId: keyRow.id,
      organizationName: String(
        metadata.organization_name || customerCompany || keyRow.name || 'Client Workspace',
      ),
      planTier,
      allowedVerticals: parseStringArray(
        metadata.allowed_verticals ?? scopes.verticals,
        ['ALL'],
      ),
      allowedStates: parseStringArray(metadata.allowed_states ?? scopes.states, ['ALL']),
      canUnmaskContacts: isLiveEnv && metadata.mask_contacts !== true,
      monthlyLimit: Number(keyRow.monthly_limit || 5000),
      customFitFields: Array.isArray(metadata.custom_fit_fields)
        ? metadata.custom_fit_fields.map(String)
        : DEFAULT_SANDBOX_TENANT.customFitFields,
    },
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
