import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Database,
  Webhook,
  RefreshCw,
  Terminal,
  Building2,
  ExternalLink,
} from "lucide-react";

export const metadata: Metadata = {
  title: "How It Works — Market Diagnostic, 90-Day Pilot & Managed Signals | Sales Autonomy",
  description:
    "Start with a paid Market Diagnostic ($999 or $2,500) in 5–10 days. Credit 100% toward a $20,000 90-day pilot with client-owned CRM and BYOK routing.",
};

const THREE_PHASES = [
  {
    num: "Step 01 · 5–10 Days · $999 or $2,500",
    title: "Run a paid Market Diagnostic",
    body: "Skip cold discovery calls. We verify 50–100 proof accounts, pull 10–20 live buying signals, and deliver a private Readout Room with an async Loom.",
  },
  {
    num: "Step 02 · 90 Days · $20,000 Pilot",
    title: "Build your owned signal engine",
    body: "Apply 100% of your $2,500 diagnostic fee toward a 90-day pilot. We roll up 500–2,000+ parent accounts, wire 3–6 signals, and route them into your CRM.",
  },
  {
    num: "Step 03 · Ongoing · $8k–$10k/mo",
    title: "Run Managed Revenue Intelligence",
    body: "We refresh signals every Monday, monitor public sources, expand territories, and measure signal-vs-control pipeline lift for your CRO and board.",
  },
];

const DELIVERY_SURFACES = [
  {
    icon: Webhook,
    badge: "Surface 01 · Automation & BYOK",
    title: "Clay, Zapier, Make & Client-Direct BYOK",
    body: "Clean parent accounts and live buying signals stream into your Clay tables. Your own API keys power contact lookup under CCPA § 1798.140(ag).",
  },
  {
    icon: Building2,
    badge: "Surface 02 · CRM Routing",
    title: "HubSpot & Salesforce Sync",
    body: "Safe domain-matched updates fill custom account and signal fields without overwriting rep notes, deal owners, or active pipeline stages.",
  },
  {
    icon: Database,
    badge: "Surface 03 · Owned Database & API",
    title: "Postgres, Supabase, API & Sheets",
    body: "Own your enriched tables inside Postgres or Supabase, query weekly signal deltas via REST API, or export clean CSV tables anytime.",
  },
  {
    icon: Terminal,
    badge: "Surface 04 · AI Assistants",
    title: "Private AI Connection (MCP)",
    body: "Connect your private key so reps and RevOps leaders query live target accounts and buying signals directly inside Claude, ChatGPT, and Cursor.",
  },
];

