import { NextRequest, NextResponse } from 'next/server';
import {
  assertSafeWebhookUrl,
  encryptSecret,
  generateWebhookSecret,
  sanitizeCustomHeaders,
  sanitizeHeaderPrefix,
  type WebhookPayloadMode,
} from '@/lib/crypto-vault';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  getSupabaseAdmin,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import { getRestrictedCorsHeaders } from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const MAX_WEBHOOKS_PER_TENANT = 10;

const ALLOWED_DEST_TYPES = new Set(['webhook', 'clay_webhook']);
const ALLOWED_PAYLOAD_MODES = new Set<WebhookPayloadMode>([
  'flat_record',
  'envelope_single',
  'envelope_batch',
]);
const ALLOWED_EVENT_TYPES = new Set([
  'account.created',
  'account.updated',
  'account.disqualified',
  'signal.detected',
  'sync.weekly_digest',
]);
const DEFAULT_EVENT_TYPES = [
  'account.created',
  'account.updated',
  'account.disqualified',
  'signal.detected',
];

function redactDestination(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    name: String(row.name),
    destination_type: String(row.destination_type),
    is_active: Boolean(row.is_active),
    target_url: row.target_url ? String(row.target_url) : null,
    payload_mode: String(row.payload_mode || 'flat_record'),
    event_types: Array.isArray(row.event_types) ? row.event_types.map(String) : DEFAULT_EVENT_TYPES,
    config: (row.config as Record<string, unknown>) || {},
    last_delivered_cursor: Number(row.last_delivered_cursor || 0),
    last_status: row.last_status ? String(row.last_status) : null,
    last_delivered_at: row.last_delivered_at ? String(row.last_delivered_at) : null,
    has_signing_secret: Boolean(row.signing_secret_encrypted),
    has_custom_headers: Boolean(row.custom_headers_encrypted),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseWhiteLabelPatch(input: unknown): Record<string, string> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const obj = input as Record<string, unknown>;
  const out: Record<string, string> = {};
  if (typeof obj.header_prefix === 'string' && obj.header_prefix.trim()) {
    out.header_prefix = sanitizeHeaderPrefix(obj.header_prefix);
  }
  if (typeof obj.brand_name === 'string' && obj.brand_name.trim()) {
    out.brand_name = obj.brand_name.trim().slice(0, 120);
  }
  if (typeof obj.source_tag === 'string' && obj.source_tag.trim()) {
    out.source_tag = obj.source_tag.trim().slice(0, 80);
  }
  return Object.keys(out).length > 0 ? out : null;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

/**
 * GET /api/v1/webhooks
 * Lists delivery destinations for an authenticated live tenant (all secrets redacted).
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const cors = getRestrictedCorsHeaders(req);
  const auth = await resolveTenantContext(req);
  if (!auth.ok) return createAuthErrorResponse(auth, cors);

  const { tenant } = auth;
  if (!tenant.authenticated || tenant.isSandbox) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Webhook management requires a live client API key. Sandbox keys are read-only.',
      },
      { status: 403, headers: buildTenantHeaders(tenant, 'sandbox_catalog', cors) },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { status: 'error', error: 'Database storage is unavailable right now. Retry shortly.' },
      { status: 503, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const { data, error } = await admin
    .from('delivery_destinations')
    .select(
      'id, tenant_id, name, destination_type, is_active, target_url, payload_mode, event_types, signing_secret_encrypted, custom_headers_encrypted, config, last_delivered_cursor, last_status, last_delivered_at, created_at, updated_at',
    )
    .eq('tenant_id', tenant.tenantId)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { status: 'error', error: 'We could not load webhooks right now. Try again shortly.' },
      { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const webhooks = (data || []).map((row) => redactDestination(row as Record<string, unknown>));

  void logTenantApiUsage({
    tenant,
    endpoint: '/api/v1/webhooks',
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { returned: webhooks.length },
  });

  return NextResponse.json(
    {
      status: 'ok',
      api_version: '2026.12-v1',
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
      },
      total_returned: webhooks.length,
      webhooks,
    },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}

/**
 * POST /api/v1/webhooks
 * Creates a new SSRF-validated webhook destination and returns the raw `whsec_` signing secret ONCE.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const cors = getRestrictedCorsHeaders(req);
  const auth = await resolveTenantContext(req);
  if (!auth.ok) return createAuthErrorResponse(auth, cors);

  const { tenant } = auth;
  if (!tenant.authenticated || tenant.isSandbox) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Webhook management requires a live client API key. Sandbox keys are read-only.',
      },
      { status: 403, headers: buildTenantHeaders(tenant, 'sandbox_catalog', cors) },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { status: 'error', error: 'Database storage is unavailable right now. Retry shortly.' },
      { status: 503, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  // Enforce per-tenant cap to prevent webhook proliferation / amplification abuse
  const { count: existingCount } = await admin
    .from('delivery_destinations')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenant.tenantId);

  if (typeof existingCount === 'number' && existingCount >= MAX_WEBHOOKS_PER_TENANT) {
    return NextResponse.json(
      {
        status: 'error',
        error: `Maximum of ${MAX_WEBHOOKS_PER_TENANT} webhook destinations allowed per workspace. Delete an unused webhook first.`,
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { status: 'error', error: 'Send a valid JSON request body.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) {
    return NextResponse.json(
      { status: 'error', error: 'Provide a webhook name between 1 and 120 characters.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const rawTargetUrl = typeof body.target_url === 'string' ? body.target_url.trim() : '';
  let safeUrl: URL;
  try {
    safeUrl = await assertSafeWebhookUrl(rawTargetUrl);
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: 'error',
        error: err instanceof Error ? err.message : 'Webhook target_url failed security checks.',
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const destinationType =
    typeof body.destination_type === 'string' && body.destination_type.trim()
      ? body.destination_type.trim().toLowerCase()
      : 'webhook';
  if (!ALLOWED_DEST_TYPES.has(destinationType)) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'destination_type must be "webhook" or "clay_webhook".',
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const payloadMode = (
    typeof body.payload_mode === 'string' && body.payload_mode.trim()
      ? body.payload_mode.trim().toLowerCase()
      : 'flat_record'
  ) as WebhookPayloadMode;
  if (!ALLOWED_PAYLOAD_MODES.has(payloadMode)) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'payload_mode must be "flat_record", "envelope_single", or "envelope_batch".',
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  let eventTypes = DEFAULT_EVENT_TYPES;
  if (body.event_types !== undefined) {
    if (!Array.isArray(body.event_types) || body.event_types.length === 0) {
      return NextResponse.json(
        { status: 'error', error: 'event_types must be a non-empty array of valid event names.' },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    const cleaned = Array.from(
      new Set(body.event_types.map((ev) => String(ev).trim()).filter(Boolean)),
    );
    const invalid = cleaned.filter((ev) => !ALLOWED_EVENT_TYPES.has(ev));
    if (invalid.length > 0) {
      return NextResponse.json(
        {
          status: 'error',
          error: `Unsupported event_types: ${invalid.join(', ')}. Allowed: ${Array.from(ALLOWED_EVENT_TYPES).join(', ')}.`,
        },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    eventTypes = cleaned;
  }

  const headersCheck = sanitizeCustomHeaders(body.custom_headers);
  if (!headersCheck.ok) {
    return NextResponse.json(
      { status: 'error', error: headersCheck.error },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const customHeadersEncrypted =
    Object.keys(headersCheck.headers).length > 0
      ? encryptSecret(JSON.stringify(headersCheck.headers))
      : null;

  const whiteLabel = parseWhiteLabelPatch(body.white_label);
  const config: Record<string, unknown> = {};
  if (whiteLabel) config.white_label = whiteLabel;

  const rawSigningSecret = generateWebhookSecret();
  const signingSecretEncrypted = encryptSecret(rawSigningSecret);

  const { data, error } = await admin
    .from('delivery_destinations')
    .insert([
      {
        tenant_id: tenant.tenantId,
        name,
        destination_type: destinationType,
        is_active: body.is_active === false ? false : true,
        target_url: safeUrl.toString(),
        payload_mode: payloadMode,
        event_types: eventTypes,
        signing_secret_encrypted: signingSecretEncrypted,
        custom_headers_encrypted: customHeadersEncrypted,
        config,
      },
    ])
    .select(
      'id, tenant_id, name, destination_type, is_active, target_url, payload_mode, event_types, signing_secret_encrypted, custom_headers_encrypted, config, last_delivered_cursor, last_status, last_delivered_at, created_at, updated_at',
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { status: 'error', error: 'We could not create that webhook. Check your inputs and try again.' },
      { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  void logTenantApiUsage({
    tenant,
    endpoint: '/api/v1/webhooks',
    method: 'POST',
    statusCode: 201,
    responseMs: Date.now() - startedAt,
    metadata: { destination_id: data.id, destination_type: destinationType, payload_mode: payloadMode },
  });

  return NextResponse.json(
    {
      status: 'ok',
      api_version: '2026.12-v1',
      webhook: redactDestination(data as Record<string, unknown>),
      signing_secret: rawSigningSecret,
      signing_secret_notice:
        'Save this signing secret now. We encrypt it at rest and will not show it again.',
    },
    { status: 201, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}
