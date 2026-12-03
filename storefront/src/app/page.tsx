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
  ScanSearch,
  Building2,
  Wrench,
  Truck,
  Filter,
} from 'lucide-react';
import { PremiumPill } from '@/components/ui/PremiumPill';
import { ScrollReveal } from '@/components/ui/ScrollReveal';
import { TiltSurface } from '@/components/ui/TiltSurface';
import { InteractiveDatabaseShowcase } from '@/components/InteractiveDatabaseShowcase';
import { FAQAccordion, type FAQItem } from '@/components/FAQAccordion';

const USE_CASES = [
  {
    icon: ScanSearch,
    nicheParam: 'tech-stack',
    tag: 'Live Web & Tech-Stack Scans',
    title: 'Detect exact software across niche markets',
    summary:
      'Scan thousands of hard-to-track organizations—like K-12 school districts or regional groups—to identify the exact hiring, HR, or core platform they run today.',
    columns: [
      'Live platform detection with confidence score',
      'Active vs. closed status verified automatically',
      'Clean domains, careers URLs, and buyer-title mapping',
    ],
  },
  {
    icon: Building2,
    nicheParam: 'healthcare',
    tag: 'Multi-Location Healthcare',
    title: 'Roll up independent clinic and dental groups',
    summary:
      'Map every independent medical, dental, or therapy group with 4+ locations cleanly under its true parent company—never 8 duplicate branch rows.',
    columns: [
      'Verified clinic count and operating states',
      'Independent vs. PE or national-chain ownership',
      'Clean domains, leadership page links, and target buyer titles',
    ],
  },
  {
    icon: Wrench,
    nicheParam: 'trades',
    tag: 'Commercial Trades & Permits',
    title: 'Catch facility expansions and licensed contractors',
    summary:
      'Combine state contractor boards, commercial building permits across major U.S. metros, and live web checks so reps reach commercial buyers right as projects start.',
    columns: [
      'Active license class and commercial focus verified',
      'Recent commercial buildout permits in major U.S. metros',
      'Clean domains, team page links, and target buyer titles',
    ],
  },
  {
    icon: Truck,
    nicheParam: 'fleets',
    tag: 'Fleets, Warehouses & Franchises',
    title: 'Track operating units and ownership shifts',
    summary:
      'Enumerate regional truck fleets, cold-storage warehouses, or multi-unit franchise operators that standard contact lists ignore or mislabel.',
    columns: [
      'Active fleet size, facility count, or unit count',
      'Acquisitions, new openings, and operating status changes',
      'Clean domains, parent hierarchy, and buyer-title mapping',
    ],
  },
];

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
    action: 'Flagged as hot expansion signal',
  },
  {
    account: 'Heartland Fleet Group',
    change: 'Acquired by national holding company',
    tag: 'Ownership Shift',
    action: 'Removed from independent fit list',
  },
  {
    account: 'Oakridge School District',
    change: 'Switched live career portal to new ATS',
    tag: 'Tech-Stack Change',
    action: 'Updated in HubSpot & Clay',
  },
];

const STEPS = [
  {
    step: '01',
    timing: 'Within 48 Hours · Free',
    title: 'Approve 50 real accounts first',
    body: 'Tell us who qualifies as a real target company in your niche. We pull 50 real accounts with live source links so you check the quality before spending a dollar.',
    outcomes: [
      '50 real accounts matched to your exact rules',
      'Parent rollups, fit notes, and live proof links included',
      'Zero commitment until you approve the layout',
    ],
  },
  {
    step: '02',
    timing: 'Days 1–14 · Full Build',
    title: 'We map your full market cleanly',
    body: 'We pull public registries, state licenses, metro permits, and live websites. We merge duplicates, roll branches under parent companies, and research up to 5 custom fit columns.',
    outcomes: [
      'Clean vertical account database with verified domains',
      'Up to 5 custom-researched fit columns per row',
      'Delivered to HubSpot, Salesforce, Clay, CSV, API & MCP',
    ],
  },
  {
    step: '03',
    timing: 'Every Monday · Optional Sync',
    title: 'Fresh changes hit your stack',
    body: 'New companies, new locations, metro permits, tech-stack shifts, and ownership changes push straight into your CRM, Clay table, or private MCP every Monday.',
    outcomes: [
      'Only new and changed records delivered—zero clutter',
      'Closed or acquired accounts flagged automatically',
      'Cancel monthly sync anytime and keep 100% of records',
    ],
  },
];

