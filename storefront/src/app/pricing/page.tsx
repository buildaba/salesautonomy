import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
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
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-5xl mx-auto px-6">
        {/* Compact Header — keeps both price cards immediately visible above the fold */}
        <ScrollReveal>
          <div className="mb-9 max-w-3xl">
            <PremiumPill className="mb-4">
              Pricing &middot; 50 Free Sample Accounts First
            </PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] leading-[1.06] text-[#141413] font-medium mb-3">
              Pick a ready vertical or build from scratch.
            </h1>
            <p className="text-base text-[#5c5852] leading-relaxed">
              Approve 50 real accounts from your target market in 48 hours before paying a dollar.
              No new dashboard&mdash;every record lands in your stack and stays 100% yours.
            </p>
          </div>
        </ScrollReveal>

        {/* Option 1C Build Cards + Integrated Weekly Sync Toggle */}
        <div className="mb-9">
          <PricingTierCards />
        </div>

        {/* Single Clean Guarantee Strip */}
        <ScrollReveal delay={0.12}>
          <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-2xl p-6 sm:p-7 mb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="w-9 h-9 rounded-xl bg-white border border-black/[0.09] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#141413] mb-1">
                  Approve 50 Accounts Free + On-Time Live Guarantee
                </div>
                <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                  Inspect 50 verified accounts before spending a dollar. Once you approve, pay half
                  at kickoff and half on delivery (Day 7 for proven verticals, Day 14 for custom
                  builds)&mdash;if we miss the deadline, we waive the second half and finish free.
                </p>
              </div>
            </div>
            <Link
              href="/pilot?plan=sample-only"
              className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
            >
              Request 50 Free Accounts
            </Link>
          </div>
        </ScrollReveal>

        {/* 3 Plain-English Promises */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              code: "01 · Pure Corporate Data",
              title: "Built for Your Email & CRM Stack",
              body: "Clean parent records, verified domains, and target buyer titles plug straight into Clay or your email tool—zero personal email reselling.",
            },
            {
              code: "02 · Pure Data Partner",
              title: "Built for Agencies Too",
              body: "We never run outbound campaigns or compete for your clients. White-label delivery and written non-solicitation are available.",
            },
            {
              code: "03 · No New Dashboard",
              title: "Yours Forever",
              body: "Delivered straight to HubSpot, Salesforce, Clay, CSV, REST API, or private MCP. Pause weekly sync anytime and keep every record.",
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
