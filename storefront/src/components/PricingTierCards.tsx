"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, RefreshCw } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TiltSurface } from "@/components/ui/TiltSurface";

const PROVEN_FEATURES = [
  "Choose from 8 ready verticals (Healthcare Clinics, Fleets, K-12, Permits, GovCon, Benefits, and more)",
  "Built fresh for your exact states, size rules, and exclusions—never a shared generic list",
  "Local branches and LLCs rolled up cleanly under true parent companies",
  "Up to 5 custom-researched fit columns with plain-English notes and proof links",
  "Delivered to HubSpot, Salesforce, Clay, CSV, plus private REST API & MCP key included",
];

const CUSTOM_FEATURES = [
  "Everything in Proven Vertical Build, engineered from scratch for any B2B niche",
  "Brand-new public filings, trade directories, and custom website checks wired for your market",
  "Up to 5 custom-researched fit columns verified directly against live company websites",
  "Verified domains, public leadership pages, and target buyer titles ready for your email tool",
  "HubSpot, Salesforce, Clay, CSV, plus private REST API & MCP key included",
];

const WEEKLY_SYNC_BULLETS = [
  "Every Monday: newly opened companies, new locations, metro permits, and tech shifts added",
  "Acquisitions, closures, and out-of-fit accounts flagged automatically",
  "Only new and changed accounts synced straight to HubSpot, Salesforce, Clay, or API",
];

export function PricingTierCards() {
  const [weeklySync, setWeeklySync] = useState(true);

  const syncSuffix = weeklySync ? "&sync=weekly" : "";

  return (
    <div className="space-y-6">
      {/* Interactive Optional Weekly Sync Toggle Bar */}
      <ScrollReveal delay={0.03}>
        <div className="bg-[#f0eee6] border border-black/[0.1] rounded-2xl px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-white border border-black/[0.08] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-medium text-[#141413]">
                Keep your database updated every Monday?{" "}
                <span className="text-[#2e6f40] font-semibold">+$1,500/mo</span>
              </div>
              <p className="text-xs text-[#5c5852] mt-0.5 leading-relaxed">
                Optional recurring sync. Cancel anytime and keep 100% of every delivered record.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={weeklySync}
            onClick={() => setWeeklySync((prev) => !prev)}
            className="inline-flex items-center gap-3 self-start sm:self-center shrink-0 cursor-pointer group"
          >
            <span className="text-xs font-medium text-[#5c5852] group-hover:text-[#141413] transition-colors">
              {weeklySync ? "Weekly Sync On" : "One-Time Build Only"}
            </span>
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors border ${
                weeklySync
                  ? "bg-[#141413] border-[#141413]"
                  : "bg-white border-black/15"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform ${
                  weeklySync
                    ? "translate-x-6 bg-[#faf9f5]"
                    : "translate-x-1 bg-[#141413]/40"
                }`}
              />
            </span>
          </button>
        </div>
      </ScrollReveal>

      {/* Two Clear Build Paths */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Card 1: Proven Vertical Build ($3,500 · 5–7 days) */}
        <ScrollReveal delay={0.06} className="h-full">
          <TiltSurface className="rounded-3xl">
            <div className="h-full bg-white border border-black/[0.11] rounded-3xl p-8 flex flex-col justify-between shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-medium text-[#2e6f40]">
                    Fastest Launch &middot; 8 Ready Verticals
                  </span>
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#f0eee6] text-[#141413] border border-black/[0.07]">
                    5&ndash;7 Days
                  </span>
                </div>
                <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                  Proven Vertical Build
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
                  Start from one of our 8 proven data pipelines, built fresh to your exact states,
                  size filters, and 5 custom columns.
                </p>

                <div className="pb-6 mb-6 border-b border-black/[0.08]">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-4xl font-serif font-medium text-[#141413]">$3,500</span>
                    <span className="text-xs text-[#6b665e]">
                      {weeklySync ? "build +" : "one-time build"}
                    </span>
                    {weeklySync && (
                      <span className="text-xl font-serif font-medium text-[#2e6f40]">
                        $1,500/mo
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#5c5852] mt-1.5">
                    {weeklySync
                      ? "Half upfront after sample approval · Cancel monthly sync anytime"
                      : "Half upfront after sample approval · Half on Day 7 delivery"}
                  </div>
                </div>

                <ul className="space-y-3 mb-8 text-sm text-[#141413]">
                  {PROVEN_FEATURES.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                      <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <Link
                  href={`/pilot?plan=proven-vertical${syncSuffix}`}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Get 50 Free Sample Accounts</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <div className="text-center">
                  <Link
                    href="/use-cases"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5c5852] hover:text-[#141413] transition-colors"
                  >
                    <span>Browse all 8 ready verticals &amp; columns</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </TiltSurface>
        </ScrollReveal>

        {/* Card 2: Custom Build From Scratch ($4,500 · 14 days) */}
        <ScrollReveal delay={0.12} className="h-full">
          <TiltSurface className="rounded-3xl">
            <div className="h-full bg-[#141413] text-[#faf9f5] rounded-3xl p-8 flex flex-col justify-between shadow-[0_20px_48px_rgba(20,20,19,0.16)] border border-black">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-medium text-[#86efac]">
                    Any Niche &middot; Bespoke Sources
                  </span>
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/12 text-white">
                    14 Days
                  </span>
                </div>
                <h3 className="text-2xl font-serif font-medium text-white mb-2">
                  Custom Build From Scratch
                </h3>
                <p className="text-sm text-white/75 leading-relaxed mb-6">
                  Selling into a specialized market outside our catalog? We wire new public records
                  and custom website checks strictly for your team.
                </p>

                <div className="pb-6 mb-6 border-b border-white/12">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-4xl font-serif font-medium text-white">$4,500</span>
                    <span className="text-xs text-white/65">
                      {weeklySync ? "build +" : "one-time build"}
                    </span>
                    {weeklySync && (
                      <span className="text-xl font-serif font-medium text-[#86efac]">
                        $1,500/mo
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-white/70 mt-1.5">
                    {weeklySync
                      ? "Half upfront after sample approval · Cancel monthly sync anytime"
                      : "Half upfront after sample approval · Half on Day 14 delivery"}
                  </div>
                </div>

                <ul className="space-y-3 mb-8 text-sm text-white/90">
                  {CUSTOM_FEATURES.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                      <Check className="w-4 h-4 text-[#86efac] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <Link
                  href={`/pilot?plan=custom-build${syncSuffix}`}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Get 50 Free Sample Accounts</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <div className="text-center text-xs text-white/55">
                  Backed by our 14-day live-or-free guarantee
                </div>
              </div>
            </div>
          </TiltSurface>
        </ScrollReveal>
      </div>

      {/* Dedicated Optional Weekly Sync Breakdown Strip */}
      <ScrollReveal delay={0.15}>
        <div className="bg-white border border-black/[0.1] rounded-2xl p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 mb-5 border-b border-black/[0.08]">
            <div>
              <div className="text-xs font-medium text-[#2e6f40] mb-1">
                Optional Add-On for Either Build
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413]">
                Weekly Monday Sync &mdash; +$1,500/mo
              </h3>
            </div>
            <div className="text-xs text-[#5c5852]">
              No annual lock-in &middot; Cancel anytime &middot; Keep 100% of delivered accounts
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-[#141413]">
            {WEEKLY_SYNC_BULLETS.map((line) => (
              <div key={line} className="flex items-start gap-2.5 leading-relaxed">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>{line}</span>
              </div>
            ))}
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
