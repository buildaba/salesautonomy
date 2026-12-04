import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, resolvePublicOrigin } from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /llms.txt
 * Machine-readable guide for AI assistants, GTM leaders, and RevOps engineers.
 */
export async function GET(req: NextRequest) {
  const origin = resolvePublicOrigin(req);

  const content = `# Sales Autonomy — Verified Market & Signal Intelligence

> Sales Autonomy (${origin}) delivers services-led market diagnostics, custom parent-company maps, and weekly buying signals straight into a CRM, Clay workspace, or API you own. Every engagement ships parent-grouped companies, custom-researched fields, live public source links, verified domains, Monday change updates, and private REST + MCP access. Zero personal emails stored or resold.

## Services-Led Engagement Ladder
- **Diagnostic Lite ($999 fixed · 5 Business Days):** Fixed asynchronous market and signal audit to validate vertical coverage fast (no pilot credit). Start at ${origin}/pilot.
- **Executive Market & Signal Diagnostic ($2,500 fixed · 7–10 Business Days):** Complete parent-company market map, CRM/ZoomInfo gap scorecard, verified proof accounts, and private Loom readout room (sample: ${origin}/brief/demo-healthcare). **100% credited** toward a $20,000 90-Day Pilot signed within 30 calendar days. Backed by our Day-7 Deliverable Guarantee.
- **90-Day Signal & Targeting Pilot ($20,000 standard; $18,000–$25,000 by written SOW):** Custom market engineering, live buying signals, weekly Monday refresh, and delivery directly into your client-owned HubSpot, Salesforce, Clay workspace, or private API/MCP. Billed 50% at kickoff, 25% on Day 45, and 25% on Day 75.
- **Managed Revenue Intelligence ($96,000–$120,000/yr · $8,000–$10,000/mo):** Ongoing territory expansion, weekly signal operations, and executive intelligence under a 6-to-12-month written SOW.
- **Client-Direct BYOK & CCPA § 1798.140(ag) Service-Provider Role:** Contact tools connect directly inside your own CRM or Clay workspace. Sales Autonomy hosts zero personal contact data, never sells or reuses client data across accounts, and processes zero PHI.

## Trust, Security & Automated Compliance Proof
- **Public Trust & Security Center:** ${origin}/trust
- **Live Signed Compliance Attestation JSON:** ${origin}/api/trust/attestation
- **Ed25519 Verification Public Key:** ${origin}/.well-known/salesautonomy-trust.pub
- **RFC 9116 Security Contact:** ${origin}/.well-known/security.txt
- **Standard B2B DPA & CCPA § 1798.140(ag) Addendum:** ${origin}/legal/dpa
- **Domain Suppression, GPC & Privacy Portal:** ${origin}/privacy#opt-out
- **System Health Endpoint:** ${origin}/api/health

## Machine Specifications
- **OpenAPI 3.1.0 Spec:** ${origin}/api/v1/openapi.json (and ${origin}/openapi.json)
- **MCP Discovery Manifest:** ${origin}/api/mcp

## Authentication (Header-Only) & Instant Sandbox Keys
Pass your API key (\`sa_live_...\` or self-serve \`sa_sandbox_...\`) in request headers only—never in URL query strings:
- \`x-api-key: YOUR_API_KEY\`
- or \`Authorization: Bearer YOUR_API_KEY\`

Create a free sandbox key (50 verified lookups/month, no credit card) instantly at ${origin}/dashboard or via API:
\`\`\`bash
curl -s -X POST "${origin}/api/v1/sandbox-keys" \\
  -H "Content-Type: application/json" \\
  -d '{"email":"you@company.com","company_name":"Your Company"}'
\`\`\`

Omit the key on read-only preview routes for public corporate sandbox preview mode.

## n8n Community Node (\`n8n-nodes-salesautonomy\`)
Install \`n8n-nodes-salesautonomy\` in n8n (Settings -> Community Nodes) and connect your \`Sales Autonomy API\` credential using your sandbox or live key:
- **Sales Autonomy Node:** Enrich Account (\`/api/v1/accounts/enrich\`) and Search Accounts (\`/api/v1/accounts\`).
- **Sales Autonomy Trigger:** Poll Monday incremental changes (\`/api/v1/sync/changes\`) and route straight into Clay, HubSpot, or Salesforce.

## Executive & PE Operating Partner Referrals (${origin}/partners)
- Private equity operating partners, CRO advisors, and GTM leaders can scope portfolio-wide market diagnostics and 90-day signal pilots via ${origin}/partners or \`POST ${origin}/api/partners/apply\`.

## Shared Multi-Tenant MCP Server (${origin}/api/mcp)
Every active client workspace gets a private API key tied to its isolated account set. Connect directly to Claude, ChatGPT, Cursor, or Clay:

\`\`\`json
{
  "mcpServers": {
    "salesautonomy": {
      "url": "${origin}/api/mcp",
      "headers": {
        "x-api-key": "YOUR_CLIENT_API_KEY"
      }
    }
  }
}
\`\`\`

### MCP Tools (\`POST ${origin}/api/mcp\`)
- \`list_my_workspace()\` — Check active tenant scope, territories, custom columns, and account count.
- \`search_accounts(domain, state, query, vertical, min_score, limit, offset)\` — Search verified company records matching your buyer criteria with fast pagination.
- \`get_account_dossier(identifier)\` — Fetch full company details, custom columns, source proof, and target buyer titles by Account ID, domain, or company name.
- \`get_weekly_changes(state, since, limit)\` — Pull the Monday change log (expansions, permits, tech shifts, acquisitions, closures).
- \`get_sync_status()\` — Inspect the latest build and weekly sync run status, quality checks, and artifact links.
- \`export_filtered_csv(state, vertical, min_score, limit)\` — Export verified company records as CSV.

## Multi-Tenant REST API v1

### Endpoints
- \`POST ${origin}/api/v1/sandbox-keys\` — Create an instant sandbox API key (\`sa_sandbox_...\`, 50 verified lookups/month) with ready-to-paste cURL, Clay, Usage, and MCP snippets.
- \`GET / POST ${origin}/api/v1/accounts\` — Filter company records by \`domain\`, \`state\`, \`vertical\`, \`q\`, \`min_score\`, \`since\`, \`limit\`, \`offset\`, or \`format=csv\`.
- \`GET / POST ${origin}/api/v1/accounts/lookup\` — Exact company lookup by \`domain\`, \`account_id\`, or external identifier.
- \`POST ${origin}/api/v1/accounts/enrich\` — Single-company enrich by \`domain\`, \`npi\`, \`usdot\`, \`ein\`, or \`company_name\`.
- \`POST ${origin}/api/v1/accounts/batch\` — Batch enrich up to 100 lookups in \`{ "lookups": [...] }\`.
- \`GET ${origin}/api/v1/sync/changes\` — Cursor-based Monday change feed (\`after_cursor\`, \`since\`, \`event_type\`, \`limit\`) for HubSpot, Salesforce, Clay, Zapier, Make, and n8n.
- \`GET ${origin}/api/v1/runs\` — Check build and Monday sync run history, quality status, and record counts.
- \`GET / POST ${origin}/api/v1/webhooks\` — Register and test signed HMAC webhook destinations for Clay, Zapier, Make, n8n, or custom receivers.
- \`GET ${origin}/api/v1/usage\` — Check monthly quota usage and UTC reset timestamp.
- \`GET ${origin}/api/v1/openapi.json\` — Machine-readable OpenAPI 3.1 specification.

\`\`\`bash
# Query corporate accounts (JSON)
curl -s "${origin}/api/v1/accounts?state=TX&limit=25" \\
  -H "x-api-key: YOUR_CLIENT_API_KEY"

# Pull Monday incremental changes by cursor
curl -s "${origin}/api/v1/sync/changes?after_cursor=0&limit=50" \\
  -H "x-api-key: YOUR_CLIENT_API_KEY"

# Single-account Clay enrichment
curl -s -X POST "${origin}/api/v1/accounts/enrich" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_CLIENT_API_KEY" \\
  -d '{"domain":"summitorthopartners.com"}'

# Export corporate accounts as CSV
curl -s "${origin}/api/v1/accounts?format=csv" \\
  -H "x-api-key: YOUR_CLIENT_API_KEY" -o accounts.csv
\`\`\`

## Key Pages
- Homepage: ${origin}/
- Use Cases & Column Builder: ${origin}/use-cases
- How It Works: ${origin}/how-it-works
- Data Accuracy & Audit Standards: ${origin}/accuracy
- Live Corporate Sample Explorer: ${origin}/sample
- Sample Executive Diagnostic Readout Room: ${origin}/brief/demo-healthcare
- Pricing & Services Ladder: ${origin}/pricing
- Start a Market Diagnostic: ${origin}/pilot
- Client Access, Sandbox Key & Integration Guide: ${origin}/dashboard
- Terms of Service & SOW: ${origin}/terms
- Privacy Policy, CPRA & GPC Controls: ${origin}/privacy
- Standard B2B DPA & CCPA Addendum: ${origin}/legal/dpa
- Acceptable Use Policy: ${origin}/legal/aup
- Refund & Deliverable Guarantee Policy: ${origin}/legal/refund
`;

  return new NextResponse(content, {
    status: 200,
    headers: getCorsHeaders({
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    }),
  });
}
