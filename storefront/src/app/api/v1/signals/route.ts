import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  createCorsPreflightResponse,
  getCreditHeaders,
  getTenantUsageSummary,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import {
  computeEtag,
  fetchTenantAccounts,
  fetchTenantAccountsForCsv,
  isEtagMatch,
  toAccountsCsv,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/accounts (and /api/v1/signals)
 * Pure corporate entity intelligence REST API scoped by client API key.
 * Supports SQL-filtered search, keyset cursor pagination, ETag caching, and full CSV export.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return createAuthErrorResponse(auth);
  }

  const { tenant } = auth;
  const parsedUrl = new URL(req.url);
  const { searchParams } = parsedUrl;

  const vertical =
    (searchParams.get('vertical') || searchParams.get('engine'))?.trim().toUpperCase() || null;
  const state = searchParams.get('state')?.trim().toUpperCase() || null;
  const domain = searchParams.get('domain')?.trim() || null;
  const recordStatus = searchParams.get('record_status')?.trim().toLowerCase() || null;
  const minScoreRaw = searchParams.get('min_score') ?? searchParams.get('min_urgency') ?? '0';
  const minScore = Number(minScoreRaw);
  const query = searchParams.get('q')?.trim() || null;
  const since = searchParams.get('since')?.trim() || null;
  const updatedSince = searchParams.get('updated_since')?.trim() || null;
  const cursor = searchParams.get('cursor')?.trim() || null;
  const offsetParam = searchParams.get('offset');
  const parsedOffset =
    offsetParam !== null && offsetParam.trim() !== '' ? Math.max(0, Number(offsetParam)) : undefined;
  const offset = parsedOffset !== undefined && Number.isFinite(parsedOffset) ? parsedOffset : undefined;
  const limitParam = searchParams.get('limit');
  const format = searchParams.get('format')?.trim().toLowerCase() || 'json';
  const ifNoneMatch = req.headers.get('if-none-match');
  const usage = await getTenantUsageSummary(tenant);
  const creditHeaders = getCreditHeaders({
    limit: usage.limit,
    remaining: usage.remaining,
    charged: 0,
  });

  if (format === 'csv') {
    const csvLimit = limitParam ? Math.max(1, Number(limitParam)) : 5000;
    const { source, accounts, truncated } = await fetchTenantAccountsForCsv(tenant, {
      vertical,
      state,
      domain,
      recordStatus,
      minScore: Number.isFinite(minScore) ? minScore : 0,
      query,
      since,
      updatedSince,
      cursor,
      limit: Number.isFinite(csvLimit) ? csvLimit : 5000,
    });

    const csv = toAccountsCsv(accounts);
    const etag = computeEtag(csv);

    if (isEtagMatch(ifNoneMatch, etag)) {
      void logTenantApiUsage({
        tenant,
        endpoint: parsedUrl.pathname,
        method: 'GET',
        statusCode: 304,
        responseMs: Date.now() - startedAt,
        metadata: { format: 'csv', source, not_modified: true, credits_charged: 0 },
      });

      return new NextResponse(null, {
        status: 304,
        headers: buildTenantHeaders(tenant, source, {
          ...creditHeaders,
          ETag: etag,
          'Cache-Control': 'private, no-cache',
        }),
      });
    }

    void logTenantApiUsage({
      tenant,
      endpoint: parsedUrl.pathname,
      method: 'GET',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: {
        returned: accounts.length,
        format: 'csv',
        source,
        state,
        vertical,
        truncated,
        credits_charged: 0,
      },
    });

    return new NextResponse(csv, {
      status: 200,
      headers: buildTenantHeaders(tenant, source, {
        ...creditHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="salesautonomy_accounts.csv"',
        ETag: etag,
        'Cache-Control': 'private, no-cache',
        'X-Export-Count': String(accounts.length),
        'X-Export-Truncated': String(truncated),
      }),
    });
  }

  const requestedLimit = limitParam ? Math.max(1, Number(limitParam)) : 25;
  const page = await fetchTenantAccounts(tenant, {
    vertical,
    state,
    domain,
    recordStatus,
    minScore: Number.isFinite(minScore) ? minScore : 0,
    query,
    since,
    updatedSince,
    cursor,
    offset,
    limit: Number.isFinite(requestedLimit) ? requestedLimit : 25,
  });

  const responsePayload = {
    status: 'ok',
    api_version: '2026.12-v1',
    data_posture: 'pure_corporate_entity_only',
    workspace: {
      tenant_id: tenant.tenantId,
      organization: tenant.organizationName,
      mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
      data_source: page.source,
      plan_tier: tenant.planTier,
      allowed_verticals: tenant.allowedVerticals,
      allowed_states: tenant.allowedStates,
    },
    filters: {
      vertical: vertical ?? 'ALL',
      state: state ?? 'ALL',
      domain,
      record_status: recordStatus ?? 'ALL',
      min_score: Number.isFinite(minScore) ? minScore : 0,
      since,
      updated_since: updatedSince,
      q: query,
      cursor,
      offset: page.offset,
      limit: page.limit,
    },
    pagination: {
      total: page.total,
      offset: page.offset,
      limit: page.limit,
      next_offset: page.next_offset,
      next_cursor: page.next_cursor,
      has_more: page.has_more,
    },
    total_returned: page.accounts.length,
    next_cursor: page.next_cursor,
    has_more: page.has_more,
    accounts: page.accounts,
    signals: page.accounts,
  };

  const etag = computeEtag({
    tenantId: tenant.tenantId,
    source: page.source,
    offset: page.offset,
    total: page.total,
    next_cursor: page.next_cursor,
    has_more: page.has_more,
    accounts: page.accounts,
  });

  if (isEtagMatch(ifNoneMatch, etag)) {
    void logTenantApiUsage({
      tenant,
      endpoint: parsedUrl.pathname,
      method: 'GET',
      statusCode: 304,
      responseMs: Date.now() - startedAt,
      metadata: { format: 'json', source: page.source, not_modified: true, credits_charged: 0 },
    });

    return new NextResponse(null, {
      status: 304,
      headers: buildTenantHeaders(tenant, page.source, {
        ...creditHeaders,
        ETag: etag,
        'Cache-Control': 'private, no-cache',
      }),
    });
  }

  void logTenantApiUsage({
    tenant,
    endpoint: parsedUrl.pathname,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: {
      returned: page.accounts.length,
      format: 'json',
      source: page.source,
      state,
      vertical,
      offset: page.offset,
      has_more: page.has_more,
      credits_charged: 0,
    },
  });

  return NextResponse.json(responsePayload, {
    status: 200,
    headers: buildTenantHeaders(tenant, page.source, {
      ...creditHeaders,
      ETag: etag,
      'Cache-Control': 'private, no-cache',
    }),
  });
}

