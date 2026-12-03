import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Acceptable Use Policy (AUP) — Sales Autonomy",
  description:
    "Permitted commercial and Agency Partner delivery uses, API and MCP guidelines, and strict Non-FCRA guardrails for Sales Autonomy.",
};

export default function AUPPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Acceptable Use Policy · Pure Corporate Data · Agency Sub-Tenant Governance
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Acceptable Use Policy (AUP)
          </h1>
          <p className="text-sm text-[#6b665e]">Last Updated: December 3, 2026</p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Permitted Direct &amp; Agency Partner Uses
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Direct customers may load Sales Autonomy corporate datasets into their internal CRM,
              Clay workspaces, spreadsheets, REST API workflows, and private MCP assistants for B2B
              sales and market research.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Authorized Agency Partner Delivery:</strong> Agencies and GTM consultants with
              an active partner workspace may deliver Sales Autonomy corporate account data into
              their end-clients&apos; CRMs and Clay tables. Each end-client must run under an
              isolated sub-tenant with optional white-label field prefixes.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Prohibited Uses
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-[#5c5852] leading-relaxed">
              <li>
                Using any corporate record, score, or filing for FCRA-regulated credit, personal
                insurance underwriting, employment screening, or tenant housing decisions.
              </li>
              <li>
                Reselling, sublicensing, or publishing raw Sales Autonomy databases as a public mass
                directory, lead broker feed, or competing data product.
              </li>
              <li>
                Using corporate records to run unlawful harassment, deceptive impersonation, fraud,
                or illegal spam campaigns when paired with your own outreach tools. When you pair
                Sales Autonomy accounts with Bring-Your-Own-Key (BYOK) email or phone tools, you
                must follow CAN-SPAM (15 U.S.C. § 7701), TCPA, federal/state Do-Not-Call rules, and
                GDPR/PECR opt-out rules.
              </li>
              <li>
                Running unauthorized scraping loops against our website or trying to bypass tenant
                isolation boundaries.
              </li>
            </ul>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. API, Webhook &amp; Private MCP Security
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy supports automated queries across{" "}
              <code className="font-mono text-xs">/api/v1/accounts</code>,{" "}
              <code className="font-mono text-xs">/api/v1/accounts/lookup</code>,{" "}
              <code className="font-mono text-xs">/api/v1/sync/changes</code>,{" "}
              <code className="font-mono text-xs">/api/v1/runs</code>,{" "}
              <code className="font-mono text-xs">/api/v1/webhooks</code>, and{" "}
              <code className="font-mono text-xs">/api/mcp</code>.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Always pass your API key in request headers (
              <code className="font-mono text-xs">x-api-key</code> or{" "}
              <code className="font-mono text-xs">Authorization: Bearer</code>). Never place keys in
              URL query strings or public browser bundles. Do not share one client key across
              unrelated companies without an Agency Partner sub-tenant setup.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Reporting Abuse or Requesting Suppression
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              To report misuse or suppress a corporate domain, submit a request on our{" "}
              <Link
                href="/privacy#opt-out"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Privacy Portal
              </Link>{" "}
              or email{" "}
              <a
                href="mailto:privacy@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                privacy@salesautonomy.com
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
