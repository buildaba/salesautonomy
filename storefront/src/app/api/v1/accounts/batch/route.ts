import { NextRequest, NextResponse } from 'next/server';
import {
  resolveTenantContext,
  checkAndEnforceQuota,
  logTenantApiUsage,
  createAuthErrorResponse,
  getCorsHeaders,
  getCreditHeaders,
  createCorsPreflightResponse,
} from '@/lib/tenant-auth';
import {
  enrichAccountEntity,
  type EnrichAccountInput,
  type FlatEnrichAccountResult,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

const MAX_BATCH_LOOKUPS = 100;
const CONCURRENCY_CHUNK = 10;

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

function readOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * POST /api/v1/accounts/batch
 * Batch corporate entity enrichment (up to 100 lookups per request, zero personal PII).
 * Charges credits strictly on matched records; misses cost 0 credits.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return createAuthErrorResponse(auth);
  }

  const { tenant } = auth;

  // Require an authenticated API key (sandbox or live) on batch enrichment to prevent
  // anonymous 100-item scraping loops with zero monthly credit metering.
  if (!tenant.authenticated) {
    return NextResponse.json(
      {
        status: 'error',
        error:
          'Batch enrichment requires an API key in the x-api-key or Authorization: Bearer header. Mint a free sandbox key at /dashboard.',
      },
      { status: 401, headers: getCorsHeaders() },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { status: 'error', error: 'Invalid JSON request body.' },
      { status: 400, headers: getCorsHeaders() },
    );
  }

  if (!Array.isArray(body.lookups) || body.lookups.length === 0) {
    return NextResponse.json(
      {
        status: 'error',
        error: 'Provide a non-empty `lookups` array (1 to 100 items).',
      },
      { status: 400, headers: getCorsHeaders() },
    );
  }

  if (body.lookups.length > MAX_BATCH_LOOKUPS) {
    return NextResponse.json(
      {
        status: 'error',
        error: `Batch size exceeds limit. Send at most ${MAX_BATCH_LOOKUPS} lookups per request.`,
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

  const normalizedLookups: EnrichAccountInput[] = body.lookups.map((rawItem) => {
    const item =
      rawItem && typeof rawItem === 'object' ? (rawItem as Record<string, unknown>) : {};
    return {
      domain: readOptionalString(item.domain),
      company_name: readOptionalString(item.company_name ?? item.companyName),
      npi: readOptionalString(item.npi),
      usdot: readOptionalString(item.usdot ?? item.usdot_number),
      ein: readOptionalString(item.ein),
    };
  });

  const results: FlatEnrichAccountResult[] = [];
  for (let i = 0; i < normalizedLookups.length; i += CONCURRENCY_CHUNK) {
    const chunk = normalizedLookups.slice(i, i + CONCURRENCY_CHUNK);
    const chunkResults = await Promise.all(
      chunk.map((lookup) => enrichAccountEntity(tenant, lookup)),
    );
    results.push(...chunkResults);
  }

  const totalMatched = results.reduce((acc, item) => acc + (item.matched ? 1 : 0), 0);

  if (quota.source === 'supabase_live' && totalMatched > quota.remaining) {
    return NextResponse.json(
      {
        status: 'error',
        error: `Insufficient monthly credits remaining (${quota.remaining} left). Send a smaller batch or wait for monthly reset.`,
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

  const creditsCharged = totalMatched;
  const remainingAfter = Math.max(0, quota.remaining - creditsCharged);

  if (creditsCharged > 0) {
    void logTenantApiUsage({
      tenant,
      endpoint: '/api/v1/accounts/batch',
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: {
        credits_charged: creditsCharged,
        total_requested: normalizedLookups.length,
        total_matched: totalMatched,
      },
    });
  }

  return NextResponse.json(
    {
      total_requested: normalizedLookups.length,
      total_matched: totalMatched,
      credits_charged: creditsCharged,
      results,
    },
    {
      status: 200,
      headers: getCorsHeaders({
        ...getCreditHeaders({
          limit: quota.limit,
          remaining: remainingAfter,
          charged: creditsCharged,
        }),
        'X-SalesAutonomy-Tenant': tenant.tenantId,
      }),
    },
  );
}
