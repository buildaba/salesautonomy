import { NextRequest, NextResponse } from 'next/server';
import {
  getCorsHeaders,
  createCorsPreflightResponse,
  resolvePublicOrigin,
} from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /openapi.json
 * Valid OpenAPI 3.1.0 machine specification for Clay HTTP columns, ChatGPT Actions,
 * Claude agents, and RevOps pipelines. Strictly corporate entity data (zero personal PII).
 */
export async function GET(req: NextRequest) {
  const origin = resolvePublicOrigin(req);

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Sales Autonomy Corporate Account Intelligence API',
      version: '2026.12.2',
      summary: 'Pure corporate vertical account databases with zero personal PII.',
      description:
        'Query parent-grouped company accounts, enrich companies by domain or public registry ID (NPI, USDOT, EIN), run batch lookups for Clay, create an instant 50-lookup sandbox key via POST /api/v1/sandbox-keys, check monthly credit usage, install the n8n-nodes-salesautonomy community node, or connect via MCP. Sales Autonomy operates a services-led Diagnostic ($999 Lite / $2,500 Executive Diagnostic with 100% pilot credit) -> $20,000 90-Day Pilot -> $96,000–$120,000/yr Managed Revenue Intelligence model. Zero personal emails or phones are stored or returned.',
      contact: {
        name: 'Sales Autonomy',
        url: origin,
      },
      'x-integrations': {
        n8n_community_node: 'n8n-nodes-salesautonomy',
        sample_brief_url: `${origin}/brief/demo-healthcare`,
        sandbox_dashboard_url: `${origin}/dashboard`,
      },
    },
    servers: [
      {
        url: origin,
        description: 'Active Sales Autonomy API origin',
      },
    ],
    security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
    tags: [
      { name: 'Sandbox', description: 'Instant self-serve sandbox API key provisioning (50 verified lookups/month)' },
      { name: 'Accounts', description: 'Query and export scoped corporate account records' },
      { name: 'Enrichment', description: 'Clay-ready and n8n-nodes-salesautonomy corporate entity lookup' },
      { name: 'Usage', description: 'Monthly credit quota and reset inspection' },
      { name: 'MCP', description: 'Model Context Protocol (JSON-RPC 2.0) server for AI agents' },
    ],
    paths: {
      '/api/v1/sandbox-keys': {
        post: {
          operationId: 'createSandboxKey',
          tags: ['Sandbox'],
          security: [],
          summary: 'Issue an instant self-serve sandbox API key (50 verified lookups/month)',
          description:
            'Generates a scoped sa_sandbox_... API key with 50 verified lookups/month for Clay HTTP columns, n8n-nodes-salesautonomy, cURL, and MCP testing. No existing API key required.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SandboxKeyRequest' },
              },
            },
          },
          responses: {
            '201': {
              description: 'Persisted sandbox API key issued (plaintext shown once)',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/SandboxKeyResponse' },
                },
              },
            },
            '200': {
              description: 'Local preview sandbox key issued when database persistence is unconfigured',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/SandboxKeyResponse' },
                },
              },
            },
            '400': { $ref: '#/components/responses/BadRequestError' },
            '429': { $ref: '#/components/responses/RateLimitError' },
          },
        },
      },
      '/api/v1/accounts': {
        get: {
          operationId: 'listAccounts',
          tags: ['Accounts'],
          summary: 'List and filter company accounts with fast pagination',
          description:
            'Filter accounts by normalized domain, state, vertical, keyword, score, or date. Supports JSON and CSV export (up to 1,000 rows for authenticated tenants, 10 rows in sandbox).',
          parameters: [
            {
              name: 'domain',
              in: 'query',
              description: 'Exact company domain or URL (normalized automatically)',
              schema: { type: 'string' },
            },
            {
              name: 'state',
              in: 'query',
              description: '2-letter U.S. state code (e.g., TX, FL, CA)',
              schema: { type: 'string' },
            },
            {
              name: 'vertical',
              in: 'query',
              description: 'Vertical filter (e.g., HEALTHCARE_NPPES, INDUSTRIAL_FLEET_OSHA)',
              schema: { type: 'string' },
            },
            {
              name: 'q',
              in: 'query',
              description: 'Search across parent_company, domain, hq_city, hq_state, raw_fact, fit_rule_passed',
              schema: { type: 'string' },
            },
            {
              name: 'min_score',
              in: 'query',
              description: 'Minimum priority score (0 to 100)',
              schema: { type: 'integer', minimum: 0, maximum: 100 },
            },
            {
              name: 'since',
              in: 'query',
              description: 'ISO date or timestamp for records checked on or after this date',
              schema: { type: 'string' },
            },
            {
              name: 'limit',
              in: 'query',
              description: 'Page size (max 100 for JSON, 1000 for authenticated CSV, 10 for sandbox)',
              schema: { type: 'integer', minimum: 1, maximum: 1000, default: 25 },
            },
            {
              name: 'offset',
              in: 'query',
              description: '0-based pagination offset',
              schema: { type: 'integer', minimum: 0, default: 0 },
            },
            {
              name: 'format',
              in: 'query',
              description: 'Response format (`json` or `csv`)',
              schema: { type: 'string', enum: ['json', 'csv'], default: 'json' },
            },
          ],
          responses: {
            '200': {
              description: 'Paginated list of corporate accounts (or CSV export)',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/AccountsListResponse' },
                },
                'text/csv': {
                  schema: { type: 'string' },
                },
              },
            },
            '401': { $ref: '#/components/responses/UnauthorizedError' },
          },
        },
        post: {
          operationId: 'queryAccountsPost',
          tags: ['Accounts'],
          summary: 'Query corporate accounts via JSON body',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    domain: { type: 'string' },
                    state: { type: 'string' },
                    vertical: { type: 'string' },
                    q: { type: 'string' },
                    min_score: { type: 'integer' },
                    since: { type: 'string' },
                    limit: { type: 'integer', default: 25 },
                    offset: { type: 'integer', default: 0 },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Paginated corporate accounts',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/AccountsListResponse' },
                },
              },
            },
            '400': { $ref: '#/components/responses/BadRequestError' },
            '401': { $ref: '#/components/responses/UnauthorizedError' },
          },
        },
      },
      '/api/v1/accounts/enrich': {
        post: {
          operationId: 'enrichAccount',
          tags: ['Enrichment'],
          summary: 'Enrich a single corporate account (Clay-ready flat JSON)',
          description:
            'Matches in strict order: normalized domain, registry ID (NPI, USDOT, EIN), then company name. Charges 1 credit on match and 0 credits on miss. Always returns HTTP 200 OK on miss so Clay HTTP columns do not fail.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/EnrichLookupInput' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Flat corporate entity enrichment payload (hit or miss)',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/FlatEnrichAccount' },
                },
              },
            },
            '400': { $ref: '#/components/responses/BadRequestError' },
            '401': { $ref: '#/components/responses/UnauthorizedError' },
            '429': { $ref: '#/components/responses/RateLimitError' },
          },
        },
      },
      '/api/v1/accounts/batch': {
        post: {
          operationId: 'batchEnrichAccounts',
          tags: ['Enrichment'],
          summary: 'Batch enrich up to 100 corporate accounts',
          description:
            'Processes up to 100 lookup objects in one request. Credits are charged strictly for matched records; misses cost 0 credits.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/BatchLookupRequest' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Batch enrichment results and exact credits charged',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/BatchLookupResponse' },
                },
              },
            },
            '400': { $ref: '#/components/responses/BadRequestError' },
            '401': { $ref: '#/components/responses/UnauthorizedError' },
            '429': { $ref: '#/components/responses/RateLimitError' },
          },
        },
      },
      '/api/v1/usage': {
        get: {
          operationId: 'getUsage',
          tags: ['Usage'],
          summary: 'Inspect monthly credit usage and reset schedule',
          responses: {
            '200': {
              description: 'Tenant usage summary for the active UTC calendar month',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/UsageSummary' },
                },
              },
            },
            '401': { $ref: '#/components/responses/UnauthorizedError' },
          },
        },
      },
      '/api/mcp': {
        get: {
          operationId: 'discoverMcpServer',
          tags: ['MCP'],
          summary: 'Discover MCP server capabilities, tools, and config template',
          responses: {
            '200': {
              description: 'MCP server discovery manifest',
              content: {
                'application/json': {
                  schema: { type: 'object' },
                },
              },
            },
          },
        },
        post: {
          operationId: 'callMcpRpc',
          tags: ['MCP'],
          summary: 'Invoke JSON-RPC 2.0 MCP methods (tools/list, tools/call, resources/read)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['jsonrpc', 'method'],
                  properties: {
                    jsonrpc: { type: 'string', const: '2.0' },
                    id: { type: ['string', 'integer', 'null'] },
                    method: {
                      type: 'string',
                      enum: [
                        'initialize',
                        'ping',
                        'tools/list',
                        'tools/call',
                        'resources/list',
                        'resources/read',
                      ],
                    },
                    params: { type: 'object' },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'JSON-RPC 2.0 tool or resource result',
              content: {
                'application/json': {
                  schema: { type: 'object' },
                },
              },
            },
            '400': { $ref: '#/components/responses/BadRequestError' },
            '401': { $ref: '#/components/responses/UnauthorizedError' },
            '429': { $ref: '#/components/responses/RateLimitError' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        ApiKeyHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description:
            'Client key (`sa_live_...`) or self-serve sandbox key (`sa_sandbox_...` from POST /api/v1/sandbox-keys). Omit or use `sa_demo_preview` for preview mode.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Authorization: Bearer <YOUR_CLIENT_API_KEY>',
        },
      },
      responses: {
        BadRequestError: {
          description: 'Invalid request payload or parameters',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        UnauthorizedError: {
          description: 'Invalid, inactive, or expired API key',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
        RateLimitError: {
          description: 'Monthly credit quota exceeded',
          headers: {
            'Retry-After': {
              description: 'Seconds until next UTC month quota reset',
              schema: { type: 'integer' },
            },
          },
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', const: 'error' },
            error: { type: 'string' },
          },
        },
        Pagination: {
          type: 'object',
          required: ['total', 'offset', 'limit', 'next_offset', 'has_more'],
          properties: {
            total: { type: 'integer' },
            offset: { type: 'integer' },
            limit: { type: 'integer' },
            next_offset: { type: ['integer', 'null'] },
            has_more: { type: 'boolean' },
          },
        },
        EntityAccountRecord: {
          type: 'object',
          properties: {
            account_id: { type: 'string' },
            vertical: { type: 'string' },
            parent_company: { type: 'string' },
            domain: { type: ['string', 'null'] },
            hq_city: { type: ['string', 'null'] },
            hq_state: { type: ['string', 'null'] },
            operating_states: { type: 'array', items: { type: 'string' } },
            location_count: { type: 'integer' },
            enrichment_ready: {
              type: 'object',
              properties: {
                domain: { type: ['string', 'null'] },
                team_page_url: { type: ['string', 'null'] },
                target_buyer_titles: { type: 'array', items: { type: 'string' } },
              },
            },
            custom_fit_fields: { type: 'object', additionalProperties: true },
            raw_fact: { type: 'string' },
            fit_rule_passed: { type: 'string' },
            source_url: { type: ['string', 'null'] },
            confidence_status: { type: 'string', enum: ['verified', 'partial', 'not_verified'] },
            record_status: { type: 'string', enum: ['active', 'acquired', 'closed', 'out_of_fit'] },
            priority_score: { type: 'integer' },
            last_checked_at: { type: 'string' },
          },
        },
        AccountsListResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', const: 'ok' },
            api_version: { type: 'string' },
            data_posture: { type: 'string', const: 'pure_corporate_entity_only' },
            pagination: { $ref: '#/components/schemas/Pagination' },
            total_returned: { type: 'integer' },
            accounts: {
              type: 'array',
              items: { $ref: '#/components/schemas/EntityAccountRecord' },
            },
          },
        },
        EnrichLookupInput: {
          type: 'object',
          description: 'Supply at least one corporate lookup key.',
          properties: {
            domain: { type: ['string', 'null'], example: 'summitorthopartners.com' },
            company_name: { type: ['string', 'null'], example: 'Summit Orthopedic' },
            npi: { type: ['string', 'null'], example: '1942881042' },
            usdot: { type: ['string', 'null'], example: '2841920' },
            ein: { type: ['string', 'null'], example: '75-2948102' },
          },
        },
        FlatEnrichAccount: {
          type: 'object',
          required: ['matched', 'match_type', 'credits_charged', 'source'],
          properties: {
            matched: { type: 'boolean' },
            match_type: { type: 'string', enum: ['domain', 'registry_id', 'company_name', 'none'] },
            credits_charged: { type: 'integer', enum: [0, 1] },
            source: { type: 'string', enum: ['supabase_live', 'sandbox_catalog'] },
            account_id: { type: ['string', 'null'] },
            parent_company: { type: ['string', 'null'] },
            domain: { type: ['string', 'null'] },
            vertical: { type: ['string', 'null'] },
            hq_city: { type: ['string', 'null'] },
            hq_state: { type: ['string', 'null'] },
            operating_states: { type: 'array', items: { type: 'string' } },
            location_count: { type: ['integer', 'null'] },
            team_page_url: { type: ['string', 'null'] },
            target_buyer_titles: { type: 'array', items: { type: 'string' } },
            raw_fact: { type: ['string', 'null'] },
            fit_rule_passed: { type: ['string', 'null'] },
            source_url: { type: ['string', 'null'] },
            confidence_status: {
              type: ['string', 'null'],
              enum: ['verified', 'partial', 'not_verified', null],
            },
            record_status: {
              type: ['string', 'null'],
              enum: ['active', 'acquired', 'closed', 'out_of_fit', null],
            },
            priority_score: { type: ['integer', 'null'] },
            last_checked_at: { type: ['string', 'null'] },
            custom_fit_fields: { type: 'object', additionalProperties: true },
          },
        },
        BatchLookupRequest: {
          type: 'object',
          required: ['lookups'],
          properties: {
            lookups: {
              type: 'array',
              minItems: 1,
              maxItems: 100,
              items: { $ref: '#/components/schemas/EnrichLookupInput' },
            },
          },
        },
        BatchLookupResponse: {
          type: 'object',
          required: ['total_requested', 'total_matched', 'credits_charged', 'results'],
          properties: {
            total_requested: { type: 'integer' },
            total_matched: { type: 'integer' },
            credits_charged: { type: 'integer' },
            results: {
              type: 'array',
              items: { $ref: '#/components/schemas/FlatEnrichAccount' },
            },
          },
        },
        UsageSummary: {
          type: 'object',
          required: [
            'tenant_id',
            'tier',
            'is_sandbox',
            'monthly_limit',
            'used_this_month',
            'credits_remaining',
            'reset_at',
          ],
          properties: {
            tenant_id: { type: 'string' },
            tier: { type: 'string' },
            is_sandbox: { type: 'boolean' },
            monthly_limit: { type: 'integer' },
            used_this_month: { type: 'integer' },
            credits_remaining: { type: 'integer' },
            reset_at: { type: 'string', format: 'date-time' },
          },
        },
        SandboxKeyRequest: {
          type: 'object',
          required: ['email'],
          properties: {
            email: { type: 'string', format: 'email', example: 'revops@company.com' },
            company_name: { type: 'string', example: 'Meridian Health Partners' },
            use_case: { type: 'string', example: 'Clay + n8n-nodes-salesautonomy enrichment' },
          },
        },
        SandboxKeyResponse: {
          type: 'object',
          required: [
            'api_key',
            'key_prefix',
            'tenant_id',
            'tier',
            'monthly_limit',
            'persisted',
            'snippets',
          ],
          properties: {
            api_key: { type: 'string', example: 'sa_sandbox_0123456789abcdef0123456789abcdef' },
            key_prefix: { type: 'string', example: 'sa_sandbox_0123' },
            tenant_id: { type: 'string' },
            tier: { type: 'string', const: 'sandbox' },
            monthly_limit: { type: 'integer', example: 50 },
            persisted: { type: 'boolean' },
            notice: { type: 'string' },
            snippets: {
              type: 'object',
              properties: {
                curl_enrich: { type: 'string' },
                clay_endpoint: { type: 'string', format: 'uri' },
                usage_endpoint: { type: 'string', format: 'uri' },
                mcp_endpoint: { type: 'string', format: 'uri' },
              },
            },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    status: 200,
    headers: getCorsHeaders({
      'Cache-Control': 'public, max-age=60',
    }),
  });
}
