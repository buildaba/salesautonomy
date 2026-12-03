import { NextRequest, NextResponse } from 'next/server';
import {
  getAllCanonicalVaultSignals,
  type CanonicalSignalDelta,
} from '../../../../../services/compliance-engine';
import {
  resolveTenantContext,
  logTenantApiUsage,
  maskEmail,
  maskPhone,
  isVerticalAllowed,
  isStateAllowed,
  type TenantContext,
} from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

function formatApiAccount(signal: CanonicalSignalDelta, tenant: TenantContext) {
  const canUnmask = tenant.canUnmaskContacts;
  const buyers = signal.buying_committee
    .filter((c) => !c.is_third_party_preparer && !c.suppressed_opt_out)
    .map((c) => ({
      full_name: c.full_name,
      job_title: c.job_title,
      buying_role: c.buying_role,
      work_email: canUnmask ? c.work_email : maskEmail(c.work_email),
      direct_phone: canUnmask ? c.direct_phone : maskPhone(c.direct_phone),
      email_verification_status: c.email_verification_status,
      is_unmasked: canUnmask,
    }));

  return {
    account_id: signal.id,
    vertical: signal.vertical_engine,
    company_name: signal.entity.canonical_name,
    domain: signal.entity.primary_domain,
    city: signal.facility.city,
    state: signal.facility.state,
    employee_count: signal.entity.employee_count_exact,
    priority_score: signal.urgency.urgency_score,
    change_type: signal.signal_category,
    change_summary: signal.signal_title,
    why_they_qualify: signal.signal_summary,
    source_url: signal.provenance.source_url,
    source_system: signal.provenance.source_system,
    last_checked_at: signal.provenance.extract_date,
    decision_makers: buyers,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toAccountsCsv(rows: ReturnType<typeof formatApiAccount>[]): string {
  const headers = [
    'account_id',
    'company_name',
    'domain',
    'city',
    'state',
    'vertical',
    'priority_score',
    'change_type',
    'why_they_qualify',
    'source_url',
    'last_checked_at',
    'primary_contact_name',
    'primary_contact_title',
    'primary_contact_email',
    'primary_contact_phone',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    const primary = r.decision_makers[0];
    lines.push(
      [
        r.account_id,
        r.company_name,
        r.domain,
        r.city,
        r.state,
        r.vertical,
        r.priority_score,
        r.change_type,
        r.why_they_qualify,
        r.source_url,
        r.last_checked_at,
        primary?.full_name ?? '',
        primary?.job_title ?? '',
        primary?.work_email ?? '',
        primary?.direct_phone ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}

function filterTenantSignals(
  tenant: TenantContext,
  filters: {
    vertical: string | null;
    state: string | null;
    minScore: number;
    query: string | null;
    since: string | null;
    limit: number;
  },
) {
  const all = getAllCanonicalVaultSignals()
    .filter(
      (s) =>
        isVerticalAllowed(tenant, s.vertical_engine) &&
        (isStateAllowed(tenant, s.facility.state) || isStateAllowed(tenant, s.entity.hq_state)),
    )
    .filter((s) => !filters.vertical || s.vertical_engine.toUpperCase().includes(filters.vertical))
    .filter(
      (s) =>
        !filters.state ||
        filters.state === 'ALL' ||
        s.facility.state.toUpperCase() === filters.state ||
        s.entity.hq_state?.toUpperCase() === filters.state,
    )
    .filter((s) => !Number.isFinite(filters.minScore) || s.urgency.urgency_score >= filters.minScore)
    .filter((s) => !filters.since || s.provenance.extract_date >= filters.since)
    .filter((s) => {
      if (!filters.query) return true;
      const hay = [
        s.entity.canonical_name,
        s.entity.primary_domain,
        s.facility.city,
        s.facility.state,
        s.signal_title,
        s.signal_summary,
        s.signal_category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(filters.query);
    });

  const cap = tenant.isSandbox ? Math.min(filters.limit, 10) : Math.min(filters.limit, 100);
  return all.slice(0, cap);
}

/**
 * GET /api/v1/accounts (and /api/v1/signals)
 * Multi-tenant REST API scoped by client API key (`x-api-key` or `Authorization: Bearer`).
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
  const query = searchParams.get('q')?.trim().toLowerCase() || null;
  const since = searchParams.get('since')?.trim() || null;
  const limit = Math.max(1, Number(searchParams.get('limit') ?? '25'));
  const format = searchParams.get('format')?.trim().toLowerCase() || 'json';

  const matched = filterTenantSignals(tenant, {
    vertical,
    state,
    minScore,
    query,
    since,
    limit,
  });

  const accounts = matched.map((s) => formatApiAccount(s, tenant));

  void logTenantApiUsage({
    tenant,
    endpoint: new URL(req.url).pathname,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { returned: accounts.length, format, state, vertical },
  });

  if (format === 'csv') {
    const csv = toAccountsCsv(accounts);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="salesautonomy_accounts.csv"',
        'X-SalesAutonomy-Tenant': tenant.tenantId,
        'X-SalesAutonomy-Mode': tenant.isSandbox ? 'sandbox_preview' : 'live_client',
      },
    });
  }

  return NextResponse.json(
    {
      status: 'ok',
      api_version: '2026.12-v1',
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
        mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
        plan_tier: tenant.planTier,
        contacts_unmasked: tenant.canUnmaskContacts,
        allowed_verticals: tenant.allowedVerticals,
        allowed_states: tenant.allowedStates,
      },
      filters: { vertical: vertical ?? 'ALL', state: state ?? 'ALL', since, q: query, limit },
      total_returned: accounts.length,
      accounts,
      // Backwards-compatible alias for any callers reading `signals`
      signals: accounts,
    },
    {
      headers: {
        'X-SalesAutonomy-Tenant': tenant.tenantId,
        'X-SalesAutonomy-Mode': tenant.isSandbox ? 'sandbox_preview' : 'live_client',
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
    const query =
      typeof body.q === 'string' && body.q.trim() ? body.q.trim().toLowerCase() : null;
    const since = typeof body.since === 'string' && body.since.trim() ? body.since.trim() : null;
    const minScore = Number(body.min_score ?? 0);
    const limit = Math.max(1, Number(body.limit ?? 25));

    const matched = filterTenantSignals(tenant, {
      vertical,
      state,
      minScore,
      query,
      since,
      limit,
    });
    const accounts = matched.map((s) => formatApiAccount(s, tenant));

    void logTenantApiUsage({
      tenant,
      endpoint: new URL(req.url).pathname,
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: { returned: accounts.length, action: body.action || 'query_accounts' },
    });

    return NextResponse.json({
      status: 'ok',
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
        mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
        contacts_unmasked: tenant.canUnmaskContacts,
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
