import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Refund & Delivery Guarantee Policy — Sales Autonomy",
  description:
    "Inspect 50 free sample accounts before paying, backed by our 14-day delivery guarantee, 30-day free replacements, and cancel-anytime weekly sync.",
};

export default function RefundPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            50 Free Accounts First · 14-Day Live Guarantee · Cancel Sync Anytime
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Refund &amp; Delivery Guarantee Policy
          </h1>
          <p className="text-sm text-[#6b665e]">Last Updated: December 3, 2026</p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Inspect 50 Free Sample Accounts Before Paying ($0)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              You never pay before seeing real data from your market. We deliver 50 verified sample
              accounts within 48 hours at zero cost. You approve the exact parent grouping, custom
              fields, domains, and source links before deciding to buy.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. 50/50 Milestone Billing &amp; On-Time Live Guarantee ($3,500 / $4,500 Builds)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              After you approve your 50-account sample, you pay 50% upfront to kick off the build
              ($1,750 for a $3,500 Proven Vertical build, or $2,250 for a $4,500 Custom Vertical
              build). You pay the remaining 50% when we deliver your full database on or before the
              agreed deadline (Day 7 for proven verticals, Day 14 for custom builds).
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>On-Time Delivery Guarantee:</strong> If we miss your agreed delivery deadline
              on our side, we waive the second 50% payment and finish your complete build free.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Because custom research and data engineering begin immediately after sample approval,
              the upfront 50% deposit is non-refundable once kickoff begins.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. 30-Day Free Record Replacement
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              For 30 days after final database delivery, flag any company record that misses your
              agreed buyer criteria. We audit and replace every qualifying miss at no extra cost.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Cancel Weekly Sync Anytime ($1,500/mo)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Optional Weekly Sync bills monthly with zero long-term contracts. Cancel anytime
              before your next billing cycle to stop future charges.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              When you cancel, you retain 100% permanent ownership of all corporate records already
              delivered. Partial-month refunds are not offered for active cycles already delivered,
              unless a confirmed delivery outage prevents your weekly sync.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. How to Request a Replacement, Cancellation, or Credit
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Email{" "}
              <a
                href="mailto:billing@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                billing@salesautonomy.com
              </a>{" "}
              with your workspace name and request details. We reply within one business day. See
              our{" "}
              <Link
                href="/terms"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Terms of Service
              </Link>{" "}
              for full commercial licensing terms.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
