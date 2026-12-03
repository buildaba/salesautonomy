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
  fetchTenantSyncChanges,
  isEtagMatch,
  toSyncChangesCsv,
} from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/sync/changes
 * Cursor-based Monday change feed for incremental polling (after_cursor) or latest snapshot.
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

  const since = searchParams.get('since')?.trim() || null;
  const afterCursorRaw = searchParams.get('after_cursor')?.trim() || null;
  const eventType = searchParams.get('event_type')?.trim() || null;
  const runId = searchParams.get('run_id')?.trim() || null;
  const state = searchParams.get('state')?.trim().toUpperCase() || null;
  const limitRaw = searchParams.get('limit');
  const format = searchParams.get('format')?.trim().toLowerCase() || 'json';
  const ifNoneMatch = req.headers.get('if-none-match');

  let afterCursor: number | null = null;
  if (afterCursorRaw !== null) {
    if (!/^\d+$/.test(afterCursorRaw)) {
      return NextResponse.json(
        {
          status: 'error',
          error: 'after_cursor must be a non-negative integer cursor_id.',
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
    afterCursor = Number(afterCursorRaw);
  }

  const limit = limitRaw ? Math.max(1, Number(limitRaw)) : 50;

  const page = await fetchTenantSyncChanges(tenant, {
    since,
    afterCursor,
    eventType,
    runId,
    state,
    limit: Number.isFinite(limit) ? limit : 50,
  });

  if (format === 'csv') {
    const csv = toSyncChangesCsv(page.events);
    const etag = computeEtag(csv);

    if (isEtagMatch(ifNoneMatch, etag)) {
      void logTenantApiUsage({
        tenant,
        endpoint: parsedUrl.pathname,
        method: 'GET',
        statusCode: 304,
        responseMs: Date.now() - startedAt,
        metadata: { format: 'csv', source: page.source, not_modified: true },
      });

      return new NextResponse(null, {
        status: 304,
        headers: buildTenantHeaders(tenant, page.source, {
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
      metadata: { format: 'csv', returned: page.events.length, source: page.source },
    });

    return new NextResponse(csv, {
      status: 200,
      headers: buildTenantHeaders(tenant, page.source, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="salesautonomy_sync_changes.csv"',
        ETag: etag,
        'Cache-Control': 'private, no-cache',
        'X-Next-Cursor': page.next_cursor ?? '',
      }),
    });
  }

  const etag = computeEtag({
    tenantId: tenant.tenantId,
    source: page.source,
    next_cursor: page.next_cursor,
    has_more: page.has_more,
    events: page.events,
  });

  if (isEtagMatch(ifNoneMatch, etag)) {
    void logTenantApiUsage({
      tenant,
      endpoint: parsedUrl.pathname,
      method: 'GET',
      statusCode: 304,
      responseMs: Date.now() - startedAt,
      metadata: { format: 'json', source: page.source, not_modified: true },
    });

    return new NextResponse(null, {
      status: 304,
      headers: buildTenantHeaders(tenant, page.source, {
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
      format: 'json',
      returned: page.events.length,
      after_cursor: afterCursor,
      next_cursor: page.next_cursor,
      source: page.source,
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
      filters: {
        since,
        after_cursor: afterCursor,
        event_type: eventType,
        run_id: runId,
        state: state ?? 'ALL',
        limit: Number.isFinite(limit) ? limit : 50,
      },
      cursor_direction: page.cursor_direction,
      total_returned: page.events.length,
      next_cursor: page.next_cursor,
      has_more: page.has_more,
      events: page.events,
    },
    {
      status: 200,
      headers: buildTenantHeaders(tenant, page.source, {
        ETag: etag,
        'Cache-Control': 'private, no-cache',
      }),
    },
  );
}
