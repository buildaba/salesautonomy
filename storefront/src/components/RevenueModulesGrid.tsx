"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { PRODUCTIZED_OFFERS } from "@/lib/modules";

export function RevenueModulesGrid() {
  return (
    <div className="space-y-8">
      {PRODUCTIZED_OFFERS.map((offer, idx) => {
        const isExpansion = offer.id === "full-revenue-engine";

        return (
          <ScrollReveal key={offer.id} delay={idx * 0.06}>
            <div
              className={`rounded-3xl overflow-hidden border transition-shadow duration-300 ${
                isExpansion
                  ? "bg-[#fcfbf8] border-[#1e1c1a]/[0.14] shadow-[0_14px_40px_rgba(30,28,26,0.07)]"
                  : "bg-[#fcfbf8] border-[#945b3a]/25 shadow-[0_8px_28px_rgba(30,28,26,0.05)]"
              }`}
            >
              <div
                className={`px-6 sm:px-8 py-5 border-b flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  isExpansion
                    ? "bg-[#22201e] text-[#f6f4ef] border-[#322f2b]"
                    : "bg-[#edeae2]/90 text-[#1e1c1a] border-[#1e1c1a]/[0.08]"
                }`}
              >
                <div className="max-w-2xl">
                  <div
                    className={`text-[11px] font-medium uppercase tracking-[0.12em] mb-1 ${
                      isExpansion ? "text-[#d8b796]" : "text-[#945b3a]"
                    }`}
                  >
                    {offer.number} &middot; {offer.badge}
                  </div>
                  <h3
                    className={`text-2xl sm:text-[1.75rem] font-serif font-medium tracking-tight leading-snug ${
                      isExpansion ? "text-[#fcfbf8]" : "text-[#1e1c1a]"
                    }`}
                  >
                    {offer.name}
                  </h3>
                  <p
                    className={`text-xs sm:text-sm mt-1 leading-relaxed ${
                      isExpansion ? "text-[#f6f4ef]/75" : "text-[#5a564f]"
                    }`}
                  >
                    {offer.subtitle}
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-1 shrink-0">
                  <span
                    className={`text-lg font-serif font-medium ${
                      isExpansion ? "text-[#fcfbf8]" : "text-[#1e1c1a]"
                    }`}
                  >
                    {offer.buildPrice}{" "}
                    <span
                      className={`text-xs font-sans font-normal ${
                        isExpansion ? "text-[#f6f4ef]/65" : "text-[#78736a]"
                      }`}
                    >
                      setup ({offer.buildTiming})
                    </span>
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      isExpansion ? "text-[#d8b796]" : "text-[#945b3a]"
                    }`}
                  >
                    + {offer.monthlyPrice} ({offer.monthlyTerm})
                  </span>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-7">
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1e1c1a]">
                      {offer.part1Label}
                    </div>
                    <span className="text-xs text-[#78736a]">{offer.part1Meta}</span>
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-3.5 ${
                      offer.components.length === 6
                        ? "md:grid-cols-2 lg:grid-cols-3"
                        : "md:grid-cols-2"
                    }`}
                  >
                    {offer.components.map((comp) => (
                      <div
                        key={comp.num}
                        className="p-4 sm:p-5 rounded-2xl bg-[#f6f4ef]/80 border border-[#1e1c1a]/[0.08] space-y-1.5"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="text-[11px] font-mono text-[#945b3a] shrink-0">
                            {comp.num}
                          </span>
                          <span className="text-sm font-semibold text-[#1e1c1a] leading-snug">
                            {comp.title}
                          </span>
                        </div>
                        <p className="text-xs text-[#5a564f] leading-relaxed">{comp.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3.5 pt-6 border-t border-[#1e1c1a]/[0.08]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1e1c1a]">
                      {offer.part2Label}
                    </div>
                    <span className="text-xs text-[#78736a]">{offer.part2Meta}</span>
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-3.5 ${
                      offer.monthlyBuckets.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"
                    }`}
                  >
                    {offer.monthlyBuckets.map((bucket) => (
                      <div
                        key={bucket.title}
                        className="p-4 sm:p-5 rounded-2xl bg-[#f6f4ef]/80 border border-[#1e1c1a]/[0.08] space-y-1.5"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-[#1e1c1a]">
                            {bucket.title}
                          </span>
                          {bucket.price && (
                            <span className="text-xs font-medium text-[#945b3a] shrink-0">
                              {bucket.price}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5a564f] leading-relaxed">{bucket.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 sm:px-8 py-4 bg-[#f2efe8]/80 border-t border-[#1e1c1a]/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs text-[#5a564f] leading-relaxed max-w-3xl">
                  <strong className="font-semibold text-[#1e1c1a]">Best for:</strong>{" "}
                  {offer.whoItFits}
                </p>
                <Link
                  href={offer.ctaHref}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1e1c1a] hover:text-[#945b3a] transition-colors shrink-0"
                >
                  <span>{offer.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </ScrollReveal>
        );
      })}
    </div>
  );
}
