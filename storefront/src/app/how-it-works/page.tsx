import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Database,
  MailCheck,
  LineChart,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { REVENUE_SYSTEMS, type RevenueSystemSlug } from "@/lib/modules";

export const metadata: Metadata = {
  title: "How It Works | 14–21 Day Setup Sprint & Autonomous Routines",
  description:
    "How Sales Autonomy installs your qualification funnel, split-pixel tracking, ad creatives, and daily/weekly optimization routines inside accounts your company owns.",
};

const SYSTEM_ICONS: Record<RevenueSystemSlug, typeof Database> = {
  "acquisition-engine": LineChart,
  "target-market-database": Database,
  "outbound-engine": MailCheck,
  "ai-workflows": Sparkles,
};

const THREE_STAGES = [
  {
    step: "01",
    label: "Days 1–5 · Blueprint & Math",
    title: "Lock your offer and unit economics",
    body: "We map your buyer awareness stage, LTV, close rate, and target cost per booked call. You see the exact math and funnel structure before we build a screen.",
  },
  {
    step: "02",
    label: "Days 6–21 · Owned Installation",
    title: "Build inside accounts you control",
    body: "We ship your qualification funnel (owned Next.js or client-owned Perspective), split-pixel Meta CAPI, 72-hour show-up sequence, and paused ABO test creatives.",
  },
  {
    step: "03",
    label: "Day 22+ · Autonomous Ops",
    title: "Run daily guardrails and weekly tests",
    body: "Every morning we audit spend against 2x target CPA, every Monday we ship statistically proven funnel tests, and every Friday we send a clear booked-call report.",
  },
];

const HYBRID_FUNNEL_RULES = [
  {
    track: "Client-Owned Perspective Funnel",
    when: "Best when you already have a clean main site and want rapid mobile quiz or VSL split tests inside your own Perspective workspace.",
  },
  {
    track: "Owned Next.js Funnel & Editorial Site",
    when: "Best when you want a custom site, /links bio hub, First-Party Traffic Radar, zero per-lead platform caps, or strict TCPA/TrustedForm control.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-32 pb-24">
      <section className="max-w-5xl mx-auto px-6 pb-16 border-b border-[#1e1c1a]/[0.08]">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-3">How It Works</p>
          <h1 className="text-4xl sm:text-5xl font-serif tracking-tight leading-[1.08] text-[#1e1c1a] font-medium mb-4">
            Installed in 14–21 days. Compounding every week after.
          </h1>
          <p className="text-base sm:text-lg text-[#5a564f] leading-relaxed mb-8">
            Most agencies burn two months on slide decks and hold your assets hostage. We install
            your acquisition engine inside your own accounts, then run guardrailed daily and weekly
            routines with 1-click approvals.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              href="/start"
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ring-1 ring-inset ring-white/[0.06]"
            >
              <span>See If You Qualify</span>
              <ArrowRight className="w-4 h-4 text-[#d8b796]" />
            </Link>
            <Link
              href="/pricing"
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/14 hover:border-[#945b3a]/40 text-[#1e1c1a] text-sm font-medium inline-flex items-center justify-center transition-colors"
            >
              View Pricing
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16 bg-[#edeae2]/65 border-b border-[#1e1c1a]/[0.08]">
        <div className="max-w-5xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {THREE_STAGES.map((stage) => (
              <div
                key={stage.step}
                className="bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] rounded-2xl p-7 shadow-[0_2px_12px_rgba(30,28,26,0.03)]"
              >
                <div className="text-xs font-medium text-[#945b3a] mb-2">
                  {stage.step} &middot; {stage.label}
                </div>
                <h2 className="text-xl font-serif font-medium text-[#1e1c1a] mb-2">
                  {stage.title}
                </h2>
                <p className="text-sm text-[#5a564f] leading-relaxed">{stage.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hybrid Funnel Choice */}
      <section className="pt-16 max-w-5xl mx-auto px-6">
        <div className="rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] p-7 sm:p-9 shadow-[0_4px_18px_rgba(30,28,26,0.03)]">
          <div className="max-w-2xl mb-6">
            <p className="text-xs font-medium text-[#945b3a] mb-1.5">Zero Lock-In Architecture</p>
            <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a] mb-2">
              Right funnel stack for your business—never forced into one box.
            </h2>
            <p className="text-sm text-[#5a564f] leading-relaxed">
              Both options pipe straight into your closed-won attribution ledger and plain-text
              72-hour show-up sequence.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HYBRID_FUNNEL_RULES.map((item) => (
              <div
                key={item.track}
                className="p-5 rounded-2xl bg-[#f6f4ef]/80 border border-[#1e1c1a]/[0.08]"
              >
                <div className="text-sm font-semibold text-[#1e1c1a] mb-1.5">{item.track}</div>
                <p className="text-xs sm:text-sm text-[#5a564f] leading-relaxed">{item.when}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* All 4 Owned Systems */}
      <section className="py-20 max-w-5xl mx-auto px-6">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-medium text-[#945b3a] mb-2">What You Walk Away Owning</p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#1e1c1a] font-medium mb-3">
            Start with Paid Acquisition. Add the full B2B stack when ready.
          </h2>
          <p className="text-sm sm:text-base text-[#5a564f] leading-relaxed">
            System 01 is our Core Offer (14–21 days). Systems 02–04 unlock inside the Full B2B
            Revenue Engine for scaling sales teams.
          </p>
        </div>

        <div className="space-y-6">
          {REVENUE_SYSTEMS.map((sys) => {
            const Icon = SYSTEM_ICONS[sys.slug];
            return (
              <div
                key={sys.slug}
                className="bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] rounded-3xl p-7 sm:p-9 shadow-[0_4px_18px_rgba(30,28,26,0.03)]"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-5">
                    <div className="flex items-center gap-2.5 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-[#f4ebe4] border border-[#e3cfc1] flex items-center justify-center text-[#945b3a]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-medium text-[#945b3a]">
                        {sys.number} &middot; {sys.title}
                      </span>
                    </div>
                    <h3 className="text-2xl font-serif font-medium text-[#1e1c1a] mb-2.5 leading-snug">
                      {sys.headline}
                    </h3>
                    <p className="text-sm text-[#5a564f] leading-relaxed">{sys.summary}</p>
                  </div>

                  <div className="lg:col-span-7 lg:border-l lg:border-[#1e1c1a]/[0.08] lg:pl-8">
                    <div className="text-xs font-medium text-[#78736a] mb-3">
                      What you own when it ships
                    </div>
                    <ul className="space-y-3 text-sm text-[#1e1c1a]">
                      {sys.deliverables.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 leading-snug">
                          <Check className="w-4 h-4 text-[#945b3a] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-14 rounded-2xl bg-[#edeae2]/85 border border-[#1e1c1a]/[0.08] p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <ShieldCheck className="w-5 h-5 text-[#945b3a] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#1e1c1a] mb-1">
                For Your Technical &amp; Legal Team
              </div>
              <p className="text-xs sm:text-sm text-[#5a564f] leading-relaxed">
                Every workflow integrates cleanly with HubSpot, Salesforce, Cal.com, and Meta CAPI
                inside client-owned accounts. Full security attestations and privacy docs live in
                our Trust Center.
              </p>
            </div>
          </div>
          <Link
            href="/trust"
            className="px-4 py-2.5 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/14 hover:border-[#945b3a]/40 text-[#1e1c1a] text-xs font-medium shrink-0 transition-colors"
          >
            Trust &amp; Security
          </Link>
        </div>
      </section>
    </div>
  );
}
