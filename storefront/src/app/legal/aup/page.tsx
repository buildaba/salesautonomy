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
            Acceptable Use Policy · Company Data Only · Agency Rules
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
              Direct customers may load our company data into their CRM, Clay, spreadsheets, APIs,
              and private AI tools for B2B sales and market research.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Authorized Agency Delivery:</strong> Approved agencies may sync our company
              records into end-client CRMs and Clay tables. Each client must run in a separate
              workspace with optional custom field labels.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Prohibited Uses
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-[#5c5852] leading-relaxed">
              <li>
                Using any record, score, or filing for FCRA-regulated credit, personal insurance
                underwriting, hiring checks, or housing decisions.
              </li>
              <li>
                Reselling, sublicensing, or publishing Sales Autonomy databases as a public
                directory, lead broker feed, or competing data product.
              </li>
              <li>
                Running harassment, impersonation, fraud, or illegal spam campaigns. If you connect
                your own email or phone tools, you must follow CAN-SPAM, TCPA, Do-Not-Call, and
                GDPR/PECR opt-out rules.
              </li>
              <li>
                Scraping our website without permission or trying to access another customer&apos;s
                workspace.
              </li>
            </ul>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. API, Webhook &amp; Private AI Security
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              You may run automated queries through our official REST API and MCP server within your
              plan&apos;s monthly limits.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Always send your API key in request headers (
              <code className="font-mono text-xs">x-api-key</code> or{" "}
              <code className="font-mono text-xs">Authorization: Bearer</code>). Never place keys in
              URLs or public browser code. Don&apos;t share one key across unrelated clients without
              separate agency workspaces.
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
