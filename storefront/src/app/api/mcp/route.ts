import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantHeaders,
  createCorsPreflightResponse,
  getCorsHeaders,
  logTenantApiUsage,
  resolvePublicOrigin,
  resolveTenantContext,
} from '@/lib/tenant-auth';
import {
  countTenantAccounts,
  fetchTenantAccountById,
  fetchTenantAccounts,
  fetchTenantSyncChanges,
  fetchTenantSyncRuns,
  lookupTenantAccount,
} from '@/lib/client-accounts';
import { enforcePublicRateLimit } from '@/lib/security-guard';

export const dynamic = 'force-dynamic';

const MCP_SERVER_INFO = {
  name: 'salesautonomy-mcp',
  version: '2026.12.2',
  protocolVersion: '2025-06-18',
  description:
    'Sales Autonomy multi-tenant MCP server for pure corporate account databases (zero personal PII). Connect with your private client key to search SQL-filtered accounts, inspect dossiers, poll Monday sync changes, check run status, and export filtered CSVs.',
};

const MCP_TOOLS = [
  {
    name: 'list_my_workspace',
    description:
      'Inspect your active Sales Autonomy workspace: scoped verticals, allowed states, custom fit fields, and data source status.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'search_accounts',
    description:
      'Search your private vertical account database by state, keyword, vertical, record status, or priority score with keyset pagination. Returns parent-matched corporate accounts, custom fit fields, source links, and enrichment-ready domains.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter U.S. state code (e.g., TX, FL, OH, IL)',
        },
        query: {
          type: 'string',
          description: 'Optional keyword match across company name, domain, city, raw fact, or fit rule',
        },
        vertical: {
          type: 'string',
          description: 'Optional vertical filter scoped to your workspace',
        },
        record_status: {
          type: 'string',
          enum: ['active', 'acquired', 'closed', 'out_of_fit'],
          description: 'Optional account lifecycle status filter',
        },
        min_score: {
          type: 'number',
          default: 0,
          description: 'Optional minimum priority score from 0 to 100',
        },
        since: {
          type: 'string',
          description: 'Optional ISO timestamp filter for last_checked_at >= since',
        },
        cursor: {
          type: 'string',
          description: 'Optional next_cursor token from a previous search_accounts response',
        },
        limit: {
          type: 'number',
          default: 10,
          description: 'Maximum accounts to return (1 to 50)',
        },
      },
    },
  },
  {
    name: 'get_account_dossier',
    description:
      'Fetch the complete corporate account record and recent Monday events by exact Account ID, normalized domain, EIN, NPI, USDOT, or company name.',
    inputSchema: {
      type: 'object',
      required: ['identifier'],
      properties: {
        identifier: {
          type: 'string',
          description: 'Account ID, domain (e.g., acmehealth.com), EIN/NPI/USDOT, or company name',
        },
      },
    },
  },
  {
    name: 'get_weekly_changes',
    description:
      'Pull cursor-based Monday change logs from the canonical sync outbox: newly added accounts, updates, disqualifications, and detected signals.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter state filter',
        },
        since: {
          type: 'string',
          description: 'Optional ISO date or timestamp filter',
        },
        change_type: {
          type: 'string',
          enum: [
            'account.created',
            'account.updated',
            'account.disqualified',
            'signal.detected',
            'sync.weekly_digest',
          ],
          description: 'Optional canonical event type filter',
        },
        after_cursor: {
          type: 'number',
          description: 'Optional integer cursor_id to fetch only newer events in ascending order',
        },
        limit: {
          type: 'number',
          default: 15,
          description: 'Maximum change events to return (1 to 50)',
        },
      },
    },
  },
  {
    name: 'get_sync_status',
    description:
      'Inspect recent Monday sync runs, QA status, created/updated/disqualified counts, and 7-day signed CSV/Digest download URLs.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          default: 5,
          description: 'Number of recent sync runs to return (1 to 20)',
        },
      },
    },
  },
  {
    name: 'export_filtered_csv',
    description:
      'Generate a ready-to-fetch CSV export URL (or signed Storage URL when unfiltered) and exact matching row count for any state, vertical, score, or keyword filter.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter U.S. state code',
        },
        vertical: {
          type: 'string',
          description: 'Optional vertical filter',
        },
        record_status: {
          type: 'string',
          enum: ['active', 'acquired', 'closed', 'out_of_fit'],
          description: 'Optional lifecycle status filter',
        },
        min_score: {
          type: 'number',
          description: 'Optional minimum priority score (0 to 100)',
        },
        query: {
          type: 'string',
          description: 'Optional keyword filter',
        },
        since: {
          type: 'string',
          description: 'Optional ISO date filter for last_checked_at',
        },
      },
    },
  },
] as const;

