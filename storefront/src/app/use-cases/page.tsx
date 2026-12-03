import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ScanSearch,
  Building2,
  Wrench,
  Truck,
  Sparkles,
} from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TiltSurface } from "@/components/ui/TiltSurface";

export const metadata: Metadata = {
  title: "Use Cases — Custom Account Data",
  description:
    "See how B2B sales teams, RevOps leaders, and outbound agencies cover hard-to-reach markets with live tech-stack scans, parent company grouping, and weekly updates.",
};

const PLAYBOOKS = [
  {
    icon: ScanSearch,
    nicheParam: "tech-stack",
    badge: "Live Web & Tech-Stack Scans",
    title: "Detect exact software across K-12 districts and niche employers",
    whoBuys: "For vertical SaaS teams, HR/recruiting platforms, and RevOps teams",
    vitals: {
      marketScale: "13,000+ districts & niche orgs",
      verifiedScope: "Live software · Active status · Careers link",
      delivery: "14 days · Synced every Monday",
    },
    whatToolsMiss:
      "Standard databases mislabel public districts, include closed organizations, and guess outdated HR or ATS tools from stale tags.",
    customColumns: [
      "Live hiring / ATS platform detected directly from career pages",
      "Confidence rating + exact careers URL where it was verified",
      "Active vs. closed status checked before delivery",
      "Enrollment, staff band, or active open-role count",
      "Clean domains, leadership page links, and target buyer titles",
    ],
    mondayTrigger:
      "District switches live career portal to a new ATS or opens a surge of roles — pushed straight to HubSpot or Clay every Monday.",
  },
  {
    icon: Building2,
    nicheParam: "healthcare",
    badge: "Multi-Location Healthcare",
    title: "Group independent medical, dental, and therapy clinics cleanly",
    whoBuys: "For healthcare SaaS, billing, compliance, and medical supply teams",
    vitals: {
      marketScale: "18,000+ independent multi-site groups",
      verifiedScope: "Parent group · Site count · Ownership",
      delivery: "14 days · Synced every Monday",
    },
    whatToolsMiss:
      "Generic lead exports list one 8-clinic practice 8 separate times under local LLC names and mix independent groups with national hospital chains.",
    customColumns: [
      "Every local clinic grouped cleanly under its true parent company",
      "Verified clinic count and operating states",
      "Independent vs. private-equity or national-chain ownership",
      "Specialty mix (dental, dermatology, ortho, outpatient therapy)",
      "Verified operating domain, team page URL, and target buyer titles",
    ],
    mondayTrigger:
      "Independent group registers a new clinic site or changes ownership — updated automatically in your CRM or Clay table.",
  },
  {
    icon: Wrench,
    nicheParam: "trades",
    badge: "Commercial Trades & Permits",
    title: "Catch commercial contractors and active expansion permits",
    whoBuys: "For construction tech, equipment, insurance, and commercial service teams",
    vitals: {
      marketScale: "45,000+ commercial operators",
      verifiedScope: "License class · Commercial focus · Permits",
      delivery: "14 days · Synced every Monday",
    },
    whatToolsMiss:
      "Standard contact tools lump solo residential handymen together with 80-truck commercial HVAC, roofing, and electrical contractors.",
    customColumns: [
      "Active state license class verified against official records",
      "Commercial vs. residential focus checked on live websites",
      "Active commercial building permits across major U.S. metros",
      "Multi-branch footprint and operating service territory",
      "Clean domains, leadership page URLs, and target buyer titles",
    ],
    mondayTrigger:
      "Major-metro commercial facility files a buildout permit or licensed contractor expands into a new territory.",
  },
  {
    icon: Truck,
    nicheParam: "fleets",
    badge: "Fleets, Warehouses & Franchises",
    title: "Track active operating units and ownership shifts",
    whoBuys: "For logistics software, commercial brokers, fintech, and B2B agencies",
    vitals: {
      marketScale: "25,000+ regional & multi-unit operators",
      verifiedScope: "Unit count · Ownership · Active status",
      delivery: "14 days · Synced every Monday",
    },
    whatToolsMiss:
      "Broad directories confuse franchisors with franchisees, miss regional fleet sizes, and fail to catch acquisitions until months later.",
    customColumns: [
      "Active fleet power units, cold-storage sites, or franchise unit count",
      "Franchisee vs. corporate-owned parent grouping",
      "Active operating status and official public proof links",
      "Recent acquisition, new facility opening, or fleet expansion",
      "Clean domains, parent structure, and target buyer titles",
    ],
    mondayTrigger:
      "Regional operator adds new units or gets acquired — CRM updates automatically so reps never pitch out-of-fit accounts.",
  },
];

