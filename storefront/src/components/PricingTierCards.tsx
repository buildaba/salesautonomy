"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { ENGAGEMENT_LADDER } from "@/lib/modules";

export function PricingTierCards() {
  const { core, expansion, assessment, partner, handover } = ENGAGEMENT_LADDER;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Core Offer — Autonomous Acquisition Engine */}
        <ScrollReveal delay={0.03} className="h-full">
          <div className="h-full bg-[#fcfbf8] text-[#1e1c1a] rounded-3xl p-8 sm:p-9 border-2 border-[#945b3a]/35 flex flex-col justify-between shadow-[0_10px_32px_rgba(30,28,26,0.06)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <span className="text-xs font-medium text-[#945b3a]">
                  {core.step} &middot; {core.badge}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#f4ebe4] border border-[#e3cfc1] text-[#834e30] font-medium">
                  {core.timing}
                </span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a] mb-3">
                {core.title}
              </h3>

              <div className="flex items-baseline gap-2.5 flex-wrap mb-1.5">
                <span className="text-4xl font-serif font-medium text-[#1e1c1a] whitespace-nowrap">
                  {core.price}
                </span>
                <span className="text-xs text-[#78736a]">one-time setup sprint</span>
              </div>
              <div className="text-xs font-medium text-[#945b3a] mb-4">{core.monthlyNote}</div>

              <p className="text-sm text-[#5a564f] leading-relaxed mb-6 pb-6 border-b border-[#1e1c1a]/[0.08]">
                {core.summary}
              </p>

              <ul className="space-y-2.5 text-sm text-[#1e1c1a] mb-8">
                {core.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 leading-snug">
                    <Check className="w-4 h-4 text-[#945b3a] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/start?offer=acquisition-engine"
              className="w-full py-3.5 px-5 rounded-xl bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2 ring-1 ring-inset ring-white/[0.06]"
            >
              <span>Check Fit for Core Engine</span>
              <ArrowRight className="w-4 h-4 text-[#d8b796]" />
            </Link>
          </div>
        </ScrollReveal>

        {/* Expansion Tier — Full B2B Revenue Engine */}
        <ScrollReveal delay={0.07} className="h-full">
          <div className="h-full bg-[#22201e] text-[#f6f4ef] rounded-3xl p-8 sm:p-9 border border-[#322f2b] ring-1 ring-inset ring-white/[0.06] flex flex-col justify-between shadow-[0_18px_46px_rgba(30,28,26,0.16)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <span className="text-xs font-medium text-[#d8b796]">
                  {expansion.step} &middot; {expansion.badge}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.09] text-[#f6f4ef]/90">
                  {expansion.timing}
                </span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#fcfbf8] mb-3">
                {expansion.title}
              </h3>

              <div className="flex items-baseline gap-2.5 flex-wrap mb-1.5">
                <span className="text-4xl font-serif font-medium text-[#fcfbf8] whitespace-nowrap">
                  {expansion.price}
                </span>
                <span className="text-xs text-[#f6f4ef]/65">{expansion.creditNote}</span>
              </div>
              <div className="text-xs font-medium text-[#d8b796] mb-4">{expansion.monthlyNote}</div>

              <p className="text-sm text-[#f6f4ef]/75 leading-relaxed mb-6 pb-6 border-b border-white/[0.1]">
                {expansion.summary}
              </p>

              <ul className="space-y-2.5 text-sm text-[#f6f4ef]/90 mb-8">
                {expansion.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 leading-snug">
                    <Check className="w-4 h-4 text-[#d8b796] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/start?offer=full-revenue-engine"
              className="w-full py-3.5 px-5 rounded-xl bg-[#f6f4ef] hover:bg-white text-[#1e1c1a] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Scope Full Revenue Engine</span>
              <ArrowRight className="w-4 h-4 text-[#945b3a]" />
            </Link>
          </div>
        </ScrollReveal>
      </div>

      {/* Optional Starting Step for Expansion Tier */}
      <ScrollReveal delay={0.1}>
        <div className="rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.1] p-7 sm:p-9 shadow-[0_4px_18px_rgba(30,28,26,0.03)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <div className="text-xs font-medium text-[#945b3a] mb-2">{assessment.step}</div>
              <h3 className="text-2xl font-serif font-medium text-[#1e1c1a] mb-2">
                {assessment.title}
              </h3>
              <div className="flex items-baseline gap-2.5 flex-wrap mb-3">
                <span className="text-3xl font-serif font-medium text-[#1e1c1a]">
                  {assessment.price}
                </span>
                <span className="text-xs text-[#78736a]">
                  {assessment.timing} &middot; {assessment.creditNote}
                </span>
              </div>
              <p className="text-sm text-[#5a564f] leading-relaxed">{assessment.summary}</p>
            </div>

            <div className="lg:col-span-7 lg:border-l lg:border-[#1e1c1a]/[0.08] lg:pl-8 flex flex-col justify-between gap-5">
              <ul className="space-y-2.5 text-sm text-[#1e1c1a]">
                {assessment.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 leading-snug">
                    <Check className="w-4 h-4 text-[#945b3a] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div>
                <Link
                  href="/start?offer=full-revenue-engine"
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#1e1c1a] hover:text-[#945b3a] transition-colors"
                >
                  <span>Check fit for an assessment</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>

      {/* After Day 90 Options for Expansion Tier */}
      <ScrollReveal delay={0.13}>
        <div className="rounded-3xl bg-[#edeae2]/85 border border-[#1e1c1a]/[0.08] p-7 sm:p-9">
          <div className="text-xs font-medium text-[#945b3a] mb-3">
            Expansion Tier &middot; Choose Your Path After Day 90
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:divide-x md:divide-[#1e1c1a]/[0.09]">
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xl font-serif font-medium text-[#1e1c1a]">{partner.title}</h3>
                <span className="text-lg font-serif font-medium text-[#1e1c1a]">
                  {partner.price}
                  <span className="text-xs font-sans text-[#78736a]">{partner.unit}</span>
                </span>
              </div>
              <p className="text-sm text-[#5a564f] leading-relaxed">{partner.summary}</p>
            </div>

            <div className="space-y-2.5 md:pl-8">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xl font-serif font-medium text-[#1e1c1a]">{handover.title}</h3>
                <span className="text-lg font-serif font-medium text-[#1e1c1a]">
                  {handover.price}
                  <span className="text-xs font-sans text-[#78736a]"> {handover.unit}</span>
                </span>
              </div>
              <p className="text-sm text-[#5a564f] leading-relaxed">{handover.summary}</p>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