const MCP_RESOURCES = [
  {
    uri: 'salesautonomy://workspace/summary',
    name: 'Client Workspace Summary',
    description: 'Active tenant scope, territories, custom fit columns, and entity-only privacy posture.',
    mimeType: 'application/json',
  },
  {
    uri: 'salesautonomy://schema/account-record',
    name: 'Pure Entity Account Field Dictionary',
    description: 'Exact entity fields returned by REST API and MCP tools for HubSpot, Salesforce, and Clay.',
    mimeType: 'application/json',
  },
];

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/mcp
 * Discovery endpoint for Claude, ChatGPT, Cursor, Clay, and internal AI agents.
 */
export async function GET(req: NextRequest) {
  const rl = await enforcePublicRateLimit(req, 'mcp_public', 30, 60_000);
  if (!rl.ok) return rl.response;

  const origin = resolvePublicOrigin(req);

  return NextResponse.json(
    {
      status: 'ok',
      server: MCP_SERVER_INFO,
      data_posture: 'Pure corporate/entity intelligence only (zero personal PII stored or served)',
      transport: 'Streamable HTTP (JSON-RPC 2.0 via POST /api/mcp)',
      auth: {
        header: 'x-api-key (or Authorization: Bearer <key>). Query-string ?api_key= is disabled.',
        sandbox_mode: 'Omit key or pass x-api-key: sa_demo_preview for sandbox sample preview.',
        live_mode: 'Pass your private client key (sa_live_...) to query your scoped Supabase workspace.',
      },
      endpoints: {
        mcp: `${origin}/api/mcp`,
        rest_accounts: `${origin}/api/v1/accounts`,
        rest_accounts_lookup: `${origin}/api/v1/accounts/lookup`,
        rest_sync_changes: `${origin}/api/v1/sync/changes`,
        rest_runs: `${origin}/api/v1/runs`,
        rest_webhooks: `${origin}/api/v1/webhooks`,
        openapi_spec: `${origin}/api/v1/openapi.json`,
        llms_txt: `${origin}/llms.txt`,
      },
      tools: MCP_TOOLS,
      resources: MCP_RESOURCES,
      client_config_example: {
        mcpServers: {
          salesautonomy: {
            url: `${origin}/api/mcp`,
            headers: {
              'x-api-key': 'YOUR_CLIENT_API_KEY',
            },
          },
        },
      },
    },
    { status: 200, headers: getCorsHeaders() },
  );
}

