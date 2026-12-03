import { NextRequest, NextResponse } from 'next/server';
import {
  getAllCanonicalVaultSignals,
  type CanonicalSignalDelta,
} from '../../../../services/compliance-engine';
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

const MCP_SERVER_INFO = {
  name: 'salesautonomy-mcp',
  version: '2026.12.0',
  protocolVersion: '2025-06-18',
  description:
    'Sales Autonomy shared multi-tenant MCP server for Custom Vertical Account Databases. Authenticate with your private client API key to query your scoped accounts, custom fit notes, source links, and weekly Monday changes.',
};

const MCP_TOOLS = [
  {
    name: 'list_my_workspace',
    description:
      'Inspect your active Sales Autonomy workspace: scoped verticals, allowed states, custom fit fields, and whether contacts are unmasked.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'search_accounts',
    description:
      'Search your custom vertical account database by state, keyword, vertical, or priority score. Returns parent-matched accounts, custom fit notes, live source URLs, and verified decision-makers.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter U.S. state code (e.g., TX, FL, OH, IL)',
        },
        query: {
          type: 'string',
          description: 'Optional keyword match across company name, city, category, or fit note',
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
      'Fetch the complete record for one account by Account ID, company name, or domain—including parent rollup details, why they qualify, source URL, last-checked date, and verified contacts.',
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
      'Pull the latest weekly Monday change log for your database: newly added companies, expansions, fresh permits/licenses, and decision-maker updates.',
    inputSchema: {
      type: 'object',
      properties: {
        state: {
          type: 'string',
          description: 'Optional 2-letter state filter',
        },
        since: {
          type: 'string',
          description: 'Optional ISO date filter (YYYY-MM-DD) to return changes on or after that date',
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
    description: 'Active tenant scope, allowed territories, custom fit fields, and delivery formats.',
    mimeType: 'application/json',
  },
  {
    uri: 'salesautonomy://schema/account-record',
    name: 'Account Record Field Dictionary',
    description: 'Exact field definitions returned by REST API and MCP tools for HubSpot, Salesforce, and Clay.',
    mimeType: 'application/json',
  },
];

function formatAccountRecord(signal: CanonicalSignalDelta, tenant: TenantContext) {
  const canUnmask = tenant.canUnmaskContacts;
  const buyers = signal.buying_committee
    .filter((c) => !c.is_third_party_preparer && !c.suppressed_opt_out)
    .map((c) => ({
      full_name: c.full_name,
      job_title: c.job_title,
      buying_role: c.buying_role,
      work_email: canUnmask ? c.work_email : maskEmail(c.work_email),
      direct_phone: canUnmask ? c.direct_phone : maskPhone(c.direct_phone),
      email_status: c.email_verification_status,
      is_unmasked: canUnmask,
    }));

  return {
    account_id: signal.id,
    company_name: signal.entity.canonical_name,
    domain: signal.entity.primary_domain,
    vertical: signal.vertical_engine,
    hq_location: `${signal.facility.city}, ${signal.facility.state}`,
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

function getScopedSignals(tenant: TenantContext): CanonicalSignalDelta[] {
  const all = getAllCanonicalVaultSignals().filter(
    (s) =>
      isVerticalAllowed(tenant, s.vertical_engine) &&
      (isStateAllowed(tenant, s.facility.state) || isStateAllowed(tenant, s.entity.hq_state)),
  );
  return tenant.isSandbox ? all.slice(0, 15) : all;
}

/**
 * GET /api/mcp
 * Discovery endpoint for Claude, ChatGPT, Cursor, Clay, and internal AI agents.
 */
export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;

  return NextResponse.json({
    status: 'ok',
    server: MCP_SERVER_INFO,
    transport: 'Streamable HTTP (JSON-RPC 2.0 via POST /api/mcp)',
    auth: {
      header: 'x-api-key (or Authorization: Bearer <key>)',
      sandbox_mode: 'Omit key or pass x-api-key: sa_demo_preview for masked sample preview.',
      live_mode: 'Pass your private client key (sa_live_...) to access your scoped vertical database.',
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
 * Multi-tenant JSON-RPC 2.0 MCP Server handler.
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let rpcId: unknown = null;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    rpcId = body.id ?? null;
    const method = String(body.method || '');
    const params = (body.params as Record<string, unknown>) || {};

    // Handshake & metadata methods work prior to tool execution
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

    // Authenticate & resolve tenant scope for data-access methods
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
    const scopedSignals = getScopedSignals(tenant);

    if (method === 'resources/read') {
      const uri = String(params.uri || '');
      if (uri === 'salesautonomy://workspace/summary') {
        void logTenantApiUsage({
          tenant,
          endpoint: '/api/mcp',
          method: 'resources/read',
          statusCode: 200,
          responseMs: Date.now() - startedAt,
          metadata: { uri },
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
                    plan_tier: tenant.planTier,
                    allowed_verticals: tenant.allowedVerticals,
                    allowed_states: tenant.allowedStates,
                    contacts_unmasked: tenant.canUnmaskContacts,
                    available_accounts: scopedSignals.length,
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
                    account_id: 'Stable immutable external ID for clean CRM upserts',
                    company_name: 'Parent-matched operating company name',
                    domain: 'Verified primary website domain',
                    why_they_qualify: 'Plain-English qualification reason based on your fit rules',
                    source_url: 'Direct public proof URL',
                    last_checked_at: 'ISO date when this record was last verified',
                    change_type: 'Weekly delta category (expansion, permit, license, hire, etc.)',
                    decision_makers: 'Verified operator names, titles, direct work emails, and phones',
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
        payload = {
          organization: tenant.organizationName,
          tenant_id: tenant.tenantId,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          plan_tier: tenant.planTier,
          allowed_verticals: tenant.allowedVerticals,
          allowed_states: tenant.allowedStates,
          contacts_unmasked: tenant.canUnmaskContacts,
          total_scoped_accounts: scopedSignals.length,
          custom_fit_fields: tenant.customFitFields,
        };
      } else if (toolName === 'search_accounts') {
        const state =
          typeof args.state === 'string' && args.state.trim()
            ? args.state.trim().toUpperCase()
            : null;
        const query =
          typeof args.query === 'string' && args.query.trim()
            ? args.query.trim().toLowerCase()
            : null;
        const vertical =
          typeof args.vertical === 'string' && args.vertical.trim()
            ? args.vertical.trim().toUpperCase()
            : null;
        const minScore = Number(args.min_score ?? 0);
        const limit = Math.min(tenant.isSandbox ? 10 : 50, Math.max(1, Number(args.limit ?? 10)));

        const matches = scopedSignals
          .filter((s) => (!vertical || s.vertical_engine.toUpperCase().includes(vertical)))
          .filter(
            (s) =>
              !state ||
              state === 'ALL' ||
              s.facility.state.toUpperCase() === state ||
              s.entity.hq_state?.toUpperCase() === state,
          )
          .filter((s) => !Number.isFinite(minScore) || s.urgency.urgency_score >= minScore)
          .filter((s) => {
            if (!query) return true;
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
            return hay.includes(query);
          })
          .slice(0, limit)
          .map((s) => formatAccountRecord(s, tenant));

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
          total_returned: matches.length,
          accounts: matches,
        };
      } else if (toolName === 'get_account_dossier') {
        const needle = String(args.identifier || '').trim().toLowerCase();
        const match = scopedSignals.find(
          (s) =>
            s.id.toLowerCase() === needle ||
            s.entity.id.toLowerCase() === needle ||
            (s.entity.primary_domain && s.entity.primary_domain.toLowerCase().includes(needle)) ||
            s.entity.canonical_name.toLowerCase().includes(needle),
        );

        payload = match
          ? {
              found: true,
              workspace: tenant.organizationName,
              mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
              account: formatAccountRecord(match, tenant),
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

        const changes = scopedSignals
          .filter(
            (s) =>
              !state ||
              state === 'ALL' ||
              s.facility.state.toUpperCase() === state ||
              s.entity.hq_state?.toUpperCase() === state,
          )
          .filter((s) => !since || s.provenance.extract_date >= since)
          .slice(0, limit)
          .map((s) => ({
            account_id: s.id,
            company_name: s.entity.canonical_name,
            domain: s.entity.primary_domain,
            location: `${s.facility.city}, ${s.facility.state}`,
            change_type: s.signal_category,
            change_summary: s.signal_title,
            why_it_matters: s.signal_summary,
            source_url: s.provenance.source_url,
            detected_on: s.provenance.extract_date,
            primary_contact: formatAccountRecord(s, tenant).decision_makers[0] || null,
          }));

        payload = {
          workspace: tenant.organizationName,
          mode: tenant.isSandbox ? 'SANDBOX_PREVIEW' : 'LIVE_CLIENT',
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
