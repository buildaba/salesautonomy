import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, resolvePublicOrigin } from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /llms.txt
 * Machine-readable guide for AI assistants, GTM engineers, and Clay operators.
 */
export async function GET(req: NextRequest) {
  const origin = resolvePublicOrigin(req);

  const content = `# Sales Autonomy — Custom Vertical Account Databases

> Sales Autonomy (${origin}) builds and refreshes pure corporate account databases for B2B markets that standard contact tools miss. Every build delivers parent-matched companies, up to 5 custom-researched columns, live source links, enrichment-ready domains, and private REST + MCP access. Zero personal PII stored or resold.

## Pricing & Offer
- **Free 50-Account Sample ($0 · 48 Hours):** Check real accuracy and columns before paying anything (${origin}/pilot).
- **Proven Vertical Build ($3,500 one-time · 5–7 Days):** Complete corporate database in one of our proven vertical engines. Pay 50% upfront after sample approval and 50% on delivery—second half waived if we miss Day 7.
- **Custom Vertical Database Build ($4,500 one-time · 14 Days):** Complete corporate database built from scratch around custom buyer criteria. Pay 50% upfront after sample approval and 50% on Day-14 delivery—second half waived if we miss Day 14.
- **Weekly Live Sync (Optional $1,500/mo):** Automated Monday updates for newly opened companies, new locations, metro permits, live tech-stack shifts, and ownership changes. Cancel anytime and keep 100% of delivered records.
- **Pure Data Partner & Agency White-Label:** We never run outbound campaigns, sell personal emails, or compete for agency retainers. Authorized agencies may deliver into end-client CRMs and Clay workspaces via isolated sub-tenants and white-label field prefixes.

## Trust, Security & Automated Compliance Proof
- **Public Trust & Security Center:** ${origin}/trust
- **Live Signed Compliance Attestation JSON:** ${origin}/api/trust/attestation
- **Ed25519 Verification Public Key:** ${origin}/.well-known/salesautonomy-trust.pub
- **RFC 9116 Security Contact:** ${origin}/.well-known/security.txt
- **Standard B2B DPA:** ${origin}/legal/dpa
- **Domain Suppression & Privacy Portal:** ${origin}/privacy#opt-out
- **System Health Endpoint:** ${origin}/api/health

## Machine Specifications
- **OpenAPI 3.1.0 Spec:** ${origin}/api/v1/openapi.json (and ${origin}/openapi.json)
- **MCP Discovery Manifest:** ${origin}/api/mcp

## Authentication (Header-Only) & Instant Sandbox Keys
Pass your API key (\`sa_live_...\` or self-serve \`sa_sandbox_...\`) in request headers only—never in URL query strings:
- \`x-api-key: YOUR_API_KEY\`
- or \`Authorization: Bearer YOUR_API_KEY\`

Mint a free sandbox key (50 verified lookups/month, no credit card) instantly at ${origin}/dashboard or via API:
\`\`\`bash
curl -s -X POST "${origin}/api/v1/sandbox-keys" \\
  -H "Content-Type: application/json" \\
  -d '{"email":"you@company.com","company_name":"Your Company"}'
\`\`\`

Omit the key on read-only preview routes for public corporate sandbox preview mode.

## n8n Community Node (\`n8n-nodes-salesautonomy\`)
Install \`n8n-nodes-salesautonomy\` in n8n (Settings -> Community Nodes) and connect your \`Sales Autonomy API\` credential using your sandbox or live key:
- **Sales Autonomy Node:** Enrich Account (\`/api/v1/accounts/enrich\`) and Search Accounts (\`/api/v1/accounts\`).
- **Sales Autonomy Trigger:** Poll Monday incremental changes (\`/api/v1/sync/changes\`) and push straight into Clay, HubSpot, Salesforce, Instantly, or Smartlead.

## Partners & Builder Bounty (${origin}/partners)
- **Builder Bounty (Open to Any GTM Engineer):** Build a Clay table, n8n workflow (\`n8n-nodes-salesautonomy\`), or short demo pairing Sales Autonomy upstream with LeadMagic, Instantly, or Smartlead. Earn **$250–$500 cash** or **1,000 free vertical lookups** after review.
- **Clay & Outbound Agency Partners:** Earn **20% recurring commission** on every **$1,500/mo Weekly Live Sync** retainer (**$300/mo per active client**) plus **$500** per referred **$4,500 Custom Vertical Build**, plus a public slot in our Agency Directory.
- **Technology Partners:** Build native integrations for workflow tools, sequencers, and AI agents using our OpenAPI 3.1 spec and MCP server.
- Apply online at ${origin}/partners or submit via \`POST ${origin}/api/partners/apply\`.

## Shared Multi-Tenant MCP Server (${origin}/api/mcp)
Every paying client gets a private scoped API key tied to their Supabase \`client_accounts\` workspace. Connect directly to Claude, ChatGPT, Cursor, or Clay:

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
- \`search_accounts(domain, state, query, vertical, min_score, limit, offset)\` — Search parent-matched corporate accounts matched to your buyer criteria with SQL pushdown pagination.
- \`get_account_dossier(identifier)\` — Fetch full company details, custom columns, source proof, and target buyer titles by Account ID, domain, or company name.
- \`get_weekly_changes(state, since, limit)\` — Pull the Monday change log (expansions, permits, tech shifts, acquisitions, closures).
- \`get_sync_status()\` — Inspect the latest build and weekly sync run status, QA results, and artifact links.
- \`export_filtered_csv(state, vertical, min_score, limit)\` — Export pure corporate accounts as CSV.

## Multi-Tenant REST API v1

### Endpoints
- \`POST ${origin}/api/v1/sandbox-keys\` — Mint an instant free sandbox API key (\`sa_sandbox_...\`, 50 verified lookups/month) with ready-to-paste cURL, Clay, Usage, and MCP snippets.
- \`GET / POST ${origin}/api/v1/accounts\` — Filter corporate accounts by \`domain\`, \`state\`, \`vertical\`, \`q\`, \`min_score\`, \`since\`, \`limit\`, \`offset\`, or \`format=csv\`.
- \`GET / POST ${origin}/api/v1/accounts/lookup\` — Exact corporate entity lookup by \`domain\`, \`account_id\`, or external identifier.
- \`POST ${origin}/api/v1/accounts/enrich\` — Flat single-company enrich by \`domain\`, \`npi\`, \`usdot\`, \`ein\`, or \`company_name\`.
- \`POST ${origin}/api/v1/accounts/batch\` — Batch enrich up to 100 lookups in \`{ "lookups": [...] }\`.
- \`GET ${origin}/api/v1/sync/changes\` — Cursor-based Monday incremental change feed (\`after_cursor\`, \`since\`, \`event_type\`, \`limit\`) for HubSpot, Salesforce, Clay, Zapier, Make, and n8n.
- \`GET ${origin}/api/v1/runs\` — Inspect canonical build and Monday sync run history, QA status, and record counts.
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
- Pricing & Guarantees: ${origin}/pricing
- Request 50 Free Sample Accounts: ${origin}/pilot
- Client Access, Free Sandbox Key & Integration Quick-Start: ${origin}/dashboard
- Partners, Builder Bounty & 20% Agency Splits: ${origin}/partners
- Terms of Service: ${origin}/terms
- Privacy Policy: ${origin}/privacy
- Acceptable Use Policy: ${origin}/legal/aup
- Refund & Delivery Guarantee Policy: ${origin}/legal/refund
`;

  return new NextResponse(content, {
    status: 200,
    headers: getCorsHeaders({
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    }),
  });
}