/**
 * POST /api/mcp
 * Multi-tenant JSON-RPC 2.0 MCP Server handler backed by live Supabase tables.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const origin = resolvePublicOrigin(req);
  let rpcId: unknown = null;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    rpcId = body.id ?? null;
    const method = String(body.method || '');
    const params = (body.params as Record<string, unknown>) || {};

    if (
      method === 'initialize' ||
      method === 'notifications/initialized' ||
      method === 'ping' ||
      method === 'tools/list' ||
      method === 'resources/list'
    ) {
      const rl = await enforcePublicRateLimit(req, 'mcp_public', 30, 60_000);
      if (!rl.ok) return rl.response;
    }

    if (method === 'initialize') {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            protocolVersion: MCP_SERVER_INFO.protocolVersion,
            serverInfo: {
              name: MCP_SERVER_INFO.name,
              version: MCP_SERVER_INFO.version,
            },
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
            },
          },
        },
        { headers: getCorsHeaders() },
      );
    }

    if (method === 'notifications/initialized' || method === 'ping') {
      return NextResponse.json(
        { jsonrpc: '2.0', id: rpcId, result: {} },
        { headers: getCorsHeaders() },
      );
    }

    if (method === 'tools/list') {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: rpcId,
          result: { tools: MCP_TOOLS },
        },
        { headers: getCorsHeaders() },
      );
    }

    if (method === 'resources/list') {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: rpcId,
          result: { resources: MCP_RESOURCES },
        },
        { headers: getCorsHeaders() },
      );
    }

    const auth = await resolveTenantContext(req, { requiredScope: 'mcp' });
    if (!auth.ok) {
      const errHeaders: Record<string, string> = getCorsHeaders();
      if (auth.retryAfterSeconds) {
        errHeaders['Retry-After'] = String(Math.ceil(auth.retryAfterSeconds));
      }
      if (auth.rateLimit) {
        errHeaders['X-RateLimit-Limit'] = String(auth.rateLimit.limit);
        errHeaders['X-RateLimit-Remaining'] = String(auth.rateLimit.remaining);
        errHeaders['X-RateLimit-Reset'] = String(auth.rateLimit.resetAt);
      }

      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: auth.status === 429 ? -32005 : -32001, message: auth.error },
        },
        { status: auth.status, headers: errHeaders },
      );
    }

    const { tenant } = auth;

    if (method === 'resources/read') {
      const uri = String(params.uri || '');
      if (uri === 'salesautonomy://workspace/summary') {
        const { source, count } = await countTenantAccounts(tenant, {});
        void logTenantApiUsage({
          tenant,
          endpoint: '/api/mcp',
          method: 'resources/read',
          statusCode: 200,
          responseMs: Date.now() - startedAt,
          metadata: { uri, source },
        });
        return NextResponse.json(
          {
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(
                    {
                      organization: tenant.organizationName,
                      tenant_id: tenant.tenantId,
                      mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
                      data_source: source,
                      data_posture: 'pure_corporate_entity_only',
                      plan_tier: tenant.planTier,
                      allowed_verticals: tenant.allowedVerticals,
                      allowed_states: tenant.allowedStates,
                      total_accounts: count,
                      custom_fit_fields: tenant.customFitFields,
                    },
                    null,
                    2,
                  ),
                },
              ],
            },
          },
          { headers: buildTenantHeaders(tenant, source) },
        );
      }

      if (uri === 'salesautonomy://schema/account-record') {
        return NextResponse.json(
          {
            jsonrpc: '2.0',
            id: rpcId,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(
                    {
                      account_id: 'Stable external ID for idempotent HubSpot/Salesforce/Clay upserts',
                      parent_company: 'Parent-matched corporate operating name',
                      domain: 'Normalized primary corporate website domain',
                      enrichment_ready:
                        'Corporate domain, public leadership page URL, and target buyer titles (zero personal PII)',
                      custom_fit_fields: 'Up to 5 custom-researched vertical qualification columns',
                      raw_fact: 'Observed public fact separated cleanly from qualification judgment',
                      fit_rule_passed: 'Plain-English qualification rule the account matched',
                      source_url: 'Direct public proof URL',
                      confidence_status: 'verified | partial | not_verified',
                      record_status: 'active | acquired | closed | out_of_fit',
                      last_checked_at: 'ISO timestamp when this account was last verified',
                    },
                    null,
                    2,
                  ),
                },
              ],
            },
          },
          {
            headers: buildTenantHeaders(
              tenant,
              tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
            ),
          },
        );
      }
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '');
      const args = (params.arguments as Record<string, unknown>) || {};

      let payload: Record<string, unknown>;
      let dataSource: string = tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live';

      if (toolName === 'list_my_workspace') {
        const [{ source, count }, runsResult] = await Promise.all([
          countTenantAccounts(tenant, {}),
          fetchTenantSyncRuns(tenant, 1),
        ]);
        dataSource = source;
        payload = {
          organization: tenant.organizationName,
          tenant_id: tenant.tenantId,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: source,
          data_posture: 'pure_corporate_entity_only',
          plan_tier: tenant.planTier,
          allowed_verticals: tenant.allowedVerticals,
          allowed_states: tenant.allowedStates,
          accounts_loaded: count,
          custom_fit_fields: tenant.customFitFields,
          latest_sync_run: runsResult.runs[0] || null,
        };
      } else if (toolName === 'search_accounts') {
        const state =
          typeof args.state === 'string' && args.state.trim()
            ? args.state.trim().toUpperCase()
            : null;
        const query =
          typeof args.query === 'string' && args.query.trim() ? args.query.trim() : null;
        const vertical =
          typeof args.vertical === 'string' && args.vertical.trim()
            ? args.vertical.trim().toUpperCase()
            : null;
        const recordStatus =
          typeof args.record_status === 'string' && args.record_status.trim()
            ? args.record_status.trim().toLowerCase()
            : null;
        const since = typeof args.since === 'string' && args.since.trim() ? args.since.trim() : null;
        const cursor =
          typeof args.cursor === 'string' && args.cursor.trim() ? args.cursor.trim() : null;
        const minScore = Number(args.min_score ?? 0);
        const limit = Math.min(tenant.isSandbox ? 10 : 50, Math.max(1, Number(args.limit ?? 10)));

        const page = await fetchTenantAccounts(tenant, {
          state,
          query,
          vertical,
          recordStatus,
          since,
          cursor,
          minScore: Number.isFinite(minScore) ? minScore : 0,
          limit,
        });
        dataSource = page.source;

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: page.source,
          data_posture: 'pure_corporate_entity_only',
          total_returned: page.accounts.length,
          next_cursor: page.next_cursor,
          has_more: page.has_more,
          accounts: page.accounts,
        };
      } else if (toolName === 'get_account_dossier') {
        const rawIdentifier = String(args.identifier || '').trim();
        if (!rawIdentifier) {
          payload = {
            found: false,
            message: 'Pass an Account ID, domain, EIN/NPI/USDOT, or company name in identifier.',
          };
        } else {
          // 1. Exact O(1) lookup by external_account_id, normalized domain, or registry identifier
          const digitsOnly = rawIdentifier.replace(/\D/g, '');
          const exactLookup = await lookupTenantAccount(tenant, {
            externalAccountId: rawIdentifier,
            domain: rawIdentifier,
            ein: /^\d{2}-?\d{7}$/.test(rawIdentifier) ? rawIdentifier : null,
            npi: digitsOnly.length === 10 ? digitsOnly : null,
            usdot: /^\d{5,8}$/.test(rawIdentifier) ? rawIdentifier : null,
          });
          dataSource = exactLookup.source;

          let matchedId = exactLookup.account?.account_id || null;

          // 2. Fallback to SQL-pushed search if caller passed a company name fragment
          if (!matchedId) {
            const searchRes = await fetchTenantAccounts(tenant, {
              query: rawIdentifier,
              limit: 5,
            });
            dataSource = searchRes.source;
            const needle = rawIdentifier.toLowerCase();
            const best =
              searchRes.accounts.find(
                (a) =>
                  a.account_id.toLowerCase() === needle ||
                  (a.domain && a.domain.toLowerCase() === needle) ||
                  a.parent_company.toLowerCase().includes(needle),
              ) || searchRes.accounts[0];
            matchedId = best?.account_id || null;
          }

          if (matchedId) {
            const dossier = await fetchTenantAccountById(tenant, matchedId);
            dataSource = dossier.source;
            payload = {
              found: true,
              workspace: tenant.organizationName,
              mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
              data_source: dossier.source,
              data_posture: 'pure_corporate_entity_only',
              account: dossier.account,
              recent_events: dossier.recent_events,
            };
          } else {
            payload = {
              found: false,
              workspace: tenant.organizationName,
              data_source: dataSource,
              message: `No account matched "${rawIdentifier}" inside workspace "${tenant.organizationName}".`,
            };
          }
        }
      } else if (toolName === 'get_weekly_changes') {
        const state =
          typeof args.state === 'string' && args.state.trim()
            ? args.state.trim().toUpperCase()
            : null;
        const since = typeof args.since === 'string' && args.since.trim() ? args.since.trim() : null;
        const eventType =
          typeof (args.change_type ?? args.event_type) === 'string' &&
          String(args.change_type ?? args.event_type).trim()
            ? String(args.change_type ?? args.event_type).trim()
            : null;
        const afterCursor =
          args.after_cursor !== undefined &&
          args.after_cursor !== null &&
          Number.isFinite(Number(args.after_cursor)) &&
          Number(args.after_cursor) >= 0
            ? Math.floor(Number(args.after_cursor))
            : null;
        const limit = Math.min(tenant.isSandbox ? 10 : 50, Math.max(1, Number(args.limit ?? 15)));

        const page = await fetchTenantSyncChanges(tenant, {
          state,
          since,
          eventType,
          afterCursor,
          limit,
        });
        dataSource = page.source;

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: page.source,
          since: since || 'latest_monday_cycle',
          cursor_direction: page.cursor_direction,
          next_cursor: page.next_cursor,
          has_more: page.has_more,
          total_changes: page.events.length,
          events: page.events,
          changes: page.events,
        };
      } else if (toolName === 'get_sync_status') {
        const limit = Math.min(20, Math.max(1, Number(args.limit ?? 5)));
        const { source, runs } = await fetchTenantSyncRuns(tenant, limit);
        dataSource = source;
        const latest = runs[0] || null;

        payload = {
          workspace: tenant.organizationName,
          tenant_id: tenant.tenantId,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: source,
          latest_run: latest,
          delta_summary: latest
            ? {
                accounts_total: latest.accounts_total,
                accounts_created: latest.accounts_created,
                accounts_updated: latest.accounts_updated,
                accounts_disqualified: latest.accounts_disqualified,
                signals_detected: latest.signals_detected,
                qa_passed: latest.qa_passed,
                status: latest.status,
              }
            : null,
          signed_downloads: latest?.signed_artifacts || {},
          recent_runs: runs,
        };
      } else if (toolName === 'export_filtered_csv') {
        const state =
          typeof args.state === 'string' && args.state.trim()
            ? args.state.trim().toUpperCase()
            : null;
        const vertical =
          typeof args.vertical === 'string' && args.vertical.trim()
            ? args.vertical.trim().toUpperCase()
            : null;
        const recordStatus =
          typeof args.record_status === 'string' && args.record_status.trim()
            ? args.record_status.trim().toLowerCase()
            : null;
        const query =
          typeof args.query === 'string' && args.query.trim() ? args.query.trim() : null;
        const since = typeof args.since === 'string' && args.since.trim() ? args.since.trim() : null;
        const minScore = Number(args.min_score ?? 0);
        const isUnfiltered =
          !state && !vertical && !recordStatus && !query && !since && (!minScore || minScore <= 0);

        const { source, count } = await countTenantAccounts(tenant, {
          state,
          vertical,
          recordStatus,
          query,
          since,
          minScore: Number.isFinite(minScore) ? minScore : 0,
        });
        dataSource = source;

        const qs = new URLSearchParams();
        qs.set('format', 'csv');
        if (state) qs.set('state', state);
        if (vertical) qs.set('vertical', vertical);
        if (recordStatus) qs.set('record_status', recordStatus);
        if (query) qs.set('q', query);
        if (since) qs.set('since', since);
        if (Number.isFinite(minScore) && minScore > 0) qs.set('min_score', String(minScore));

        const restCsvUrl = `${origin}/api/v1/accounts?${qs.toString()}`;

        let signedStorageCsvUrl: string | null = null;
        const isFullWorkspaceScope =
          tenant.allowedStates.includes('ALL') && tenant.allowedVerticals.includes('ALL');
        if (isUnfiltered && !tenant.isSandbox && isFullWorkspaceScope) {
          const runsRes = await fetchTenantSyncRuns(tenant, 1);
          const signedArtifacts = runsRes.runs[0]?.signed_artifacts || {};
          signedStorageCsvUrl =
            signedArtifacts.csv ||
            signedArtifacts.accounts_csv ||
            signedArtifacts.master_csv ||
            Object.entries(signedArtifacts).find(([k]) => k.toLowerCase().includes('csv'))?.[1] ||
            null;
        }

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: source,
          row_count: count,
          is_filtered: !isUnfiltered,
          download_url: signedStorageCsvUrl || restCsvUrl,
          download_source: signedStorageCsvUrl ? 'signed_storage_7d' : 'authenticated_rest_api',
          rest_csv_url: restCsvUrl,
          auth_note: signedStorageCsvUrl
            ? 'Direct 7-day signed CSV download URL (no extra header required).'
            : 'Fetch this URL with your x-api-key or Authorization: Bearer header.',
          filters_applied: {
            state: state ?? 'ALL',
            vertical: vertical ?? 'ALL',
            record_status: recordStatus ?? 'ALL',
            min_score: Number.isFinite(minScore) ? minScore : 0,
            query,
            since,
          },
        };
      } else {
        return NextResponse.json(
          {
            jsonrpc: '2.0',
            id: rpcId,
            error: {
              code: -32602,
              message: `Unknown tool: ${toolName}. Available tools: list_my_workspace, search_accounts, get_account_dossier, get_weekly_changes, get_sync_status, export_filtered_csv.`,
            },
          },
          { status: 400, headers: buildTenantHeaders(tenant, dataSource) },
        );
      }

      void logTenantApiUsage({
        tenant,
        endpoint: '/api/mcp',
        method: `tools/call:${toolName}`,
        statusCode: 200,
        responseMs: Date.now() - startedAt,
        metadata: { tool: toolName, source: dataSource },
      });

      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          },
        },
        { status: 200, headers: buildTenantHeaders(tenant, dataSource) },
      );
    }

    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: rpcId,
        error: {
          code: -32601,
          message: `Method not found: ${method}. Supported methods: initialize, ping, tools/list, tools/call, resources/list, resources/read.`,
        },
      },
      {
        status: 400,
        headers: buildTenantHeaders(
          tenant,
          tenant.isSandbox ? 'sandbox_catalog' : 'supabase_live',
        ),
      },
    );
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: rpcId,
        error: {
          code: -32700,
          message: 'Invalid JSON-RPC payload.',
        },
      },
      { status: 400, headers: getCorsHeaders() },
    );
  }
}