const VERTICAL_PLAYBOOKS = [
  {
    badge: "Vertical 01 · Healthcare & Multi-Site Clinics",
    title: "Map multi-location medical, dental, and therapy groups",
    summary:
      "Local clinics hide behind separate LLCs and call-center numbers. We roll every site up to the real operating parent group and track live expansion triggers.",
    steps: [
      "Group every clinic location under its true parent company with exact site counts.",
      "Detect live patient booking and EHR software like Athenahealth, ModMed, or Dentrix.",
      "Track newly issued state clinic licenses, ownership shifts, and active clinical hiring.",
      "Deliver verified corporate domains, leadership URLs, and target buyer titles (Practice Administrator, COO, Managing Partner).",
    ],
  },
  {
    badge: "Vertical 02 · Commercial Fleets & Manufacturing Plants",
    title: "Isolate 15–500+ truck fleets and active plant compliance events",
    summary:
      "Raw carrier lists fill up with single-truck operators using Gmail. We isolate commercial fleets and multi-plant operators facing real operational timelines.",
    steps: [
      "Filter out 1-truck owner-operators so reps focus strictly on 15–500+ truck fleets.",
      "Track carrier insurance cancellation notices and 60-day annual policy renewal windows.",
      "Flag newly opened federal OSHA plant inspections and EPA facility compliance schedules.",
      "Deliver verified corporate domains, leadership URLs, and buyer role maps (Safety Director, VP Operations, CFO).",
    ],
  },
  {
    badge: "Vertical 03 · Builders, Gov Contractors & Niche Markets",
    title: "Resolve project LLC permits, federal awards, and custom verticals",
    summary:
      "Municipal permits and federal registries hide behind project LLCs and ID codes. We tie them back to real operating companies across any specialized B2B market.",
    steps: [
      "Watch SAM.gov registrations expiring in 30, 60, or 90 days alongside live federal awards.",
      "Pull $100K+ commercial permits and match project LLCs back to the parent contractor.",
      "Map specialized verticals standard tools miss—K-12 school districts, franchise groups, or commercial installers.",
      "Score every signal by Fit + Event + Recency with clickable proof links and check dates.",
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24">
      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pb-16 border-b border-black/10">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            How It Works &middot; Diagnostic (5&ndash;10 Days) &rarr; 90-Day Pilot &rarr; Managed
            Intelligence
          </p>
          <h1 className="text-4xl sm:text-5xl md:text-[3.5rem] font-serif tracking-tight leading-[1.08] text-[#141413] font-medium mb-5">
            How we build a live signal engine your team owns.
          </h1>
          <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed mb-8">
            Public filings and live websites hold buying triggers generic tools miss. We prove those
            signals in a 5&ndash;10 day diagnostic, then build live CRM and Clay routing you own.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              href="/pilot"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <span>Start Your Diagnostic</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/brief/demo-healthcare"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Preview Readout Room</span>
              <ExternalLink className="w-4 h-4 text-[#2e6f40]" />
            </Link>
            <Link
              href="/sample"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-colors"
            >
              Inspect Live Proof
            </Link>
          </div>
        </div>
      </section>

      {/* 3 Simple Phases */}
      <section className="py-16 bg-[#f0eee6]/55 border-b border-black/10">
        <div className="max-w-6xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {THREE_PHASES.map((item) => (
              <div
                key={item.num}
                className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
              >
                <div className="text-xs font-medium text-[#2e6f40] mb-2">{item.num}</div>
                <h2 className="text-xl font-serif font-medium text-[#141413] mb-2">
                  {item.title}
                </h2>
                <p className="text-sm text-[#5c5852] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 Native Delivery Surfaces */}
      <section className="py-20 px-6 max-w-6xl mx-auto border-b border-black/10">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">
            Client-Owned Stack &middot; Four Delivery Surfaces
          </p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-3">
            Your signal engine runs inside the tools you own.
          </h2>
          <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
            We deliver verified company records, buying signals, domains, public team URLs, and
            buyer titles. Contact lookup runs through your own BYOK keys—never resold lists.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {DELIVERY_SURFACES.map((surface) => {
            const Icon = surface.icon;
            return (
              <div
                key={surface.title}
                className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-[#faf9f5] border border-black/10 flex items-center justify-center text-[#2e6f40]">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-medium text-[#2e6f40]">{surface.badge}</span>
                </div>
                <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                  {surface.title}
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed">{surface.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3 Vertical Playbooks */}
      <section className="py-20 px-6 max-w-6xl mx-auto">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-medium text-[#6b665e] mb-2">Example Signal Pipelines</p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium">
            How we map hard-to-reach markets.
          </h2>
        </div>

        <div className="space-y-8">
          {VERTICAL_PLAYBOOKS.map((play) => (
            <div
              key={play.badge}
              className="bg-white border border-black/10 rounded-2xl p-7 sm:p-10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/8">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40] mb-3">
                    {play.badge}
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                    {play.title}
                  </h3>
                  <p className="text-sm text-[#5c5852] mt-2 leading-relaxed">{play.summary}</p>
                </div>
                <Link
                  href="/pilot"
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium transition-colors inline-flex items-center gap-1.5 self-start md:self-auto shrink-0"
                >
                  <span>Scope This Market</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
                {play.steps.map((step, sIdx) => (
                  <div key={sIdx} className="bg-[#faf9f5] border border-black/8 rounded-xl p-5">
                    <div className="text-xs font-medium text-[#2e6f40] mb-2">
                      Step 0{sIdx + 1}
                    </div>
                    <p className="text-sm text-[#141413] leading-relaxed">{step}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Clean Delivery & Pricing Recap */}
        <div className="mt-14 bg-[#f0eee6] border border-black/12 rounded-2xl p-8 sm:p-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-8">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-2">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Day-7 Deliverable Guarantee &middot; 100% Diagnostic Credit</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-3">
                Prove your market signals before funding a 90-day pilot.
              </h2>
              <ul className="space-y-2 text-sm text-[#5c5852]">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0" />
                  <span>
                    Start with Diagnostic Lite ($999 in 5 days) or Executive Diagnostic ($2,500 in
                    7&ndash;10 days, 100% credited to a $20,000 pilot within 30 days).
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0" />
                  <span>
                    We deliver your exact agreed accounts, signals, and scorecard on schedule, or we
                    refund 100%.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0" />
                  <span>
                    Ongoing Managed Revenue Intelligence runs $8k&ndash;$10k/mo ($96k&ndash;$120k/yr)
                    for 3&ndash;4 annual partners max.
                  </span>
                </li>
              </ul>
            </div>
            <div className="md:col-span-4 flex flex-col gap-3">
              <Link
                href="/pilot"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Start Your Diagnostic</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/accuracy"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#faf9f5] text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-colors"
              >
                Read Our Data Accuracy Standards
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
