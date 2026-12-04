"use client";

import Link from "next/link";
import { ArrowRight, Check, ExternalLink } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TiltSurface } from "@/components/ui/TiltSurface";

const LITE_FEATURES = [
  "50 verified proof accounts rolled up to true parent companies",
  "TAM and CRM Gap Scorecard across your target territory",
  "5-day async Loom walkthrough with zero sales calls",
  "Live domains, public proof links, and target buyer titles",
  "Fixed scope — no pilot blueprint and no rollover credit",
];

const EXEC_DIAGNOSTIC_FEATURES = [
  "100 verified proof accounts with parent rollups and source links",
  "10–20 live buying signals (new openings, ownership shifts, hiring, tech moves)",
  "3 sample account briefs showing how reps work each signal",
  "Full 90-Day Pilot Blueprint mapped to your CRM and Clay stack",
  "Private Executive Readout Room (/brief) with async Loom walkthrough",
  "100% credit toward a $20,000 pilot signed within 30 days",
];

const PILOT_FEATURES = [
  "Full ICP parent rollup (500–2,000+ target accounts) you own outright",
  "3–6 custom buying-event signals with Fit + Event + Recency scores",
  "Live HubSpot, Salesforce, and Clay routing with client-direct BYOK waterfall",
  "3–5 signal-specific sales plays written for your account executives",
  "Biweekly working sessions plus Day-90 signal-vs-control pipeline readout",
];

const MANAGED_FEATURES = [
  "Weekly Monday signal refresh and automated source quality monitoring",
  "Multi-territory and new vertical expansion as your team grows",
  "Ongoing CRM routing calibration and scoring model adjustments",
  "Monthly pipeline attribution comparing signal accounts vs. control",
  "Quarterly CRO and board GTM planning workshops",
];

