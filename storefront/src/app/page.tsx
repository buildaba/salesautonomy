import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { BeforeAfterComparison } from "@/components/BeforeAfterComparison";
import { InteractiveEngineShowcase } from "@/components/InteractiveEngineShowcase";
import { RevenueModulesGrid } from "@/components/RevenueModulesGrid";
import { LiveProofCaseStudy } from "@/components/LiveProofCaseStudy";

const WHY_OPERATORS_PAY = [
  {
    num: "01",
    title: "Offer & Awareness Math",
    body: "Picking the wrong funnel for your buyer stage burns cash fast. We map your LTV, close rate, and booking math before spending a dollar.",
  },
  {
    num: "02",
    title: "Human Direct-Response Copy",
    body: "Raw AI copy reads stiff and kills buyer trust. We write and edit every ad hook, headline, and qualification question by hand.",
  },
  {
    num: "03",
    title: "Clean Signal Over Cheap Leads",
    body: "Cheap forms flood calendars with no-shows. Split-pixel CAPI trains Meta strictly on qualified buyers who fit your revenue floor.",
  },
  {
    num: "04",
    title: "Pooled B2B Testing Data",
    body: "Winning tests from one B2B funnel sharpen every client playbook. You reach proven lifts faster than any solo hire can.",
  },
];

