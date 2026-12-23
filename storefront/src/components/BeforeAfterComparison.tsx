import { Check, X } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

const OLD_AGENCY_POINTS = [
  "4–8 weeks waiting on a copywriter, designer, media buyer, and developer.",
  "Cold ads dump buyers onto a generic homepage with broken pixel tracking.",
  "You pay for cheap leads that no-show or never match your deal size.",
  "When you pause, the agency walks away with your funnels and ad history.",
];

const ENGINE_POINTS = [
  "Live in 14–21 days inside your own ad accounts, domains, and CRM.",
  "Split-pixel tracking trains Meta strictly on qualified calls—never blank clicks.",
  "Daily and weekly AI routines guard spend, run A/B tests, and cut fresh angles.",
  "Every live change waits for your 1-click approval. You keep every asset forever.",
];

export function BeforeAfterComparison() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      <ScrollReveal delay={0.02} className="h-full">
        <div className="h-full rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] p-7 sm:p-9 flex flex-col justify-between shadow-[0_4px_20px_rgba(30,28,26,0.03)]">
          <div>
            <div className="flex items-center justify-between gap-3 mb-5">
              <span className="text-xs font-medium uppercase tracking-[0.1em] text-[#78736a]">
                Before · The Old Agency Stack
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#f2efe8] border border-[#1e1c1a]/[0.07] text-[11px] font-medium text-[#5a564f]">
                4–8 Weeks · 4 Specialists
              </span>
            </div>
            <h3 className="text-2xl font-serif font-medium text-[#1e1c1a] mb-5 leading-snug">
              Slow launches, rented accounts, and noisy lead forms.
            </h3>
            <ul className="space-y-3.5 text-sm text-[#5a564f]">
              {OLD_AGENCY_POINTS.map((item) => (
                <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="w-5 h-5 rounded-full bg-[#edeae2] text-[#78736a] flex items-center justify-center shrink-0 mt-0.5">
                    <X className="w-3 h-3" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.06} className="h-full">
        <div className="h-full rounded-3xl bg-[#22201e] text-[#f6f4ef] border border-[#322f2b] ring-1 ring-inset ring-white/[0.06] p-7 sm:p-9 flex flex-col justify-between shadow-[0_18px_46px_rgba(30,28,26,0.16)]">
          <div>
            <div className="flex items-center justify-between gap-3 mb-5">
              <span className="text-xs font-medium uppercase tracking-[0.1em] text-[#d8b796]">
                After · SalesAutonomy Engine
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.1] text-[11px] font-medium text-[#f6f4ef]/90">
                14–21 Days · Autonomous Ops
              </span>
            </div>
            <h3 className="text-2xl font-serif font-medium text-[#fcfbf8] mb-5 leading-snug">
              Fast installation, owned accounts, and daily optimization loops.
            </h3>
            <ul className="space-y-3.5 text-sm text-[#f6f4ef]/88">
              {ENGINE_POINTS.map((item) => (
                <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="w-5 h-5 rounded-full bg-[#945b3a]/30 border border-[#d8b796]/35 text-[#d8b796] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
