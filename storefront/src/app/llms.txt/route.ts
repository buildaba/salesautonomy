import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, resolvePublicOrigin } from '@/lib/tenant-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /llms.txt
 * Machine-readable guide for AI assistants, B2B founders, and RevOps teams.
 */
export async function GET(req: NextRequest) {
  const origin = resolvePublicOrigin(req);

  const content = `# Sales Autonomy — AI-Native Paid Acquisition & Owned Revenue Systems

> Sales Autonomy (${origin}) installs and runs owned acquisition engines for B2B founders, advisors, consulting/recruiting firms, and $1M–$25M B2B teams. You bring the offer and buyer stage. We install and run the qualification funnel, ad creatives, Meta/LinkedIn campaigns, split-pixel CAPI tracking, 72-hour show-up follow-up, and guardrailed daily/weekly optimization routines—inside accounts you own.

## Productized Offer Ladder
- **60-Second Fit Check (${origin}/start):** Adaptive qualification quiz routing qualified B2B teams to a 72-hour-capped 25-minute working session.
- **Core Offer — Autonomous Acquisition Engine:**
  - **Setup Sprint ($7,500–$10,000 one-time · 14–21 days):** Unit-economics & awareness blueprint, qualification funnel (owned Next.js or client-owned Perspective), split-pixel qualified-only Meta CAPI, angle-isolated static test suite + paused ABO launch (Advantage+ off), plain-text 72-hour show-up sequence, and First-Party Traffic Radar / closed-won attribution.
  - **Ongoing Autonomous Ops ($3,500–$5,000/mo · 90-day minimum):** Daily 8:00 AM 2x tCPA ad guardrail (suggest-and-approve), Monday statistically decided funnel A/B test, bi-weekly fresh creative angles (zero AI-avatar slop), real-time lead alerts, and branded Friday performance reports.
- **Expansion Tier — Full B2B Revenue Engine ($15,000–$25,000 · 90-Day Pilot, Custom Market Data Included):**
  - Adds a custom Target Market Database (weekly CRM delta sync), Owned Outbound Engine (protected sending domains + signal triggers), and Custom AI Workflows & Agents (pre-call briefs + voice-trained founder drafts with 1-click approvals).
  - **After Day 90:** Ongoing Growth Partner ($8,000–$10,000/mo) or Clean Team Handover ($7,500 one-time).
  - **Optional Starting Step for Expansion Tier:** $2,500 Revenue Assessment (7–10 business days, 100% credited toward Full B2B Revenue Engine within 30 days).
- **Live Production Proof:** Built and operates the owned web, /links bio hub, booking funnel, First-Party Traffic Radar, and social tracker running live on scottleese.com.

## Data Ownership & Compliance Posture
- **Client-Owned From Day 1:** Domains, ad accounts, pixels, funnels, CRM, and code live inside accounts the client owns outright.
- **Zero Personal PII Hosted:** Corporate account databases and private executive briefs store zero personal emails or mobile phones on Sales Autonomy servers; client-direct BYOK operates under CCPA § 1798.140(ag) Service-Provider terms.

## Trust, Security & Automated Compliance Proof
- **Public Trust & Security Center:** ${origin}/trust
- **Live Signed Compliance Attestation JSON:** ${origin}/api/trust/attestation
- **Ed25519 Verification Public Key:** ${origin}/.well-known/salesautonomy-trust.pub
- **RFC 9116 Security Contact:** ${origin}/.well-known/security.txt
- **Standard B2B DPA & CCPA § 1798.140(ag) Addendum:** ${origin}/legal/dpa
- **Domain Suppression, GPC & Privacy Portal:** ${origin}/privacy#opt-out
- **System Health Endpoint:** ${origin}/api/health

## Machine Specifications (Offer 02 Multi-Tenant Data API & MCP)
- **OpenAPI 3.1.0 Spec:** ${origin}/api/v1/openapi.json (and ${origin}/openapi.json)
- **MCP Discovery Manifest:** ${origin}/api/mcp
- **Header-Only Auth:** Pass \`x-api-key: YOUR_API_KEY\` or \`Authorization: Bearer YOUR_API_KEY\` (never in query strings).

## Key Pages
- Homepage: ${origin}/
- How It Works: ${origin}/how-it-works
- Pricing: ${origin}/pricing
- 60-Second Fit Check: ${origin}/start
- Trust & Security Center: ${origin}/trust
- Privacy Policy, CPRA & GPC Controls: ${origin}/privacy
- Terms of Service: ${origin}/terms
`;

  return new NextResponse(content, {
    status: 200,
    headers: getCorsHeaders({
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    }),
  });
}
