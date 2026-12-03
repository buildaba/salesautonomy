import { NextRequest, NextResponse } from 'next/server';
import {
  resolveTenantContext,
  getTenantUsageSummary,
  getCorsHeaders,
  getCreditHeaders,
  createCorsPreflightResponse,
} from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/usage
 * Returns monthly credit quota, current usage, remaining credits, and next UTC reset timestamp.
 */
export async function GET(req: NextRequest) {
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return NextResponse.json(
      { status: 'error', error: auth.error },
      { status: auth.status, headers: getCorsHeaders() },
    );
  }

  const { tenant } = auth;
  const usage = await getTenantUsageSummary(tenant);

  return NextResponse.json(
    {
      tenant_id: tenant.tenantId,
      tier: tenant.planTier,
      is_sandbox: tenant.isSandbox,
      monthly_limit: usage.limit,
      used_this_month: usage.used,
      credits_remaining: usage.remaining,
      reset_at: usage.resetAt,
    },
    {
      status: 200,
      headers: getCorsHeaders({
        ...getCreditHeaders({
          limit: usage.limit,
          remaining: usage.remaining,
          charged: 0,
        }),
        'X-SalesAutonomy-Tenant': tenant.tenantId,
      }),
    },
  );
}
