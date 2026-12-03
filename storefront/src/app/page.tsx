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
  },
  {
    step: '02',
    timing: 'Days 1–14 · Full Build',
    title: 'We map your full market cleanly',
    body: 'We pull public registries, licenses, permits, and websites. We merge duplicates, link local branches to parent companies, and verify decision-makers.',
  },
  {
    step: '03',
    timing: 'Every Monday · Optional Sync',
    title: 'Fresh updates hit your stack',
    body: 'New companies, new locations, permits, and leadership changes push straight into your HubSpot, Salesforce, Clay table, or webhook every Monday.',
  },
];

const FAQS = [
  {
    q: 'How is this different from exporting a list from a standard lead tool?',
    a: 'Standard tools guess industry tags, miss local operators, and list every branch as a duplicate company. We research your exact niche from scratch, tie branches to real parents, and attach source proof to every row.',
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
      {/* 1. HERO — Direct, Plain English, Anti-CSV */}
      <section className="pt-28 pb-16 sm:pt-32 sm:pb-20">
        <div className="max-w-5xl mx-auto px-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40] mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
              <span>Custom Vertical Account Databases · Built in 14 Days</span>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-[3.7rem] font-serif font-medium tracking-tight leading-[1.06] text-[#141413] mb-6">
              Get every real buyer in your niche—not another stale lead list.
            </h1>

            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-2xl mb-8">
              Standard contact tools miss specialized markets, duplicate local branches, and go
              stale fast. We build a custom account database strictly around your buyers—complete
              with up to 5 custom-researched fit fields, source links, and Monday updates delivered
              to your CRM, Clay, or AI assistant.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-14">
              <Link
                href="/pilot"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                Get 50 Free Sample Accounts
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#pricing"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-colors"
              >
                See Simple Pricing
              </a>
            </div>
          </div>

          {/* 4 Concrete Promises */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-8 border-t border-black/10">
            {[
              {
                icon: FileCheck2,
                title: 'Approve 50 Accounts Free',
                desc: 'Inspect 50 real companies from your market in 48 hours before paying a dollar.',
              },
              {
                icon: Database,
                title: '5 Custom Fit Columns',
                desc: 'Researched yes/no answers, parent rollups, site counts, and live source links on every row.',
              },
              {
                icon: RefreshCw,
                title: 'CRM, Clay, API & MCP',
                desc: 'Auto-synced every Monday—plus a private MCP key to query your market inside Claude or ChatGPT.',
              },
              {
                icon: Clock,
                title: '14-Day Live Guarantee',
                desc: 'Full database delivered in 14 days—or we waive the second payment.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#f0eee6] border border-black/8 flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-[#141413]">{item.title}</div>
                    <p className="text-xs text-[#5c5852] leading-relaxed mt-0.5">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. CONCRETE BEFORE / AFTER — Why a Custom Database Beats Standard Lead Tools */}
      <section id="what-you-get" className="py-16 sm:py-20 bg-[#f0eee6]/60 border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">What You Actually Get</p>
            <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
              Built around how your market actually works.
            </h2>
            <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
              Generic contact databases dump thousands of mismatched companies into a flat
              spreadsheet. We map every real buyer and show you exactly why each company qualifies.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Before */}
            <div className="bg-white border border-black/10 rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div className="inline-block text-xs font-medium text-[#6b665e] bg-[#f0eee6] px-2.5 py-1 rounded-md mb-4">
                  Standard Lead Database Export
                </div>
                <p className="text-sm font-medium text-[#141413] mb-5 pb-4 border-b border-black/8">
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

            {/* After */}
            <div className="bg-white border-2 border-[#2e6f40]/35 rounded-2xl p-7 flex flex-col justify-between shadow-[0_8px_24px_rgba(20,20,19,0.05)]">
              <div>
                <div className="inline-block text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-1 rounded-md mb-4">
                  Sales Autonomy Custom Database
                </div>
                <p className="text-sm font-medium text-[#141413] mb-5 pb-4 border-b border-black/8">
                  &ldquo;Independent outpatient clinics in IL, IN &amp; OH with 5+ sites, no national
                  parent, and recent expansion&rdquo;
                </p>
                <ul className="space-y-3 text-sm text-[#141413]">
                  {[
                    'Every real location rolled up cleanly under its true parent company',
                    'Up to 5 custom-researched fit columns (ownership type, site count, licenses, expansion)',
                    'Plain-English "Why They Qualify" note, source URL, and last-checked date on every row',
                    'Verified direct emails for real operators—owners, ops directors, and practice leads',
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
          </div>

          {/* Example Verticals Strip */}
          <div className="mt-8 pt-6 border-t border-black/8 flex flex-wrap items-center gap-2 text-xs text-[#5c5852]">
            <span className="font-medium text-[#141413] mr-1">Built for hard-to-map markets:</span>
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
                className="px-3 py-1 rounded-full bg-white border border-black/10 text-[#141413]"
              >
                {vertical}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. LIVING DATABASE PROOF — Sample Weekly Monday Change Log */}
      <section className="py-16 sm:py-20 border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">Living Market Radar</p>
            <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
              Your market changes every week. Your database should too.
            </h2>
            <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
              Instead of handing you a file that rots in 30 days, our optional weekly sync tracks
              public filings, permits, openings, and ownership shifts—pushing only fresh changes
              straight to your team every Monday.
            </p>
          </div>

          <div className="bg-white border border-black/12 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
            <div className="px-6 py-4 bg-[#faf9f5] border-b border-black/8 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#141413]">
                <span className="w-2 h-2 rounded-full bg-[#2e6f40]" />
                <span>Sample Weekly Monday Change Log</span>
              </div>
              <span className="text-xs text-[#6b665e]">
                Synced cleanly to HubSpot, Salesforce, Clay, or Webhook
              </span>
            </div>

            <div className="divide-y divide-black/8">
              {MONDAY_UPDATES.map((row) => (
                <div
                  key={row.account}
                  className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center text-sm"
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
        </div>
      </section>

      {/* 4. HOW IT WORKS — Simple 3-Step Approval-First Process */}
      <section id="how-it-works" className="py-16 sm:py-20 bg-[#f0eee6]/60 border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">How It Works</p>
            <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]">
              See 50 real accounts first. Go live in 14 days.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-mono font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2 py-0.5 rounded">
                    {item.step}
                  </span>
                  <span className="text-xs text-[#6b665e]">{item.timing}</span>
                </div>
                <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. BUILT FOR SALES TEAMS & AGENCIES — Zero Channel Conflict */}
      <section id="for-agencies" className="py-16 sm:py-20 border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6">
          <div className="bg-white border border-black/12 rounded-2xl p-7 sm:p-10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#f0eee6] text-[#141413] text-xs font-medium mb-4">
                  <Handshake className="w-3.5 h-3.5 text-[#2e6f40]" />
                  <span>For Sales Teams, GTM Engineers &amp; Agencies</span>
                </div>
                <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-3 leading-snug">
                  A pure data partner—never an agency competing for your clients.
                </h2>
                <p className="text-sm text-[#5c5852] leading-relaxed">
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
                  <div
                    key={card.title}
                    className="p-4 rounded-xl bg-[#faf9f5] border border-black/8"
                  >
                    <div className="text-sm font-medium text-[#141413] mb-1">{card.title}</div>
                    <p className="text-xs text-[#5c5852] leading-relaxed">{card.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. SIMPLE TRANSPARENT PRICING — 1 Build + Optional Weekly Sync */}
      <section id="pricing" className="py-16 sm:py-20 bg-[#f0eee6]/60 border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              Simple, Transparent Pricing
            </p>
            <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-3">
              One clear build price. Optional weekly updates.
            </h2>
            <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
              Every project starts with 50 free verified sample accounts so you approve our exact
              data quality before paying anything.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 items-stretch">
            {/* Option 1: One-Time Build */}
            <div className="bg-white border border-black/10 rounded-2xl p-7 sm:p-8 flex flex-col justify-between shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div>
                <div className="text-xs font-medium text-[#6b665e] mb-2">Core Build</div>
                <h3 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                  Custom Vertical Database
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
                  Complete, clean buyer universe built strictly to your fit rules and delivered in
                  14 days.
                </p>

                <div className="pb-6 mb-6 border-b border-black/8">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-serif font-medium text-[#141413]">$4,500</span>
                    <span className="text-xs text-[#6b665e]">one-time build</span>
                  </div>
                  <div className="text-xs text-[#5c5852] mt-1">
                    Half upfront after sample approval · Half on Day 14 delivery
                  </div>
                </div>

                <ul className="space-y-3 mb-8 text-sm text-[#141413]">
                  {[
                    'Full account database researched strictly for your exact niche',
                    'Local branches matched cleanly to real parent companies',
                    'Up to 5 custom-researched fit columns with plain-English notes and source links',
                    'Verified decision-makers on your launch batch (<2% bounce target)',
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
                href="/pilot"
                className="w-full py-3 px-5 rounded-xl bg-white border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
              >
                Get 50 Free Sample Accounts
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Option 2: Live Database + Weekly Sync */}
            <div className="bg-[#141413] text-[#faf9f5] rounded-2xl p-7 sm:p-8 flex flex-col justify-between shadow-[0_12px_32px_rgba(20,20,19,0.14)]">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-[#86efac]">Live Market Monitoring</span>
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/12 text-white">
                    Most Popular
                  </span>
                </div>
                <h3 className="text-2xl font-serif font-medium text-white mb-2">
                  Custom Database + Weekly Sync
                </h3>
                <p className="text-sm text-white/75 leading-relaxed mb-6">
                  Keep your database alive every Monday with new buyers, fresh niche signals, and
                  automatic CRM cleanup.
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
                    Cancel monthly sync anytime · Keep 100% of every delivered record
                  </div>
                </div>

                <ul className="space-y-3 mb-8 text-sm text-white/90">
                  {[
                    'Everything in the Custom Vertical Database build included',
                    'Every Monday: new companies, new locations, permits, and licenses added',
                    'Ownership shifts, closures, and out-of-fit accounts flagged automatically',
                    'Fresh verified decision-makers pushed straight to HubSpot, Salesforce, or Clay',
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
                href="/pilot"
                className="w-full py-3 px-5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium text-center transition-colors inline-flex items-center justify-center gap-2"
              >
                Get 50 Free Sample Accounts
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Guarantee Banner */}
          <div className="bg-[#ecfdf5] border border-[#a7f3d0] rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <ShieldCheck className="w-6 h-6 text-[#2e6f40] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#141413] mb-1">
                  Approve 50 Accounts First + 14-Day Live Guarantee
                </div>
                <p className="text-xs sm:text-sm text-[#3d3a34] leading-relaxed">
                  You inspect 50 real accounts before paying a dollar. Once you approve the build,
                  pay half upfront and half on Day 14—if we miss Day 14, we waive the second half
                  and finish free. Any account that breaks your fit rules gets replaced free for 30
                  days.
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
        </div>
      </section>

      {/* 7. PLAIN-ENGLISH FAQ */}
      <section className="py-16 sm:py-20 border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-8">
            Common questions
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {FAQS.map((item) => (
              <div key={item.q} className="bg-white border border-black/10 rounded-2xl p-6">
                <h3 className="text-base font-medium text-[#141413] mb-2">{item.q}</h3>
                <p className="text-sm text-[#5c5852] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. FINAL SIMPLE CTA */}
      <section className="py-20 bg-[#f0eee6]/60 border-t border-black/10">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413] mb-4">
            See 50 real accounts from your market before spending a dollar.
          </h2>
          <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed mb-8 max-w-xl mx-auto">
            Tell us who qualifies in 60 seconds. We will pull 50 clean, verified accounts with live
            source links and email them to you within 48 hours.
          </p>
          <Link
            href="/pilot"
            className="min-h-[48px] px-7 py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            Get My 50 Free Sample Accounts
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
