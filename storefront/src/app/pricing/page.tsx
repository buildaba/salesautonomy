import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { PricingTierCards } from "@/components/PricingTierCards";

export const metadata: Metadata = {
  title: "Simple, Transparent Pricing",
  description:
    "Start from a proven vertical ($3,500 in 5–7 days) or build any custom niche from scratch ($4,500 in 14 days), plus optional Weekly Sync ($1,500/mo). Start with 50 free verified sample accounts.",
};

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
              Pick a ready vertical or build from scratch.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
              Inspect 50 real accounts from your target market before paying a dollar. No new
              dashboard to learn&mdash;every record lands inside your own stack and stays 100% yours.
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
                  <span>Approve Before Scale &middot; Delivered in 48 Hours</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                  Start with 50 free source-linked sample accounts.
                </h2>
                <p className="text-sm sm:text-base text-[#5c5852] mt-2 leading-relaxed">
                  Describe your target buyers in 60 seconds. We research 50 real accounts grouped by
                  parent company, custom-researched fields, and live proof links so you judge our
                  exact quality first.
                </p>
              </div>

              <div className="md:text-right shrink-0 space-y-3">
                <div>
                  <div className="text-4xl font-serif font-medium text-[#141413]">$0</div>
                  <div className="text-xs text-[#6b665e] mt-0.5">50 Real Accounts &middot; 48 Hours</div>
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

        {/* Interactive Option 1C Build Paths + Weekly Sync Add-On */}
        <div className="mb-10">
          <PricingTierCards />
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
                  Approve 50 Accounts First + On-Time Live Guarantee
                </div>
                <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                  Approve the exact field layout and accuracy on 50 real accounts for free. After
                  approval, pay half at kickoff and half on delivery (Day 7 for proven verticals,
                  Day 14 for custom builds)&mdash;if we miss the deadline, we waive the second half
                  and finish free.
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
