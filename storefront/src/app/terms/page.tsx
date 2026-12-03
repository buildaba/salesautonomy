import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service & Data License — Sales Autonomy",
  description:
    "Commercial licensing terms for Sales Autonomy custom vertical corporate databases, Agency Partner white-label delivery, Non-FCRA, and HIPAA Non-BAA compliance.",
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
          <p className="text-sm text-[#6b665e]">
            Last Updated: December 3, 2026 · Sales Autonomy LLC
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Service Scope, Billing &amp; On-Time Delivery Guarantee
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Every project starts with 50 free sample accounts delivered within 48 hours. You
              review real companies, custom columns, and source links before paying anything.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              A Proven Vertical Build costs <strong>$3,500 one-time</strong> (delivered in 5–7
              days). A Custom Build costs <strong>$4,500 one-time</strong> (delivered in 14 days).
              You pay 50% upfront after sample approval and 50% on delivery. The delivery clock
              begins once you approve your sample brief and clear the upfront deposit, and pauses
              during client-side approval delays or documented federal agency API outages. If we
              miss the agreed deadline on our side, we waive the second 50% payment and finish the
              build free.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Optional Weekly Sync costs <strong>$1,500 per month</strong> and includes up to 5,000
              monthly API/MCP lookups (higher limits available by written order). Cancel before any
              billing date and keep 100% permanent ownership of all delivered records.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Pure Corporate Entity Data &amp; HIPAA Non-BAA Notice
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy delivers pure corporate account datasets: parent companies, location
              counts, verified domains, public team URLs, target buyer titles, custom research
              fields, and source links. We never store or resell personal emails, mobile phones, or
              consumer profiles.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>HIPAA Non-Business-Associate Notice:</strong> Healthcare records cover public
              CMS Type-2 organizations only and contain zero patient Protected Health Information
              (PHI). Do not upload or transmit PHI into Sales Autonomy. Sales Autonomy does not act
              as a HIPAA Business Associate.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. Commercial License, IP Ownership &amp; Agency White-Label Delivery
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Upon full payment, direct customers receive a perpetual, non-exclusive commercial
              license for all delivered corporate records across internal CRMs, Clay, spreadsheets,
              APIs, and private AI workflows. Sales Autonomy retains all intellectual property in
              its ingestion pipelines, software, and verification systems.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Agency Partner &amp; White-Label Delivery:</strong> Authorized agencies and
              GTM consultants may deliver Sales Autonomy corporate records into their end-clients&apos;
              CRMs and Clay workspaces under isolated client sub-tenants with optional white-label
              field prefixes. Written non-solicitation agreements are available on request.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Neither direct clients nor agencies may resell, syndicate, or publish Sales Autonomy
              databases as a public directory or competing mass-data broker feed.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Strict Non-FCRA Notice &amp; Outbound Compliance (15 U.S.C. § 1681)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy is <strong>not</strong> a Consumer Reporting Agency under the Fair
              Credit Reporting Act (15 U.S.C. § 1681). Our corporate records, custom fields, and
              priority scores are <strong>not</strong> Consumer Reports. Never use our data for
              credit, insurance underwriting, employment screening, or tenant housing decisions.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              If you connect your own third-party contact enricher or outreach platform (such as
              Clay, Apollo, HubSpot, or Salesforce), you are solely responsible for complying with
              CAN-SPAM, TCPA, GDPR/PECR, and applicable Do-Not-Call laws.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. Public-Record Provenance, Warranty Disclaimer &amp; Liability Cap
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Underlying entity facts come from public U.S. federal, state, and city filings
              (17 U.S.C. § 105) plus live public websites. No government agency endorses or sponsors
              Sales Autonomy. Except for our express 30-day free record replacement guarantee and
              Day 7/14 delivery SLA, all datasets and APIs are provided &ldquo;AS IS&rdquo; without
              implied warranties of merchantability or fitness for a particular purpose.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              To the maximum extent permitted by law, neither party is liable for indirect,
              incidental, or consequential damages, and Sales Autonomy&apos;s aggregate liability
              under this Agreement will not exceed the fees paid by Customer during the 12 months
              preceding the claim. Customer agrees to indemnify Sales Autonomy against third-party
              claims arising from Customer&apos;s unlawful outbound outreach or prohibited FCRA use.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Both parties agree to protect each other&apos;s confidential business briefs, target
              exclusion lists, and workspace credentials with reasonable commercial care.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              6. Governing Law, Incorporated Policies &amp; Legal Contact
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              These Terms are governed by the laws of the State of Delaware, USA, without regard to
              conflict-of-law rules. Your use of Sales Autonomy is also governed by our{" "}
              <Link
                href="/trust"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Trust Center
              </Link>
              ,{" "}
              <Link
                href="/legal/dpa"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Standard B2B DPA
              </Link>
              ,{" "}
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
              . Legal notices: Sales Autonomy LLC,{" "}
              <a
                href="mailto:legal@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                legal@salesautonomy.com
              </a>{" "}
              (registered business address provided on order forms and signed DPAs).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
