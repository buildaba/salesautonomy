import Link from 'next/link';
import {
  ArrowRight,
  Check,
  X,
  Database,
  RefreshCw,
  ShieldCheck,
  Clock,
  FileCheck2,
  Handshake,
} from 'lucide-react';
import { PremiumPill } from '@/components/ui/PremiumPill';
import { ScrollReveal } from '@/components/ui/ScrollReveal';
import { TiltSurface } from '@/components/ui/TiltSurface';
import { InteractiveDatabaseShowcase } from '@/components/InteractiveDatabaseShowcase';
import { FAQAccordion, type FAQItem } from '@/components/FAQAccordion';

const MONDAY_UPDATES = [
  {
    account: 'Midwest Dental Partners',
    change: 'Opened 2 new clinics in Columbus',
    tag: 'New Expansion',
    action: 'Added to active target list',
  },
  {
    account: 'Summit Cold Storage',
    change: 'New 45,000 sq ft facility permit filed',
    tag: 'Fresh Permit',
    action: 'Flagged as hot buyer signal',
  },
  {
    account: 'Heartland Fleet Group',
    change: 'Acquired by national holding company',
    tag: 'Ownership Shift',
    action: 'Removed from independent fit list',
  },
  {
    account: 'Oakridge Physical Therapy',
    change: 'New Director of Operations hired',
    tag: 'New Decision-Maker',
    action: 'Verified email synced to CRM',
  },
];

const STEPS = [
  {
    step: '01',
    timing: 'Within 48 Hours · Free',
    title: 'Approve 50 real accounts first',
    body: 'Tell us who qualifies as a real buyer in your niche. We pull 50 real companies with source links so you check the quality before spending a dollar.',
    outcomes: [
      '50 real accounts matched to your exact rules',
      'Parent rollups, fit notes, and live proof URLs included',
      'Zero commitment until you approve the layout',
    ],
  },
  {
    step: '02',
    timing: 'Days 1–14 · Full Build',
    title: 'We map your full market cleanly',
    body: 'We pull public registries, licenses, permits, and websites. We merge duplicates, link local branches to parent companies, research up to 5 custom fit columns, and verify decision-makers.',
    outcomes: [
      'Complete vertical account universe with stable IDs',
      'Up to 5 custom-researched fit columns per row',
      'Delivered to HubSpot, Salesforce, Clay, CSV, API & MCP',
    ],
  },
  {
    step: '03',
    timing: 'Every Monday · Optional Sync',
    title: 'Fresh changes hit your stack',
    body: 'New companies, new locations, permits, ownership shifts, and leadership changes push straight into your CRM, Clay table, or private MCP every Monday.',
    outcomes: [
      'Only new and changed records delivered—zero clutter',
      'Closed or acquired accounts flagged automatically',
      'Cancel monthly sync anytime and keep 100% of records',
    ],
  },
];

