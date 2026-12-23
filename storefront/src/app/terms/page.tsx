import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service & Integrated Services SOW — Sales Autonomy",
  description:
    "Terms for Sales Autonomy market diagnostics, 90-day signal pilots, managed revenue intelligence, transaction-tax pass-through, CCPA service-provider rules, and Non-FCRA limits.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Integrated Professional Services SOW · Company Data Only · Strict Non-FCRA
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Terms of Service &amp; Commercial Agreement
          </h1>
          <p className="text-sm text-[#6b665e]">
            Last Updated: December 4, 2026 · Sales Autonomy LLC
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Integrated Professional Services Ladder &amp; Billing
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy provides custom market research, signal engineering, and targeting
              services under written Statements of Work (&ldquo;SOWs&rdquo;). We offer four clear
              tiers:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-[#5c5852] leading-relaxed mb-3">
              <li>
                <strong>Diagnostic Lite ($999 fixed fee · 5 business days):</strong> Fixed
                asynchronous market and signal audit. We deliver it within 5 business days. This
                tier carries no credit toward a pilot.
              </li>
              <li>
                <strong>Executive Market &amp; Signal Diagnostic ($2,500 fixed fee · 7–10 business days):</strong>{" "}
                Complete parent-company market map, signal gap scorecard, and live verified proof
                records. We credit 100% of this $2,500 fee toward a $20,000 90-Day Pilot signed
                within 30 calendar days.
              </li>
              <li>
                <strong>90-Day Signal &amp; Targeting Pilot ($20,000 standard; $18,000–$25,000 by written SOW):</strong>{" "}
                Custom market engineering, weekly buying signals, and delivery into your
                client-owned CRM or Clay workspace. You pay 50% at kickoff, 25% on Day 45, and 25%
                on Day 75.
              </li>
              <li>
                <strong>Managed Revenue Intelligence ($96,000–$120,000/yr · $8,000–$10,000/mo):</strong>{" "}
                Ongoing territory expansion, weekly signal monitoring, and revenue intelligence
                operations under a 6-to-12-month written SOW commitment.
              </li>
            </ul>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Day-7 Deliverable Guarantee:</strong> Applies to ready catalog verticals
              (Multi-Site Healthcare and Commercial Fleets). The clock starts once you pay and
              confirm target criteria. It pauses during client feedback delays or verified federal
              registry outages. If we miss your agreed Day-7 milestone on our side, we refund 100%
              or finish free. Pilot-scope and custom-scope timelines lock in writing at kickoff.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Transaction-Tax Pass-Through &amp; Services Characterization
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Services Characterization:</strong> Every Diagnostic, 90-Day Pilot, and
              Managed SOW covers integrated professional research, custom data engineering, and
              advisory deliverables. You hire our team for custom vertical intelligence—not
              prepackaged software licenses or off-the-shelf consumer lists.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Transaction-Tax Pass-Through:</strong> Stated fees exclude sales, use,
              value-added, gross-receipts, and similar transaction taxes. Where law requires tax
              collection, Sales Autonomy itemizes the tax on your invoice as a direct pass-through.
              You pay applicable transaction taxes unless you supply a valid tax-exemption
              certificate before invoicing.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. Company Data Only, Client-Direct BYOK &amp; CCPA § 1798.140(ag) Role
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy delivers verified operating-company records: parent entities, site
              counts, verified domains, buying signals, public team URLs, target buyer titles, and
              public source links. We never host, store, or resell personal emails, mobile numbers,
              or consumer profiles on our servers.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>CCPA § 1798.140(ag) Service-Provider Role (Client-Direct BYOK):</strong>{" "}
              During a Pilot or Managed engagement, you may connect your own Bring-Your-Own-Key
              (&ldquo;BYOK&rdquo;) contact tools inside your own CRM or Clay workspace. For any
              workflow we configure inside your tools, Sales Autonomy acts strictly as a
              &ldquo;Service Provider&rdquo; under Cal. Civ. Code § 1798.140(ag). We act only on
              your written instructions, store zero personal contact data on our infrastructure,
              never sell or share your data, and never reuse client data across accounts.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>HIPAA Non-Business-Associate Notice:</strong> Healthcare deliverables cover
              public clinic organizations only and hold zero patient health data (PHI). Do not send
              or upload PHI into Sales Autonomy. Sales Autonomy never acts as a HIPAA Business
              Associate.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Commercial License &amp; Intellectual Property
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              After full payment, Customer receives a perpetual, non-exclusive license to use
              delivered company records inside Customer&apos;s CRM, Clay workspace, spreadsheets,
              APIs, and private internal AI tools. Sales Autonomy retains all intellectual property
              in its software, pipelines, scoring models, and verification methods.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Customer may not resell, syndicate, sublicense, or publish Sales Autonomy company
              deliverables as a public directory or competing data feed.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. Strict Non-FCRA Notice &amp; Outbound Compliance (15 U.S.C. § 1681)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy is <strong>not</strong> a Consumer Reporting Agency under the Fair
              Credit Reporting Act (15 U.S.C. § 1681). Our company records, signals, and priority
              scores are <strong>not</strong> Consumer Reports. Never use our deliverables for
              credit, insurance underwriting, hiring checks, or housing decisions.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              You control all outbound tools connected to your CRM or Clay workspace. You hold full
              responsibility for following CAN-SPAM, TCPA, GDPR/PECR, and Do-Not-Call laws.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              6. Public Sources, Warranty Disclaimer &amp; Liability Cap
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Company facts come from public U.S. federal, state, and city filings (17 U.S.C. §
              105) plus live company websites. No government agency endorses Sales Autonomy. Our
              only express warranties are our Day-7 Diagnostic Deliverable Guarantee and our 30-day
              record replacement guarantee. All other deliverables and APIs come &ldquo;AS
              IS&rdquo; without implied warranties.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              To the fullest extent allowed by law, neither party owes indirect, incidental, or
              consequential damages. Our total liability under these Terms will never exceed the
              fees you paid us in the prior 12 months. Customer indemnifies Sales Autonomy against
              third-party claims arising from unlawful outreach, BYOK misuse, or prohibited FCRA
              use.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Both parties protect each other&apos;s confidential briefs, exclusion lists, and
              workspace credentials with reasonable commercial care.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              7. Governing Law, Incorporated Policies &amp; Legal Contact
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Delaware law governs these Terms without regard to conflict-of-law rules. Your
              engagement also incorporates our{" "}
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
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
