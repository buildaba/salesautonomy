import { NextRequest, NextResponse } from 'next/server';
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
const VALID_STATUSES = new Set(['pending', 'retrying', 'succeeded', 'dead_lettered']);

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

/**
 * GET /api/v1/webhooks/:id/deliveries
 * Lists recent delivery attempts for a destination (filterable by ?status=dead_lettered).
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
        error: 'Webhook delivery logs require a live client API key. Sandbox keys are read-only.',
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

  // Ensure destination belongs to this tenant
  const { data: dest, error: destErr } = await admin
    .from('delivery_destinations')
    .select('id')
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .maybeSingle();

  if (destErr || !dest) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook destination not found in this workspace.' },
      { status: 404, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get('status')?.trim().toLowerCase() || null;
  if (statusFilter && !VALID_STATUSES.has(statusFilter)) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'status must be one of: pending, retrying, succeeded, dead_lettered.',
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const limitRaw = searchParams.get('limit');
  const limit = Math.max(
    1,
    Math.min(200, limitRaw && Number.isFinite(Number(limitRaw)) ? Math.floor(Number(limitRaw)) : 50),
  );

  let q = admin
    .from('delivery_attempts')
    .select(
      'id, destination_id, run_id, event_cursor_id, idempotency_key, status, attempt_count, max_attempts, http_status, response_excerpt, error_message, next_retry_at, delivered_at, created_at, updated_at',
    )
    .eq('tenant_id', tenant.tenantId)
    .eq('destination_id', id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (statusFilter) {
    q = q.eq('status', statusFilter);
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json(
      { status: 'error', error: 'We could not load delivery logs right now. Try again shortly.' },
      { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const deliveries = Array.isArray(data) ? data : [];

  void logTenantApiUsage({
    tenant,
    endpoint: `/api/v1/webhooks/${id}/deliveries`,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { returned: deliveries.length, status_filter: statusFilter },
  });

  return NextResponse.json(
    {
      status: 'ok',
      api_version: '2026.12-v1',
      destination_id: id,
      filters: { status: statusFilter ?? 'ALL', limit },
      total_returned: deliveries.length,
      deliveries,
    },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}
