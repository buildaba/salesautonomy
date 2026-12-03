import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantHeaders,
  createAuthErrorResponse,
  createCorsPreflightResponse,
  logTenantApiUsage,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import {
  batchLookupTenantAccounts,
  lookupTenantAccount,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/accounts/lookup
 * Exact O(1) entity lookup by domain, external_account_id, EIN, NPI, or USDOT.
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const auth = await resolveTenantContext(req);
  if (!auth.ok) {
    return createAuthErrorResponse(auth);
  }

  const { tenant } = auth;
  const { searchParams, pathname } = new URL(req.url);

  const domain = searchParams.get('domain')?.trim() || null;
  const externalAccountId =
    (searchParams.get('external_account_id') || searchParams.get('account_id'))?.trim() || null;
  const ein = searchParams.get('ein')?.trim() || null;
  const npi = searchParams.get('npi')?.trim() || null;
  const usdot = searchParams.get('usdot')?.trim() || null;

  if (!domain && !externalAccountId && !ein && !npi && !usdot) {
    return NextResponse.json(
      {
        status: 'error',
        error:
          'Pass at least one lookup key: domain, external_account_id, ein, npi, or usdot.',
      },
      {
        status: 400,
        headers: buildTenantHeaders(tenant, tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live'),
      },
    );
  }

  const result = await lookupTenantAccount(tenant, {
    domain,
    externalAccountId,
    ein,
    npi,
    usdot,
  });

  void logTenantApiUsage({
    tenant,
    endpoint: pathname,
    method: 'GET',
    statusCode: 200,
    responseMs: Date.now() - startedAt,
    metadata: { found: result.found, source: result.source },
  });

  return NextResponse.json(
    {
      status: 'ok',
      api_version: '2026.12-v1',
      data_posture: 'pure_corporate_entity_only',
      found: result.found,
      account: result.account,
      workspace: {
        tenant_id: tenant.tenantId,
        organization: tenant.organizationName,
        mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
        data_source: result.source,
      },
    },
    {
      status: 200,
      headers: buildTenantHeaders(tenant, result.source),
    },
  );
}

/**
 * POST /api/v1/accounts/lookup
 * Supports single lookup ({ domain, ein, npi, usdot, external_account_id })
 * or batch lookup ({ domains: string[] }, max 100) for Clay, n8n, and CRM enrichment.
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

    if (Array.isArray(body.domains)) {
      if (body.domains.length === 0) {
        return NextResponse.json(
          { status: 'error', error: 'Provide at least 1 domain in the domains array.' },
          {
            status: 400,
            headers: buildTenantHeaders(
              tenant,
              tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
            ),
          },
        );
      }

      if (body.domains.length > 100) {
        return NextResponse.json(
          {
            status: 'error',
            error: 'Batch lookup accepts up to 100 domains per request. Split larger lists into batches.',
          },
          {
            status: 400,
            headers: buildTenantHeaders(
              tenant,
              tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
            ),
          },
        );
      }

      const rawDomains = body.domains.map((item) => (typeof item === 'string' ? item : ''));
      const batch = await batchLookupTenantAccounts(tenant, rawDomains);

      void logTenantApiUsage({
        tenant,
        endpoint: pathname,
        method: 'POST',
        statusCode: 200,
        responseMs: Date.now() - startedAt,
        metadata: {
          mode: 'batch',
          requested: batch.total_requested,
          matched: batch.total_matched,
          source: batch.source,
        },
      });

      return NextResponse.json(
        {
          status: 'ok',
          api_version: '2026.12-v1',
          data_posture: 'pure_corporate_entity_only',
          mode: 'batch',
          total_requested: batch.total_requested,
          total_matched: batch.total_matched,
          matched: batch.matched,
          unmatched: batch.unmatched,
          ...(batch.invalid_inputs.length > 0 ? { invalid_inputs: batch.invalid_inputs } : {}),
          workspace: {
            tenant_id: tenant.tenantId,
            organization: tenant.organizationName,
            mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
            data_source: batch.source,
          },
        },
        {
          status: 200,
          headers: buildTenantHeaders(tenant, batch.source),
        },
      );
    }

    const domain = typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim() : null;
    const externalAccountId =
      typeof (body.external_account_id ?? body.account_id) === 'string' &&
      String(body.external_account_id ?? body.account_id).trim()
        ? String(body.external_account_id ?? body.account_id).trim()
        : null;
    const ein = typeof body.ein === 'string' && body.ein.trim() ? body.ein.trim() : null;
    const npi = typeof body.npi === 'string' && body.npi.trim() ? body.npi.trim() : null;
    const usdot = typeof body.usdot === 'string' && body.usdot.trim() ? body.usdot.trim() : null;

    if (!domain && !externalAccountId && !ein && !npi && !usdot) {
      return NextResponse.json(
        {
          status: 'error',
          error:
            'Pass { "domain": "..." }, { "domains": ["..."] }, or one of ein, npi, usdot, external_account_id.',
        },
        {
          status: 400,
          headers: buildTenantHeaders(
            tenant,
            tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
          ),
        },
      );
    }

    const result = await lookupTenantAccount(tenant, {
      domain,
      externalAccountId,
      ein,
      npi,
      usdot,
    });

    void logTenantApiUsage({
      tenant,
      endpoint: pathname,
      method: 'POST',
      statusCode: 200,
      responseMs: Date.now() - startedAt,
      metadata: { mode: 'single', found: result.found, source: result.source },
    });

    return NextResponse.json(
      {
        status: 'ok',
        api_version: '2026.12-v1',
        data_posture: 'pure_corporate_entity_only',
        mode: 'single',
        found: result.found,
        account: result.account,
        workspace: {
          tenant_id: tenant.tenantId,
          organization: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: result.source,
        },
      },
      {
        status: 200,
        headers: buildTenantHeaders(tenant, result.source),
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
