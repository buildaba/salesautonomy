import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Database,
  RefreshCw,
  ShieldCheck,
  Clock,
  FileCheck2,
  Handshake,
  ScanSearch,
  Building2,
  Wrench,
  Truck,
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
    icon: ScanSearch,
    nicheParam: 'tech-stack',
    tag: 'Live Web & Tech-Stack Scans',
    title: 'Detect exact software across niche markets',
    summary:
      'Scan hard-to-track organizations—like K-12 school districts or regional groups—to identify the exact hiring, HR, or core platform they run today.',
    columns: [
      'Live platform detection with clickable careers proof',
      'Active vs. closed status verified automatically',
      'Clean domains and target buyer titles ready for outreach',
    ],
  },
  {
    icon: Building2,
    nicheParam: 'healthcare',
    tag: 'Multi-Location Healthcare',
    title: 'Roll up independent clinic and dental groups',
    summary:
      'Map every medical, dental, or therapy group with 2+ locations cleanly under its true parent company—never 8 duplicate branch rows.',
    columns: [
      'Verified clinic count and operating states',
      'Independent vs. PE or national-chain ownership',
      'Clean domains, leadership pages, and target buyer titles',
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
      'Active license class and commercial project focus verified',
      'Recent commercial buildout permits with valuation & dates',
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
      'Active fleet size, driver counts, or unit counts verified',
      'Acquisitions, new openings, and operating status changes',
      'Clean domains, parent structure, and target buyer titles',
    ],
  },
];

const STEPS = [
  {
    step: '01',
    timing: '48 Hours · Free',
    title: 'Approve 50 accounts first',
    body: 'Tell us what makes a company a great fit. We send 50 verified sample accounts with clickable source links before you spend a dollar.',
    outcomes: [
      '50 real companies matched to your exact buyer criteria',
      'Grouped cleanly by parent company with source links',
      'Zero obligation until you approve the sample',
    ],
  },
  {
    step: '02',
    timing: '5–7 or 14 Days · Full Build',
    title: 'We build your enriched database',
    body: 'Start from one of our 8 proven verticals (5–7 days) or commission a brand-new niche from scratch (14 days), verified to your 5 custom columns.',
    outcomes: [
      'Complete enriched account database with verified domains',
      'Up to 5 custom-researched fields per company',
      'Delivered to your CRM, Postgres/Supabase, Clay, CSV, or API',
    ],
  },
  {
    step: '03',
    timing: 'Every Monday · Optional',
    title: 'Your database updates weekly',
    body: 'New openings, expansions, permits, software shifts, and acquisitions sync straight into your own database or CRM every Monday morning.',
    outcomes: [
      'Only new and changed accounts synced—zero clutter',
      'Closed or acquired companies flagged automatically',
      'Cancel monthly sync anytime and keep 100% of your database',
    ],
  },
];