const FAQS: FAQItem[] = [
  {
    q: 'How is this different from exporting a list from a standard lead tool?',
    a: 'Standard tools guess industry tags, miss local operators, and list every branch as a duplicate company. We research your exact niche from scratch, tie branches to real parents, research up to 5 custom fit columns, and attach source proof to every row.',
  },
  {
    q: 'Can we inspect real accounts before paying anything?',
    a: 'Yes. Send your target market rules and we will deliver 50 real, verified sample accounts within 48 hours for free. You approve the exact format and accuracy before we build the full database.',
  },
  {
    q: 'Do you run cold email campaigns or compete with outbound agencies?',
    a: 'No. We strictly build and refresh the account database underneath your workflow. You own your CRM, Clay tables, outreach, and client relationships.',
  },
  {
    q: 'Do we keep the entire database if we pause weekly updates?',
    a: 'Yes. Every company record, custom field, and verified contact delivered during your build stays 100% yours forever.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413]">
      {/* =====================================================================
          1. EDITORIAL HERO — Warm Matte-Tan Light Mode + Monumental Type
      ===================================================================== */}
      <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-28 overflow-hidden paper-grain">
        {/* Subtle Warm Ambient Sunlight Halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(212,163,81,0.13)_0%,rgba(46,111,64,0.04)_45%,transparent_72%)]"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6">
          <div className="max-w-4xl">
            <ScrollReveal delay={0}>
              <PremiumPill className="mb-8">
                Custom Vertical Account Databases &middot; Built in 14 Days
              </PremiumPill>
            </ScrollReveal>

            <ScrollReveal delay={0.08}>
              <h1 className="text-4xl sm:text-6xl lg:text-[4.35rem] font-serif font-medium tracking-[-0.028em] leading-[1.03] text-[#141413] mb-7">
                Get every real buyer in your niche&mdash;not another{' '}
                <span className="italic text-[#2e6f40]">stale lead list</span>.
              </h1>
            </ScrollReveal>

            <ScrollReveal delay={0.16}>
              <p className="text-base sm:text-xl text-[#5c5852] leading-[1.65] max-w-2xl mb-10">
                Standard contact tools miss specialized markets, duplicate local branches, and go
                stale fast. We build a custom account database strictly around your buyers&mdash;with
                up to 5 custom-researched fit columns, source links, and Monday updates delivered to
                your CRM, Clay, or AI assistant.
              </p>
            </ScrollReveal>

            <ScrollReveal delay={0.22}>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-16">
                <Link
                  href="/pilot"
                  className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2.5 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_8px_24px_rgba(20,20,19,0.16)]"
                >
                  <span>Get 50 Free Sample Accounts</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#inside-the-engine"
                  className="min-h-[52px] px-7 py-3.5 rounded-xl bg-white/90 border border-black/[0.13] hover:border-black/25 hover:bg-white text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]"
                >
                  See Inside a Live Build
                </a>
              </div>
            </ScrollReveal>
          </div>

          {/* 4 Editorial Proof Pillars */}
          <ScrollReveal delay={0.28}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-10 border-t border-black/[0.09]">
              {[
                {
                  num: '01',
                  icon: FileCheck2,
                  title: 'Approve 50 Accounts Free',
                  desc: 'Inspect 50 real companies from your market in 48 hours before paying a dollar.',
                },
                {
                  num: '02',
                  icon: Database,
                  title: '5 Custom Fit Columns',
                  desc: 'Researched yes/no answers, parent rollups, site counts, and live source links.',
                },
                {
                  num: '03',
                  icon: RefreshCw,
                  title: 'CRM, Clay, API & MCP',
                  desc: 'Synced every Monday—plus a private MCP key to query inside Claude or ChatGPT.',
                },
                {
                  num: '04',
                  icon: Clock,
                  title: '14-Day Live Guarantee',
                  desc: 'Full database live in 14 days—or we waive the second payment and finish free.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="group flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-white border border-black/[0.09] shadow-[0_2px_8px_rgba(20,20,19,0.03)] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5 group-hover:border-[#2e6f40]/35 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#878177] mb-0.5">
                        {item.num}
                      </div>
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

      {/* =====================================================================
          2. INSIDE THE ENGINE — Interactive Live Studio Showcase
      ===================================================================== */}
      <section
        id="inside-the-engine"
        className="py-24 sm:py-32 bg-[#f0eee6]/75 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-14">
              <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#2e6f40] mb-3">
                01 // Inside the Engine
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.025em] leading-[1.08] text-[#141413] mb-4">
                See what actually lands in your CRM.
              </h2>
              <p className="text-base text-[#5c5852] leading-relaxed">
                No blurry screenshots or generic spreadsheets. Click through the three stages of
                every custom vertical database we deliver.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1}>
            <InteractiveDatabaseShowcase />
          </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          3. BEFORE VS. AFTER — Tactile TiltSurface Comparison
      ===================================================================== */}
      <section
        id="what-you-get"
        className="py-24 sm:py-32 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-14">
              <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#2e6f40] mb-3">
                02 // Built for Your Market
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.025em] leading-[1.08] text-[#141413] mb-4">
                Built around how your market actually works.
              </h2>
              <p className="text-base text-[#5c5852] leading-relaxed">
                Generic contact tools flatten specialized markets into broad guesses. We map every
                real buyer and prove why each company belongs on your list.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-7 items-stretch">
            <ScrollReveal delay={0.05} className="h-full">
              <div className="h-full bg-[#f5f2ea]/85 border border-black/[0.09] rounded-2xl p-8 flex flex-col justify-between">
                <div>
                  <div className="inline-block text-[10px] font-mono uppercase tracking-[0.18em] text-[#6b665e] bg-white/80 border border-black/8 px-3 py-1 rounded-full mb-5">
                    Standard Lead Database Export
                  </div>
                  <p className="font-serif text-lg text-[#141413] mb-6 pb-5 border-b border-black/[0.08]">
                    &ldquo;Healthcare companies in the Midwest, 50–500 employees&rdquo;
                  </p>
                  <ul className="space-y-3.5 text-sm text-[#5c5852]">
                    {[
                      'Broad industry tags that mix hospitals, gyms, and billing agencies',
                      'One 8-clinic group shows up 8 separate times with broken names',
                      'Guessed revenue and employee counts with zero source links',
                      'Misses independent operators that rarely update LinkedIn',
                      'Starts going stale the afternoon you download the CSV',
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-3 leading-relaxed">
                        <X className="w-4 h-4 text-[#b91c1c] shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.14} className="h-full">
              <TiltSurface className="rounded-2xl">
                <div className="h-full bg-white border-2 border-[#2e6f40]/35 rounded-2xl p-8 flex flex-col justify-between shadow-[0_14px_40px_rgba(20,20,19,0.06)]">
                  <div>
                    <div className="inline-block text-[10px] font-mono uppercase tracking-[0.18em] text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-3 py-1 rounded-full font-semibold mb-5">
                      Sales Autonomy Custom Database
                    </div>
                    <p className="font-serif text-lg text-[#141413] mb-6 pb-5 border-b border-black/[0.08]">
                      &ldquo;Independent outpatient clinics in IL, IN &amp; OH with 5+ sites, no
                      national parent, and recent expansion&rdquo;
                    </p>
                    <ul className="space-y-3.5 text-sm text-[#141413]">
                      {[
                        'Every real location rolled up cleanly under its true parent company',
                        'Up to 5 custom-researched fit columns (ownership type, site count, licenses, expansion)',
                        'Plain-English "Why They Qualify" note, source URL, and last-checked date on every row',
                        'Verified direct emails for real operators—owners, ops directors, and practice leads',
                        'Delivered straight into HubSpot, Salesforce, Clay, CSV, REST API, or private MCP',
                      ].map((line) => (
                        <li key={line} className="flex items-start gap-3 leading-relaxed">
                          <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </TiltSurface>
            </ScrollReveal>
          </div>

          {/* Example Verticals Strip */}
          <ScrollReveal delay={0.2}>
            <div className="mt-10 pt-8 border-t border-black/[0.08] flex flex-wrap items-center gap-2.5 text-xs text-[#5c5852]">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#6b665e] mr-2">
                Hard-to-Map Niches:
              </span>
              {[
                'Multi-Location Clinics & Dental Groups',
                'Commercial Contractors & HVAC',
                'Regional Trucking & Specialty Fleets',
                'Franchise Operators',
                'Manufacturers & Warehouses',
                'Licensed Local Service Groups',
              ].map((vertical) => (
                <span
                  key={vertical}
                  className="px-3.5 py-1.5 rounded-full bg-white border border-black/[0.09] text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.02)]"
                >
                  {vertical}
                </span>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          4. LIVING MARKET RADAR — Sample Weekly Monday Change Log
      ===================================================================== */}
      <section className="py-24 sm:py-32 bg-[#f0eee6]/75 border-t border-black/[0.09]">
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-14">
              <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#2e6f40] mb-3">
                03 // Living Market Radar
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.025em] leading-[1.08] text-[#141413] mb-4">
                Your market changes every week. Your database should too.
              </h2>
              <p className="text-base text-[#5c5852] leading-relaxed">
                Instead of handing you a file that rots in 30 days, our optional weekly sync tracks
                public filings, permits, openings, and ownership shifts&mdash;pushing only fresh
                changes straight to your team every Monday.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1}>
            <div className="bg-white border border-black/[0.11] rounded-2xl overflow-hidden shadow-[0_16px_44px_rgba(20,20,19,0.06)]">
              <div className="px-6 py-4 bg-[#f5f2ea] border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 text-xs font-mono font-medium uppercase tracking-[0.14em] text-[#141413]">
                  <span className="w-2 h-2 rounded-full bg-[#2e6f40] animate-pulse" />
                  <span>Sample Weekly Monday Change Log</span>
                </div>
                <span className="text-[11px] font-mono text-[#6b665e]">
                  HUBSPOT &middot; SALESFORCE &middot; CLAY &middot; WEBHOOK
                </span>
              </div>

              <div className="divide-y divide-black/[0.07]">
                {MONDAY_UPDATES.map((row) => (
                  <div
                    key={row.account}
                    className="px-6 py-5 grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-4 items-center text-sm hover:bg-[#faf9f5]/80 transition-colors"
                  >
                    <div className="md:col-span-3 font-medium text-[#141413]">{row.account}</div>
                    <div className="md:col-span-2">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#2e6f40] text-[11px] font-medium">
                        {row.tag}
                      </span>
                    </div>
                    <div className="md:col-span-4 text-[#5c5852]">{row.change}</div>
                    <div className="md:col-span-3 text-xs font-mono text-[#141413] md:text-right">
                      {row.action}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          5. ARCHITECTURAL BLUEPRINT TIMELINE — Inspired by Immersive Funnels
      ===================================================================== */}
      <section
        id="how-it-works"
        className="py-24 sm:py-32 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-16">
              <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#2e6f40] mb-3">
                04 // The 14-Day Blueprint
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.025em] leading-[1.08] text-[#141413]">
                See 50 real accounts first. Go live in 14 days.
              </h2>
            </div>
          </ScrollReveal>

          <div className="relative border-l border-black/[0.12] pl-8 sm:pl-14 space-y-14">
            {STEPS.map((item, idx) => (
              <ScrollReveal key={item.step} delay={idx * 0.08}>
                <div className="relative">
                  {/* Architectural Timeline Node */}
                  <div className="absolute -left-[41px] sm:-left-[65px] top-1 w-5 h-5 rounded-full bg-[#faf9f5] border-2 border-[#2e6f40] flex items-center justify-center shadow-[0_0_0_4px_#faf9f5]">
                    <div className="w-2 h-2 rounded-full bg-[#2e6f40]" />
                  </div>

                  <div className="relative overflow-hidden rounded-2xl bg-white border border-black/[0.1] p-7 sm:p-9 shadow-[0_4px_20px_rgba(20,20,19,0.03)]">
                    {/* Subtle Oversized Watermark Numeral */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute -right-3 -top-6 text-[128px] font-serif font-medium text-[#141413]/[0.035] leading-none"
                    >
                      {item.step}
                    </div>

                    <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      <div className="lg:col-span-7">
                        <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#2e6f40] font-medium mb-2">
                          Phase {item.step} // {item.timing}
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-3 tracking-tight">
                          {item.title}
                        </h3>
                        <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                          {item.body}
                        </p>
                      </div>

                      <div className="lg:col-span-5 lg:border-l lg:border-black/[0.08] lg:pl-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-black/[0.08]">
                        <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#878177] mb-3">
                          Key Deliverables
                        </div>
                        <ul className="space-y-2.5 text-xs sm:text-sm text-[#141413]">
                          {item.outcomes.map((out) => (
                            <li key={out} className="flex items-start gap-2.5">
                              <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                              <span>{out}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. BUILT FOR SALES TEAMS & AGENCIES — Zero Channel Conflict
      ===================================================================== */}
      <section
        id="for-agencies"
        className="py-24 sm:py-32 bg-[#f0eee6]/75 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="bg-white border border-black/[0.11] rounded-3xl p-8 sm:p-12 shadow-[0_14px_40px_rgba(20,20,19,0.05)]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f5f2ea] border border-black/8 text-[#141413] text-[11px] font-mono uppercase tracking-[0.14em] mb-5">
                    <Handshake className="w-3.5 h-3.5 text-[#2e6f40]" />
                    <span>Zero Channel Conflict</span>
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-[-0.02em] text-[#141413] mb-4 leading-[1.12]">
                    A pure data partner&mdash;never an agency competing for your clients.
                  </h2>
                  <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                    We do not write cold emails, run outbound campaigns, or pitch your clients. You
                    keep full ownership of the workflow, messaging, and relationship. We build the
                    hard-to-find account database underneath it.
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      title: 'Drops right into Clay & CRMs',
                      desc: 'Clean rows with stable account IDs, source URLs, and verification dates ready for your waterfalls.',
                    },
                    {
                      title: 'Zero client overlap',
                      desc: 'Written non-solicitation and white-label delivery available for outbound agencies and consultants.',
                    },
                    {
                      title: 'Private API & MCP included',
                      desc: 'Every build includes a scoped API key so your team or Claude/ChatGPT can query your database in plain English.',
                    },
                    {
                      title: 'Delivered in your exact format',
                      desc: 'HubSpot, Salesforce, Clay webhook, REST API, private MCP, or clean CSV spreadsheets—your choice.',
                    },
                  ].map((card) => (
                    <TiltSurface key={card.title} className="rounded-2xl">
                      <div className="h-full p-5 rounded-2xl bg-[#faf9f5] border border-black/[0.08] hover:border-black/[0.16] transition-colors">
                        <div className="text-sm font-medium text-[#141413] mb-1.5">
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
      </section>

      {/* =====================================================================
          7. SIMPLE TRANSPARENT PRICING — 1 Build + Optional Weekly Sync
      ===================================================================== */}
      <section
        id="pricing"
        className="py-24 sm:py-32 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-14">
              <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#2e6f40] mb-3">
                05 // Simple, Transparent Pricing
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.025em] leading-[1.08] text-[#141413] mb-4">
                One clear build price. Optional weekly updates.
              </h2>
              <p className="text-base text-[#5c5852] leading-relaxed">
                Every project starts with 50 free verified sample accounts so you approve our exact
                data quality before paying anything.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-7 mb-10 items-stretch">
            {/* Option 1: One-Time Build */}
            <ScrollReveal delay={0.05} className="h-full">
              <TiltSurface className="rounded-3xl">
                <div className="h-full bg-white border border-black/[0.11] rounded-3xl p-8 sm:p-10 flex flex-col justify-between shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#6b665e] mb-2">
                      Core Build
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
                      Custom Vertical Database
                    </h3>
                    <p className="text-sm text-[#5c5852] leading-relaxed mb-7">
                      Complete, clean buyer universe built strictly to your fit rules and delivered
                      in 14 days.
                    </p>

                    <div className="pb-6 mb-7 border-b border-black/[0.08]">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-4xl sm:text-5xl font-serif font-medium text-[#141413]">
                          $4,500
                        </span>
                        <span className="text-xs font-mono uppercase tracking-[0.12em] text-[#6b665e]">
                          one-time build
                        </span>
                      </div>
                      <div className="text-xs text-[#5c5852] mt-1.5">
                        Half upfront after sample approval &middot; Half on Day 14 delivery
                      </div>
                    </div>

                    <ul className="space-y-3.5 mb-9 text-sm text-[#141413]">
                      {[
                        'Full account database researched strictly for your exact niche',
                        'Local branches matched cleanly to real parent companies',
                        'Up to 5 custom-researched fit columns with plain-English notes and source links',
                        'Verified decision-makers on your launch batch (<2% bounce target)',
                        'HubSpot, Salesforce, Clay, CSV, plus private REST API & MCP key included',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/pilot"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Get 50 Free Sample Accounts</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </TiltSurface>
            </ScrollReveal>

            {/* Option 2: Live Database + Weekly Sync */}
            <ScrollReveal delay={0.14} className="h-full">
              <TiltSurface className="rounded-3xl">
                <div className="h-full bg-[#141413] text-[#faf9f5] rounded-3xl p-8 sm:p-10 flex flex-col justify-between shadow-[0_20px_48px_rgba(20,20,19,0.18)] border border-black">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#86efac]">
                        Live Market Monitoring
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-[0.16em] px-3 py-1 rounded-full bg-white/12 text-white">
                        Most Popular
                      </span>
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-serif font-medium text-white mb-2">
                      Custom Database + Weekly Sync
                    </h3>
                    <p className="text-sm text-white/75 leading-relaxed mb-7">
                      Keep your database alive every Monday with new buyers, fresh niche signals,
                      and automatic CRM cleanup.
                    </p>

                    <div className="pb-6 mb-7 border-b border-white/12">
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <span className="text-4xl sm:text-5xl font-serif font-medium text-white">
                          $4,500
                        </span>
                        <span className="text-xs font-mono text-white/60">build +</span>
                        <span className="text-2xl sm:text-3xl font-serif font-medium text-[#86efac]">
                          $1,500/mo
                        </span>
                      </div>
                      <div className="text-xs text-white/70 mt-1.5">
                        Cancel monthly sync anytime &middot; Keep 100% of every delivered record
                      </div>
                    </div>

                    <ul className="space-y-3.5 mb-9 text-sm text-white/90">
                      {[
                        'Everything in the Custom Vertical Database build included',
                        'Every Monday: new companies, new locations, permits, and licenses added',
                        'Ownership shifts, closures, and out-of-fit accounts flagged automatically',
                        'Fresh verified decision-makers pushed straight to HubSpot, Salesforce, or Clay',
                        'Plain-English weekly change log showing exactly what moved in your market',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <Check className="w-4 h-4 text-[#86efac] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/pilot"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Get 50 Free Sample Accounts</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </TiltSurface>
            </ScrollReveal>
          </div>

          {/* Guarantee Banner */}
          <ScrollReveal delay={0.18}>
            <div className="bg-[#ecfdf5] border border-[#a7f3d0] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
              <div className="flex items-start gap-4 max-w-2xl">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#a7f3d0] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#141413] mb-1">
                    Approve 50 Accounts First + 14-Day Live Guarantee
                  </div>
                  <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                    You inspect 50 real accounts before paying a dollar. Once you approve the build,
                    pay half upfront and half on Day 14&mdash;if we miss Day 14, we waive the second
                    half and finish free. Any account that breaks your fit rules gets replaced free
                    for 30 days.
                  </p>
                </div>
              </div>
              <Link
                href="/pilot"
                className="px-5 py-3 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
              >
                Start Free Sample
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          8. ANIMATED FAQ ACCORDION
      ===================================================================== */}
      <section className="py-24 sm:py-32 bg-[#f0eee6]/75 border-t border-black/[0.09]">
        <div className="max-w-4xl mx-auto px-6">
          <ScrollReveal>
            <div className="mb-12">
              <p className="text-[11px] font-mono font-medium uppercase tracking-[0.2em] text-[#2e6f40] mb-3">
                06 // Common Questions
              </p>
              <h2 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.025em] text-[#141413]">
                Straight answers, zero guesswork.
              </h2>
            </div>
          </ScrollReveal>

          <FAQAccordion items={FAQS} />
        </div>
      </section>

      {/* =====================================================================
          9. FINAL EDITORIAL CTA — Warm Ambient Glow
      ===================================================================== */}
      <section className="relative py-28 sm:py-36 border-t border-black/[0.09] overflow-hidden paper-grain">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(212,163,81,0.12)_0%,transparent_65%)]"
        />
        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <ScrollReveal>
            <PremiumPill className="mb-7">Delivered Within 48 Hours &middot; $0</PremiumPill>
            <h2 className="text-4xl sm:text-5xl font-serif font-medium tracking-[-0.025em] leading-[1.08] text-[#141413] mb-5">
              See 50 real accounts from your market before spending a dollar.
            </h2>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed mb-10 max-w-xl mx-auto">
              Tell us who qualifies in 60 seconds. We will pull 50 clean, verified accounts with
              live source links and email them to you within 48 hours.
            </p>
            <Link
              href="/pilot"
              className="min-h-[54px] px-8 py-4 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2.5 transition-all duration-200 hover:-translate-y-0.5 shadow-[0_12px_32px_rgba(20,20,19,0.18)]"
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
