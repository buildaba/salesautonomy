import { NextRequest, NextResponse } from 'next/server';
import {
  createCorsPreflightResponse,
  getCorsHeaders,
  resolvePublicOrigin,
} from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return createCorsPreflightResponse();
}

/**
 * GET /api/v1/openapi.json
 * OpenAPI 3.1.0 specification for all Sales Autonomy REST API v1 endpoints,
 * authentication schemes, webhook HMAC-SHA256 verification, and pure corporate entity schemas.
 */
export async function GET(req: NextRequest) {
  const origin = resolvePublicOrigin(req);

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Sales Autonomy Pure Corporate Intelligence API',
      version: '2026.12-v1',
      summary: 'Multi-tenant pure corporate entity accounts, cursor sync outbox, and signed webhooks.',
      description: [
        'Sales Autonomy serves pure corporate entity data with zero personal emails, phones, or individual PII.',
        'Services-led engagements start with a $999 Diagnostic Lite or $2,500 Executive Market Diagnostic (100% credited toward a $20,000 90-Day Pilot signed within 30 days) and scale to $96,000–$120,000/yr Managed Revenue Intelligence.',
        '',
        '### Authentication & Instant Sandbox Keys',
        'Pass your API key in the `x-api-key` header or `Authorization: Bearer <token>` header.',
        'Passing `?api_key=` in the URL query string is blocked with HTTP 400 for security.',
        'Create a free self-serve sandbox key (50 verified lookups/month) via `POST /api/v1/sandbox-keys` or at `/dashboard`.',
        'Install the official n8n community node `n8n-nodes-salesautonomy` for turnkey n8n enrichment and Monday triggers.',
        'Client-direct BYOK enrichment workflows run strictly inside client-owned CRM or Clay workspaces under CCPA § 1798.140(ag) Service-Provider terms.',
        '',
        '### Rate Limits & Caching',
        '- Sandbox keys: 60 requests/minute.',
        '- Live keys: 300 requests/minute plus monthly plan limits.',
        '- `GET /api/v1/accounts`, `GET /api/v1/accounts/{id}`, and `GET /api/v1/sync/changes` emit `ETag` headers and honor `If-None-Match` (`304 Not Modified`).',
        '',
        '### Webhook Signature Verification',
        'Every outbound webhook includes `X-SalesAutonomy-Signature: t=<unix_timestamp>,v1=<hex_hmac>` (or your custom workspace header prefix).',
        'Verify by computing `HMAC-SHA256(signing_secret, "${t}.${raw_request_body}")` and comparing against `v1` in constant time.',
      ].join('\n'),
    },
    servers: [
      {
        url: origin,
        description: 'Current Sales Autonomy API server',
      },
    ],
    security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
    tags: [
      { name: 'Sandbox', description: 'Instant self-serve sandbox API keys (50 verified lookups/month)' },
      { name: 'Accounts', description: 'Pure corporate entity accounts, exact lookup, and dossier views' },
      { name: 'Sync', description: 'Cursor-based Monday change feed and signed artifact runs' },
      { name: 'Webhooks', description: 'SSRF-checked HMAC-signed webhook destinations and DLQ replay (live keys only)' },
    ],
    paths: {
      '/api/v1/sandbox-keys': {
        post: {
          tags: ['Sandbox'],
          security: [],
          summary: 'Issue an instant self-serve sandbox API key (50 verified lookups/month)',
          description:
            'Creates a free `sa_sandbox_...` key for Clay HTTP columns, `n8n-nodes-salesautonomy`, cURL, and MCP testing.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    company_name: { type: 'string' },
                    use_case: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Persisted sandbox key and integration snippets' },
            '200': { description: 'Local preview sandbox key when database persistence is unconfigured' },
            '400': { description: 'Invalid email or malformed payload', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '429': { description: 'Sandbox key rate limit exceeded', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          },
        },
      },
      '/api/v1/accounts': {
        get: {
          tags: ['Accounts'],
          summary: 'List or search corporate accounts',
          description:
            'Queries your scoped corporate accounts with SQL-pushed filters, keyset cursor pagination, ETag caching, and full CSV export (`?format=csv`).',
          parameters: [
            { name: 'state', in: 'query', schema: { type: 'string' }, description: '2-letter U.S. state code' },
            { name: 'vertical', in: 'query', schema: { type: 'string' }, description: 'Vertical filter' },
            { name: 'domain', in: 'query', schema: { type: 'string' }, description: 'Exact root domain filter' },
            {
              name: 'record_status',
              in: 'query',
              schema: { type: 'string', enum: ['active', 'acquired', 'closed', 'out_of_fit', 'ALL'] },
            },
            { name: 'min_score', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 100 } },
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Keyword search across company, domain, city, raw_fact, and fit_rule_passed' },
            { name: 'since', in: 'query', schema: { type: 'string', format: 'date-time' }, description: 'Filter by last_checked_at >= ISO timestamp' },
            { name: 'updated_since', in: 'query', schema: { type: 'string', format: 'date-time' }, description: 'Filter by updated_at >= ISO timestamp' },
            { name: 'cursor', in: 'query', schema: { type: 'string' }, description: 'Opaque base64url keyset cursor from previous page' },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 250, default: 25 } },
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'csv'], default: 'json' } },
          ],
          responses: {
            '200': {
              description: 'Paged corporate account list (or CSV stream when format=csv)',
              headers: {
                ETag: { schema: { type: 'string' } },
                'X-RateLimit-Limit': { schema: { type: 'integer' } },
                'X-RateLimit-Remaining': { schema: { type: 'integer' } },
                'X-RateLimit-Reset': { schema: { type: 'integer' } },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string', example: 'ok' },
                      api_version: { type: 'string', example: '2026.12-v1' },
                      data_posture: { type: 'string', example: 'pure_corporate_entity_only' },
                      total_returned: { type: 'integer' },
                      next_cursor: { type: ['string', 'null'] },
                      has_more: { type: 'boolean' },
                      accounts: { type: 'array', items: { $ref: '#/components/schemas/EntityAccountRecord' } },
                    },
                  },
                },
                'text/csv': { schema: { type: 'string' } },
              },
            },
            '304': { description: 'Not Modified (ETag matched If-None-Match)' },
            '400': { description: 'Bad request or disallowed query-string API key', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '401': { description: 'Invalid, revoked, or expired API key', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '429': { description: 'Rate limit or monthly usage quota exceeded', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          },
        },
        post: {
          tags: ['Accounts'],
          summary: 'Query corporate accounts via JSON body',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    vertical: { type: 'string' },
                    state: { type: 'string' },
                    domain: { type: 'string' },
                    record_status: { type: 'string', enum: ['active', 'acquired', 'closed', 'out_of_fit'] },
                    q: { type: 'string' },
                    min_score: { type: 'integer' },
                    since: { type: 'string' },
                    updated_since: { type: 'string' },
                    cursor: { type: 'string' },
                    limit: { type: 'integer', minimum: 1, maximum: 250 },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Paged corporate account list',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      total_returned: { type: 'integer' },
                      next_cursor: { type: ['string', 'null'] },
                      has_more: { type: 'boolean' },
                      accounts: { type: 'array', items: { $ref: '#/components/schemas/EntityAccountRecord' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/v1/signals': {
        get: {
          tags: ['Accounts'],
          summary: 'Alias for GET /api/v1/accounts',
          responses: { '200': { description: 'Same response schema as GET /api/v1/accounts' } },
        },
        post: {
          tags: ['Accounts'],
          summary: 'Alias for POST /api/v1/accounts',
          responses: { '200': { description: 'Same response schema as POST /api/v1/accounts' } },
        },
      },
      '/api/v1/accounts/lookup': {
        get: {
          tags: ['Accounts'],
          summary: 'Exact single account lookup',
          description: 'Normalized root-domain or registry identifier lookup (`domain`, `external_account_id`, `ein`, `npi`, or `usdot`).',
          parameters: [
            { name: 'domain', in: 'query', schema: { type: 'string' } },
            { name: 'external_account_id', in: 'query', schema: { type: 'string' } },
            { name: 'ein', in: 'query', schema: { type: 'string' } },
            { name: 'npi', in: 'query', schema: { type: 'string' } },
            { name: 'usdot', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': {
              description: 'Lookup result',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      found: { type: 'boolean' },
                      account: { oneOf: [{ $ref: '#/components/schemas/EntityAccountRecord' }, { type: 'null' }] },
                    },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ['Accounts'],
          summary: 'Single or batch domain lookup (up to 100 domains)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  oneOf: [
                    {
                      type: 'object',
                      required: ['domains'],
                      properties: {
                        domains: {
                          type: 'array',
                          minItems: 1,
                          maxItems: 100,
                          items: { type: 'string' },
                        },
                      },
                    },
                    {
                      type: 'object',
                      properties: {
                        domain: { type: 'string' },
                        external_account_id: { type: 'string' },
                        ein: { type: 'string' },
                        npi: { type: 'string' },
                        usdot: { type: 'string' },
                      },
                    },
                  ],
                },
              },
            },
          },
          responses: {
            '200': { description: 'Matched accounts map + unmatched domains list (batch) or single lookup result' },
          },
        },
      },
      '/api/v1/accounts/{id}': {
        get: {
          tags: ['Accounts'],
          summary: 'Get full account dossier and recent sync events',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'External account ID' },
          ],
          responses: {
            '200': {
              description: 'Account record with last 20 canonical sync events',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      account: { $ref: '#/components/schemas/EntityAccountRecord' },
                      recent_events: { type: 'array', items: { $ref: '#/components/schemas/SyncEvent' } },
                    },
                  },
                },
              },
            },
            '304': { description: 'Not Modified' },
            '404': { description: 'Account not found in tenant workspace' },
          },
        },
      },
      '/api/v1/sync/changes': {
        get: {
          tags: ['Sync'],
          summary: 'Cursor-based Monday change feed',
          description:
            'Pass `after_cursor` (e.g., `0` on initial backfill, then the returned `next_cursor`) to poll incrementally in monotonic `cursor_id` ascending order. Omit `after_cursor` to inspect the latest events descending.',
          parameters: [
            { name: 'after_cursor', in: 'query', schema: { type: 'integer', minimum: 0 } },
            { name: 'since', in: 'query', schema: { type: 'string', format: 'date-time' } },
            {
              name: 'event_type',
              in: 'query',
              schema: {
                type: 'string',
                enum: [
                  'account.created',
                  'account.updated',
                  'account.disqualified',
                  'signal.detected',
                  'sync.weekly_digest',
                ],
              },
            },
            { name: 'run_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'state', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 250, default: 50 } },
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'csv'], default: 'json' } },
          ],
          responses: {
            '200': {
              description: 'Cursor-paginated sync events',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      cursor_direction: { type: 'string', enum: ['asc', 'desc'] },
                      total_returned: { type: 'integer' },
                      next_cursor: { type: ['string', 'null'] },
                      has_more: { type: 'boolean' },
                      events: { type: 'array', items: { $ref: '#/components/schemas/SyncEvent' } },
                    },
                  },
                },
                'text/csv': { schema: { type: 'string' } },
              },
            },
            '304': { description: 'Not Modified' },
          },
        },
      },
      '/api/v1/runs': {
        get: {
          tags: ['Sync'],
          summary: 'List recent sync runs and 7-day signed CSV/Digest artifact URLs',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
          ],
          responses: {
            '200': {
              description: 'Sync run history with signed download links',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      signed_url_ttl_seconds: { type: 'integer', example: 604800 },
                      total_returned: { type: 'integer' },
                      runs: { type: 'array', items: { $ref: '#/components/schemas/SyncRun' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/v1/webhooks': {
        get: {
          tags: ['Webhooks'],
          summary: 'List webhook destinations (live keys only; secrets redacted)',
          responses: {
            '200': {
              description: 'Tenant webhook destinations',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      total_returned: { type: 'integer' },
                      webhooks: { type: 'array', items: { $ref: '#/components/schemas/WebhookDestination' } },
                    },
                  },
                },
              },
            },
            '403': { description: 'Sandbox API keys cannot manage webhooks' },
          },
        },
        post: {
          tags: ['Webhooks'],
          summary: 'Create an HTTPS webhook destination (returns whsec_ signing secret once)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'target_url'],
                  properties: {
                    name: { type: 'string', maxLength: 120 },
                    target_url: { type: 'string', format: 'uri', description: 'Public HTTPS URL (SSRF-checked)' },
                    destination_type: { type: 'string', enum: ['webhook', 'clay_webhook'], default: 'webhook' },
                    payload_mode: { type: 'string', enum: ['flat_record', 'envelope_single', 'envelope_batch'], default: 'flat_record' },
                    event_types: { type: 'array', items: { type: 'string' } },
                    custom_headers: { type: 'object', additionalProperties: { type: 'string' } },
                    white_label: {
                      type: 'object',
                      properties: {
                        header_prefix: { type: 'string' },
                        brand_name: { type: 'string' },
                        source_tag: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Webhook created; raw signing_secret returned once' },
            '400': { description: 'Validation or SSRF check failed' },
            '403': { description: 'Live client API key required' },
          },
        },
      },
      '/api/v1/webhooks/{id}': {
        get: {
          tags: ['Webhooks'],
          summary: 'Inspect one webhook destination (secrets redacted)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Redacted destination' }, '404': { description: 'Not found' } },
        },
        patch: {
          tags: ['Webhooks'],
          summary: 'Update webhook URL, payload_mode, event_types, active state, or rotate signing secret',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Updated webhook destination' }, '404': { description: 'Not found' } },
        },
        delete: {
          tags: ['Webhooks'],
          summary: 'Delete a webhook destination',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Deleted confirmation' }, '404': { description: 'Not found' } },
        },
      },
      '/api/v1/webhooks/{id}/test': {
        post: {
          tags: ['Webhooks'],
          summary: 'Send an immediate signed test event to a webhook destination',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Delivery status, HTTP code, payload_mode, and sample_event_id' } },
        },
      },
      '/api/v1/webhooks/{id}/deliveries': {
        get: {
          tags: ['Webhooks'],
          summary: 'List recent delivery attempts for a webhook destination',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'retrying', 'succeeded', 'dead_lettered'] } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
          ],
          responses: {
            '200': {
              description: 'Delivery attempt log entries',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      destination_id: { type: 'string', format: 'uuid' },
                      total_returned: { type: 'integer' },
                      deliveries: { type: 'array', items: { $ref: '#/components/schemas/DeliveryAttempt' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/v1/webhooks/{id}/replay': {
        post: {
          tags: ['Webhooks'],
          summary: 'Replay dead-lettered attempts or events after a cursor (max 25 per call)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    after_cursor: { type: 'integer', minimum: 0 },
                    attempt_ids: { type: 'array', maxItems: 25, items: { type: 'string', format: 'uuid' } },
                    status: { type: 'string', enum: ['dead_lettered', 'retrying', 'pending'], default: 'dead_lettered' },
                    limit: { type: 'integer', minimum: 1, maximum: 25, default: 25 },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Replay summary with per-event delivery outcomes' } },
        },
      },
    },
    webhooks: {
      syncEvent: {
        post: {
          summary: 'Outbound signed Monday sync webhook event',
          description:
            'Signed with `X-SalesAutonomy-Signature: t=<unix_ts>,v1=<hmac_sha256_hex>` where the signed string is `${t}.${raw_body}`.',
          parameters: [
            { $ref: '#/components/headers/X-SalesAutonomy-Signature' },
            { $ref: '#/components/headers/X-SalesAutonomy-Timestamp' },
            { $ref: '#/components/headers/X-SalesAutonomy-Event' },
            { $ref: '#/components/headers/X-SalesAutonomy-Event-Id' },
            { $ref: '#/components/headers/X-SalesAutonomy-Idempotency-Key' },
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SyncEvent' },
              },
            },
          },
          responses: {
            '200': { description: 'Acknowledge receipt with any 2xx HTTP status' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'Private client API key (`sa_live_...`) or `sa_demo_preview` for sandbox preview.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Pass your client API key as `Authorization: Bearer sa_live_...`.',
        },
      },
      headers: {
        'X-SalesAutonomy-Signature': {
          description: 'HMAC-SHA256 webhook signature in the form `t=<unix_ts>,v1=<hex>`.',
          schema: { type: 'string', example: 't=1796280000,v1=9f86d081884c7d659a2feaa0c55ad015' },
        },
        'X-SalesAutonomy-Timestamp': {
          description: 'Unix epoch seconds timestamp used in the HMAC signature.',
          schema: { type: 'integer' },
        },
        'X-SalesAutonomy-Event': {
          description: 'Canonical event type (e.g., `account.created`, `signal.detected`, `webhook.test`).',
          schema: { type: 'string' },
        },
        'X-SalesAutonomy-Event-Id': {
          description: 'Unique event UUID.',
          schema: { type: 'string', format: 'uuid' },
        },
        'X-SalesAutonomy-Idempotency-Key': {
          description: 'Deterministic deduplication key safe for idempotent CRM/Clay upserts.',
          schema: { type: 'string' },
        },
      },
      schemas: {
        EntityAccountRecord: {
          type: 'object',
          description: 'Pure corporate entity account record with zero personal PII.',
          required: [
            'account_id',
            'vertical',
            'parent_company',
            'operating_states',
            'location_count',
            'enrichment_ready',
            'custom_fit_fields',
            'raw_fact',
            'fit_rule_passed',
            'confidence_status',
            'record_status',
            'priority_score',
            'last_checked_at',
          ],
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
            custom_fit_fields: {
              type: 'object',
              additionalProperties: { type: ['string', 'number', 'boolean', 'null'] },
            },
            identifiers: {
              type: 'object',
              additionalProperties: { type: ['string', 'null'] },
            },
            raw_fact: { type: 'string' },
            fit_rule_passed: { type: 'string' },
            source_url: { type: ['string', 'null'] },
            confidence_status: { type: 'string', enum: ['verified', 'partial', 'not_verified'] },
            record_status: { type: 'string', enum: ['active', 'acquired', 'closed', 'out_of_fit'] },
            priority_score: { type: 'integer', minimum: 0, maximum: 100 },
            last_checked_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        SyncEvent: {
          type: 'object',
          required: [
            'cursor_id',
            'event_id',
            'event_type',
            'idempotency_key',
            'payload',
            'changed_fields',
            'created_at',
          ],
          properties: {
            cursor_id: { type: 'integer' },
            event_id: { type: 'string', format: 'uuid' },
            run_id: { type: ['string', 'null'], format: 'uuid' },
            external_account_id: { type: ['string', 'null'] },
            event_type: {
              type: 'string',
              enum: [
                'account.created',
                'account.updated',
                'account.disqualified',
                'signal.detected',
                'sync.weekly_digest',
              ],
            },
            idempotency_key: { type: 'string' },
            payload: { type: 'object', additionalProperties: true },
            changed_fields: { type: 'object', additionalProperties: true },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        SyncRun: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            tenant_id: { type: 'string' },
            vertical: { type: 'string' },
            run_mode: { type: 'string', enum: ['initial_build', 'weekly_sync', 'manual_replay', 'dry_run'] },
            status: { type: 'string', enum: ['running', 'qa_failed', 'completed', 'partial_delivery_failure', 'failed'] },
            qa_passed: { type: 'boolean' },
            accounts_total: { type: 'integer' },
            accounts_created: { type: 'integer' },
            accounts_updated: { type: 'integer' },
            accounts_disqualified: { type: 'integer' },
            signals_detected: { type: 'integer' },
            signed_artifacts: { type: 'object', additionalProperties: { type: 'string', format: 'uri' } },
            summary_markdown: { type: ['string', 'null'] },
            started_at: { type: 'string', format: 'date-time' },
            completed_at: { type: ['string', 'null'], format: 'date-time' },
          },
        },
        WebhookDestination: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            tenant_id: { type: 'string' },
            name: { type: 'string' },
            destination_type: { type: 'string', enum: ['webhook', 'clay_webhook', 'hubspot', 'salesforce', 'email_digest'] },
            is_active: { type: 'boolean' },
            target_url: { type: ['string', 'null'], format: 'uri' },
            payload_mode: { type: 'string', enum: ['flat_record', 'envelope_single', 'envelope_batch'] },
            event_types: { type: 'array', items: { type: 'string' } },
            last_delivered_cursor: { type: 'integer' },
            last_status: { type: ['string', 'null'] },
            last_delivered_at: { type: ['string', 'null'], format: 'date-time' },
            has_signing_secret: { type: 'boolean' },
            has_custom_headers: { type: 'boolean' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        DeliveryAttempt: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            destination_id: { type: 'string', format: 'uuid' },
            run_id: { type: ['string', 'null'], format: 'uuid' },
            event_cursor_id: { type: ['integer', 'null'] },
            idempotency_key: { type: 'string' },
            status: { type: 'string', enum: ['pending', 'retrying', 'succeeded', 'dead_lettered'] },
            attempt_count: { type: 'integer' },
            max_attempts: { type: 'integer' },
            http_status: { type: ['integer', 'null'] },
            response_excerpt: { type: ['string', 'null'] },
            error_message: { type: ['string', 'null'] },
            delivered_at: { type: ['string', 'null'], format: 'date-time' },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'error' },
            error: { type: 'string' },
            retry_after_seconds: { type: 'integer' },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    status: 200,
    headers: getCorsHeaders({
      'Cache-Control': 'public, max-age=300',
    }),
  });
}
