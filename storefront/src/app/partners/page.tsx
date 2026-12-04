import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { PartnerProgramClient } from "@/components/PartnerProgramClient";

export const metadata: Metadata = {
  title: "Executive & PE Operating Partner Referrals — Sales Autonomy",
  description:
    "Bespoke portfolio-wide market diagnostics and 90-day signal pilots for private equity operating partners, CRO advisors, and GTM leaders.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function PartnersPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[440px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Hero Header */}
        <div className="mb-12 pb-10 border-b border-black/[0.09]">
          <PremiumPill className="mb-6">Executive &amp; PE Operating Partner Referrals</PremiumPill>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] leading-[1.06] text-[#141413] font-medium mb-4">
                Bring verified market diagnostics to your portfolio.
              </h1>
              <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
                We work with private equity operating partners, CRO advisors, and GTM leaders.
                Introduce a portfolio company and we build a private, source-backed Market
                Diagnostic in 7–10 days.
              </p>
            </div>
            <Link
              href="/brief/demo-healthcare"
              className="min-h-[46px] px-5 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 self-start md:self-auto transition-colors shadow-sm"
            >
              <span>Inspect Sample Readout</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Interactive Executive Referral Tracks + Intake Form */}
        <PartnerProgramClient />
      </div>
    </div>
  );
}
