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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

function redactDestination(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    name: String(row.name),
    destination_type: String(row.destination_type),
    is_active: Boolean(row.is_active),
    target_url: row.target_url ? String(row.target_url) : null,
    payload_mode: String(row.payload_mode || 'flat_record'),
    event_types: Array.isArray(row.event_types) ? row.event_types.map(String) : [],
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

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

/**
 * GET /api/v1/webhooks/:id
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;
  if (!UUID_REGEX.test(id || '')) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook ID must be a valid UUID.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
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
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook destination not found in this workspace.' },
      { status: 404, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  void logTenantApiUsage({
    tenant,
    endpoint: `/api/v1/webhooks/${id}`,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
  });

  return NextResponse.json(
    {
      status: 'ok',
      webhook: redactDestination(data as Record<string, unknown>),
    },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}

/**
 * PATCH /api/v1/webhooks/:id
 * Updates target_url (re-checked for SSRF), payload_mode, event_types, is_active, or custom headers.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;
  if (!UUID_REGEX.test(id || '')) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook ID must be a valid UUID.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { status: 'error', error: 'Database storage is unavailable right now. Retry shortly.' },
      { status: 503, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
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

  const { data: existing, error: existingErr } = await admin
    .from('delivery_destinations')
    .select('id, config')
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .maybeSingle();

  if (existingErr || !existing) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook destination not found in this workspace.' },
      { status: 404, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 120) {
      return NextResponse.json(
        { status: 'error', error: 'name must be between 1 and 120 characters.' },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    updates.name = name;
  }

  if (body.target_url !== undefined) {
    const rawUrl = typeof body.target_url === 'string' ? body.target_url.trim() : '';
    try {
      const safeUrl = await assertSafeWebhookUrl(rawUrl);
      updates.target_url = safeUrl.toString();
    } catch (err: unknown) {
      return NextResponse.json(
        {
          status: 'error',
          error: err instanceof Error ? err.message : 'Webhook target_url failed security checks.',
        },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
  }

  if (body.destination_type !== undefined) {
    const dt = typeof body.destination_type === 'string' ? body.destination_type.trim().toLowerCase() : '';
    if (!ALLOWED_DEST_TYPES.has(dt)) {
      return NextResponse.json(
        { status: 'error', error: 'destination_type must be "webhook" or "clay_webhook".' },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    updates.destination_type = dt;
  }

  if (body.payload_mode !== undefined) {
    const pm = (
      typeof body.payload_mode === 'string' ? body.payload_mode.trim().toLowerCase() : ''
    ) as WebhookPayloadMode;
    if (!ALLOWED_PAYLOAD_MODES.has(pm)) {
      return NextResponse.json(
        {
          status: 'error',
          error: 'payload_mode must be "flat_record", "envelope_single", or "envelope_batch".',
        },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    updates.payload_mode = pm;
  }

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
        { status: 'error', error: `Unsupported event_types: ${invalid.join(', ')}.` },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    updates.event_types = cleaned;
  }

  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') {
      return NextResponse.json(
        { status: 'error', error: 'is_active must be a boolean.' },
        { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
    updates.is_active = body.is_active;
  }

  if (body.custom_headers !== undefined) {
    if (body.custom_headers === null) {
      updates.custom_headers_encrypted = null;
    } else {
      const headersCheck = sanitizeCustomHeaders(body.custom_headers);
      if (!headersCheck.ok) {
        return NextResponse.json(
          { status: 'error', error: headersCheck.error },
          { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
        );
      }
      updates.custom_headers_encrypted =
        Object.keys(headersCheck.headers).length > 0
          ? encryptSecret(JSON.stringify(headersCheck.headers))
          : null;
    }
  }

  if (body.white_label !== undefined) {
    const existingConfig =
      existing.config && typeof existing.config === 'object' && !Array.isArray(existing.config)
        ? { ...(existing.config as Record<string, unknown>) }
        : {};
    if (body.white_label === null) {
      delete existingConfig.white_label;
    } else if (typeof body.white_label === 'object' && !Array.isArray(body.white_label)) {
      const wl = body.white_label as Record<string, unknown>;
      const nextWl: Record<string, string> = {};
      if (typeof wl.header_prefix === 'string' && wl.header_prefix.trim()) {
        nextWl.header_prefix = sanitizeHeaderPrefix(wl.header_prefix);
      }
      if (typeof wl.brand_name === 'string' && wl.brand_name.trim()) {
        nextWl.brand_name = wl.brand_name.trim().slice(0, 120);
      }
      if (typeof wl.source_tag === 'string' && wl.source_tag.trim()) {
        nextWl.source_tag = wl.source_tag.trim().slice(0, 80);
      }
      existingConfig.white_label = nextWl;
    }
    updates.config = existingConfig;
  }

  let rotatedSecret: string | null = null;
  if (body.rotate_secret === true) {
    rotatedSecret = generateWebhookSecret();
    updates.signing_secret_encrypted = encryptSecret(rotatedSecret);
  }

  const { data: updated, error: updateErr } = await admin
    .from('delivery_destinations')
    .update(updates)
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .select(
      'id, tenant_id, name, destination_type, is_active, target_url, payload_mode, event_types, signing_secret_encrypted, custom_headers_encrypted, config, last_delivered_cursor, last_status, last_delivered_at, created_at, updated_at',
    )
    .maybeSingle();

  if (updateErr || !updated) {
    return NextResponse.json(
      { status: 'error', error: 'We could not update that webhook. Try again shortly.' },
      { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  void logTenantApiUsage({
    tenant,
    endpoint: `/api/v1/webhooks/${id}`,
    method: 'PATCH',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { rotated_secret: Boolean(rotatedSecret) },
  });

  return NextResponse.json(
    {
      status: 'ok',
      webhook: redactDestination(updated as Record<string, unknown>),
      ...(rotatedSecret
        ? {
            signing_secret: rotatedSecret,
            signing_secret_notice:
              'Save this new signing secret now. We encrypt it at rest and will not show it again.',
          }
        : {}),
    },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}

/**
 * DELETE /api/v1/webhooks/:id
 * Deletes a webhook destination strictly scoped by tenant_id.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;
  if (!UUID_REGEX.test(id || '')) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook ID must be a valid UUID.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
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
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .select('id');

  if (error) {
    return NextResponse.json(
      { status: 'error', error: 'We could not delete that webhook. Try again shortly.' },
      { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  if (!Array.isArray(data) || data.length === 0) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook destination not found in this workspace.' },
      { status: 404, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  void logTenantApiUsage({
    tenant,
    endpoint: `/api/v1/webhooks/${id}`,
    method: 'DELETE',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
  });

  return NextResponse.json(
    { status: 'ok', deleted: true, id },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}
