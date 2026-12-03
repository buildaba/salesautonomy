import { NextRequest, NextResponse } from 'next/server';
import { resolveTenantContext, logTenantApiUsage } from '@/lib/tenant-auth';
import {
  fetchTenantAccounts,
  type EntityAccountRecord,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toAccountsCsv(rows: EntityAccountRecord[]): string {
  const headers = [
    'account_id',
    'parent_company',
    'domain',
    'hq_city',
    'hq_state',
    'location_count',
    'vertical',
    'priority_score',
    'raw_fact',
    'fit_rule_passed',
    'source_url',
    'confidence_status',
    'last_checked_at',
    'team_page_url',
    'target_buyer_titles',
    'custom_fit_fields_json',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.account_id,
        r.parent_company,
        r.domain,
        r.hq_city,
        r.hq_state,
        r.location_count,
        r.vertical,
        r.priority_score,
        r.raw_fact,
        r.fit_rule_passed,
        r.source_url,
        r.confidence_status,
        r.last_checked_at,
        r.enrichment_ready.team_page_url,
        r.enrichment_ready.target_buyer_titles.join(' | '),
        JSON.stringify(r.custom_fit_fields),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}

/**
 * GET /api/v1/accounts (and /api/v1/signals)
 * Pure corporate entity intelligence REST API scoped by client API key.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return NextResponse.json({ status: 'error', error: auth.error }, { status: auth.status });
  }

  const { tenant } = auth;
  const { searchParams } = new URL(req.url);
  const vertical =
    (searchParams.get('vertical') || searchParams.get('engine'))?.trim().toUpperCase() || null;
  const state = searchParams.get('state')?.trim().toUpperCase() || null;
  const minScore = Number(searchParams.get('min_score') ?? searchParams.get('min_urgency') ?? '0');
  const query = searchParams.get('q')?.trim() || null;
  const since = searchParams.get('since')?.trim() || null;
  const limit = Math.max(1, Number(searchParams.get('limit') ?? '25'));
  const format = searchParams.get('format')?.trim().toLowerCase() || 'json';

  const { source, accounts } = await fetchTenantAccounts(tenant, {
    vertical,
    state,
    minScore: Number.isFinite(minScore) ? minScore : 0,
    query,
    since,
    limit,
  });

  void logTenantApiUsage({
    tenant,
    endpoint: new URL(req.url).pathname,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { returned: accounts.length, format, source, state, vertical },
  });

  if (format === 'csv') {
    const csv = toAccountsCsv(accounts);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="salesautonomy_accounts.csv"',
        'X-SalesAutonomy-Tenant': tenant.tenantId,
        'X-SalesAutonomy-Data-Source': source,
      },
    });
  }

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
        plan_tier: tenant.planTier,
        allowed_verticals: tenant.allowedVerticals,
        allowed_states: tenant.allowedStates,
      },
      filters: { vertical: vertical ?? 'ALL', state: state ?? 'ALL', since, q: query, limit },
      total_returned: accounts.length,
      accounts,
      signals: accounts,
    },
    {
      headers: {
        'X-SalesAutonomy-Tenant': tenant.tenantId,
        'X-SalesAutonomy-Data-Source': source,
      },
    },
  );
}

/**
 * POST /api/v1/accounts (and /api/v1/signals)
 * Supports JSON body queries for Clay HTTP enrichments and webhook automation.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);

  if (!auth.ok) {
    return NextResponse.json({ status: 'error', error: auth.error }, { status: auth.status });
  }

  const { tenant } = auth;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const vertical =
      typeof body.vertical === 'string' && body.vertical.trim()
        ? body.vertical.trim().toUpperCase()
        : null;
    const state =
      typeof body.state === 'string' && body.state.trim()
        ? body.state.trim().toUpperCase()
        : null;
    const query = typeof body.q === 'string' && body.q.trim() ? body.q.trim() : null;
    const since = typeof body.since === 'string' && body.since.trim() ? body.since.trim() : null;
    const minScore = Number(body.min_score ?? 0);
    const limit = Math.max(1, Number(body.limit ?? 25));

    const { source, accounts } = await fetchTenantAccounts(tenant, {
      vertical,
      state,
      minScore: Number.isFinite(minScore) ? minScore : 0,
      query,
      since,
      limit,
    });

    void logTenantApiUsage({
      tenant,
      endpoint: new URL(req.url).pathname,
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: { returned: accounts.length, source, action: body.action || 'query_accounts' },
    });

    return NextResponse.json({
      status: 'ok',
      data_posture: 'pure_corporate_entity_only',
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
        mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
        data_source: source,
      },
      total_returned: accounts.length,
      accounts,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        status: 'error',
        error: err instanceof Error ? err.message : 'Invalid JSON request body',
      },
      { status: 400 },
    );
  }
}
