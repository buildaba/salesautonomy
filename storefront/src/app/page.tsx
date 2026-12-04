import Link from 'next/link';
import {
  ArrowRight,
  Check,
  X,
  Database,
  ShieldCheck,
  Clock,
  FileCheck2,
  ScanSearch,
  Building2,
  Wrench,
  Truck,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { PremiumPill } from '@/components/ui/PremiumPill';
import { ScrollReveal } from '@/components/ui/ScrollReveal';
import { TiltSurface } from '@/components/ui/TiltSurface';
import { DataPathComparison } from '@/components/DataPathComparison';
import { InteractiveDatabaseShowcase } from '@/components/InteractiveDatabaseShowcase';
import { PricingTierCards } from '@/components/PricingTierCards';
import { FAQAccordion, type FAQItem } from '@/components/FAQAccordion';

const USE_CASES = [
  {
    icon: Building2,
    nicheParam: 'healthcare',
    tag: 'Multi-Location Healthcare',
    title: 'Roll up independent clinic and dental groups',
    summary:
      'Map every medical, dental, or therapy group with 2+ locations under its true parent company. Stop working 8 duplicate branch rows.',
    columns: [
      'Verified clinic count and operating states',
      'Independent vs. PE or national-chain ownership',
      'New clinic openings, ownership shifts, and EHR portal proof',
    ],
  },
  {
    icon: ScanSearch,
    nicheParam: 'tech-stack',
    tag: 'Live Web & Tech-Stack Scans',
    title: 'Detect live software across niche markets',
    summary:
      'Scan hard-to-track organizations—like K-12 school districts or regional groups—to identify the exact hiring, HR, or core platform they run today.',
    columns: [
      'Live platform detection with clickable careers proof',
      'Active vs. closed status confirmed directly on each site',
      'Clean domains and target buyer titles ready for your stack',
    ],
  },
  {
    icon: Wrench,
    nicheParam: 'trades',
    tag: 'Commercial Trades & Permits',
    title: 'Catch facility expansions and licensed contractors',
    summary:
      'Combine commercial building permits across major U.S. metros with live website checks so reps reach buyers right as projects start.',
    columns: [
      'Active license class and commercial project focus',
      'Recent commercial buildout permits with valuation and dates',
      'Clean domains, team page links, and target buyer titles',
    ],
  },
  {
    icon: Truck,
    nicheParam: 'fleets',
    tag: 'Fleets, Warehouses & Franchises',
    title: 'Track operating units and ownership shifts',
    summary:
      'Find regional commercial fleets, warehouses, or multi-unit operators that standard contact lists ignore or mislabel.',
    columns: [
      'Active fleet size, driver counts, or unit counts confirmed',
      'Acquisitions, new openings, and operating status changes',
      'Clean domains, parent structure, and target buyer titles',
    ],
  },
];

const STEPS = [
  {
    step: '01',
    timing: '5–10 Days · $999 or $2,500',
    title: 'Run a paid Market Diagnostic',
    body: 'Skip cold discovery calls. We audit your territory, verify 50–100 proof accounts, surface live buying signals, and deliver an async Loom.',
    outcomes: [
      '50–100 verified parent accounts with clickable source links',
      '10–20 live buying signals and 3 account briefs ($2,500 tier)',
      'Private Executive Readout Room + 90-Day Pilot Blueprint',
    ],
  },
  {
    step: '02',
    timing: '90 Days · $20,000 Pilot',
    title: 'Build your owned signal engine',
    body: 'Credit 100% of your $2,500 diagnostic toward a 90-day pilot. We wire your full account universe, custom signals, and CRM routing.',
    outcomes: [
      '500–2,000+ parent accounts rolled up inside your own stack',
      '3–6 custom buying-event signals with transparent scoring',
      'Live HubSpot, Salesforce, and Clay routing + BYOK waterfall',
    ],
  },
  {
    step: '03',
    timing: 'Ongoing · $8k–$10k/mo',
    title: 'Scale with Managed Intelligence',
    body: 'Keep signals fresh every Monday while we monitor public sources, expand territories, and track signal-vs-control pipeline lift.',
    outcomes: [
      'Weekly Monday signal refresh and automated source QA',
      'Monthly pipeline attribution and routing calibration',
      'Quarterly CRO and board GTM workshops (3–4 partners max)',
    ],
  },
];

const FIT_YES = [
  'Average deal ACV of $25,000 or higher',
  '3+ quota-carrying AEs (or funded founder-led enterprise outbound)',
  '$3M–$50M ARR selling into healthcare or niche B2B markets',
  'Named executive sponsor (CEO, CRO, VP Sales, or VP RevOps)',
  'Teams that want to own their CRM, Clay, and BYOK workflows',
];

const FIT_NO = [
  'High-volume SMB offers with average deal sizes under $25,000',
  'Buyers hunting for cheap personal email dumps or mass spam lists',
  'Projects without an active executive sponsor on the revenue team',
  'Unpaid discovery call loops and drawn-out agency pitch decks',
];

const FAQS: FAQItem[] = [
  {
    q: 'Why do you charge for a diagnostic instead of booking free discovery calls?',
    a: 'Free sales calls waste executive time on slide decks. A paid diagnostic lets us prove real parent rollups, live buying signals, and CRM gaps in your market within 5–10 days. We cap intake at 4 slots per month to protect senior engineering bandwidth.',
  },
  {
    q: 'What is the difference between the $999 Diagnostic Lite and the $2,500 Executive Diagnostic?',
    a: 'Diagnostic Lite ($999) delivers 50 proof accounts, a TAM and CRM Gap Scorecard, and an async Loom in 5 days with no rollover credit. The $2,500 Executive Diagnostic adds 100 proof accounts, 10–20 live buying signals, 3 account briefs, a 90-Day Pilot Blueprint, and a private Readout Room. We also credit 100% toward a $20,000 pilot signed within 30 days.',
  },
  {
    q: 'How do we get contact emails if you deliver company and signal data?',
    a: 'We deliver strictly verified company records, live buying signals, clean domains, leadership pages, and target buyer titles. During your 90-day pilot, we wire a client-direct BYOK contact waterfall inside your own Clay or CRM account under CCPA § 1798.140(ag).',
  },
  {
    q: 'How does the Day-7 Deliverable Guarantee work?',
    a: 'We confirm your exact account count, target signals, and scorecard scope at kickoff. If we miss our Day-7 delivery window on our side, we refund 100% of your diagnostic fee.',
  },
  {
    q: 'Do we own the data and workflows after the 90-Day Pilot?',
    a: 'Yes. Every parent account table, custom buying signal, scoring model, and Clay or CRM workflow lives inside your own infrastructure. You never rent your own territory back from us.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413]">
      {/* 1. HERO — Clean Matte-Tan Light Mode, Newsreader + Inter */}
      <section className="relative pt-32 pb-20 sm:pt-36 sm:pb-24 overflow-hidden paper-grain">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.05)_0%,transparent_70%)]"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6">
          <div className="max-w-3xl">
            <ScrollReveal delay={0}>
              <PremiumPill className="mb-7">
                Chicago Revenue Intelligence &middot; 4 Diagnostic Slots Per Month
              </PremiumPill>
            </ScrollReveal>

            <ScrollReveal delay={0.07}>
              <h1 className="text-4xl sm:text-6xl lg:text-[4.15rem] font-serif font-medium tracking-[-0.024em] leading-[1.05] text-[#141413] mb-6">
                Own the custom account data other providers miss.
              </h1>
            </ScrollReveal>

            <ScrollReveal delay={0.14}>
              <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-2xl mb-9">
                Built from scratch for your market, continuously enriched, and synced weekly to your
                source of truth.
              </p>
            </ScrollReveal>

            <ScrollReveal delay={0.2}>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-14">
                <Link
                  href="/pilot"
                  className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_8px_24px_rgba(20,20,19,0.15)]"
                >
                  <span>Start Your Market Diagnostic</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/sample"
                  className="min-h-[50px] px-7 py-3.5 rounded-xl bg-white/95 border border-black/[0.13] hover:border-black/25 hover:bg-white text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]"
                >
                  Inspect Live Proof
                </Link>
              </div>
            </ScrollReveal>
          </div>

          {/* 4 Plain-English Promises */}
          <ScrollReveal delay={0.25}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-9 border-t border-black/[0.09]">
              {[
                {
                  icon: FileCheck2,
                  title: '$999 / $2,500 Diagnostic',
                  desc: 'Start with 50–100 verified proof accounts, live signals, and a CRM Gap Scorecard in 5–10 days.',
                },
                {
                  icon: Sparkles,
                  title: 'Zero Cold Discovery Calls',
                  desc: 'Skip pitch decks. Review your private Executive Readout Room and async Loom walkthrough first.',
                },
                {
                  icon: Database,
                  title: 'Live Signals + CRM Sync',
                  desc: 'We build inside HubSpot, Salesforce, Clay, and Postgres with client-direct BYOK routing.',
                },
                {
                  icon: Clock,
                  title: 'Day-7 Deliverable Guarantee',
                  desc: 'We deliver your agreed proof accounts, signals, and scorecard on time, or we refund 100%.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="group flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-white border border-black/[0.09] shadow-[0_2px_8px_rgba(20,20,19,0.03)] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5 group-hover:border-[#2e6f40]/35 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[#141413]">{item.title}</div>
                      <p className="text-xs text-[#5c5852] leading-relaxed mt-1">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 2. REAL VERIFIED PROOF — Live Output Right Under Hero */}
      <section
        id="inside-the-engine"
        className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#5c5852] mb-2">Real Output</p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                  See what lands in your database.
                </h2>
                <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                  Click through real companies our pipeline pulls, groups, and verifies—complete
                  with live domains and public source links.
                </p>
              </div>
              <Link
                href="/brief/demo-healthcare"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors shrink-0"
              >
                <span>Preview an Executive Readout Room</span>
                <ExternalLink className="w-4 h-4" />
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08}>
            <InteractiveDatabaseShowcase />
          </ScrollReveal>
        </div>
      </section>

      {/* 3. HOW THE DATA FLOWS — Messy Way vs. Dedicated Data Pipeline */}
      <section className="py-20 sm:py-24 border-t border-black/[0.09]">
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#5c5852] mb-2">How the Data Flows</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                Stop renting stale lists. Own a signal engine that updates itself.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                We act as your dedicated revenue intelligence engineering team. We pull official
                filings and live websites, merge branch duplicates, and route weekly signals into
                your CRM.
              </p>
            </div>
          </ScrollReveal>

          <DataPathComparison />
        </div>
      </section>

      {/* 4. REAL USE CASES — Concrete Vertical Breakdowns */}
      <section
        id="use-cases"
        className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#5c5852] mb-2">Core Verticals</p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                  Anchored on healthcare and niche B2B markets.
                </h2>
                <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                  Start from one of our 8 proven markets or bring a specialized vertical. We verify
                  every account and buying signal against live public records.
                </p>
              </div>
              <Link
                href="/use-cases"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors shrink-0"
              >
                <span>See all 8 verticals &amp; custom columns</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {USE_CASES.map((uc, idx) => {
              const Icon = uc.icon;
              return (
                <ScrollReveal key={uc.title} delay={idx * 0.06} className="h-full">
                  <TiltSurface className="rounded-2xl">
                    <div className="h-full bg-white border border-black/[0.1] rounded-2xl p-7 flex flex-col justify-between shadow-[0_6px_22px_rgba(20,20,19,0.03)]">
                      <div>
                        <div className="flex items-center justify-between gap-3 mb-4">
                          <span className="text-xs font-medium text-[#141413] bg-[#f0eee6] border border-black/[0.08] px-2.5 py-1 rounded-md">
                            {uc.tag}
                          </span>
                          <div className="w-9 h-9 rounded-xl bg-[#faf9f5] border border-black/8 flex items-center justify-center text-[#141413]">
                            <Icon className="w-4 h-4" />
                          </div>
                        </div>
                        <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2.5 leading-snug">
                          {uc.title}
                        </h3>
                        <p className="text-sm text-[#5c5852] leading-relaxed mb-5">{uc.summary}</p>
                        <ul className="space-y-2 text-sm text-[#141413]">
                          {uc.columns.map((col) => (
                            <li key={col} className="flex items-start gap-2.5">
                              <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                              <span>{col}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-5 mt-6 border-t border-black/[0.07]">
                        <Link
                          href={`/pilot?niche=${uc.nicheParam}`}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors"
                        >
                          <span>Scope a diagnostic in this market</span>
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </TiltSurface>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. HOW IT WORKS + WHO WE WORK WITH (ACCEPTANCE FLOOR) */}
      <section
        id="how-it-works"
        className="py-20 sm:py-24 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6 space-y-12">
          <div>
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-[#5c5852] mb-2">How It Works</p>
                  <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]">
                    Prove the signals first. Build only what pays off.
                  </h2>
                </div>
                <Link
                  href="/pilot"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors shrink-0"
                >
                  <span>Start your diagnostic</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.08}>
              <div className="rounded-3xl bg-white border border-black/[0.1] overflow-hidden shadow-[0_14px_40px_rgba(20,20,19,0.04)]">
                <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-black/[0.08]">
                  {STEPS.map((item) => (
                    <div
                      key={item.step}
                      className="group p-8 sm:p-9 flex flex-col justify-between hover:bg-[#faf9f5]/80 transition-colors duration-300"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 pb-6 mb-6 border-b border-black/[0.07]">
                          <span className="font-serif text-5xl font-normal tracking-[-0.04em] leading-none text-[#141413]/20 group-hover:text-[#141413]/45 transition-colors duration-300">
                            {item.step}
                          </span>
                          <span className="px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.07] text-[11px] font-medium text-[#5c5852]">
                            {item.timing}
                          </span>
                        </div>

                        <h3 className="text-2xl font-serif font-medium text-[#141413] mb-3 leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-sm text-[#5c5852] leading-relaxed">{item.body}</p>
                      </div>

                      <div className="pt-6 mt-8 border-t border-black/[0.07]">
                        <div className="text-[11px] font-medium text-[#6b665e] mb-3">
                          What you receive
                        </div>
                        <ul className="space-y-2.5 text-xs sm:text-sm text-[#141413]">
                          {item.outcomes.map((out) => (
                            <li key={out} className="flex items-start gap-2.5 leading-snug">
                              <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                              <span>{out}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Who We Work With (And Who We Pass On) + In-House Cost Anchor */}
          <div id="who-we-work-with" className="scroll-mt-20">
            <ScrollReveal delay={0.08}>
              <div className="bg-white border border-black/[0.11] rounded-3xl p-8 sm:p-10 shadow-[0_12px_36px_rgba(20,20,19,0.04)]">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-9 items-start">
                  <div className="lg:col-span-5 space-y-5">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#f5f2ea] text-[#141413] text-xs font-medium mb-4">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#2e6f40]" />
                        <span>Minimum Acceptance Floor</span>
                      </div>
                      <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-3 leading-snug">
                        Who we work with&mdash;and who we pass on.
                      </h2>
                      <p className="text-sm text-[#5c5852] leading-relaxed">
                        We take 4 diagnostic clients per month and 2 new pilots per quarter. Clear
                        fit rules protect senior quality on every engagement.
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-[#f5f2ea] border border-black/[0.09]">
                      <div className="text-[11px] font-semibold text-[#2e6f40] mb-1">
                        In-House Cost Anchor
                      </div>
                      <div className="text-xl font-serif font-medium text-[#141413] mb-1.5">
                        $180k&ndash;$250k/yr to build this inside
                      </div>
                      <p className="text-xs text-[#5c5852] leading-relaxed">
                        Hiring a RevOps engineer, a data engineer, and an enterprise ZoomInfo stack
                        costs $180k&ndash;$250k every year before your first live signal ships.
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="h-full p-6 rounded-2xl bg-[#faf9f5] border border-[#2e6f40]/25">
                      <div className="text-xs font-semibold text-[#2e6f40] mb-3">
                        Built For These Teams
                      </div>
                      <ul className="space-y-2.5 text-xs sm:text-sm text-[#141413]">
                        {FIT_YES.map((item) => (
                          <li key={item} className="flex items-start gap-2.5 leading-snug">
                            <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="h-full p-6 rounded-2xl bg-[#faf9f5] border border-black/[0.08]">
                      <div className="text-xs font-semibold text-[#6b665e] mb-3">Who We Pass On</div>
                      <ul className="space-y-2.5 text-xs sm:text-sm text-[#5c5852]">
                        {FIT_NO.map((item) => (
                          <li key={item} className="flex items-start gap-2.5 leading-snug">
                            <X className="w-4 h-4 text-[#878177] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 6. TRANSPARENT ENGAGEMENT LADDER */}
      <section
        id="pricing"
        className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-9">
              <p className="text-xs font-medium text-[#5c5852] mb-2">Pricing</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                Start with a paid diagnostic. Scale only on real signals.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                No cold discovery calls and no multi-year list traps. Prove your target market in
                5&ndash;10 days, then build infrastructure you own.
              </p>
            </div>
          </ScrollReveal>

          <div className="mb-8">
            <PricingTierCards />
          </div>

          <ScrollReveal delay={0.14}>
            <div className="bg-white border border-black/[0.11] rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 max-w-2xl">
                <div className="w-9 h-9 rounded-xl bg-[#faf9f5] border border-black/[0.09] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#141413] mb-1">
                    Day-7 Deliverable Guarantee + 100% Pilot Credit
                  </div>
                  <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                    We deliver your agreed proof accounts, live buying signals, and TAM Gap
                    Scorecard on time, or we refund 100%. Sign a $20,000 pilot within 30 days and we
                    credit your full $2,500 Executive Diagnostic fee.
                  </p>
                </div>
              </div>
              <Link
                href="/pilot"
                className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
              >
                Start Diagnostic
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 7. FAQ + FINAL CTA */}
      <section className="py-20 sm:py-24 border-t border-black/[0.09]">
        <div className="max-w-4xl mx-auto px-6">
          <ScrollReveal>
            <div className="mb-10">
              <p className="text-xs font-medium text-[#5c5852] mb-2">Common Questions</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]">
                Straight answers, zero guesswork.
              </h2>
            </div>
          </ScrollReveal>

          <FAQAccordion items={FAQS} />
        </div>
      </section>

      <section className="relative py-24 sm:py-28 bg-[#f0eee6]/70 border-t border-black/[0.09] overflow-hidden paper-grain">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(46,111,64,0.045)_0%,transparent_65%)]"
        />
        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <ScrollReveal>
            <PremiumPill className="mb-6">
              4 Diagnostic Slots Per Month &middot; Zero Cold Calls
            </PremiumPill>
            <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-tight leading-[1.08] text-[#141413] mb-4">
              Audit your real target market in 7 days.
            </h2>
            <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed mb-9 max-w-xl mx-auto">
              Start with a $999 Diagnostic Lite or a $2,500 Executive Diagnostic. Inspect verified
              proof accounts and live buying signals before building your 90-day pilot.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link
                href="/pilot"
                className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_12px_32px_rgba(20,20,19,0.16)]"
              >
                <span>Start Your Market Diagnostic</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/brief/demo-healthcare"
                className="min-h-[52px] px-6 py-3.5 rounded-xl bg-white border border-black/[0.13] hover:bg-[#faf9f5] text-[#141413] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Preview Executive Readout</span>
                <ExternalLink className="w-4 h-4 text-[#2e6f40]" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