const FAQS: FAQItem[] = [
  {
    q: 'Do we have to learn or log into another dashboard?',
    a: 'No. There is no new dashboard to manage. We connect clean account records straight into HubSpot, Salesforce, Clay, CSV sheets, REST API, or your private MCP key inside Claude and ChatGPT.',
  },
  {
    q: 'Do you sell personal contact emails, or how do we find contacts?',
    a: 'We stay strictly on pure corporate account intelligence—clean parent companies, verified domains, public leadership URLs, and target buyer-title mapping. That keeps your data clean and plugs right into your existing Clay or email-finder waterfall. If you do not have one wired yet, we connect your own enrichment key inside your CRM during setup.',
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
    a: 'Yes. Every company record, custom fit column, and source link delivered during your build stays 100% yours forever.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413]">
      {/* 1. HERO — Clean Matte-Tan Light Mode, Newsreader + Inter */}
      <section className="relative pt-32 pb-20 sm:pt-36 sm:pb-24 overflow-hidden paper-grain">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(212,163,81,0.11)_0%,rgba(46,111,64,0.04)_45%,transparent_72%)]"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6">
          <div className="max-w-3xl">
            <ScrollReveal delay={0}>
              <PremiumPill className="mb-7">
                Custom Vertical Account Databases · Built in 14 Days
              </PremiumPill>
            </ScrollReveal>

            <ScrollReveal delay={0.07}>
              <h1 className="text-4xl sm:text-6xl lg:text-[4.15rem] font-serif font-medium tracking-[-0.024em] leading-[1.05] text-[#141413] mb-6">
                Get every real company in your niche&mdash;not another stale lead list.
              </h1>
            </ScrollReveal>

            <ScrollReveal delay={0.14}>
              <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-2xl mb-9">
                Standard contact tools miss specialized markets, duplicate local branches, and go
                stale fast. We build a clean, enrichment-ready account database strictly around your
                market&mdash;with no new dashboard to log into. Verified rows, source links, and
                Monday updates flow straight into your CRM, Clay, or AI assistant.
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
                  title: 'Approve 50 Accounts Free',
                  desc: 'Inspect 50 real companies from your market in 48 hours before paying a dollar.',
                },
                {
                  icon: Database,
                  title: '5 Custom Fit Columns',
                  desc: 'Researched yes/no answers, parent rollups, site counts, and live proof links.',
                },
                {
                  icon: RefreshCw,
                  title: 'No New Dashboard',
                  desc: 'Enrichment-ready domains flow straight into HubSpot, Salesforce, Clay, API, or MCP.',
                },
                {
                  icon: Clock,
                  title: '14-Day Live Guarantee',
                  desc: 'Full database live in 14 days—or we waive the second payment and finish free.',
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

      {/* 2. WHERE THE DATA COMES FROM & WHERE IT GOES — No New Dashboard */}
      <section className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09]">
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">No New Dashboard to Learn</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                Where the data comes from, and where it lands.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Your reps and agents should never sort noise. Only accounts that pass your exact
                qualification bar reach your CRM, Clay table, or AI assistant&mdash;with raw facts
                and fit reasons kept in separate, verifiable fields.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Stage 1: Comes From */}
              <div className="lg:col-span-4 bg-white border border-black/[0.09] rounded-2xl p-6 shadow-[0_4px_16px_rgba(20,20,19,0.03)]">
                <div className="text-xs font-medium text-[#6b665e] mb-4">1. Comes from</div>
                <div className="space-y-2.5">
                  {[
                    'Public registries, state licenses & filings',
                    'Live company websites & career-page scans',
                    'Major-metro permits, expansions & press',
                    'Verified live domains & leadership page URLs',
                  ].map((source) => (
                    <div
                      key={source}
                      className="px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/[0.07] text-sm text-[#141413]"
                    >
                      {source}
                    </div>
                  ))}
                </div>
              </div>

              {/* Stage 2: Your Qualification Bar */}
              <div className="lg:col-span-4 bg-[#ecfdf5] border-2 border-[#2e6f40]/35 rounded-2xl p-6 flex flex-col justify-between shadow-[0_10px_28px_rgba(46,111,64,0.07)]">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                    <Filter className="w-3.5 h-3.5" />
                    <span>2. Passes through your bar</span>
                  </div>
                  <h3 className="text-xl font-serif font-medium text-[#141413] mb-3">
                    Only qualified companies get through.
                  </h3>
                  <ul className="space-y-2.5 text-sm text-[#141413]">
                    {[
                      'Branches rolled cleanly under true parent companies',
                      'Raw facts separated from "why they qualify" notes',
                      'Live source link & checked date on every row',
                      'Uncertain fields marked "Not verified"—never guessed',
                    ].map((rule) => (
                      <li key={rule} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pt-4 mt-4 border-t border-[#2e6f40]/15 text-xs text-[#2e6f40] font-medium">
                  100% pure corporate account intelligence. Zero junk rows.
                </div>
              </div>

              {/* Stage 3: Lands In */}
              <div className="lg:col-span-4 bg-white border border-black/[0.09] rounded-2xl p-6 shadow-[0_4px_16px_rgba(20,20,19,0.03)]">
                <div className="text-xs font-medium text-[#6b665e] mb-4">3. Lands directly in</div>
                <div className="space-y-2.5">
                  {[
                    { name: 'HubSpot & Salesforce', note: 'Clean upserts—never overwrites rep notes' },
                    { name: 'Clay Tables & Webhooks', note: 'Enrichment-ready domains pushed every Monday' },
                    { name: 'REST API & Private MCP', note: 'Query your database inside Claude or ChatGPT' },
                    { name: 'Monday Sheet & CSV', note: 'Clean change log ready every Monday morning' },
                  ].map((dest) => (
                    <div
                      key={dest.name}
                      className="px-3.5 py-2.5 rounded-xl bg-[#faf9f5] border border-black/[0.07]"
                    >
                      <div className="text-sm font-medium text-[#141413]">{dest.name}</div>
                      <div className="text-xs text-[#5c5852] mt-0.5">{dest.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 3. REAL USE CASES — Concrete Vertical Breakdowns */}
      <section id="use-cases" className="py-20 sm:py-24 border-t border-black/[0.09] scroll-mt-16">
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#2e6f40] mb-2">Real Use Cases</p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                  Built for the markets standard databases get wrong.
                </h2>
                <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                  Whether you need live software detection across niche organizations or clean
                  parent rollups across multi-location operators, we map your exact target accounts.
                </p>
              </div>
              <Link
                href="/use-cases"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors shrink-0"
              >
                <span>See all use cases &amp; custom columns</span>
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
                          <span className="text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-1 rounded-md">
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

      {/* 4. INSIDE THE ENGINE — Interactive Live Studio Showcase */}
      <section
        id="inside-the-engine"
        className="py-20 sm:py-28 bg-[#f0eee6]/70 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">Inside the Engine</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                See what actually lands in your CRM.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Click through the three stages behind every custom vertical database we build and
                refresh.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08}>
            <InteractiveDatabaseShowcase />
          </ScrollReveal>
        </div>
      </section>

      {/* 5. BEFORE VS. AFTER — Tactile Comparison */}
      <section
        id="what-you-get"
        className="py-20 sm:py-24 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">Before &amp; After</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                Why a custom database beats a standard contact export.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Generic lead databases dump broad guesses into flat spreadsheets. We build a clean
                market map that proves why every single account belongs on your list.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <ScrollReveal delay={0.05} className="h-full">
              <div className="h-full bg-[#f5f2ea]/85 border border-black/[0.09] rounded-2xl p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="inline-block text-xs font-medium text-[#6b665e] bg-white border border-black/8 px-2.5 py-1 rounded-md mb-4">
                    Standard Lead Database Export
                  </div>
                  <p className="text-sm font-medium text-[#141413] mb-5 pb-4 border-b border-black/[0.08]">
                    &ldquo;Healthcare companies in the Midwest, 50–500 employees&rdquo;
                  </p>
                  <ul className="space-y-3 text-sm text-[#5c5852]">
                    {[
                      'Broad industry tags that mix hospitals, gyms, and billing agencies',
                      'One 8-clinic group shows up 8 separate times with broken names',
                      'Guessed revenue and employee counts with zero source links',
                      'Misses independent operators that rarely update LinkedIn',
                      'Starts going stale the afternoon you download the CSV',
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-2.5 leading-relaxed">
                        <X className="w-4 h-4 text-[#b91c1c] shrink-0 mt-0.5" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.12} className="h-full">
              <TiltSurface className="rounded-2xl">
                <div className="h-full bg-white border-2 border-[#2e6f40]/35 rounded-2xl p-7 sm:p-8 flex flex-col justify-between shadow-[0_12px_36px_rgba(20,20,19,0.06)]">
                  <div>
                    <div className="inline-block text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-1 rounded-md mb-4">
                      Sales Autonomy Custom Database
                    </div>
                    <p className="text-sm font-medium text-[#141413] mb-5 pb-4 border-b border-black/[0.08]">
                      &ldquo;Independent outpatient clinics in IL, IN &amp; OH with 5+ sites, no
                      national parent, and recent expansion&rdquo;
                    </p>
                    <ul className="space-y-3 text-sm text-[#141413]">
                      {[
                        'Every local clinic rolled up cleanly under its true parent company',
                        'Up to 5 custom-researched fit columns (tech stack, ownership, site count, licenses)',
                        'Raw facts and "Why They Qualify" notes separated—with live proof links on every row',
                        'Verified domains, leadership page URLs, and target buyer titles ready for your email tool',
                        'Delivered straight into HubSpot, Salesforce, Clay, CSV, REST API, or private MCP',
                      ].map((line) => (
                        <li key={line} className="flex items-start gap-2.5 leading-relaxed">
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
        </div>
      </section>

      {/* 6. LIVING MARKET RADAR — Clean Monday Change Log */}
      <section className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09]">
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">Living Market Radar</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                Your market changes every week. Your database should too.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Instead of handing you a file that rots in 30 days, our optional weekly sync tracks
                public registries, metro permits, live websites, and ownership shifts&mdash;pushing
                only fresh changes straight to your team every Monday.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08}>
            <div className="bg-white border border-black/[0.11] rounded-2xl overflow-hidden shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
              <div className="px-6 py-4 bg-[#faf9f5] border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#141413]">
                  <span className="w-2 h-2 rounded-full bg-[#2e6f40]" />
                  <span>Sample Weekly Monday Change Log</span>
                </div>
                <span className="text-xs text-[#6b665e]">
                  Synced cleanly to HubSpot, Salesforce, Clay, or Webhook
                </span>
              </div>

              <div className="divide-y divide-black/[0.07]">
                {MONDAY_UPDATES.map((row) => (
                  <div
                    key={row.account}
                    className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center text-sm hover:bg-[#faf9f5]/70 transition-colors"
                  >
                    <div className="md:col-span-3 font-medium text-[#141413]">{row.account}</div>
                    <div className="md:col-span-2">
                      <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-[#2e6f40] text-xs font-medium">
                        {row.tag}
                      </span>
                    </div>
                    <div className="md:col-span-4 text-[#5c5852]">{row.change}</div>
                    <div className="md:col-span-3 text-xs font-medium text-[#141413] md:text-right">
                      {row.action}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 7. HOW IT WORKS — Clean Architectural Timeline */}
      <section
        id="how-it-works"
        className="py-20 sm:py-28 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-14">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">How It Works</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]">
                See 50 real accounts first. Go live in 14 days.
              </h2>
            </div>
          </ScrollReveal>

          <div className="relative border-l border-black/[0.12] pl-8 sm:pl-12 space-y-10">
            {STEPS.map((item, idx) => (
              <ScrollReveal key={item.step} delay={idx * 0.08}>
                <div className="relative">
                  <div className="absolute -left-[41px] sm:-left-[57px] top-1.5 w-4 h-4 rounded-full bg-[#faf9f5] border-2 border-[#2e6f40] flex items-center justify-center shadow-[0_0_0_4px_#faf9f5]">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
                  </div>

                  <div className="relative overflow-hidden rounded-2xl bg-white border border-black/[0.1] p-7 sm:p-8 shadow-[0_4px_20px_rgba(20,20,19,0.03)]">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute -right-2 -top-5 text-[112px] font-serif font-medium text-[#141413]/[0.035] leading-none"
                    >
                      {item.step}
                    </div>

                    <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      <div className="lg:col-span-7">
                        <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
                          Step {item.step} · {item.timing}
                        </div>
                        <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2.5">
                          {item.title}
                        </h3>
                        <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                          {item.body}
                        </p>
                      </div>

                      <div className="lg:col-span-5 lg:border-l lg:border-black/[0.08] lg:pl-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-black/[0.08]">
                        <div className="text-xs font-medium text-[#6b665e] mb-2.5">
                          What you receive
                        </div>
                        <ul className="space-y-2 text-xs sm:text-sm text-[#141413]">
                          {item.outcomes.map((out) => (
                            <li key={out} className="flex items-start gap-2">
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

      {/* 8. BEST FIT / NOT A FIT + PURE DATA PARTNER */}
      <section
        id="for-agencies"
        className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6 space-y-8">
          {/* Best Fit / Not a Fit Qualification Box */}
          <ScrollReveal>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-[#2e6f40]/25 rounded-2xl p-7 shadow-[0_4px_16px_rgba(20,20,19,0.03)]">
                <div className="inline-block text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-1 rounded-md mb-4">
                  Best Fit for Sales Autonomy
                </div>
                <ul className="space-y-3 text-sm text-[#141413]">
                  {[
                    'B2B teams selling into specialized niches (clinics, K-12, trades, fleets, franchises)',
                    'RevOps and sales leaders tired of duplicate branch rows and guessed industry tags',
                    'Clay operators and outbound agencies needing clean vertical account universes',
                    'Teams with a $10K+ average deal size where precision matters more than mass blasts',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                      <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#f5f2ea] border border-black/[0.09] rounded-2xl p-7">
                <div className="inline-block text-xs font-medium text-[#6b665e] bg-white border border-black/8 px-2.5 py-1 rounded-md mb-4">
                  Not a Fit
                </div>
                <ul className="space-y-3 text-sm text-[#5c5852]">
                  {[
                    'Teams looking for a $99 broad spray-and-pray list of 100,000 random contacts',
                    'Consumer (B2C) lists or bulk personal-email reselling',
                    'Teams looking to outsource cold email copywriting and inbox sending',
                    'Markets where standard LinkedIn filters already work cleanly on Day 1',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                      <X className="w-4 h-4 text-[#b91c1c] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </ScrollReveal>

          {/* Pure Data Partner Card */}
          <ScrollReveal delay={0.08}>
            <div className="bg-white border border-black/[0.11] rounded-3xl p-8 sm:p-11 shadow-[0_12px_36px_rgba(20,20,19,0.04)]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-9 items-start">
                <div className="lg:col-span-5">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#f5f2ea] text-[#141413] text-xs font-medium mb-4">
                    <Handshake className="w-3.5 h-3.5 text-[#2e6f40]" />
                    <span>For Sales Teams, GTM Engineers &amp; Agencies</span>
                  </div>
                  <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-3 leading-snug">
                    A pure data partner&mdash;never an agency competing for your clients.
                  </h2>
                  <p className="text-sm text-[#5c5852] leading-relaxed">
                    We do not write cold emails, run outbound campaigns, or resell personal contact
                    databases. You keep full ownership of your enrichment waterfall, messaging, and
                    client relationships.
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      title: 'Enrichment-ready for Clay & CRMs',
                      desc: 'Clean parent records, verified domains, and buyer-title maps ready for your own email tool.',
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
                      title: 'Bring-your-own-key setup',
                      desc: 'Not using Clay yet? We connect your own email-finder key inside your CRM so reps still get turnkey contacts.',
                    },
                  ].map((card) => (
                    <TiltSurface key={card.title} className="rounded-2xl">
                      <div className="h-full p-5 rounded-2xl bg-[#faf9f5] border border-black/[0.08] hover:border-black/[0.16] transition-colors">
                        <div className="text-sm font-medium text-[#141413] mb-1">{card.title}</div>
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

      {/* 9. SIMPLE TRANSPARENT PRICING */}
      <section
        id="pricing"
        className="py-20 sm:py-28 border-t border-black/[0.09] scroll-mt-16"
      >
        <div className="max-w-5xl mx-auto px-6">
          <ScrollReveal>
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">Simple, Transparent Pricing</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
                One clear build price. Optional weekly updates.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Every project starts with 50 free verified sample accounts so you approve our exact
                data quality before paying anything.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-9 items-stretch">
            <ScrollReveal delay={0.05} className="h-full">
              <TiltSurface className="rounded-3xl">
                <div className="h-full bg-white border border-black/[0.11] rounded-3xl p-8 flex flex-col justify-between shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
                  <div>
                    <div className="text-xs font-medium text-[#6b665e] mb-2">Core Build</div>
                    <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                      Custom Vertical Database
                    </h3>
                    <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
                      Complete, enrichment-ready account database built strictly to your fit rules
                      and delivered in 14 days.
                    </p>

                    <div className="pb-6 mb-6 border-b border-black/[0.08]">
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-serif font-medium text-[#141413]">
                          $4,500
                        </span>
                        <span className="text-xs text-[#6b665e]">one-time build</span>
                      </div>
                      <div className="text-xs text-[#5c5852] mt-1">
                        Half upfront after sample approval &middot; Half on Day 14 delivery
                      </div>
                    </div>

                    <ul className="space-y-3 mb-8 text-sm text-[#141413]">
                      {[
                        'Clean account database researched strictly for your exact niche',
                        'Local branches rolled up cleanly under true parent companies',
                        'Up to 5 custom-researched fit columns with plain-English notes and proof links',
                        'Verified domains, leadership URLs, and buyer-title mapping ready for your email tool',
                        'HubSpot, Salesforce, Clay, CSV, plus private REST API & MCP key included',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/pilot?plan=one-time"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Get 50 Free Sample Accounts</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </TiltSurface>
            </ScrollReveal>

            <ScrollReveal delay={0.12} className="h-full">
              <TiltSurface className="rounded-3xl">
                <div className="h-full bg-[#141413] text-[#faf9f5] rounded-3xl p-8 flex flex-col justify-between shadow-[0_20px_48px_rgba(20,20,19,0.16)] border border-black">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-[#86efac]">
                        Live Market Monitoring
                      </span>
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/12 text-white">
                        Most Popular
                      </span>
                    </div>
                    <h3 className="text-2xl font-serif font-medium text-white mb-2">
                      Custom Database + Weekly Sync
                    </h3>
                    <p className="text-sm text-white/75 leading-relaxed mb-6">
                      Keep your database alive every Monday with new companies, expansions, permits,
                      tech changes, and automatic CRM cleanup.
                    </p>

                    <div className="pb-6 mb-6 border-b border-white/12">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-4xl font-serif font-medium text-white">$4,500</span>
                        <span className="text-xs text-white/65">build +</span>
                        <span className="text-2xl font-serif font-medium text-[#86efac]">
                          $1,500/mo
                        </span>
                      </div>
                      <div className="text-xs text-white/70 mt-1">
                        Cancel monthly sync anytime &middot; Keep 100% of every delivered record
                      </div>
                    </div>

                    <ul className="space-y-3 mb-8 text-sm text-white/90">
                      {[
                        'Everything in the Custom Vertical Database build included',
                        'Every Monday: new companies, new locations, metro permits, and tech shifts added',
                        'Acquisitions, closures, and out-of-fit accounts flagged automatically',
                        'Delta rows pushed straight to HubSpot, Salesforce, Clay webhook, or private MCP',
                        'Plain-English weekly change log showing exactly what moved in your market',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#86efac] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/pilot?plan=live-sync"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Get 50 Free Sample Accounts</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </TiltSurface>
            </ScrollReveal>
          </div>

          <ScrollReveal delay={0.16}>
            <div className="bg-[#ecfdf5] border border-[#a7f3d0] rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 max-w-2xl">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#a7f3d0] flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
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
                className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-xs font-medium shrink-0 transition-colors"
              >
                Start Free Sample
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 10. ANIMATED FAQ ACCORDION */}
      <section className="py-20 sm:py-24 bg-[#f0eee6]/70 border-t border-black/[0.09]">
        <div className="max-w-4xl mx-auto px-6">
          <ScrollReveal>
            <div className="mb-10">
              <p className="text-xs font-medium text-[#2e6f40] mb-2">Common Questions</p>
              <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]">
                Straight answers, zero guesswork.
              </h2>
            </div>
          </ScrollReveal>

          <FAQAccordion items={FAQS} />
        </div>
      </section>

      {/* 11. FINAL CTA */}
      <section className="relative py-24 sm:py-32 border-t border-black/[0.09] overflow-hidden paper-grain">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(212,163,81,0.11)_0%,transparent_65%)]"
        />
        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <ScrollReveal>
            <PremiumPill className="mb-6">Delivered Within 48 Hours · $0</PremiumPill>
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