const HERO_PROOFS = [
  "Live in 14–21 days",
  "1-click human approvals",
  "100% inside accounts you own",
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a]">
      {/* 1. HERO — Clean Productized Agency Equation */}
      <section className="relative pt-36 pb-20 sm:pt-44 sm:pb-28 overflow-hidden paper-grain">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[920px] h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(148,91,58,0.065)_0%,transparent_70%)]"
        />

        <div className="relative z-10 max-w-5xl mx-auto px-6">
          <ScrollReveal delay={0}>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#945b3a]" />
              <span>AI-Native Paid Acquisition for B2B Founders &amp; Advisors</span>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.05}>
            <h1 className="text-4xl sm:text-6xl lg:text-[4.4rem] font-serif font-medium tracking-[-0.025em] leading-[1.04] text-[#1e1c1a] max-w-4xl mb-6">
              Own the acquisition engine that books your sales calls.
            </h1>
          </ScrollReveal>

          <ScrollReveal delay={0.1}>
            <p className="text-lg sm:text-xl text-[#5a564f] leading-relaxed max-w-2xl mb-9">
              You bring the offer and buyer stage. We install and run your qualification funnel, ad
              creatives, Meta/LinkedIn campaigns, tracking, and follow-up—inside accounts you own.
            </p>
          </ScrollReveal>

          <ScrollReveal delay={0.15}>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-8">
              <Link
                href="/start"
                className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#211f1d] text-[#f6f4ef] hover:bg-[#312e2b] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_10px_28px_rgba(30,28,26,0.16)] ring-1 ring-inset ring-white/[0.06]"
              >
                <span>See If You Qualify</span>
                <ArrowRight className="w-4 h-4 text-[#d8b796]" />
              </Link>
              <Link
                href="/pricing"
                className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.12] hover:border-[#945b3a]/40 text-[#1e1c1a] text-sm font-medium inline-flex items-center justify-center transition-colors"
              >
                View Pricing
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.2}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#5a564f]">
              {HERO_PROOFS.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#945b3a]" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 2. BEFORE VS. AFTER — Velocity + Owned Autonomy */}
      <section className="py-20 sm:py-24 bg-[#edeae2]/75 border-t border-[#1e1c1a]/[0.08]">
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-2.5">
                  Why Old Agencies Stall
                </p>
                <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.02em] leading-[1.08] text-[#1e1c1a]">
                  Weeks and four specialists—compressed into one owned engine.
                </h2>
              </div>
              <p className="text-sm sm:text-base text-[#5a564f] leading-relaxed max-w-md">
                We pair fast agentic builds with strict human judgment, split-pixel tracking, and
                guardrailed daily routines.
              </p>
            </div>
          </ScrollReveal>

          <BeforeAfterComparison />
        </div>
      </section>

      {/* 3. AUTONOMOUS ROUTINES IN ACTION */}
      <section
        id="routines"
        className="py-24 sm:py-28 border-t border-[#1e1c1a]/[0.08] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-2.5">
                  Autonomous Optimization Routines
                </p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#1e1c1a] mb-3">
                  Daily guardrails. Weekly split tests. 1-click approvals.
                </h2>
                <p className="text-sm sm:text-base text-[#5a564f] leading-relaxed">
                  Your campaigns never sit stale between monthly status calls. Automated routines
                  audit spend, test funnel leaks, and queue clear actions for your sign-off.
                </p>
              </div>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1e1c1a] hover:text-[#945b3a] transition-colors shrink-0"
              >
                <span>See the full operating rhythm</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.05}>
            <InteractiveEngineShowcase />
          </ScrollReveal>
        </div>
      </section>

      {/* 4. ONE CLEAN OFFER LADDER */}
      <section
        id="what-we-build"
        className="py-24 sm:py-28 bg-[#edeae2]/75 border-t border-[#1e1c1a]/[0.08] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-2.5">
                  Productized Offers
                </p>
                <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.02em] leading-[1.08] text-[#1e1c1a]">
                  Start with paid acquisition. Expand when your team scales.
                </h2>
              </div>
              <p className="text-sm sm:text-base text-[#5a564f] leading-relaxed max-w-md">
                Clear setup fees, clear monthly ops, and zero multi-year lock-in. Every asset sits
                inside accounts your company controls.
              </p>
            </div>
          </ScrollReveal>

          <RevenueModulesGrid />
        </div>
      </section>

      {/* 5. LIVE PROOF / CASE STUDY (scottleese.com strictly as proof) */}
      <section
        id="live-proof"
        className="py-24 sm:py-28 border-t border-[#1e1c1a]/[0.08] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <LiveProofCaseStudy />
          </ScrollReveal>
        </div>
      </section>

      {/* 6. WHY OPERATORS PAY US WHEN AI BUILDS PAGES */}
      <section className="py-24 sm:py-28 bg-[#edeae2]/75 border-t border-[#1e1c1a]/[0.08]">
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-2.5">
                What You Actually Pay For
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.02em] leading-[1.08] text-[#1e1c1a]">
                AI builds pages in minutes. Judgment still decides your ROI.
              </h2>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {WHY_OPERATORS_PAY.map((item, idx) => (
              <ScrollReveal key={item.num} delay={idx * 0.04}>
                <div className="h-full rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] p-7 space-y-3 shadow-[0_2px_16px_rgba(30,28,26,0.03)]">
                  <div className="font-serif text-3xl text-[#945b3a]/45 leading-none">
                    {item.num}
                  </div>
                  <h3 className="text-xl font-serif font-medium text-[#1e1c1a] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#5a564f] leading-relaxed">{item.body}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 7. CLOSING EXECUTIVE CTA */}
      <section className="py-24 sm:py-28 border-t border-[#1e1c1a]/[0.08]">
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="relative overflow-hidden rounded-3xl bg-[#22201e] text-[#f6f4ef] p-10 sm:p-14 border border-[#322f2b] ring-1 ring-inset ring-white/[0.06] shadow-[0_24px_60px_rgba(30,28,26,0.16)] flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[radial-gradient(circle,rgba(216,183,150,0.12)_0%,transparent_70%)]"
              />
              <div className="relative max-w-xl">
                <p className="text-xs font-medium text-[#d8b796] tracking-[0.02em] mb-3">
                  60-Second Fit Check
                </p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight leading-[1.1] text-[#fcfbf8] mb-3">
                  Ready to own your paid acquisition engine?
                </h2>
                <p className="text-sm sm:text-base text-[#f6f4ef]/75 leading-relaxed">
                  Answer five quick questions about your offer and pipeline. If it fits, book a
                  25-minute working session inside the next 72 hours.
                </p>
              </div>

              <div className="relative flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                <Link
                  href="/start"
                  className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#f6f4ef] hover:bg-white text-[#1e1c1a] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-[0_6px_20px_rgba(0,0,0,0.18)]"
                >
                  <span>Start 60-Second Fit Check</span>
                  <ArrowRight className="w-4 h-4 text-[#945b3a]" />
                </Link>
                <Link
                  href="/pricing"
                  className="min-h-[46px] px-7 py-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.09] text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center transition-colors"
                >
                  View Pricing
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
