import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service & Data License — Sales Autonomy",
  description:
    "Commercial licensing terms for Sales Autonomy custom vertical corporate databases, Agency Partner white-label delivery, and strict Non-FCRA compliance.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Pure Corporate Data · Agency White-Label Permitted · Strict Non-FCRA
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Terms of Service &amp; Data License Agreement
          </h1>
          <p className="text-sm text-[#6b665e]">Last Updated: December 3, 2026</p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Service Scope, Billing &amp; On-Time Delivery Guarantee
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Every project begins with 50 free sample accounts delivered within 48 hours. You
              review real companies, custom fields, and source links before paying anything.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              A Proven Vertical Database Build costs <strong>$3,500 one-time</strong> (delivered in
              5–7 days). A Custom Vertical Database Build costs <strong>$4,500 one-time</strong>{" "}
              (delivered in 14 days). For either path, you pay 50% upfront after sample approval and
              50% on delivery. If we miss the agreed deadline (Day 7 for proven verticals, Day 14
              for custom builds), we waive the second payment and finish your build free.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Optional Weekly Sync costs <strong>$1,500 per month</strong>. It sends automated
              Monday updates straight to your CRM, Clay, webhooks, REST API, or private MCP key. You
              may cancel before any monthly billing date and keep 100% ownership of all delivered
              records.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Pure Corporate Entity Data (Zero Personal PII)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy delivers pure corporate account datasets. Records include parent
              companies, location counts, verified domains, public team URLs, target buyer titles,
              custom research fields, and source links.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              We never store, append, or resell personal contact emails, mobile numbers, or consumer
              records. If you connect a separate email finder inside Clay or your CRM, you run that
              tool under your own vendor agreement.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. Commercial License &amp; Agency Partner White-Label Delivery
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Direct customers receive a perpetual commercial license for all delivered corporate
              records. Use your data across HubSpot, Salesforce, Clay, spreadsheets, internal APIs,
              and private AI tools.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Agency Partner &amp; White-Label Delivery:</strong> Authorized agencies and
              GTM consultants may deliver Sales Autonomy corporate records into their own
              end-clients&apos; CRMs and Clay workspaces. Agency workspaces use isolated client
              sub-tenants and optional white-label field prefixes. Written non-solicitation
              agreements are available upon request.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Neither direct clients nor agencies may resell, syndicate, or publish Sales Autonomy
              databases as a public directory or competing mass-data product.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Strict Non-FCRA Notice &amp; Prohibited Eligibility Uses (15 U.S.C. § 1681)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy is <strong>not</strong> a Consumer Reporting Agency under the Fair
              Credit Reporting Act (15 U.S.C. § 1681). Our corporate records, custom fields, and
              priority scores are <strong>not</strong> Consumer Reports.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Use Sales Autonomy strictly for B2B commercial sales and market research. Never use
              our data to decide any person&apos;s or sole proprietor&apos;s eligibility for credit,
              insurance, employment, hiring, or tenant housing.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. Public-Record Provenance &amp; Non-Endorsement
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Underlying entity facts come from public U.S. federal, state, and city filings
              (including CMS organization registries, FMCSA, OSHA, EPA, SAM.gov, state boards, and
              building permits under 17 U.S.C. § 105) plus live public websites. Sales Autonomy is
              an independent company. No government agency endorses or sponsors our platform.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              6. Quality Guarantee, Acceptable Use &amp; Privacy
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              For 30 days after final build delivery, we replace any account that misses your
              approved buyer criteria free of charge. Your use of our APIs, webhooks, and datasets is
              also governed by our{" "}
              <Link
                href="/legal/aup"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Acceptable Use Policy
              </Link>
              ,{" "}
              <Link
                href="/legal/refund"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Refund &amp; Guarantee Policy
              </Link>
              , and{" "}
              <Link
                href="/privacy"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Privacy Policy
              </Link>
              . Questions? Email{" "}
              <a
                href="mailto:legal@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                legal@salesautonomy.com
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
