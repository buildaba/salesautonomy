import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  decryptSecret,
  dispatchSignedWebhook,
  formatWebhookBody,
  generateWebhookSecret,
  type WebhookPayloadMode,
} from '@/lib/crypto-vault';
import { fetchTenantAccounts } from '@/lib/client-accounts';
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

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: getRestrictedCorsHeaders(req) });
}

/**
 * POST /api/v1/webhooks/:id/test
 * Sends a live signed test event to the webhook target_url in its configured payload_mode,
 * verifies SSRF safety before delivery, and logs the result to delivery_attempts.
 */
export async function POST(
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
        error: 'Webhook testing requires a live client API key. Sandbox keys are read-only.',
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

  const { data: dest, error: destErr } = await admin
    .from('delivery_destinations')
    .select(
      'id, tenant_id, name, target_url, payload_mode, signing_secret_encrypted, custom_headers_encrypted, config',
    )
    .eq('id', id)
    .eq('tenant_id', tenant.tenantId)
    .maybeSingle();

  if (destErr || !dest) {
    return NextResponse.json(
      { status: 'error', error: 'Webhook destination not found in this workspace.' },
      { status: 404, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  if (!dest.target_url) {
    return NextResponse.json(
      { status: 'error', error: 'This destination does not have a target_url configured.' },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  // Pull 1 live pure-corporate account from the tenant workspace, or use a clean synthetic corporate test sample
  const { accounts } = await fetchTenantAccounts(tenant, { limit: 1 });
  const nowIso = new Date().toISOString();
  const samplePayload: Record<string, unknown> = accounts[0]
    ? (accounts[0] as unknown as Record<string, unknown>)
    : {
        account_id: 'sa_test_sample_001',
        vertical: tenant.allowedVerticals[0] || 'CUSTOM_VERTICAL',
        parent_company: 'Meridian Regional Operations LLC (Test Event)',
        domain: 'meridian-ops.example.com',
        hq_city: 'Austin',
        hq_state: 'TX',
        operating_states: ['TX'],
        location_count: 4,
        enrichment_ready: {
          domain: 'meridian-ops.example.com',
          team_page_url: 'https://meridian-ops.example.com/about',
          target_buyer_titles: ['Director of Operations', 'VP of Operations'],
        },
        custom_fit_fields: {
          parent_company_rollup: 'Meridian Regional Operations LLC',
          location_count: 4,
          ownership_type: 'Independent Multi-Site',
        },
        raw_fact: 'Synthetic webhook test payload with zero personal data.',
        fit_rule_passed: 'Passed Sales Autonomy webhook delivery verification test.',
        source_url: 'https://www.salesautonomy.com/api/v1/openapi.json',
        confidence_status: 'verified',
        record_status: 'active',
        priority_score: 90,
        last_checked_at: nowIso,
      };

  const sampleEventId = crypto.randomUUID();
  const idempotencyKey = `test_${sampleEventId}`;
  const payloadMode = (dest.payload_mode || 'flat_record') as WebhookPayloadMode;

  const destConfig = (dest.config as Record<string, unknown>) || {};
  const destWhiteLabel =
    destConfig.white_label && typeof destConfig.white_label === 'object'
      ? (destConfig.white_label as Record<string, unknown>)
      : {};

  const headerPrefix =
    (typeof destWhiteLabel.header_prefix === 'string' ? destWhiteLabel.header_prefix : null) ||
    tenant.whiteLabelConfig?.header_prefix ||
    'X-SalesAutonomy';

  const sourceTag =
    (typeof destWhiteLabel.source_tag === 'string' ? destWhiteLabel.source_tag : null) ||
    tenant.whiteLabelConfig?.source_tag ||
    'salesautonomy';

  const body = formatWebhookBody(
    payloadMode,
    [
      {
        event_id: sampleEventId,
        event_type: 'webhook.test',
        created_at: nowIso,
        tenant_id: tenant.tenantId,
        cursor_id: null,
        run_id: null,
        idempotency_key: idempotencyKey,
        payload: samplePayload,
        changed_fields: { test: true },
        test: true,
      },
    ],
    { tenantId: tenant.tenantId, sourceTag },
  );

  let signingSecret = generateWebhookSecret();
  if (dest.signing_secret_encrypted) {
    try {
      signingSecret = decryptSecret(String(dest.signing_secret_encrypted));
    } catch {
      return NextResponse.json(
        { status: 'error', error: 'Stored signing secret could not be decrypted. Rotate the secret and retry.' },
        { status: 500, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
      );
    }
  }

  let customHeaders: Record<string, string> = {};
  if (dest.custom_headers_encrypted) {
    try {
      customHeaders = JSON.parse(decryptSecret(String(dest.custom_headers_encrypted))) as Record<
        string,
        string
      >;
    } catch {
      customHeaders = {};
    }
  }

  let result;
  try {
    result = await dispatchSignedWebhook({
      targetUrl: String(dest.target_url),
      body,
      signingSecret,
      eventType: 'webhook.test',
      eventId: sampleEventId,
      idempotencyKey,
      headerPrefix,
      customHeaders,
      timeoutMs: 10000,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: 'error',
        error: err instanceof Error ? err.message : 'Webhook URL failed security verification.',
      },
      { status: 400, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
    );
  }

  const deliveredAt = result.delivered ? new Date().toISOString() : null;

  // Log test delivery to delivery_attempts
  try {
    await admin.from('delivery_attempts').insert([
      {
        tenant_id: tenant.tenantId,
        destination_id: dest.id,
        run_id: null,
        event_cursor_id: null,
        idempotency_key: idempotencyKey,
        status: result.delivered ? 'succeeded' : 'dead_lettered',
        attempt_count: 1,
        max_attempts: 1,
        http_status: result.httpStatus,
        response_excerpt: result.responseExcerpt,
        error_message: result.errorMessage,
        delivered_at: deliveredAt,
      },
    ]);

    await admin
      .from('delivery_destinations')
      .update({
        last_status: result.delivered
          ? `test_ok_${result.httpStatus ?? 200}`
          : `test_failed_${result.httpStatus ?? 'network'}`,
        ...(deliveredAt ? { last_delivered_at: deliveredAt } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', dest.id)
      .eq('tenant_id', tenant.tenantId);
  } catch {
    // Non-fatal logging failure
  }

  void logTenantApiUsage({
    tenant,
    endpoint: `/api/v1/webhooks/${id}/test`,
    method: 'POST',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { delivered: result.delivered, http_status: result.httpStatus, payload_mode: payloadMode },
  });

  return NextResponse.json(
    {
      status: result.delivered ? 'ok' : 'failed',
      delivered: result.delivered,
      http_status: result.httpStatus,
      payload_mode: payloadMode,
      sample_event_id: sampleEventId,
      response_excerpt: result.responseExcerpt,
      error_message: result.errorMessage,
    },
    { status: 200, headers: buildTenantHeaders(tenant, 'supabase_live', cors) },
  );
}
