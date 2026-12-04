import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { VerticalCatalogBuilder } from "@/components/VerticalCatalogBuilder";

export const metadata: Metadata = {
  title: "Verified Market Catalog & Custom Signals",
  description:
    "Browse 8 proven B2B verticals led by multi-site healthcare, name up to 5 custom facts or signals, and launch your Market Diagnostic.",
};

export default function UseCasesPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[440px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Header */}
        <ScrollReveal>
          <div className="mb-12 pb-10 border-b border-black/[0.09] max-w-3xl">
            <PremiumPill className="mb-6">Verified Market Catalog &middot; 8 Verticals</PremiumPill>
            <h1 className="text-4xl sm:text-6xl font-serif tracking-[-0.025em] leading-[1.06] text-[#141413] font-medium mb-4">
              Pick your market. Name the signals and facts you sell on.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
              Every record includes parent grouping, live domains, and clickable proof links. Choose
              a vertical below, name up to 5 custom columns, and scope your Market Diagnostic.
            </p>
          </div>
        </ScrollReveal>

        {/* Interactive 8-Vertical Catalog + Custom Research Spec Builder */}
        <div className="mb-16">
          <VerticalCatalogBuilder />
        </div>

        {/* Record Structure Guarantee */}
        <ScrollReveal>
          <div className="bg-[#f0eee6] border border-black/[0.1] rounded-3xl p-8 sm:p-10 mb-14">
            <div className="max-w-2xl mb-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Every Record Follows One Clear Standard</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
                We separate verified source facts from fit scores.
              </h2>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Whether an account executive reads HubSpot or an AI assistant queries your API,
                every account carries four verifiable layers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: "1. One Clean Parent Record",
                  desc: "We group local sites and LLCs cleanly under one true parent company with zero duplicates.",
                },
                {
                  title: "2. Source Facts + Signal Score",
                  desc: "We store the raw public observation in one column and transparent Fit + Event + Recency scores in another.",
                },
                {
                  title: "3. Direct Source Link",
                  desc: "Every row carries a live URL and check date so reps verify proof in one click.",
                },
                {
                  title: "4. Ready for BYOK Routing",
                  desc: "Clean domains, leadership pages, and target buyer titles flow straight into HubSpot, Salesforce, or Clay.",
                },
              ].map((box) => (
                <div
                  key={box.title}
                  className="bg-white border border-black/[0.08] rounded-2xl p-5"
                >
                  <div className="text-sm font-medium text-[#141413] mb-1.5">{box.title}</div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">{box.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        {/* Custom Niche CTA */}
        <ScrollReveal>
          <div className="bg-[#141413] text-[#faf9f5] rounded-3xl p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_18px_44px_rgba(20,20,19,0.16)]">
            <div className="max-w-xl">
              <div className="text-xs font-medium text-[#86efac] mb-2">
                Selling into a specialized niche?
              </div>
              <h2 className="text-3xl font-serif font-medium text-white mb-2">
                Audit your exact market in 5&ndash;10 days&mdash;zero cold calls.
              </h2>
              <p className="text-sm text-white/75 leading-relaxed">
                Start with a $999 Diagnostic Lite or a $2,500 Executive Diagnostic. Inspect verified
                proof accounts and live buying signals before committing to a $20,000 90-day pilot.
              </p>
            </div>
            <Link
              href="/pilot"
              className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <span>Start Your Diagnostic</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </ScrollReveal>
      </div>
    </div>
  );
}