export default function UseCasesPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[440px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Header */}
        <ScrollReveal>
          <div className="mb-14 pb-10 border-b border-black/[0.09] max-w-3xl">
            <PremiumPill className="mb-6">Use Cases</PremiumPill>
            <h1 className="text-4xl sm:text-6xl font-serif tracking-[-0.025em] leading-[1.06] text-[#141413] font-medium mb-4">
              How teams cover markets other providers miss.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
              Every build is scoped strictly around your exact target companies. Below are four real
              ways sales teams, RevOps leaders, and outbound agencies turn messy markets into clean,
              verified custom account databases.
            </p>
          </div>
        </ScrollReveal>

        {/* 4 Playbook Cards */}
        <div className="space-y-8 mb-16">
          {PLAYBOOKS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={item.title} delay={idx * 0.06}>
                <TiltSurface className="rounded-3xl">
                  <div className="bg-white border border-black/[0.1] rounded-3xl p-7 sm:p-10 shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-black/[0.08]">
                      <div>
                        <span className="inline-block px-3 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413] mb-3">
                          {item.badge}
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                          {item.title}
                        </h2>
                        <p className="text-xs text-[#6b665e] mt-1">{item.whoBuys}</p>
                      </div>
                      <div className="w-11 h-11 rounded-2xl bg-[#faf9f5] border border-black/[0.08] flex items-center justify-center text-[#141413] shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>

                    {/* Compact 3-Stat Market Vitals Strip (Outcome-Focused, Zero Source Recipes) */}
                    <div className="mb-7 rounded-2xl bg-[#faf9f5] border border-black/[0.08] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.08]">
                      <div className="px-4 py-3.5">
                        <div className="text-[11px] font-medium text-[#6b665e]">
                          Typical U.S. Market
                        </div>
                        <div className="text-sm font-medium text-[#141413] mt-0.5">
                          {item.vitals.marketScale}
                        </div>
                      </div>
                      <div className="px-4 py-3.5">
                        <div className="text-[11px] font-medium text-[#6b665e]">
                          Verified Per Account
                        </div>
                        <div className="text-sm font-medium text-[#141413] mt-0.5">
                          {item.vitals.verifiedScope}
                        </div>
                      </div>
                      <div className="px-4 py-3.5">
                        <div className="text-[11px] font-medium text-[#6b665e]">
                          Delivery &amp; Refresh
                        </div>
                        <div className="text-sm font-medium text-[#141413] mt-0.5">
                          {item.vitals.delivery}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
                      {/* Left: Problem + Monday Trigger */}
                      <div className="lg:col-span-5 space-y-5">
                        <div>
                          <div className="text-xs font-medium text-[#6b665e] mb-1.5">
                            What standard lead tools get wrong
                          </div>
                          <p className="text-sm text-[#5c5852] leading-relaxed">
                            {item.whatToolsMiss}
                          </p>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#faf9f5] border border-black/[0.08]">
                          <div className="text-xs font-medium text-[#2e6f40] mb-1">
                            Sample Monday Update
                          </div>
                          <p className="text-sm text-[#141413] leading-relaxed">
                            {item.mondayTrigger}
                          </p>
                        </div>
                      </div>

                      {/* Right: 5 Custom Researched Columns */}
                      <div className="lg:col-span-7 lg:border-l lg:border-black/[0.08] lg:pl-7">
                        <div className="text-xs font-medium text-[#141413] mb-3">
                          Custom fields included in this build
                        </div>
                        <ul className="space-y-2.5 text-sm text-[#141413] mb-6">
                          {item.customColumns.map((col) => (
                            <li key={col} className="flex items-start gap-2.5 leading-relaxed">
                              <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                              <span>{col}</span>
                            </li>
                          ))}
                        </ul>

                        <Link
                          href={`/pilot?niche=${item.nicheParam}`}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#141413] hover:text-[#2e6f40] transition-colors"
                        >
                          <span>Get 50 free sample accounts like this</span>
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </TiltSurface>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Record Structure Guarantee */}
        <ScrollReveal>
          <div className="bg-[#f0eee6] border border-black/[0.1] rounded-3xl p-8 sm:p-10 mb-14">
            <div className="max-w-2xl mb-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Every Record Follows One Clear Standard</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
                Facts and qualification reasons never get mixed together.
              </h2>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Whether a human rep reads HubSpot or an AI agent queries your private MCP key,
                every single row carries four clean, verifiable layers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: "1. Clean Parent Record",
                  desc: "One stable external ID per real operating parent company—zero duplicate branches.",
                },
                {
                  title: "2. Raw Fact + Fit Rule",
                  desc: "What we observed sits in one column; the exact qualification rule it passed sits in another.",
                },
                {
                  title: "3. Live Source Link",
                  desc: "Direct URL and last-checked date so any rep or agent can verify the proof in one click.",
                },
                {
                  title: "4. Ready for Your Tools",
                  desc: "Verified domains, leadership pages, and target buyer titles ready for Clay or your CRM.",
                },
              ].map((box) => (
                <div
                  key={box.title}
                  className="bg-white border border-black/[0.08] rounded-2xl p-5"
                >
                  <div className="text-sm font-medium text-[#141413] mb-1.5">{box.title}</div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">{box.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        {/* Custom Niche CTA */}
        <ScrollReveal>
          <div className="bg-[#141413] text-[#faf9f5] rounded-3xl p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_18px_44px_rgba(20,20,19,0.16)]">
            <div className="max-w-xl">
              <div className="text-xs font-medium text-[#86efac] mb-2">
                Selling into a different vertical?
              </div>
              <h2 className="text-3xl font-serif font-medium text-white mb-2">
                Tell us your exact market. We will pull 50 real accounts in 48 hours.
              </h2>
              <p className="text-sm text-white/75 leading-relaxed">
                Zero cost and zero sales pressure. Judge our exact custom columns and proof links
                before paying a dollar.
              </p>
            </div>
            <Link
              href="/pilot"
              className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#faf9f5] hover:bg-white text-[#141413] text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <span>Get 50 Free Sample Accounts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </ScrollReveal>
      </div>
    </div>
  );
}
