import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  createCorsPreflightResponse,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import {
  fetchTenantAccounts,
  fetchTenantAccountsForCsv,
  toAccountsCsv,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

const DEPRECATION_HEADERS: Record<string, string> = {
  Deprecation: 'true',
  Link: '</api/v1/accounts>; rel="successor-version"',
};

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/vault (DEPRECATED — succeeded by /api/v1/accounts)
 *
 * Security-hardened compatibility route:
 * - Requires resolveTenantContext(req) (returns 401 on invalid keys, 400 on ?api_key=, 429 on quota/rate limits).
 * - Returns strictly pure corporate entity accounts (zero personal PII, zero buying_committee emails/phones).
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);
  if (!auth.ok) {
    return createAuthErrorResponse(auth, DEPRECATION_HEADERS);
  }

  const { tenant } = auth;
  const { searchParams } = new URL(req.url);
  const vertical =
    (
      searchParams.get('vertical') ||
      searchParams.get('engine') ||
      searchParams.get('vertical_engine')
    )
      ?.trim()
      .toUpperCase() || null;
  const state = searchParams.get('state')?.trim().toUpperCase() || null;
  const minScore = Number(searchParams.get('min_score') ?? searchParams.get('min_urgency') ?? '0');
  const query = searchParams.get('q')?.trim() || null;
  const cursor = searchParams.get('cursor')?.trim() || null;
  const limitParam = searchParams.get('limit');
  const format = searchParams.get('format')?.trim().toLowerCase() || 'json';

  if (format === 'csv') {
    const csvLimit = limitParam ? Math.max(1, Number(limitParam)) : 5000;
    const { source, accounts } = await fetchTenantAccountsForCsv(tenant, {
      vertical,
      state,
      minScore: Number.isFinite(minScore) ? minScore : 0,
      query,
      cursor,
      limit: Number.isFinite(csvLimit) ? csvLimit : 5000,
    });

    const csv = toAccountsCsv(accounts);

    void logTenantApiUsage({
      tenant,
      endpoint: '/api/vault',
      method: 'GET',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: { deprecated_route: true, format: 'csv', returned: accounts.length, source },
    });

    return new NextResponse(csv, {
      status: 200,
      headers: buildTenantHeaders(tenant, source, {
        ...DEPRECATION_HEADERS,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="salesautonomy_accounts.csv"',
        'Cache-Control': 'no-store',
      }),
    });
  }

  const limit = limitParam ? Math.max(1, Number(limitParam)) : 25;
  const page = await fetchTenantAccounts(tenant, {
    vertical,
    state,
    minScore: Number.isFinite(minScore) ? minScore : 0,
    query,
    cursor,
    limit: Number.isFinite(limit) ? limit : 25,
  });

  void logTenantApiUsage({
    tenant,
    endpoint: '/api/vault',
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { deprecated_route: true, format: 'json', returned: page.accounts.length, source: page.source },
  });

  return NextResponse.json(
    {
      status: 'ok',
      deprecated: true,
      successor: '/api/v1/accounts',
      notice:
        '/api/vault is deprecated and now serves pure corporate entity accounts only. Switch to /api/v1/accounts and /api/mcp.',
      data_posture: 'pure_corporate_entity_only',
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
        mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
        data_source: page.source,
      },
      total_returned: page.accounts.length,
      next_cursor: page.next_cursor,
      has_more: page.has_more,
      accounts: page.accounts,
    },
    {
      status: 200,
      headers: buildTenantHeaders(tenant, page.source, DEPRECATION_HEADERS),
    },
  );
}

/**
 * POST /api/vault (DEPRECATED — succeeded by /api/v1/accounts and /api/mcp)
 * Requires tenant auth and returns strictly pure corporate entity accounts (zero personal PII).
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);
  if (!auth.ok) {
    return createAuthErrorResponse(auth, DEPRECATION_HEADERS);
  }

  const { tenant } = auth;

  try {
    const body = (await req.json()) as Record<string, unknown>;

    if (body.jsonrpc === '2.0' || typeof body.method === 'string') {
      return NextResponse.json(
        {
          status: 'error',
          deprecated: true,
          successor: '/api/mcp',
          error: 'MCP JSON-RPC requests moved to POST /api/mcp.',
        },
        {
          status: 410,
          headers: buildTenantHeaders(
            tenant,
            tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
            {
              Deprecation: 'true',
              Link: '</api/mcp>; rel="successor-version"',
            },
          ),
        },
      );
    }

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
    const query = typeof body.q === 'string' && body.q.trim() ? body.q.trim() : null;
    const cursor =
      typeof body.cursor === 'string' && body.cursor.trim() ? body.cursor.trim() : null;
    const minScore = Number(body.min_score ?? body.min_urgency ?? 0);
    const limit = Math.max(1, Number(body.limit ?? 25));

    const page = await fetchTenantAccounts(tenant, {
      vertical,
      state,
      query,
      cursor,
      minScore: Number.isFinite(minScore) ? minScore : 0,
      limit: Number.isFinite(limit) ? limit : 25,
    });

    void logTenantApiUsage({
      tenant,
      endpoint: '/api/vault',
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: { deprecated_route: true, returned: page.accounts.length, source: page.source },
    });

    return NextResponse.json(
      {
        status: 'ok',
        deprecated: true,
        successor: '/api/v1/accounts',
        data_posture: 'pure_corporate_entity_only',
        workspace: {
          tenant_id: tenant.tenantId,
          organization: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: page.source,
        },
        total_returned: page.accounts.length,
        next_cursor: page.next_cursor,
        has_more: page.has_more,
        accounts: page.accounts,
      },
      {
        status: 200,
        headers: buildTenantHeaders(tenant, page.source, DEPRECATION_HEADERS),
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
        headers: buildTenantHeaders(
          tenant,
          tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
          DEPRECATION_HEADERS,
        ),
      },
    );
  }
}