/**
 * POST /api/v1/accounts (and /api/v1/signals)
 * Supports JSON body queries for Clay HTTP enrichments, n8n, and custom sync jobs.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return createAuthErrorResponse(auth);
  }

  const { tenant } = auth;
  const pathname = new URL(req.url).pathname;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const vertical =
      typeof (body.vertical ?? body.engine) === 'string' &&
      String(body.vertical ?? body.engine).trim()
        ? String(body.vertical ?? body.engine)
            .trim()
            .toUpperCase()
        : null;
    const state =
      typeof body.state === 'string' && body.state.trim()
        ? body.state.trim().toUpperCase()
        : null;
    const domain =
      typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim() : null;
    const recordStatus =
      typeof body.record_status === 'string' && body.record_status.trim()
        ? body.record_status.trim().toLowerCase()
        : null;
    const query = typeof body.q === 'string' && body.q.trim() ? body.q.trim() : null;
    const since = typeof body.since === 'string' && body.since.trim() ? body.since.trim() : null;
    const updatedSince =
      typeof body.updated_since === 'string' && body.updated_since.trim()
        ? body.updated_since.trim()
        : null;
    const cursor =
      typeof body.cursor === 'string' && body.cursor.trim() ? body.cursor.trim() : null;
    const rawOffset = body.offset !== undefined && body.offset !== null ? Number(body.offset) : undefined;
    const offset =
      rawOffset !== undefined && Number.isFinite(rawOffset) && rawOffset >= 0
        ? Math.floor(rawOffset)
        : undefined;
    const minScore = Number(body.min_score ?? body.min_urgency ?? 0);
    const limit = Math.max(1, Number(body.limit ?? 25));

    const [usage, page] = await Promise.all([
      getTenantUsageSummary(tenant),
      fetchTenantAccounts(tenant, {
        vertical,
        state,
        domain,
        recordStatus,
        minScore: Number.isFinite(minScore) ? minScore : 0,
        query,
        since,
        updatedSince,
        cursor,
        offset,
        limit: Number.isFinite(limit) ? limit : 25,
      }),
    ]);

    void logTenantApiUsage({
      tenant,
      endpoint: pathname,
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: {
        returned: page.accounts.length,
        source: page.source,
        offset: page.offset,
        has_more: page.has_more,
        credits_charged: 0,
        action: body.action || 'query_accounts',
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
          data_source: page.source,
        },
        pagination: {
          total: page.total,
          offset: page.offset,
          limit: page.limit,
          next_offset: page.next_offset,
          next_cursor: page.next_cursor,
          has_more: page.has_more,
        },
        total_returned: page.accounts.length,
        next_cursor: page.next_cursor,
        has_more: page.has_more,
        accounts: page.accounts,
        signals: page.accounts,
      },
      {
        status: 200,
        headers: buildTenantHeaders(tenant, page.source, {
          ...getCreditHeaders({
            limit: usage.limit,
            remaining: usage.remaining,
            charged: 0,
          }),
        }),
      },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: 'error',
        error: err instanceof Error ? err.message : 'Send a valid JSON request body.',
      },
      {
        status: 400,
        headers: buildTenantHeaders(tenant, tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live'),
      },
    );
  }
}
