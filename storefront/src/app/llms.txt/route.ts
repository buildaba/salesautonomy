import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * GET /llms.txt
 * Machine-readable guide for AI assistants, GTM engineers, and Clay operators.
 */
export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;

  const content = `# Sales Autonomy — Custom Vertical Account Databases

> Sales Autonomy builds and refreshes custom vertical account databases for B2B markets that standard contact tools miss. Every build includes up to 5 custom-researched fit columns, parent-company rollups, live source URLs, verified decision-makers, and private API + MCP access.

## Pricing & Offer
- **Free 50-Account Sample ($0 · 48 Hours):** Approve real accuracy and field layout before paying anything (${origin}/pilot).
- **Custom Vertical Database Build ($4,500 one-time · 14 Days):** Complete buyer database built to your exact fit rules and delivered to HubSpot, Salesforce, Clay, CSV, REST API, or private MCP.
- **Weekly Live Sync (Optional $1,500/mo):** Automated Monday updates for new locations, permits, licenses, ownership changes, and hires. Cancel anytime and keep 100% of delivered records.
- **Agency & Partner Friendly:** Pure data partner—we never run outbound campaigns or compete for client retainers. White-label and non-solicitation available.

## Shared Multi-Tenant MCP Server (${origin}/api/mcp)
Every paying client receives a private scoped API key (\`sa_live_...\`) tied strictly to their custom vertical database. Connect directly to Claude, ChatGPT, Cursor, or Clay:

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
- \`list_my_workspace()\` — Inspect active tenant scope, territories, custom fit fields, and contact unmasking status.
- \`search_accounts(state, query, vertical, min_score, limit)\` — Search parent-matched accounts with custom fit notes and source URLs.
- \`get_account_dossier(identifier)\` — Retrieve full company details, proof links, and verified contacts by Account ID, domain, or name.
- \`get_weekly_changes(state, since, limit)\` — Pull the Monday change log (expansions, permits, licenses, acquisitions, hires).

## Multi-Tenant REST API (${origin}/api/v1/accounts)
Pass \`x-api-key: YOUR_CLIENT_API_KEY\` (or \`Authorization: Bearer ...\`). Omit the key for masked sandbox preview mode.

\`\`\`bash
# JSON query
curl -s "${origin}/api/v1/accounts?state=TX&limit=25" -H "x-api-key: YOUR_CLIENT_API_KEY"

# CSV export
curl -s "${origin}/api/v1/accounts?format=csv" -H "x-api-key: YOUR_CLIENT_API_KEY" -o accounts.csv
\`\`\`
`;

  return new NextResponse(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
}
