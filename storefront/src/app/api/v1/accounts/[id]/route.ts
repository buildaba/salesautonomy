import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  createCorsPreflightResponse,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import {
  computeEtag,
  fetchTenantAccountById,
  isEtagMatch,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/accounts/:id
 * Returns the full corporate account dossier plus the last 20 canonical sync events.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);
  if (!auth.ok) {
    return createAuthErrorResponse(auth);
  }

  const { tenant } = auth;
  const { id: rawId } = await context.params;
  const pathname = new URL(req.url).pathname;

  let accountId = '';
  try {
    accountId = decodeURIComponent(rawId || '').trim();
  } catch {
    return NextResponse.json(
      { status: 'error', error: 'Invalid account ID URL encoding.' },
      {
        status: 400,
        headers: buildTenantHeaders(tenant, tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live'),
      },
    );
  }

  if (!accountId) {
    return NextResponse.json(
      { status: 'error', error: 'Account ID is required.' },
      {
        status: 400,
        headers: buildTenantHeaders(tenant, tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live'),
      },
    );
  }

  const result = await fetchTenantAccountById(tenant, accountId);

  if (!result.found || !result.account) {
    void logTenantApiUsage({
      tenant,
      endpoint: pathname,
      method: 'GET',
      statusCode: 404,
      responseMs: Date.now() - startedAt,
      metadata: { account_id: accountId, source: result.source },
    });

    return NextResponse.json(
      {
        status: 'error',
        error: `Account "${accountId}" was not found in this workspace.`,
      },
      {
        status: 404,
        headers: buildTenantHeaders(tenant, result.source),
      },
    );
  }

  const etag = computeEtag({
    tenantId: tenant.tenantId,
    account: result.account,
    recent_events: result.recent_events,
  });

  if (isEtagMatch(req.headers.get('if-none-match'), etag)) {
    void logTenantApiUsage({
      tenant,
      endpoint: pathname,
      method: 'GET',
      statusCode: 304,
      responseMs: Date.now() - startedAt,
      metadata: { account_id: accountId, source: result.source, not_modified: true },
    });

    return new NextResponse(null, {
      status: 304,
      headers: buildTenantHeaders(tenant, result.source, {
        ETag: etag,
        'Cache-Control': 'private, no-cache',
      }),
    });
  }

  void logTenantApiUsage({
    tenant,
    endpoint: pathname,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: {
      account_id: accountId,
      events_returned: result.recent_events.length,
      source: result.source,
    },
  });

  return NextResponse.json(
    {
      status: 'ok',
      api_version: '2026.12-v1',
      data_posture: 'pure_corporate_entity_only',
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
        mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
        data_source: result.source,
      },
      account: result.account,
      recent_events: result.recent_events,
    },
    {
      status: 200,
      headers: buildTenantHeaders(tenant, result.source, {
        ETag: etag,
        'Cache-Control': 'private, no-cache',
      }),
    },
  );
}