export function PricingTierCards() {
  return (
    <div className="space-y-10">
      {/* STEP 1: PAID DIAGNOSTIC ENTRY (DECOY + RECOMMENDED) */}
      <div className="space-y-4">
        <ScrollReveal delay={0.02}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
            <div>
              <div className="text-xs font-semibold text-[#2e6f40]">
                Step 1 &middot; Paid Market Diagnostic (Zero Cold Calls)
              </div>
              <p className="text-xs text-[#5c5852] mt-0.5">
                Audit your market and verify live buying signals before funding a 90-day build.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-black/[0.1] text-xs font-medium text-[#141413] self-start sm:self-center shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
              <span>4 diagnostic slots per month</span>
            </span>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Tier 1A: $999 Diagnostic Lite (Self-Serve Decoy) */}
          <ScrollReveal delay={0.05} className="h-full">
            <TiltSurface className="rounded-3xl">
              <div className="h-full bg-white border border-black/[0.11] rounded-3xl p-8 flex flex-col justify-between shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-medium text-[#5c5852]">
                      Self-Serve Audit &middot; Async Only
                    </span>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#f0eee6] text-[#141413] border border-black/[0.07]">
                      5 Days
                    </span>
                  </div>
                  <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                    Diagnostic Lite
                  </h3>
                  <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
                    Check what generic data tools miss in your territory with a fixed-scope async
                    market audit.
                  </p>

                  <div className="pb-6 mb-6 border-b border-black/[0.08]">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-4xl font-serif font-medium text-[#141413]">$999</span>
                      <span className="text-xs text-[#6b665e]">one-time &middot; fixed scope</span>
                    </div>
                    <div className="text-xs text-[#5c5852] mt-1.5">
                      Async Loom walkthrough only &middot; Zero calls &middot; No rollover credit
                    </div>
                  </div>

                  <ul className="space-y-3 mb-8 text-sm text-[#141413]">
                    {LITE_FEATURES.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                        <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3">
                  <Link
                    href="/pilot?tier=diagnostic-lite"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Start $999 Diagnostic Lite</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <div className="text-center text-xs text-[#6b665e]">
                    Best for a fast territory check without a pilot roadmap
                  </div>
                </div>
              </div>
            </TiltSurface>
          </ScrollReveal>

          {/* Tier 1B: $2,500 Executive Market & Signal Diagnostic (Recommended) */}
          <ScrollReveal delay={0.09} className="h-full">
            <TiltSurface className="rounded-3xl">
              <div className="h-full bg-[#141413] text-[#faf9f5] rounded-3xl p-8 flex flex-col justify-between shadow-[0_20px_48px_rgba(20,20,19,0.16)] border border-black">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-medium text-[#86efac]">
                      Recommended &middot; 100% Credited to Pilot
                    </span>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/12 text-white">
                      7&ndash;10 Days
                    </span>
                  </div>
                  <h3 className="text-2xl font-serif font-medium text-white mb-2">
                    Executive Market &amp; Signal Diagnostic
                  </h3>
                  <p className="text-sm text-white/75 leading-relaxed mb-6">
                    Prove live buying signals across your real target market and receive a complete
                    90-Day Pilot Blueprint.
                  </p>

                  <div className="pb-6 mb-6 border-b border-white/12">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-4xl font-serif font-medium text-white">$2,500</span>
                      <span className="text-xs text-white/65">
                        100% applied to $20k pilot within 30 days
                      </span>
                    </div>
                    <div className="text-xs text-[#86efac] font-medium mt-1.5">
                      Day-7 Deliverable Guarantee &middot; 4 slots per month for senior quality
                    </div>
                  </div>

                  <ul className="space-y-3 mb-8 text-sm text-white/90">
                    {EXEC_DIAGNOSTIC_FEATURES.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                        <Check className="w-4 h-4 text-[#86efac] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3">
                  <Link
                    href="/pilot?tier=executive-diagnostic"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Reserve $2,500 Diagnostic</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <div className="text-center">
                    <Link
                      href="/brief/demo-healthcare"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-white/70 hover:text-white transition-colors"
                    >
                      <span>Preview an Executive Readout Room</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              </div>
            </TiltSurface>
          </ScrollReveal>
        </div>
      </div>

      {/* STEP 2: FULL ENGAGEMENT LADDER (90-DAY PILOT + MANAGED REVENUE INTELLIGENCE) */}
      <div className="space-y-4">
        <ScrollReveal delay={0.1}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
            <div>
              <div className="text-xs font-semibold text-[#2e6f40]">
                Step 2 &middot; Full Build &amp; Managed Operations
              </div>
              <p className="text-xs text-[#5c5852] mt-0.5">
                Integrated professional services SOW. You own every CRM workflow, table, and BYOK
                contact integration.
              </p>
            </div>
            <span className="text-xs font-medium text-[#5c5852]">
              Max 2 new pilots per quarter
            </span>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Tier 2: $20,000 90-Day Signal & Targeting Pilot */}
          <ScrollReveal delay={0.12} className="h-full">
            <TiltSurface className="rounded-3xl">
              <div className="h-full bg-white border border-black/[0.11] rounded-3xl p-8 flex flex-col justify-between shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-medium text-[#2e6f40]">
                      Integrated Services SOW
                    </span>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#f0eee6] text-[#141413] border border-black/[0.07]">
                      90 Days
                    </span>
                  </div>
                  <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                    90-Day Signal &amp; Targeting Pilot
                  </h3>
                  <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
                    We build your custom account universe, wire live buying signals, and deploy
                    routing inside your own CRM and Clay stack.
                  </p>

                  <div className="pb-6 mb-6 border-b border-black/[0.08]">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-4xl font-serif font-medium text-[#141413]">
                        $20,000
                      </span>
                      <span className="text-xs text-[#6b665e]">typical scope $18k&ndash;$25k</span>
                    </div>
                    <div className="text-xs text-[#5c5852] mt-1.5">
                      50% start &middot; 25% Day 45 &middot; 25% Day 75 &middot; Credit your $2,500
                      diagnostic
                    </div>
                    <div className="text-xs font-medium text-[#2e6f40] mt-2">
                      Client-direct BYOK waterfall under CCPA &sect; 1798.140(ag)
                    </div>
                  </div>

                  <ul className="space-y-3 mb-8 text-sm text-[#141413]">
                    {PILOT_FEATURES.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                        <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/pilot?tier=executive-diagnostic&path=pilot"
                  className="w-full py-3.5 px-5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Qualify via $2,500 Diagnostic</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </TiltSurface>
          </ScrollReveal>

          {/* Tier 3: $96k–$120k/yr Managed Revenue Intelligence */}
          <ScrollReveal delay={0.16} className="h-full">
            <TiltSurface className="rounded-3xl">
              <div className="h-full bg-[#f5f2ea] border border-black/[0.11] rounded-3xl p-8 flex flex-col justify-between shadow-[0_8px_28px_rgba(20,20,19,0.03)]">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-medium text-[#141413]">
                      Ongoing Partner &middot; Cap of 3&ndash;4 Clients
                    </span>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white text-[#141413] border border-black/[0.08]">
                      6&ndash;12 Months
                    </span>
                  </div>
                  <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                    Managed Revenue Intelligence
                  </h3>
                  <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
                    Keep your buying signals fresh every Monday, expand into new territories, and
                    track monthly pipeline lift for your board.
                  </p>

                  <div className="pb-6 mb-6 border-b border-black/[0.08]">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-4xl font-serif font-medium text-[#141413]">
                        $8k&ndash;$10k
                      </span>
                      <span className="text-xs text-[#6b665e]">/month ($96k&ndash;$120k/yr)</span>
                    </div>
                    <div className="text-xs text-[#5c5852] mt-1.5">
                      6&ndash;12 month commitment &middot; Replaces a $180k&ndash;$250k/yr in-house
                      team
                    </div>
                  </div>

                  <ul className="space-y-3 mb-8 text-sm text-[#141413]">
                    {MANAGED_FEATURES.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                        <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/pilot?tier=executive-diagnostic&path=managed"
                  className="w-full py-3.5 px-5 rounded-xl bg-white border border-black/15 hover:bg-[#faf9f5] text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Start With $2,500 Diagnostic</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </TiltSurface>
          </ScrollReveal>
        </div>
      </div>
    </div>
  );
}
