import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, Sparkles } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TiltSurface } from "@/components/ui/TiltSurface";

export const metadata: Metadata = {
  title: "Simple, Transparent Pricing",
  description:
    "One clear build price ($4,500) for a Custom Vertical Account Database, plus optional Weekly Sync ($1,500/mo). Start with 50 free source-linked sample accounts.",
};

const PLANS = [
  {
    planParam: "one-time",
    option: "Core Build",
    badge: "One-Time Delivery",
    name: "Custom Vertical Database",
    buildPrice: "$4,500",
    buildMeta: "One-time build · Live in 14 days",
    optionalMonthly: "$0/mo",
    optionalMeta: "Keep 100% of every record forever",
    summary:
      "Best for sales teams, RevOps leaders, and agencies that want a clean, custom account database built from scratch and ready to work.",
    featured: false,
    features: [
      "Complete account database researched strictly for your exact niche",
      "Local branches rolled up cleanly to true parent companies",
      "Up to 5 custom-researched fit columns built around how you qualify accounts",
      "Raw facts separated from fit notes, with live source URLs and checked dates",
      "Verified domains, public leadership pages, and target buyer titles",
      "HubSpot, Salesforce, Clay, CSV, plus private REST API & MCP key included",
    ],
    ctaLabel: "Get 50 Free Sample Accounts",
  },
  {
    planParam: "live-sync",
    option: "Live Market Monitoring",
    badge: "Most Popular",
    name: "Custom Database + Weekly Sync",
    buildPrice: "$4,500",
    buildMeta: "Initial build · Live in 14 days",
    optionalMonthly: "+ $1,500/mo",
    optionalMeta: "Weekly Monday updates · Cancel anytime",
    summary:
      "Best for teams that want newly opened companies, new locations, metro permits, tech shifts, and ownership changes pushed into their stack every Monday.",
    featured: true,
    features: [
      "Everything in the Custom Vertical Database build included",
      "Every Monday: newly opened companies, branches, permits, and live tech shifts",
      "Acquisitions, closures, and out-of-fit accounts flagged automatically",
      "Only new and changed accounts synced straight to HubSpot, Salesforce, Clay, or API",
      "Plain-English weekly change log showing exactly what moved in your market",
      "Cancel monthly sync anytime and keep 100% of every delivered record",
    ],
    ctaLabel: "Get 50 Free Sample Accounts",
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[440px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-5xl mx-auto px-6">
        {/* Header */}
        <ScrollReveal>
          <div className="mb-12 pb-10 border-b border-black/[0.09] max-w-3xl">
            <PremiumPill className="mb-6">Pricing</PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] leading-[1.06] text-[#141413] font-medium mb-4">
              One clear build price. Optional weekly updates.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
              Inspect 50 real accounts from your target market before spending a dollar. No new
              dashboard to pay for—every record lands inside your own stack and stays 100% yours.
            </p>
          </div>
        </ScrollReveal>

        {/* Free Sample First Banner */}
        <ScrollReveal delay={0.05}>
          <div className="bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-9 mb-10 shadow-[0_10px_32px_rgba(20,20,19,0.04)]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#f0eee6] text-[#141413] border border-black/[0.08] text-xs font-medium mb-3">
                  <Sparkles className="w-3.5 h-3.5 text-[#2e6f40]" />
                  <span>Approve Before Scale · Delivered in 48 Hours</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                  Start with 50 free source-linked sample accounts.
                </h2>
                <p className="text-sm sm:text-base text-[#5c5852] mt-2 leading-relaxed">
                  Send your market rules in 60 seconds. We research 50 real accounts grouped by
                  parent company, custom-researched fields, and live source links so you judge our
                  exact quality first.
                </p>
              </div>

              <div className="md:text-right shrink-0 space-y-3">
                <div>
                  <div className="text-4xl font-serif font-medium text-[#141413]">$0</div>
                  <div className="text-xs text-[#6b665e] mt-0.5">50 Real Accounts · 48 Hours</div>
                </div>
                <Link
                  href="/pilot?plan=sample-only"
                  className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] text-[#faf9f5] text-sm font-medium hover:bg-[#2a2927] transition-all hover:-translate-y-0.5 inline-flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>Get 50 Free Accounts</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* 2 Clear Plans */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 items-stretch">
          {PLANS.map((plan, idx) => (
            <ScrollReveal key={plan.name} delay={0.07 + idx * 0.07} className="h-full">
              <TiltSurface className="rounded-3xl">
                <div
                  className={`h-full p-8 rounded-3xl flex flex-col justify-between transition-all ${
                    plan.featured
                      ? "bg-[#141413] text-[#faf9f5] shadow-[0_20px_48px_rgba(20,20,19,0.16)] border border-black"
                      : "bg-white border border-black/[0.11] shadow-[0_8px_28px_rgba(20,20,19,0.04)]"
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
                        plan.featured ? "border-white/12" : "border-black/[0.08]"
                      }`}
                    >
                      <div
                        className={`rounded-2xl p-3.5 ${
                          plan.featured
                            ? "bg-white/8 border border-white/10"
                            : "bg-[#faf9f5] border border-black/[0.08]"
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
                        className={`rounded-2xl p-3.5 ${
                          plan.featured
                            ? "bg-white/8 border border-white/10"
                            : "bg-[#faf9f5] border border-black/[0.08]"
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
                    href={`/pilot?plan=${plan.planParam}`}
                    className={`w-full min-h-[46px] py-3.5 px-5 rounded-xl text-sm font-medium text-center transition-colors flex items-center justify-center gap-2 ${
                      plan.featured
                        ? "bg-[#faf9f5] text-[#141413] hover:bg-white"
                        : "bg-[#faf9f5] border border-black/15 text-[#141413] hover:bg-[#f0eee6]"
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </TiltSurface>
            </ScrollReveal>
          ))}
        </div>

        {/* Guarantee Banner */}
        <ScrollReveal delay={0.14}>
          <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-2xl p-6 sm:p-7 mb-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="w-9 h-9 rounded-xl bg-white border border-black/[0.09] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#141413] mb-1">
                  Approve 50 Accounts First + 14-Day Live Guarantee
                </div>
                <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                  Approve the exact field layout and accuracy on 50 real accounts for free. After
                  approval, pay half at kickoff and half on Day 14&mdash;if we miss Day 14, we
                  waive the second half and finish free. Any record breaking your fit rules gets
                  replaced free for 30 days.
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
        </ScrollReveal>

        {/* 3 Plain-English Promises */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              code: "01 · Pure Corporate Data",
              title: "Built for Your Email & CRM Stack",
              body: "We deliver verified domains, leadership pages, and target buyer titles ready for your email tool—or connect your own key inside your CRM during setup.",
            },
            {
              code: "02 · Pure Data Partner",
              title: "Built for Agencies Too",
              body: "We never run outbound campaigns or compete for your clients. White-label delivery, non-solicitation, and partner pricing are available.",
            },
            {
              code: "03 · No New Dashboard",
              title: "Delivered Straight to Your Stack",
              body: "Every record arrives ready for HubSpot, Salesforce, Clay, CSV, REST API, or private MCP inside Claude and ChatGPT. Cancel weekly sync anytime and keep everything.",
            },
          ].map((card, idx) => (
            <ScrollReveal key={card.title} delay={0.08 + idx * 0.05} className="h-full">
              <div className="h-full bg-white border border-black/[0.1] rounded-2xl p-6 shadow-[0_4px_16px_rgba(20,20,19,0.03)]">
                <div className="text-xs font-medium text-[#2e6f40] mb-1.5">{card.code}</div>
                <h3 className="text-lg font-serif font-medium text-[#141413] mb-2">
                  {card.title}
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed">{card.body}</p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </div>
  );
}
