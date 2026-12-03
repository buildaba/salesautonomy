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
} from "lucide-react";

export const metadata: Metadata = {
  title: "How It Works — 14-Day Custom Vertical Database Build | Sales Autonomy",
  description:
    "Approve 50 free sample accounts in 48 hours. We build your complete pure corporate database in 14 days and sync Monday updates straight into your stack.",
};

const THREE_PHASES = [
  {
    num: "Step 01 · 48 Hours · $0",
    title: "Approve 50 sample accounts first",
    body: "Tell us which companies qualify in 60 seconds. We deliver 50 real, parent-matched companies with custom columns and live source links before you spend a dollar.",
  },
  {
    num: "Step 02 · 5–7 Days ($3,500) or 14 Days ($4,500)",
    title: "We build your complete database",
    body: "We combine federal filings, state registries, city permits, and live websites. Duplicates roll up under true parent companies with up to 5 custom-researched columns.",
  },
  {
    num: "Step 03 · Every Monday · Optional $1,500/mo",
    title: "Fresh changes sync automatically",
    body: "New openings, added locations, major permits, software shifts, and ownership changes sync every Monday. Cancel anytime and keep 100% of every delivered record.",
  },
];

const DELIVERY_SURFACES = [
  {
    icon: Webhook,
    badge: "Surface 01 · Push",
    title: "Webhooks, Clay, Zapier, Make & n8n",
    body: "Signed HMAC webhooks push flat JSON records straight into Clay tables and workflow builders every Monday morning.",
  },
  {
    icon: Building2,
    badge: "Surface 02 · CRM Sync",
    title: "HubSpot & Salesforce Batch Sync",
    body: "Safe domain-matched company upserts update custom properties cleanly without ever overwriting rep notes or open deals.",
  },
  {
    icon: Database,
    badge: "Surface 03 · Pull & Sheets",
    title: "REST API, OpenAPI & Google Sheets",
    body: "Pull incremental updates via cursor sync (/api/v1/sync/changes), query /api/v1/accounts, export CSV, or import /api/v1/openapi.json.",
  },
  {
    icon: Terminal,
    badge: "Surface 04 · AI Assistants",
    title: "Private Multi-Tenant MCP",
    body: "Connect your scoped header key to /api/mcp so reps and operators query live corporate accounts inside Claude, ChatGPT, and Cursor.",
  },
];

const VERTICAL_PLAYBOOKS = [
  {
    badge: "Vertical 01 · Healthcare & Multi-Site Clinics",
    title: "Map multi-location medical, dental, and nursing groups",
    summary:
      "Local clinics often hide behind separate LLCs and call-center numbers. We roll every site up to the real operating parent group.",
    steps: [
      "Group every clinic location under its true parent company with exact site counts.",
      "Detect live patient booking software such as Athenahealth, ModMed, or Dentrix.",
      "Track newly issued state clinic licenses, build-out permits, and Medicare inspection cycles.",
      "Deliver verified corporate domains, public team URLs, and target buyer titles (Practice Administrator, COO, Managing Partner).",
    ],
  },
  {
    badge: "Vertical 02 · Commercial Fleets & Manufacturing Plants",
    title: "Isolate 15–500+ truck fleets and active plant compliance events",
    summary:
      "Raw carrier lists are mostly single-truck operators using Gmail. We isolate commercial fleets and multi-plant operators facing real operational timelines.",
    steps: [
      "Filter out 1-truck owner-operators so your reps focus on 15–500+ truck commercial fleets.",
      "Track carrier insurance cancellation notices and 60-day annual policy renewal windows.",
      "Flag newly opened federal OSHA plant inspections and EPA facility compliance schedules.",
      "Deliver verified corporate domains, leadership URLs, and buyer role maps (Safety Director, VP of Operations, CFO).",
    ],
  },
  {
    badge: "Vertical 03 · Builders, Gov Contractors & Niche Markets",
    title: "Resolve project LLC permits, federal awards, and custom niches",
    summary:
      "Municipal permits and federal registries hide behind project LLCs and ID codes. We tie them back to real operating companies—or build any custom niche from scratch.",
    steps: [
      "Watch SAM.gov registrations expiring in 30, 60, or 90 days alongside active federal contracts.",
      "Pull $100K+ commercial permits and match project LLCs back to the parent contractor.",
      "Research niche markets standard tools miss—K-12 school districts, franchise groups, or specialty installers.",
      "Add up to 5 custom columns showing why each company fits, with source links and checked dates.",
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
            How It Works · Proven Verticals in 5–7 Days · Custom Builds in 14 Days
          </p>
          <h1 className="text-4xl sm:text-5xl md:text-[3.5rem] font-serif tracking-tight leading-[1.08] text-[#141413] font-medium mb-5">
            How we build your verified account database.
          </h1>
          <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed mb-8">
            Public records and live websites hold facts standard databases miss. We clean, match,
            and verify pure corporate accounts—then sync them straight into the tools you already
            use.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              href="/pilot"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <span>Get 50 Free Sample Accounts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/sample"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center justify-center transition-colors"
            >
              Inspect Sample Records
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
            Zero New Dashboards · Four Native Delivery Surfaces
          </p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-3">
            Data lands straight inside your existing stack.
          </h2>
          <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
            Every build includes pure corporate accounts—verified domains, public team URLs, and
            target buyer titles ready for Clay or your existing email finder. We never sell personal
            email lists.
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
          <p className="text-xs font-medium text-[#6b665e] mb-2">Example Custom Builds</p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium">
            How we research hard-to-reach markets.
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
                  <span>Request 50 Free Accounts</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
                {play.steps.map((step, sIdx) => (
                  <div
                    key={sIdx}
                    className="bg-[#faf9f5] border border-black/8 rounded-xl p-5"
                  >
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
                <span>Approve 50 Accounts Free · 14-Day Live Guarantee</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-3">
                See real companies from your market before paying a dollar.
              </h2>
              <ul className="space-y-2 text-sm text-[#5c5852]">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0" />
                  <span>
                    $3,500 Proven Vertical build (5–7 days) or $4,500 Custom Build (14 days)—50%
                    upfront after sample approval, 50% on delivery.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0" />
                  <span>
                    Miss the agreed deadline on our side and we waive the second half and finish
                    free.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0" />
                  <span>
                    Optional $1,500/mo weekly sync—cancel anytime and keep 100% of delivered data.
                  </span>
                </li>
              </ul>
            </div>
            <div className="md:col-span-4 flex flex-col gap-3">
              <Link
                href="/pilot"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Get 50 Free Sample Accounts</span>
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
