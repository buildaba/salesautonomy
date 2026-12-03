import { NextRequest, NextResponse } from 'next/server';
import { resolveTenantContext, logTenantApiUsage } from '@/lib/tenant-auth';
import { fetchTenantAccounts, fetchTenantWeeklyDeltas } from '@/lib/client-accounts';

export const dynamic = 'force-dynamic';

const MCP_SERVER_INFO = {
  name: 'salesautonomy-mcp',
  version: '2026.12.1',
  protocolVersion: '2025-06-18',
  description:
    'Sales Autonomy shared multi-tenant MCP server for Pure Corporate Vertical Account Databases (zero personal PII). Authenticate with your private client key to query parent-matched companies, custom fit columns, live source links, enrichment-ready domains, and Monday change logs.',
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
      'Search your private vertical account database by state, keyword, vertical, or priority score. Returns parent-matched corporate accounts, custom fit fields, separated raw facts and fit rules, source links, and enrichment-ready domains.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter U.S. state code (e.g., TX, FL, OH, IL)',
        },
        query: {
          type: 'string',
          description: 'Optional keyword match across company name, domain, city, or fit notes',
        },
        vertical: {
          type: 'string',
          description: 'Optional vertical filter scoped to your workspace',
        },
        min_score: {
          type: 'number',
          default: 0,
          description: 'Optional minimum priority score from 0 to 100',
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
      'Fetch the complete entity record for one account by Account ID, domain, or company name—including parent rollup details, custom fit columns, raw fact vs. qualification rule, source URL, and target buyer-title mapping.',
    inputSchema: {
      type: 'object',
      required: ['identifier'],
      properties: {
        identifier: {
          type: 'string',
          description: 'Account ID, domain (e.g., acmehealth.com), or company name fragment',
        },
      },
    },
  },
  {
    name: 'get_weekly_changes',
    description:
      'Pull the latest weekly Monday change log for your database: newly added companies, expansions, metro permits, live tech-stack changes, and ownership shifts.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter state filter',
        },
        since: {
          type: 'string',
          description: 'Optional ISO date filter (YYYY-MM-DD) for changes on or after that date',
        },
        limit: {
          type: 'number',
          default: 15,
          description: 'Maximum weekly change records to return (1 to 50)',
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

/**
 * GET /api/mcp
 * Discovery endpoint for Claude, ChatGPT, Cursor, Clay, and internal AI agents.
 */
export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;

  return NextResponse.json({
    status: 'ok',
    server: MCP_SERVER_INFO,
    data_posture: 'Pure corporate/entity intelligence only (zero personal PII stored or served)',
    transport: 'Streamable HTTP (JSON-RPC 2.0 via POST /api/mcp)',
    auth: {
      header: 'x-api-key (or Authorization: Bearer <key>)',
      sandbox_mode: 'Omit key or pass x-api-key: sa_demo_preview for sandbox sample preview.',
      live_mode: 'Pass your private client key (sa_live_...) to query your scoped Supabase workspace.',
    },
    endpoints: {
      mcp: `${origin}/api/mcp`,
      rest_accounts: `${origin}/api/v1/accounts`,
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
  });
}

/**
 * POST /api/mcp
 * Multi-tenant JSON-RPC 2.0 MCP Server handler backed by live Supabase `client_accounts`.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let rpcId: unknown = null;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    rpcId = body.id ?? null;
    const method = String(body.method || '');
    const params = (body.params as Record<string, unknown>) || {};

    if (method === 'initialize') {
      return NextResponse.json({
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
      });
    }

    if (method === 'notifications/initialized' || method === 'ping') {
      return NextResponse.json({ jsonrpc: '2.0', id: rpcId, result: {} });
    }

    if (method === 'tools/list') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method === 'resources/list') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: { resources: MCP_RESOURCES },
      });
    }

    const auth = await resolveTenantContext(req);
    if (!auth.ok) {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: -32001, message: auth.error },
        },
        { status: auth.status },
      );
    }

    const { tenant } = auth;

    if (method === 'resources/read') {
      const uri = String(params.uri || '');
      if (uri === 'salesautonomy://workspace/summary') {
        const { source, accounts } = await fetchTenantAccounts(tenant, { limit: 100 });
        void logTenantApiUsage({
          tenant,
          endpoint: '/api/mcp',
          method: 'resources/read',
          statusCode: 200,
          responseMs: Date.now() - startedAt,
          metadata: { uri, source },
        });
        return NextResponse.json({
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
                    available_accounts_preview_count: accounts.length,
                    custom_fit_fields: tenant.customFitFields,
                  },
                  null,
                  2,
                ),
              },
            ],
          },
        });
      }

      if (uri === 'salesautonomy://schema/account-record') {
        return NextResponse.json({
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
                    domain: 'Verified primary corporate website domain',
                    enrichment_ready: 'Corporate domain, public leadership page URL, and target buyer titles (zero personal PII)',
                    custom_fit_fields: 'Up to 5 custom-researched vertical qualification columns',
                    raw_fact: 'Observed public fact separated cleanly from qualification judgment',
                    fit_rule_passed: 'Plain-English qualification rule the account matched',
                    source_url: 'Direct public proof URL',
                    confidence_status: 'verified | partial | not_verified',
                    last_checked_at: 'ISO date when this account was last verified',
                  },
                  null,
                  2,
                ),
              },
            ],
          },
        });
      }
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '');
      const args = (params.arguments as Record<string, unknown>) || {};

      let payload: Record<string, unknown>;

      if (toolName === 'list_my_workspace') {
        const { source, accounts } = await fetchTenantAccounts(tenant, { limit: 100 });
        payload = {
          organization: tenant.organizationName,
          tenant_id: tenant.tenantId,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: source,
          data_posture: 'pure_corporate_entity_only',
          plan_tier: tenant.planTier,
          allowed_verticals: tenant.allowedVerticals,
          allowed_states: tenant.allowedStates,
          accounts_loaded: accounts.length,
          custom_fit_fields: tenant.customFitFields,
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
        const minScore = Number(args.min_score ?? 0);
        const limit = Math.min(tenant.isSandbox ? 10 : 50, Math.max(1, Number(args.limit ?? 10)));

        const { source, accounts } = await fetchTenantAccounts(tenant, {
          state,
          query,
          vertical,
          minScore: Number.isFinite(minScore) ? minScore : 0,
          limit,
        });

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: source,
          data_posture: 'pure_corporate_entity_only',
          total_returned: accounts.length,
          accounts,
        };
      } else if (toolName === 'get_account_dossier') {
        const needle = String(args.identifier || '').trim().toLowerCase();
        const { source, accounts } = await fetchTenantAccounts(tenant, {
          query: needle,
          limit: 50,
        });
        const match =
          accounts.find(
            (a) =>
              a.account_id.toLowerCase() === needle ||
              (a.domain && a.domain.toLowerCase().includes(needle)) ||
              a.parent_company.toLowerCase().includes(needle),
          ) || accounts[0];

        payload = match
          ? {
              found: true,
              workspace: tenant.organizationName,
              mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
              data_source: source,
              account: match,
            }
          : {
              found: false,
              message: `No account matched "${needle}" inside workspace "${tenant.organizationName}".`,
            };
      } else if (toolName === 'get_weekly_changes') {
        const state =
          typeof args.state === 'string' && args.state.trim()
            ? args.state.trim().toUpperCase()
            : null;
        const since = typeof args.since === 'string' && args.since.trim() ? args.since.trim() : null;
        const limit = Math.min(tenant.isSandbox ? 10 : 50, Math.max(1, Number(args.limit ?? 15)));

        const { source, changes } = await fetchTenantWeeklyDeltas(tenant, {
          state,
          since,
          limit,
        });

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          data_source: source,
          since: since || 'latest_monday_cycle',
          total_changes: changes.length,
          changes,
        };
      } else {
        return NextResponse.json(
          {
            jsonrpc: '2.0',
            id: rpcId,
            error: {
              code: -32602,
              message: `Unknown tool: ${toolName}. Available tools: list_my_workspace, search_accounts, get_account_dossier, get_weekly_changes.`,
            },
          },
          { status: 400 },
        );
      }

      void logTenantApiUsage({
        tenant,
        endpoint: '/api/mcp',
        method: `tools/call:${toolName}`,
        statusCode: 200,
        responseMs: Date.now() - startedAt,
        metadata: { tool: toolName },
      });

      return NextResponse.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        },
      });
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
      { status: 400 },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: rpcId,
        error: {
          code: -32700,
          message: err instanceof Error ? err.message : 'Invalid JSON-RPC payload',
        },
      },
      { status: 400 },
    );
  }
}