const FAQS: FAQItem[] = [
  {
    q: 'Do we have to learn or log into another dashboard?',
    a: 'No. Your enriched account data lives inside the tools you already own—HubSpot, Salesforce, Postgres/Supabase, Clay, CSV sheets, REST API, or Claude and ChatGPT.',
  },
  {
    q: 'Do you sell personal contact emails, or how do we find contacts?',
    a: 'We deliver strictly verified company data—clean parent companies, verified domains, public leadership pages, and target buyer titles. That plugs straight into Clay or your email finder. If you need help connecting your own email-finder key inside your CRM, we wire it during setup.',
  },
  {
    q: 'Can we inspect real accounts before paying anything?',
    a: 'Yes. Tell us who you sell to and we will send 50 verified sample accounts within 48 hours for free. You approve the format and accuracy before we build the full database.',
  },
  {
    q: 'What is the difference between Proven Vertical Build ($3,500) and Custom Build ($4,500)?',
    a: 'Proven Vertical Build starts from one of our 8 ready markets (Healthcare, Fleets, K-12, Permits, GovCon, Benefits, and more), built fresh to your exact filters and 5 custom columns in 5–7 days. Custom Build wires brand-new public sources from scratch for any niche outside our catalog in 14 days.',
  },
  {
    q: 'Do we keep the entire database if we pause Weekly Sync?',
    a: 'Yes. Every company record, custom column, and source link delivered stays yours to keep and use.',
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
                Enriched Account Databases &middot; Live in 5&ndash;7 or 14 Days
              </PremiumPill>
            </ScrollReveal>

            <ScrollReveal delay={0.07}>
              <h1 className="text-4xl sm:text-6xl lg:text-[4.15rem] font-serif font-medium tracking-[-0.024em] leading-[1.05] text-[#141413] mb-6">
                Enriched account data, owned in your own updating database.
              </h1>
            </ScrollReveal>

            <ScrollReveal delay={0.14}>
              <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-2xl mb-9">
                Built from scratch for your market, enriched with the exact facts you sell on, and
                updated automatically inside your own database or CRM&mdash;100% yours to keep.
              </p>
            </ScrollReveal>

            <ScrollReveal delay={0.2}>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-14">
                <Link
                  href="/pilot"
                  className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_8px_24px_rgba(20,20,19,0.15)]"
                >
                  <span>Get 50 Free Sample Accounts</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/use-cases"
                  className="min-h-[50px] px-7 py-3.5 rounded-xl bg-white/95 border border-black/[0.13] hover:border-black/25 hover:bg-white text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]"
                >
                  Explore Real Use Cases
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
                  title: 'Test 50 Accounts Free',
                  desc: 'Inspect 50 enriched accounts from your market in 48 hours before paying a dollar.',
                },
                {
                  icon: Database,
                  title: '5 Custom Fit Columns',
                  desc: 'Researched yes/no answers, parent grouping, site counts, and source links.',
                },
                {
                  icon: RefreshCw,
                  title: 'Your Own Updating Database',
                  desc: 'Lives in your CRM, Postgres/Supabase, Clay, or API. Updates weekly and stays 100% yours.',
                },
                {
                  icon: Clock,
                  title: 'On-Time Delivery Guarantee',
                  desc: 'Proven verticals live in 5–7 days, custom builds in 14—or we finish free.',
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
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#5c5852] mb-2">Real Output</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                See what lands in your database.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Click through real companies pulled, enriched, and verified by our pipeline—complete
                with live domains and public source links.
              </p>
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
                Stop renting stale lists. Own an updating account database.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Think of us as a dedicated data engineering team behind your stack. We build your
                enriched account database from public records and live websites, merge duplicates,
                and sync weekly updates straight into your own database or CRM.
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
                <p className="text-xs font-medium text-[#5c5852] mb-2">Use Cases</p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                  Built for the markets other providers miss.
                </h2>
                <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                  Start from one of our 8 proven verticals or bring your own niche. Every database
                  is researched fresh to your exact rules.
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
                          <span>Request 50 free sample accounts in this niche</span>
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

      {/* 5. HOW IT WORKS + PURE DATA PARTNER */}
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
                    See 50 real accounts first. Go live fast.
                  </h2>
                </div>
                <Link
                  href="/pilot"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors shrink-0"
                >
                  <span>Start with 50 free accounts</span>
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

          {/* Pure Data Partner Card (For Sales Teams, GTM Engineers & Agencies) */}
          <div id="for-agencies" className="scroll-mt-20">
            <ScrollReveal delay={0.08}>
              <div className="bg-white border border-black/[0.11] rounded-3xl p-8 sm:p-10 shadow-[0_12px_36px_rgba(20,20,19,0.04)]">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-9 items-start">
                  <div className="lg:col-span-5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#f5f2ea] text-[#141413] text-xs font-medium mb-4">
                      <Handshake className="w-3.5 h-3.5 text-[#2e6f40]" />
                      <span>For Sales Teams, RevOps &amp; Agencies</span>
                    </div>
                    <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-3 leading-snug">
                      A pure data partner&mdash;never an agency competing for your clients.
                    </h2>
                    <p className="text-sm text-[#5c5852] leading-relaxed">
                      We do not write cold emails, run outbound campaigns, or resell personal contact
                      lists. You keep full ownership of your email finder, messaging, and client
                      relationships.
                    </p>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      {
                        title: 'Ready for Clay & CRMs',
                        desc: 'Clean parent records, verified domains, and target buyer titles ready for your email tool.',
                      },
                      {
                        title: 'Zero client overlap',
                        desc: 'Written non-solicitation and white-label delivery available for outbound agencies and consultants.',
                      },
                      {
                        title: 'Private API & AI Access',
                        desc: 'Every build includes a private API key so your team, Claude, or ChatGPT can search your database in plain English.',
                      },
                      {
                        title: 'Bring-your-own-key setup',
                        desc: 'Not using Clay yet? We connect your own email-finder key inside your CRM during setup.',
                      },
                    ].map((card) => (
                      <TiltSurface key={card.title} className="rounded-2xl">
                        <div className="h-full p-5 rounded-2xl bg-[#faf9f5] border border-black/[0.08] hover:border-black/[0.16] transition-colors">
                          <div className="text-sm font-medium text-[#141413] mb-1">
                            {card.title}
                          </div>
                          <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
                            {card.desc}
                          </p>
                        </div>
                      </TiltSurface>
                    ))}
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 6. SIMPLE TRANSPARENT PRICING */}
      <section
        id="pricing"
        className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-9">
              <p className="text-xs font-medium text-[#5c5852] mb-2">Pricing</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                Pick a ready vertical or build from scratch.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Every project starts with 50 free verified sample accounts so you approve our exact
                data quality before paying anything.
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
                    Approve 50 Accounts First + On-Time Delivery Guarantee
                  </div>
                  <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                    Inspect 50 real accounts before paying a dollar. Once you approve, pay half
                    upfront and half on delivery (Day 7 for proven verticals, Day 14 for custom
                    builds). If we miss the deadline, we waive the second half and finish free.
                  </p>
                </div>
              </div>
              <Link
                href="/pilot"
                className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
              >
                Start Free Sample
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
            <PremiumPill className="mb-6">Delivered Within 48 Hours &middot; $0</PremiumPill>
            <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-tight leading-[1.08] text-[#141413] mb-4">
              See 50 real accounts from your market before spending a dollar.
            </h2>
            <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed mb-9 max-w-xl mx-auto">
              Tell us who qualifies in 60 seconds. We will pull 50 clean, source-linked sample
              accounts and email them to you within 48 hours.
            </p>
            <Link
              href="/pilot"
              className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_12px_32px_rgba(20,20,19,0.16)]"
            >
              <span>Get My 50 Free Sample Accounts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
