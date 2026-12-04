import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { PricingTierCards } from "@/components/PricingTierCards";
import { FAQAccordion, type FAQItem } from "@/components/FAQAccordion";

export const metadata: Metadata = {
  title: "Pricing — Market Diagnostics, 90-Day Pilots & Managed Intelligence",
  description:
    "Start with a $999 Diagnostic Lite or $2,500 Executive Diagnostic (100% credited to a $20,000 90-day pilot). Managed Revenue Intelligence runs $8k–$10k/mo.",
};

const COST_COMPARISONS = [
  {
    name: "In-House Stack + Hires",
    price: "$180,000–$250,000/yr",
    body: "A RevOps engineer, a data engineer, and an enterprise ZoomInfo license cost $180k–$250k every year before a custom signal ships.",
    highlight: false,
  },
  {
    name: "Generic Data Vendors",
    price: "$25,000–$60,000/yr",
    body: "Shared lists, duplicate local LLCs, stale tags, and annual lock-in your account executives still clean by hand.",
    highlight: false,
  },
  {
    name: "Sales Autonomy",
    price: "$2,500 → $20k Pilot",
    body: "Prove live buying signals in 7–10 days, credit 100% into a 90-day pilot, and own every table inside your CRM and Clay.",
    highlight: true,
  },
];

const PRICING_FAQS: FAQItem[] = [
  {
    q: "How does payment work for the $20,000 90-Day Signal & Targeting Pilot?",
    a: "Most pilots range from $18,000 to $25,000 based on territory size and signal count. You pay 50% at start, 25% at Day 45, and 25% at Day 75. We deduct your full $2,500 Executive Diagnostic fee when you sign within 30 days.",
  },
  {
    q: "Why do you cap diagnostics at 4 slots per month?",
    a: "Senior engineers verify every parent rollup, live signal, and account brief by hand alongside our automated pipelines. Limiting intake to 4 diagnostics per month and 2 new pilots per quarter protects data quality and executive bandwidth.",
  },
  {
    q: "Who meets your minimum fit floor?",
    a: "We work best with $3M–$50M ARR teams selling $25,000+ ACV deals with 3+ quota-carrying AEs (or funded founder-led enterprise outbound) and a named executive sponsor.",
  },
  {
    q: "How do you handle contact emails and CCPA privacy rules?",
    a: "We deliver verified company accounts, live buying signals, domains, leadership pages, and target buyer titles. For contact outreach, we configure a client-direct BYOK waterfall inside your own Clay or CRM account under CCPA § 1798.140(ag).",
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-5xl mx-auto px-6">
        {/* Compact Header */}
        <ScrollReveal>
          <div className="mb-10 max-w-3xl">
            <PremiumPill className="mb-4">
              Pricing &middot; 4 Diagnostic Slots Per Month
            </PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] leading-[1.06] text-[#141413] font-medium mb-3">
              Start with paid proof. Scale only when the signals work.
            </h1>
            <p className="text-base text-[#5c5852] leading-relaxed">
              Skip cold discovery calls and stale annual list contracts. Prove your market gaps in
              5&ndash;10 days, then build a signal engine your team owns outright.
            </p>
          </div>
        </ScrollReveal>

        {/* Hormozi Decoy + Barbell Pricing Cards */}
        <div className="mb-12">
          <PricingTierCards />
        </div>

        {/* 3-Column Cost Anchor */}
        <ScrollReveal delay={0.1}>
          <section className="mb-10">
            <div className="mb-5 max-w-2xl">
              <div className="text-xs font-medium text-[#2e6f40] mb-1.5">Cost Comparison</div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium tracking-[-0.02em] text-[#141413]">
                Compare against an in-house RevOps and data stack.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {COST_COMPARISONS.map((item) => (
                <div
                  key={item.name}
                  className={`rounded-2xl p-6 flex flex-col justify-between ${
                    item.highlight
                      ? "bg-white border border-[#2e6f40]/35 shadow-[0_6px_20px_rgba(46,111,64,0.06)]"
                      : "bg-white border border-black/[0.1] shadow-[0_4px_14px_rgba(20,20,19,0.03)]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-[#5c5852]">{item.name}</span>
                      {item.highlight && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#2e6f40] border border-[#a7f3d0]">
                          Client-Owned
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-2xl font-serif font-medium mb-2.5 ${
                        item.highlight ? "text-[#2e6f40]" : "text-[#141413]"
                      }`}
                    >
                      {item.price}
                    </div>
                    <p className="text-sm text-[#5c5852] leading-relaxed">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* Single Clean Guarantee Strip */}
        <ScrollReveal delay={0.12}>
          <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-2xl p-6 sm:p-7 mb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="w-9 h-9 rounded-xl bg-white border border-black/[0.09] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#141413] mb-1">
                  Day-7 Deliverable Guarantee + 100% Diagnostic Credit
                </div>
                <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                  We deliver your exact agreed proof accounts, live buying signals, and TAM Gap
                  Scorecard on time, or we refund 100%. Sign a $20,000 90-day pilot within 30 days
                  and we credit your full $2,500 Executive Diagnostic fee.
                </p>
              </div>
            </div>
            <Link
              href="/pilot"
              className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
            >
              Start Diagnostic
            </Link>
          </div>
        </ScrollReveal>

        {/* 3 Plain-English Promises */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-14">
          {[
            {
              code: "01 · Integrated Services SOW",
              title: "You Own Every Workflow",
              body: "We build directly inside your HubSpot, Salesforce, Clay, and Postgres workspaces. Every pipeline, score, and table stays yours.",
            },
            {
              code: "02 · Client-Direct BYOK",
              title: "Built for CCPA Compliance",
              body: "We deliver verified company and signal data only. Contact enrichment runs through your own API keys under CCPA § 1798.140(ag).",
            },
            {
              code: "03 · Senior Bandwidth",
              title: "Strict Fit Standards",
              body: "We serve teams with $25k+ ACV, 3+ reps, and an executive sponsor. We cap intake at 4 diagnostics per month and 2 pilots per quarter.",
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

        {/* Pricing FAQ */}
        <section>
          <ScrollReveal>
            <div className="mb-5 max-w-2xl">
              <div className="text-xs font-medium text-[#2e6f40] mb-1.5">Pricing FAQ</div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium tracking-[-0.02em] text-[#141413]">
                Straight answers before you start.
              </h2>
            </div>
          </ScrollReveal>
          <FAQAccordion items={PRICING_FAQS} />
        </section>
      </div>
    </div>
  );
}
