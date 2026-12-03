import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, Sparkles } from "lucide-react";

export const metadata: Metadata = {
  title: "Simple, Transparent Pricing",
  description:
    "One clear build price ($4,500) for a Custom Vertical Account Database, plus optional Weekly Sync ($1,500/mo). Start with 50 free verified sample accounts.",
};

const PLANS = [
  {
    option: "Core Build",
    badge: "One-Time Delivery",
    name: "Custom Vertical Database",
    buildPrice: "$4,500",
    buildMeta: "One-time build · Live in 14 days",
    optionalMonthly: "$0/mo",
    optionalMeta: "Keep 100% of every record forever",
    summary:
      "Best for sales teams, RevOps leaders, and agencies that want a clean, complete vertical buyer database delivered ready to work.",
    featured: false,
    features: [
      "Complete account database researched strictly for your exact niche",
      "Local branches rolled up cleanly to true parent companies",
      "Up to 5 custom-researched fit columns built around how you qualify buyers",
      "Plain-English fit notes, source URLs, and last-checked dates on every row",
      "Verified decision-makers on your launch batch (<2% bounce target)",
      "HubSpot, Salesforce, Clay, CSV, plus private REST API & MCP key included",
    ],
    ctaLabel: "Get 50 Free Sample Accounts",
  },
  {
    option: "Live Market Monitoring",
    badge: "Most Popular",
    name: "Custom Database + Weekly Sync",
    buildPrice: "$4,500",
    buildMeta: "Initial build · Live in 14 days",
    optionalMonthly: "+ $1,500/mo",
    optionalMeta: "Weekly Monday updates · Cancel anytime",
    summary:
      "Best for teams that want fresh buyers, new locations, permits, licenses, and ownership changes pushed into their stack every Monday.",
    featured: true,
    features: [
      "Everything in the Custom Vertical Database build included",
      "Every Monday: newly opened companies, branches, permits, and licenses",
      "Acquisitions, closures, and out-of-fit accounts flagged automatically",
      "Fresh verified decision-makers synced straight to HubSpot, Salesforce, or Clay",
      "Plain-English weekly change log showing what moved in your market",
      "Cancel monthly sync anytime and keep 100% of every delivered record",
    ],
    ctaLabel: "Get 50 Free Sample Accounts",
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-6">
        {/* Header */}
        <div className="mb-12 pb-10 border-b border-black/10 max-w-3xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Simple, Transparent Pricing
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif tracking-tight leading-[1.08] text-[#141413] font-medium mb-4">
            One clear build price. Optional weekly updates.
          </h1>
          <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
            Inspect 50 real accounts from your target market before spending a dollar. Every
            delivered record sits inside your own stack and stays 100% yours.
          </p>
        </div>

        {/* Free Sample First Banner */}
        <div className="bg-white border border-black/12 rounded-2xl p-7 sm:p-9 mb-12 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ecfdf5] text-[#2e6f40] border border-[#a7f3d0] text-xs font-medium mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Approve Before Scale · Delivered in 48 Hours</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                Start with 50 free verified sample accounts.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] mt-2 leading-relaxed">
                Send your market rules in 60 seconds. We research 50 real accounts with parent
                rollups, custom fit fields, and source links so you judge our exact quality first.
              </p>
            </div>

            <div className="md:text-right shrink-0 space-y-3">
              <div>
                <div className="text-4xl font-serif font-medium text-[#141413]">$0</div>
                <div className="text-xs text-[#6b665e] mt-0.5">50 Real Accounts · 48 Hours</div>
              </div>
              <Link
                href="/pilot"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] text-[#faf9f5] text-sm font-medium hover:bg-[#2a2927] transition-colors inline-flex items-center justify-center gap-2 shadow-sm"
              >
                Get 50 Free Accounts
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* 2 Clear Plans */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`p-7 sm:p-8 rounded-2xl flex flex-col justify-between transition-all ${
                plan.featured
                  ? "bg-[#141413] text-[#faf9f5] shadow-[0_12px_32px_rgba(20,20,19,0.14)]"
                  : "bg-white border border-black/10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`text-xs font-medium ${
                      plan.featured ? "text-[#86efac]" : "text-[#6b665e]"
                    }`}
                  >
                    {plan.option}
                  </span>
                  <span
                    className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
                      plan.featured
                        ? "bg-white/12 text-white"
                        : "bg-[#f0eee6] text-[#5c5852]"
                    }`}
                  >
                    {plan.badge}
                  </span>
                </div>

                <h3
                  className={`text-2xl font-serif font-medium mb-2.5 ${
                    plan.featured ? "text-white" : "text-[#141413]"
                  }`}
                >
                  {plan.name}
                </h3>
                <p
                  className={`text-sm leading-relaxed mb-6 ${
                    plan.featured ? "text-white/75" : "text-[#5c5852]"
                  }`}
                >
                  {plan.summary}
                </p>

                {/* Price Box */}
                <div
                  className={`grid grid-cols-2 gap-3 pb-6 mb-6 border-b ${
                    plan.featured ? "border-white/12" : "border-black/8"
                  }`}
                >
                  <div
                    className={`rounded-xl p-3.5 ${
                      plan.featured
                        ? "bg-white/8 border border-white/10"
                        : "bg-[#faf9f5] border border-black/8"
                    }`}
                  >
                    <div
                      className={`text-[11px] mb-0.5 ${
                        plan.featured ? "text-white/65" : "text-[#6b665e]"
                      }`}
                    >
                      Database Build
                    </div>
                    <div
                      className={`text-2xl sm:text-3xl font-serif ${
                        plan.featured ? "text-white" : "text-[#141413]"
                      }`}
                    >
                      {plan.buildPrice}
                    </div>
                    <div
                      className={`text-[11px] mt-1 leading-snug ${
                        plan.featured ? "text-white/65" : "text-[#5c5852]"
                      }`}
                    >
                      {plan.buildMeta}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl p-3.5 ${
                      plan.featured
                        ? "bg-white/8 border border-white/10"
                        : "bg-[#faf9f5] border border-black/8"
                    }`}
                  >
                    <div
                      className={`text-[11px] font-medium mb-0.5 ${
                        plan.featured ? "text-[#86efac]" : "text-[#2e6f40]"
                      }`}
                    >
                      Weekly Sync
                    </div>
                    <div
                      className={`text-xl sm:text-2xl font-serif mt-0.5 ${
                        plan.featured ? "text-white" : "text-[#141413]"
                      }`}
                    >
                      {plan.optionalMonthly}
                    </div>
                    <div
                      className={`text-[11px] mt-1 leading-snug ${
                        plan.featured ? "text-white/65" : "text-[#5c5852]"
                      }`}
                    >
                      {plan.optionalMeta}
                    </div>
                  </div>
                </div>

                <ul className="space-y-3 mb-8">
                  {plan.features.map((f) => (
                    <li
                      key={f}
                      className={`flex items-start gap-2.5 text-sm leading-relaxed ${
                        plan.featured ? "text-white/90" : "text-[#141413]"
                      }`}
                    >
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          plan.featured ? "text-[#86efac]" : "text-[#2e6f40]"
                        }`}
                      />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href="/pilot"
                className={`w-full min-h-[46px] py-3 px-5 rounded-xl text-sm font-medium text-center transition-colors flex items-center justify-center gap-2 ${
                  plan.featured
                    ? "bg-[#faf9f5] text-[#141413] hover:bg-white"
                    : "bg-white border border-black/15 text-[#141413] hover:bg-[#f0eee6]"
                }`}
              >
                {plan.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>

        {/* Guarantee Banner */}
        <div className="bg-[#ecfdf5] border border-[#a7f3d0] rounded-2xl p-6 sm:p-7 mb-14 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <ShieldCheck className="w-6 h-6 text-[#2e6f40] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#141413] mb-1">
                Approve 50 Accounts First + 14-Day Live Guarantee
              </div>
              <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                Approve the exact field layout and accuracy on 50 real accounts for free. After
                approval, pay half at kickoff and half on Day 14—if we miss Day 14, we waive the
                second half and finish free. Any record breaking your fit rules gets replaced free
                for 30 days.
              </p>
            </div>
          </div>
          <Link
            href="/pilot"
            className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
          >
            Start Free Sample
          </Link>
        </div>

        {/* 3 Plain-English Promises */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
            <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
              01 · Proof on Every Row
            </div>
            <h3 className="text-lg font-serif font-medium text-[#141413] mb-2">
              Zero Black-Box Guessing
            </h3>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Every key field includes a plain-English qualification reason, source URL, and
              last-checked date—or a clear &ldquo;not verified&rdquo; tag.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
            <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
              02 · Pure Data Partner
            </div>
            <h3 className="text-lg font-serif font-medium text-[#141413] mb-2">
              Built for Agencies Too
            </h3>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              We never run outbound campaigns or compete for your clients. White-label delivery,
              non-solicitation, and partner pricing are available.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
            <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
              03 · Zero Lock-In
            </div>
            <h3 className="text-lg font-serif font-medium text-[#141413] mb-2">
              Delivered Straight to Your Stack
            </h3>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Every record arrives ready for HubSpot, Salesforce, Clay, CSV, REST API, or private
              MCP inside Claude and ChatGPT. Cancel weekly sync anytime and keep everything.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
