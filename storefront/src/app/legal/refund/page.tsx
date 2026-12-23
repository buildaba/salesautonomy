import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Refund, Pilot Credit & Deliverable Guarantee — Sales Autonomy",
  description:
    "Clear refund, pilot credit, and milestone billing rules for Diagnostic Lite ($999), Executive Diagnostic ($2,500), 90-Day Pilots ($20,000), and Managed Revenue Intelligence.",
};

export default function RefundPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Day-7 Deliverable Guarantee · 100% Diagnostic Pilot Credit · Clear SOW Milestones
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Refund &amp; Deliverable Guarantee Policy
          </h1>
          <p className="text-sm text-[#6b665e]">Last Updated: December 4, 2026</p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Diagnostic Lite ($999 · 5 Business Days)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Diagnostic Lite is a fixed-scope, asynchronous market audit delivered within 5
              business days. Custom engineering begins right after checkout, so the $999 fee is
              non-refundable once work starts.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              This entry tier does not credit toward a 90-Day Pilot. If we miss the 5-business-day
              delivery window on our side, we refund $999 in full.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Executive Market &amp; Signal Diagnostic ($2,500 · 7–10 Days · 100% Pilot Credit)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              The $2,500 Executive Diagnostic delivers a parent-company market map, signal gap
              scorecard, verified proof records, and private readout brief.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Day-7 Deliverable Guarantee:</strong> Applies to ready catalog verticals
              (Multi-Site Healthcare and Commercial Fleets; Custom Scope verticals follow the
              kickoff-agreed delivery date). If we miss your agreed readout milestone on our side,
              we refund $2,500 in full or finish the work free. The clock pauses only for client
              scope delays or verified public-registry outages.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>100% Pilot Credit:</strong> Sign a $20,000 90-Day Pilot within 30 calendar
              days of your diagnostic delivery. We apply the entire $2,500 directly to your kickoff
              invoice ($17,500 net).
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. 90-Day Signal &amp; Targeting Pilot ($20,000 Standard; $18,000–$25,000 by SOW)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              We bill 90-Day Pilots across three clear milestones: <strong>50% at kickoff</strong>,{" "}
              <strong>25% on Day 45</strong>, and <strong>25% on Day 75</strong>. Every
              deliverable ships into your client-owned CRM or Clay workspace.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Each milestone reserves dedicated research and data engineering capacity, so paid
              milestone invoices are non-refundable once that phase begins.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>30-Day Free Record Replacement:</strong> For 30 days after delivery, flag any
              company record that misses your written SOW criteria. We audit and replace every
              qualifying miss at no extra charge.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Managed Revenue Intelligence ($96,000–$120,000/yr · $8,000–$10,000/mo)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Managed engagements run on a 6-to-12-month written SOW commitment billed monthly. Send
              30 days&apos; written notice before your term ends to stop renewal.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              You keep perpetual internal rights to every company record delivered and paid for. We
              do not issue partial-month refunds unless a confirmed platform outage stops your
              weekly sync.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. Transaction Taxes &amp; Client-Direct BYOK Scope
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              All SOWs represent integrated professional services, and stated fees exclude
              applicable sales or use taxes passed through as itemized charges. Any client-direct
              BYOK contact tools run inside your own CRM or Clay workspace under{" "}
              <Link
                href="/legal/dpa"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                CCPA § 1798.140(ag) Service-Provider terms
              </Link>
              . Third-party BYOK vendor fees remain directly between you and your chosen provider.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              6. How to Request a Credit, Replacement, or Notice
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Email{" "}
              <a
                href="mailto:billing@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                billing@salesautonomy.com
              </a>{" "}
              with your company name and SOW reference. We reply within one business day. Review our{" "}
              <Link
                href="/terms"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Terms of Service
              </Link>{" "}
              for full commercial terms.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
