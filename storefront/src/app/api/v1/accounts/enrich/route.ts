import { NextRequest, NextResponse } from 'next/server';
import {
  resolveTenantContext,
  checkAndEnforceQuota,
  logTenantApiUsage,
  getCorsHeaders,
  getCreditHeaders,
  createCorsPreflightResponse,
} from '@/lib/tenant-auth';
import { enrichAccountEntity, type EnrichAccountInput } from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

function readOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * POST /api/v1/accounts/enrich
 * Clay-ready flat single-account enrichment endpoint (strictly zero personal PII).
 * - Charges 1 credit on match; charges 0 credits on miss.
 * - Always returns HTTP 200 OK on miss (`matched: false`) so Clay HTTP columns never fail.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return NextResponse.json(
      { status: 'error', error: auth.error },
      { status: auth.status, headers: getCorsHeaders() },
    );
  }

  const { tenant } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { status: 'error', error: 'Invalid JSON request body.' },
      { status: 400, headers: getCorsHeaders() },
    );
  }

  const input: EnrichAccountInput = {
    domain: readOptionalString(body.domain),
    company_name: readOptionalString(body.company_name ?? body.companyName),
    npi: readOptionalString(body.npi),
    usdot: readOptionalString(body.usdot ?? body.usdot_number),
    ein: readOptionalString(body.ein),
  };

  if (!input.domain && !input.company_name && !input.npi && !input.usdot && !input.ein) {
    return NextResponse.json(
      {
        status: 'error',
        error:
          'Provide at least one lookup key: domain, company_name, npi, usdot, or ein.',
      },
      { status: 400, headers: getCorsHeaders() },
    );
  }

  const quota = await checkAndEnforceQuota(tenant, 1);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Monthly credit limit reached. Credits reset at the start of next month.',
        monthly_limit: quota.limit,
        used_this_month: quota.used,
        credits_remaining: quota.remaining,
        reset_at: quota.resetAt,
      },
      {
        status: 429,
        headers: getCorsHeaders({
          'Retry-After': String(quota.retryAfterSeconds),
          ...getCreditHeaders({
            limit: quota.limit,
            remaining: quota.remaining,
            charged: 0,
          }),
          'X-SalesAutonomy-Tenant': tenant.tenantId,
        }),
      },
    );
  }

  const result = await enrichAccountEntity(tenant, input);
  const remainingAfter = Math.max(0, quota.remaining - result.credits_charged);

  // Log usage strictly when credits are charged (0 credits on miss)
  if (result.credits_charged > 0) {
    void logTenantApiUsage({
      tenant,
      endpoint: '/api/v1/accounts/enrich',
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: {
        credits_charged: result.credits_charged,
        matched: result.matched,
        match_type: result.match_type,
        account_id: result.account_id,
        source: result.source,
      },
    });
  }

  return NextResponse.json(result, {
    status: 200,
    headers: getCorsHeaders({
      ...getCreditHeaders({
        limit: quota.limit,
        remaining: remainingAfter,
        charged: result.credits_charged,
      }),
      'X-SalesAutonomy-Tenant': tenant.tenantId,
      'X-SalesAutonomy-Data-Source': result.source,
    }),
  });
}
