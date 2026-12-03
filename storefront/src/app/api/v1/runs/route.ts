import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  createCorsPreflightResponse,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import { fetchTenantSyncRuns } from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/runs
 * Returns recent Monday sync runs and 7-day signed Supabase Storage download URLs.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);
  if (!auth.ok) {
    return createAuthErrorResponse(auth);
  }

  const { tenant } = auth;
  const { searchParams, pathname } = new URL(req.url);
  const limitRaw = searchParams.get('limit');
  const limit = limitRaw && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : 10;

  const { source, runs } = await fetchTenantSyncRuns(tenant, limit);

  void logTenantApiUsage({
    tenant,
    endpoint: pathname,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { returned: runs.length, source },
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
        data_source: source,
      },
      signed_url_ttl_seconds: 604800,
      total_returned: runs.length,
      runs,
    },
    {
      status: 200,
      headers: buildTenantHeaders(tenant, source),
    },
  );
}
