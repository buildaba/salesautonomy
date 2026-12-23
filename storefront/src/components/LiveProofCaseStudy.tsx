import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { LIVE_PROOF_CASE_STUDY } from "@/lib/modules";

export function LiveProofCaseStudy() {
  return (
    <div className="rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.1] overflow-hidden shadow-[0_12px_36px_rgba(30,28,26,0.05)]">
      <div className="px-6 sm:px-9 py-6 bg-[#22201e] text-[#f6f4ef] border-b border-[#322f2b] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#d8b796] mb-1.5">
            {LIVE_PROOF_CASE_STUDY.eyebrow} &middot; Case Study
          </div>
          <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#fcfbf8] leading-snug">
            {LIVE_PROOF_CASE_STUDY.headline}
          </h3>
          <p className="text-xs sm:text-sm text-[#f6f4ef]/75 mt-1.5 leading-relaxed">
            {LIVE_PROOF_CASE_STUDY.summary}
          </p>
        </div>

        <a
          href={LIVE_PROOF_CASE_STUDY.url}
          target="_blank"
          rel="noreferrer"
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#f6f4ef] hover:bg-white text-[#1e1c1a] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors self-start md:self-center"
        >
          <span>Visit {LIVE_PROOF_CASE_STUDY.domain}</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#945b3a]" />
        </a>
      </div>

      <div className="p-6 sm:p-9">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {LIVE_PROOF_CASE_STUDY.highlights.map((item) => (
            <ScrollReveal key={item.num}>
              <div className="h-full p-5 rounded-2xl bg-[#f6f4ef]/80 border border-[#1e1c1a]/[0.08] space-y-2">
                <div className="text-[11px] font-mono text-[#945b3a]">{item.num}</div>
                <div className="text-sm font-semibold text-[#1e1c1a] leading-snug">
                  {item.title}
                </div>
                <p className="text-xs text-[#5a564f] leading-relaxed">{item.desc}</p>
              </div>
            </ScrollReveal>
          ))}
        </div>

        <div className="pt-5 border-t border-[#1e1c1a]/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-[#5a564f] leading-relaxed">
            Every page, tracking table, email sequence, and ad account lives inside infrastructure
            the client owns outright.
          </p>
          <Link
            href="/start"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#1e1c1a] hover:text-[#945b3a] transition-colors shrink-0"
          >
            <span>See how we install yours</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
