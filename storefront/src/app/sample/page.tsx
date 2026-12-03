"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Code2,
  ExternalLink,
  Search,
  ShieldCheck,
  Building2,
  Globe,
  Users,
} from "lucide-react";

interface CorporateSampleRecord {
  account_id: string;
  vertical: string;
  parent_company: string;
  domain: string | null;
  hq_city: string | null;
  hq_state: string | null;
  operating_states: string[];
  location_count: number;
  enrichment_ready: {
    domain: string | null;
    team_page_url: string | null;
    target_buyer_titles: string[];
  };
  custom_fit_fields: Record<string, string | number | boolean | null>;
  raw_fact: string;
  fit_rule_passed: string;
  source_url: string | null;
  confidence_status: "verified" | "partial" | "not_verified";
  record_status: "active" | "acquired" | "closed" | "out_of_fit";
  priority_score: number;
  last_checked_at: string;
}

const FALLBACK_CORPORATE_SAMPLES: CorporateSampleRecord[] = [
  {
    account_id: "CORP-HC-1042",
    vertical: "HEALTHCARE_CLINICS",
    parent_company: "Summit Orthopedic & Spine Partners PLLC",
    domain: "summitorthopartners.com",
    hq_city: "Frisco",
    hq_state: "TX",
    operating_states: ["TX"],
    location_count: 14,
    enrichment_ready: {
      domain: "summitorthopartners.com",
      team_page_url: "https://summitorthopartners.com/leadership",
      target_buyer_titles: ["Chief Operating Officer", "Practice Administrator", "Managing Partner"],
    },
    custom_fit_fields: {
      booking_platform: "Athenahealth",
      independent_ownership: true,
      new_permit_valuation: "$1,420,000",
      verified_clinic_sites: 14,
    },
    raw_fact:
      "Filed $1.42M surgical suite build-out permit #BP-2026-88412 in Frisco while running Athenahealth patient booking.",
    fit_rule_passed: "Independent multi-site orthopedic group (10+ clinics) expanding in Texas.",
    source_url: "https://npiregistry.cms.hhs.gov/",
    confidence_status: "verified",
    record_status: "active",
    priority_score: 94,
    last_checked_at: "2026-12-01",
  },
  {
    account_id: "CORP-HC-2089",
    vertical: "HEALTHCARE_CLINICS",
    parent_company: "ClearView Dermatology Management LLC",
    domain: "clearviewderm.com",
    hq_city: "Tampa",
    hq_state: "FL",
    operating_states: ["FL"],
    location_count: 9,
    enrichment_ready: {
      domain: "clearviewderm.com",
      team_page_url: "https://clearviewderm.com/about",
      target_buyer_titles: ["VP of Clinical Operations", "Practice Administrator", "Managing Partner"],
    },
    custom_fit_fields: {
      booking_platform: "ModMed",
      independent_ownership: true,
      recent_state_licenses: "+3 FL Clinics",
      verified_clinic_sites: 9,
    },
    raw_fact:
      "Added 3 active Florida clinic licenses in Tampa Bay and migrated live patient intake to ModMed.",
    fit_rule_passed: "Growing regional dermatology group (5+ clinics) with recent expansion.",
    source_url: "https://npiregistry.cms.hhs.gov/",
    confidence_status: "verified",
    record_status: "active",
    priority_score: 89,
    last_checked_at: "2026-12-01",
  },
  {
    account_id: "CORP-FL-3104",
    vertical: "FLEET_INDUSTRIAL",
    parent_company: "Heartland Cold Logistics & Freight LLC",
    domain: "heartlandcoldfreight.com",
    hq_city: "Joliet",
    hq_state: "IL",
    operating_states: ["IL", "IN", "WI"],
    location_count: 4,
    enrichment_ready: {
      domain: "heartlandcoldfreight.com",
      team_page_url: "https://heartlandcoldfreight.com/about",
      target_buyer_titles: ["Director of Fleet Operations", "Safety Director", "Chief Financial Officer"],
    },
    custom_fit_fields: {
      power_units: 118,
      fleet_type: "Refrigerated Commercial",
      policy_window: "24-Day Cancellation Notice",
      owner_operator_filtered: true,
    },
    raw_fact:
      "Underwriter filed a Form BMC-35 notice on primary $1M fleet liability policy for 118 commercial trucks.",
    fit_rule_passed: "Commercial fleet with 50+ power units entering an active insurance window.",
    source_url: "https://li-public.fmcsa.dot.gov/",
    confidence_status: "verified",
    record_status: "active",
    priority_score: 95,
    last_checked_at: "2026-12-01",
  },
  {
    account_id: "CORP-FL-4210",
    vertical: "FLEET_INDUSTRIAL",
    parent_company: "Midwest Precision Stamping & Forge Inc",
    domain: "midwestprecisionforge.com",
    hq_city: "Grand Rapids",
    hq_state: "MI",
    operating_states: ["MI", "OH"],
    location_count: 3,
    enrichment_ready: {
      domain: "midwestprecisionforge.com",
      team_page_url: "https://midwestprecisionforge.com/leadership",
      target_buyer_titles: ["VP of Plant Operations", "EHS & Safety Director", "VP of HR & Risk"],
    },
    custom_fit_fields: {
      facility_count: 3,
      osha_status: "Open Inspection",
      employee_band: "200–250",
      epa_registered: true,
    },
    raw_fact:
      "Federal OSHA opened inspection #172948102 at the Grand Rapids metal stamping plant with a 40-day abatement window.",
    fit_rule_passed: "Multi-plant industrial manufacturer with an active federal safety timeline.",
    source_url: "https://www.osha.gov/pls/imis/establishment.html",
    confidence_status: "verified",
    record_status: "active",
    priority_score: 90,
    last_checked_at: "2026-12-01",
  },
  {
    account_id: "CORP-GC-5308",
    vertical: "GOV_BUILDERS",
    parent_company: "Vanguard Tilt-Wall & Industrial Builders LLC",
    domain: "vanguardbuilders.com",
    hq_city: "Memphis",
    hq_state: "TN",
    operating_states: ["TN", "MS", "AR"],
    location_count: 7,
    enrichment_ready: {
      domain: "vanguardbuilders.com",
      team_page_url: "https://vanguardbuilders.com/team",
      target_buyer_titles: ["VP of Preconstruction", "Chief Estimator", "Director of Procurement"],
    },
    custom_fit_fields: {
      permit_valuation: "$6,200,000",
      project_llc_resolved: "VDC Tilt-Wall II LLC -> Parent",
      active_job_sites: 7,
      commercial_only: true,
    },
    raw_fact:
      "Pulled a $6.2M commercial electrical and racking permit for a 240,000 sq ft warehouse in Memphis.",
    fit_rule_passed: "Commercial general contractor with active $1M+ permitted industrial builds.",
    source_url: "https://data.memphistn.gov/",
    confidence_status: "verified",
    record_status: "active",
    priority_score: 92,
    last_checked_at: "2026-12-01",
  },
  {
    account_id: "CORP-GC-6419",
    vertical: "GOV_BUILDERS",
    parent_company: "Precision Aerospace & Defense Systems Inc",
    domain: "precisionaerosystems.com",
    hq_city: "Reston",
    hq_state: "VA",
    operating_states: ["VA", "MD"],
    location_count: 2,
    enrichment_ready: {
      domain: "precisionaerosystems.com",
      team_page_url: "https://precisionaerosystems.com/leadership",
      target_buyer_titles: ["VP of Contracts & Compliance", "Chief Financial Officer", "Capture Director"],
    },
    custom_fit_fields: {
      sam_renewal_days: 26,
      active_federal_awards: "$14.8M",
      employee_band: "200–250",
      cmmc_relevant: true,
    },
    raw_fact:
      "SAM.gov entity registration expires in 26 days while holding $14.8M in active defense task orders.",
    fit_rule_passed: "Active defense contractor with $5M+ awards inside a 30-day renewal window.",
    source_url: "https://sam.gov/",
    confidence_status: "verified",
    record_status: "active",
    priority_score: 91,
    last_checked_at: "2026-12-01",
  },
];

const DATA_BUILDING_BLOCKS = [
  {
    step: "01 · Official Proof Link",
    title: "Every fact links straight to the source",
    plainSummary:
      "Your reps never guess where a number came from. Every location count, permit value, and software check links back to the public record.",
    techTable: "client_accounts.source_url",
    techDetail:
      "Stores source URL, confidence_status (verified / partial / not_verified), and last_checked_at ISO date.",
  },
  {
    step: "02 · Real Parent Company",
    title: "Messy local LLCs roll up into one clean account",
    plainSummary:
      "Public filings split one business across dozens of branch LLCs. We roll every branch up to the true parent company and verified corporate domain.",
    techTable: "client_accounts.parent_company",
    techDetail:
      "Multi-tenant corporate spine keyed by external_account_id, lower(domain), and identifiers JSONB (EIN, UEI, NPI-2, USDOT).",
  },
  {
    step: "03 · Up to 5 Custom Columns",
    title: "The exact buyer criteria your team sells on",
    plainSummary:
      "Track live booking software, independent ownership, fleet size, permit values, or custom yes/no checks specific to your vertical.",
    techTable: "client_accounts.custom_fit_fields",
    techDetail:
      "Structured JSONB columns paired with separated raw_fact and buyer criteria qualification notes.",
  },
  {
    step: "04 · Enrichment-Ready Handoff",
    title: "Built for Clay or your own email finder—zero PII sold",
    plainSummary:
      "Every row includes a live corporate domain, public team page URL, and target buyer titles. Plug straight into Clay or your CRM email tool.",
    techTable: "client_accounts.enrichment_ready",
    techDetail:
      "Pure corporate fields only: domain, team_page_url, and target_buyer_titles array. Zero personal emails or mobile numbers stored.",
  },
  {
    step: "05 · Monday Incremental Sync",
    title: "Only new and changed accounts update weekly",
    plainSummary:
      "Every Monday, new openings, new sites, permits, tech shifts, and acquisitions land in your tools without duplicate clutter.",
    techTable: "sync_events (cursor_id)",
    techDetail:
      "Immutable monotonic cursor outbox driving HMAC webhooks, batch HubSpot/Salesforce upserts, and GET /api/v1/sync/changes.",
  },
  {
    step: "06 · Four Native Delivery Surfaces",
    title: "No new dashboard to log into",
    plainSummary:
      "Receive clean data via Webhooks/Clay/Zapier/Make/n8n, HubSpot/Salesforce batch sync, REST API/OpenAPI/Sheets, or Private MCP.",
    techTable: "delivery_destinations + /api/mcp",
    techDetail:
      "Header-only x-api-key authentication across /api/v1/accounts, /enrich, /batch, /lookup, /sync/changes, /runs, /webhooks, /usage, and /api/mcp.",
  },
];

const SOURCE_RANKING = [
  {
    rank: "1",
    label: "Federal Filings",
    detail: "Highest trust — official U.S. government records (DOT, OSHA, CMS, DOL, SAM.gov)",
  },
  {
    rank: "2",
    label: "State & City Permits",
    detail: "State health boards, facility licenses, and municipal commercial building permits",
  },
  {
    rank: "3",
    label: "Live Company Websites",
    detail: "Verified corporate domains, booking tools, public leadership pages, and location lists",
  },
  {
    rank: "4",
    label: "Trade Registries",
    detail: "Industry associations and verified vertical directories",
  },
  {
    rank: "5",
    label: "General Web",
    detail: "Lowest trust — can never overwrite verified facts from Tiers 1 through 4",
  },
];

function formatVerticalLabel(vertical: string): string {
  const v = vertical.toUpperCase();
  if (v.includes("HEALTH") || v.includes("CLINIC")) return "Healthcare & Clinics";
  if (v.includes("FLEET") || v.includes("TRUCK") || v.includes("OSHA") || v.includes("INDUSTRIAL")) {
    return "Fleets & Plants";
  }
  if (v.includes("GOV") || v.includes("BUILD") || v.includes("CONTRACT")) {
    return "Builders & Gov Contractors";
  }
  return vertical.replace(/_/g, " ");
}

function SampleExplorerInner() {
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get("industry") || searchParams.get("vertical") || "ALL";

  const [viewMode, setViewMode] = useState<"explorer" | "howItWorks">("explorer");
  const [showTechSpecs, setShowTechSpecs] = useState(false);

  const [records, setRecords] = useState<CorporateSampleRecord[]>(FALLBACK_CORPORATE_SAMPLES);
  const [dataSource, setDataSource] = useState<"live_sandbox" | "preview_catalog">("preview_catalog");
  const [selectedVertical, setSelectedVertical] = useState<string>(initialFilter);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(FALLBACK_CORPORATE_SAMPLES[0].account_id);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/accounts?limit=12")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { accounts?: CorporateSampleRecord[] } | null) => {
        if (!active || !payload || !Array.isArray(payload.accounts) || payload.accounts.length === 0) {
          return;
        }
        setRecords(payload.accounts);
        setSelectedId(payload.accounts[0].account_id);
        setDataSource("live_sandbox");
      })
      .catch(() => {
        // Keep curated pure-corporate fallback if API is offline locally
      });
    return () => {
      active = false;
    };
  }, []);

  const verticalTabs = useMemo(() => {
    const unique = Array.from(new Set(records.map((r) => r.vertical)));
    return ["ALL", ...unique];
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (selectedVertical !== "ALL") {
        const needle = selectedVertical.toUpperCase();
        const matchesExact = rec.vertical.toUpperCase() === needle;
        const matchesLoose =
          rec.vertical.toUpperCase().includes(needle) ||
          formatVerticalLabel(rec.vertical).toUpperCase().includes(needle);
        if (!matchesExact && !matchesLoose) return false;
      }
      if (!q) return true;
      return [
        rec.parent_company,
        rec.domain,
        rec.hq_city,
        rec.hq_state,
        rec.raw_fact,
        rec.fit_rule_passed,
        JSON.stringify(rec.custom_fit_fields),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [records, selectedVertical, searchQuery]);

  const activeRecord =
    filteredRecords.find((r) => r.account_id === selectedId) || filteredRecords[0] || null;

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Top Header */}
        <div className="mb-10 pb-8 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Pure Corporate Sample Explorer · Zero Personal PII ·{" "}
            {dataSource === "live_sandbox" ? "Served Live From /api/v1/accounts" : "Preview Catalog"}
          </p>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h1 className="text-4xl sm:text-5xl font-serif tracking-tight text-[#141413] font-medium leading-[1.08]">
                Inspect real corporate sample records.
              </h1>
              <p className="text-base sm:text-lg text-[#5c5852] mt-3 max-w-2xl leading-relaxed">
                Click any account to inspect parent grouping, custom columns, source proof links,
                verified domains, and target buyer titles—ready for Clay or your CRM.
              </p>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-white border border-black/10 self-start md:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("explorer")}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  viewMode === "explorer"
                    ? "bg-[#141413] text-[#faf9f5]"
                    : "text-[#5c5852] hover:text-[#141413]"
                }`}
              >
                Live Corporate Sample ({records.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("howItWorks")}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  viewMode === "howItWorks"
                    ? "bg-[#141413] text-[#faf9f5]"
                    : "text-[#5c5852] hover:text-[#141413]"
                }`}
              >
                How Every Record Is Built
              </button>
            </div>
          </div>
        </div>

        {viewMode === "explorer" ? (
          <div className="space-y-6">
            {/* Filter Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                {verticalTabs.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSelectedVertical(v)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selectedVertical === v
                        ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                        : "bg-white text-[#5c5852] border-black/10 hover:text-[#141413]"
                    }`}
                  >
                    {v === "ALL" ? "All Verticals" : formatVerticalLabel(v)}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-[#6b665e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search company, state, or domain"
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white border border-black/12 text-xs sm:text-sm text-[#141413] focus:outline-none focus:border-black/40"
                />
              </div>
            </div>

            {/* Split Explorer */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-2.5">
                {filteredRecords.length === 0 ? (
                  <div className="bg-white border border-black/10 rounded-2xl p-6 text-sm text-[#5c5852]">
                    No sample companies match that filter. Clear the search box or switch verticals
                    to see all records.
                  </div>
                ) : (
                  filteredRecords.map((rec) => {
                    const isSelected = activeRecord?.account_id === rec.account_id;
                    return (
                      <button
                        key={rec.account_id}
                        type="button"
                        onClick={() => setSelectedId(rec.account_id)}
                        className={`w-full text-left p-5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-white border-[#141413] shadow-[0_8px_24px_rgba(20,20,19,0.07)]"
                            : "bg-white/75 border-black/10 hover:bg-white hover:border-black/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[11px] font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2 py-0.5 rounded-md">
                            {formatVerticalLabel(rec.vertical)}
                          </span>
                          <span className="text-xs font-mono text-[#6b665e]">
                            Score {rec.priority_score}
                          </span>
                        </div>
                        <div className="text-base font-serif font-medium text-[#141413] mb-1">
                          {rec.parent_company}
                        </div>
                        <div className="text-xs text-[#6b665e] flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-2">
                          <span>
                            {[rec.hq_city, rec.hq_state].filter(Boolean).join(", ") || "U.S."}
                          </span>
                          <span>&middot;</span>
                          <span>
                            {rec.location_count} {rec.location_count === 1 ? "site" : "sites"}
                          </span>
                          {rec.domain && (
                            <>
                              <span>&middot;</span>
                              <span className="font-mono text-[#141413]">{rec.domain}</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-[#5c5852] line-clamp-2 leading-relaxed">
                          {rec.raw_fact}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="lg:col-span-7 lg:sticky lg:top-24">
                {activeRecord ? (
                  <div className="bg-white border border-black/12 rounded-2xl p-6 sm:p-8 shadow-[0_8px_28px_rgba(20,20,19,0.04)] space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-black/8">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span className="text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md">
                            {formatVerticalLabel(activeRecord.vertical)}
                          </span>
                          <span className="text-xs font-mono text-[#6b665e]">
                            {activeRecord.account_id}
                          </span>
                          <span className="text-xs font-medium text-[#141413] bg-[#f0eee6] px-2 py-0.5 rounded-md capitalize">
                            {activeRecord.confidence_status.replace("_", " ")}
                          </span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                          {activeRecord.parent_company}
                        </h2>
                        <p className="text-xs sm:text-sm text-[#5c5852] mt-1">
                          HQ:{" "}
                          {[activeRecord.hq_city, activeRecord.hq_state]
                            .filter(Boolean)
                            .join(", ") || "United States"}{" "}
                          &middot; {activeRecord.location_count}{" "}
                          {activeRecord.location_count === 1 ? "location" : "locations"} &middot;
                          Checked {activeRecord.last_checked_at.slice(0, 10)}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-[#6b665e]">Priority Score</div>
                        <div className="text-3xl font-serif font-medium text-[#141413]">
                          {activeRecord.priority_score}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[#faf9f5] border border-black/8">
                        <div className="text-[11px] font-semibold text-[#5c5852] mb-1.5">
                          Observed Raw Fact
                        </div>
                        <p className="text-sm text-[#141413] leading-relaxed">
                          {activeRecord.raw_fact}
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-[#ecfdf5]/60 border border-[#a7f3d0]">
                        <div className="text-[11px] font-semibold text-[#2e6f40] mb-1.5">
                          Buyer Criteria Match
                        </div>
                        <p className="text-sm text-[#141413] leading-relaxed">
                          {activeRecord.fit_rule_passed}
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141413] mb-3">
                        <Building2 className="w-3.5 h-3.5 text-[#2e6f40]" />
                        <span>Custom Researched Columns</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {Object.entries(activeRecord.custom_fit_fields).map(([key, val]) => (
                          <div
                            key={key}
                            className="p-3 rounded-xl bg-[#faf9f5] border border-black/8"
                          >
                            <div className="text-[11px] font-mono text-[#6b665e] mb-0.5">{key}</div>
                            <div className="text-xs sm:text-sm font-medium text-[#141413]">
                              {typeof val === "boolean"
                                ? val
                                  ? "Yes"
                                  : "No"
                                : String(val ?? "not_verified")}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-[#f5f2ea] border border-black/10 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
                        <Globe className="w-3.5 h-3.5 text-[#2e6f40]" />
                        <span>Enrichment-Ready Corporate Handoff (Zero Personal PII)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[#6b665e] block mb-0.5">Verified Domain</span>
                          <span className="font-mono font-medium text-[#141413]">
                            {activeRecord.enrichment_ready.domain || "not_verified"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#6b665e] block mb-0.5">Public Team Page URL</span>
                          <span className="font-mono text-[#141413] break-all">
                            {activeRecord.enrichment_ready.team_page_url || "not_verified"}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="text-xs text-[#6b665e] flex items-center gap-1 mb-1.5">
                          <Users className="w-3 h-3 text-[#2e6f40]" />
                          <span>Target Buyer Titles (Pass to Clay or Your Email Finder)</span>
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {activeRecord.enrichment_ready.target_buyer_titles.map((title) => (
                            <span
                              key={title}
                              className="px-2.5 py-1 rounded-md bg-white border border-black/10 text-xs font-medium text-[#141413]"
                            >
                              {title}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/8 text-xs">
                      <span className="text-[#6b665e]">
                        Direct proof attached to every API, webhook, CSV, and CRM row.
                      </span>
                      {activeRecord.source_url && (
                        <a
                          href={activeRecord.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#2e6f40] hover:text-[#141413] transition-colors"
                        >
                          <span>Open Official Source</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          /* VIEW 2: HOW EVERY RECORD IS BUILT */
          <div className="space-y-8">
            <div className="bg-white border border-black/12 rounded-2xl p-7 sm:p-10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-1 rounded-md mb-4">
                <ShieldCheck className="w-3.5 h-3.5" />
                How We Keep Data Accurate
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-3">
                Official records always beat web scrapes.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed max-w-3xl mb-6">
                Generic lead tools overwrite good data with noisy web scrapes. We rank every source
                from 1 to 5. Once an official filing confirms a corporate fact, a lower-trust scrape
                can never replace it.
              </p>

              <div className="space-y-2.5">
                {SOURCE_RANKING.map((item) => (
                  <div
                    key={item.rank}
                    className="flex items-start sm:items-center gap-3.5 p-3.5 rounded-xl bg-[#faf9f5] border border-black/8"
                  >
                    <span className="w-7 h-7 rounded-lg bg-[#141413] text-[#faf9f5] text-xs font-semibold flex items-center justify-center shrink-0">
                      {item.rank}
                    </span>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2.5 text-sm">
                      <span className="font-medium text-[#141413] shrink-0">{item.label}</span>
                      <span className="hidden sm:inline text-[#6b665e]">—</span>
                      <span className="text-[#5c5852] text-xs sm:text-sm">{item.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-7 sm:p-10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-[#6b665e] mb-2">
                    What Goes Into Every Corporate Record
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
                    Six clean layers behind every account.
                  </h2>
                  <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                    Flat spreadsheets break when one company runs 14 sites under separate LLCs. We
                    unify locations, custom fields, proof links, and Monday changes into one clean
                    record.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowTechSpecs((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-black/14 bg-[#faf9f5] hover:bg-[#f0eee6] text-xs font-medium text-[#141413] transition-colors cursor-pointer self-start md:self-auto shrink-0"
                >
                  <Code2 className="w-3.5 h-3.5 text-[#2e6f40]" />
                  <span>
                    {showTechSpecs
                      ? "Hide Technical Specs"
                      : "Technical Specs (For Data Teams)"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showTechSpecs ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {DATA_BUILDING_BLOCKS.map((block) => (
                  <div
                    key={block.step}
                    className="bg-[#faf9f5] border border-black/8 rounded-2xl p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                        <Check className="w-3 h-3" />
                        {block.step}
                      </div>
                      <h3 className="text-lg font-serif font-medium text-[#141413] mb-2">
                        {block.title}
                      </h3>
                      <p className="text-sm text-[#5c5852] leading-relaxed">{block.plainSummary}</p>

                      {showTechSpecs && (
                        <div className="mt-4 pt-3 border-t border-black/8">
                          <div className="text-[11px] font-mono font-medium text-[#141413] mb-1">
                            Schema: {block.techTable}
                          </div>
                          <p className="text-xs font-mono text-[#6b665e] leading-relaxed">
                            {block.techDetail}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {showTechSpecs && (
                <div className="mt-6 p-5 rounded-xl bg-[#f0eee6] border border-black/10 text-xs font-mono text-[#3d3a34] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span>
                    Live endpoints: <strong className="text-[#141413]">/api/v1/accounts</strong>,{" "}
                    <strong className="text-[#141413]">/api/v1/accounts/enrich</strong>,{" "}
                    <strong className="text-[#141413]">/api/v1/sync/changes</strong>,{" "}
                    <strong className="text-[#141413]">/openapi.json</strong>, and{" "}
                    <strong className="text-[#141413]">/api/mcp</strong> (header-only{" "}
                    <strong className="text-[#141413]">x-api-key</strong>).
                  </span>
                  <div className="flex items-center gap-4 shrink-0 font-sans font-medium">
                    <Link
                      href="/openapi.json"
                      className="text-[#141413] underline underline-offset-4"
                    >
                      OpenAPI Spec &rarr;
                    </Link>
                    <Link
                      href="/dashboard"
                      className="text-[#2e6f40] underline underline-offset-4"
                    >
                      API Quick-Start &rarr;
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bottom CTA Banner */}
        <div className="mt-14 bg-[#f0eee6] border border-black/12 rounded-2xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#2e6f40] mb-1.5">
              Approve Before Scale · Delivered in 48 Hours
            </p>
            <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
              Get 50 free sample accounts built for your market.
            </h3>
            <p className="text-sm text-[#5c5852] mt-1.5 max-w-2xl leading-relaxed">
              Test our accuracy free before paying anything. Full custom builds are $4,500 one-time
              in 14 days (half upfront after approval, half on Day 14), with optional $1,500/mo
              weekly sync.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0 w-full md:w-auto">
            <Link
              href="/pilot"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <span>Get 50 Free Accounts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/pricing"
              className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#faf9f5] text-[#141413] text-sm font-medium flex items-center justify-center transition-colors"
            >
              See Pricing &amp; Guarantee
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LiveSamplePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
          <div className="max-w-6xl mx-auto text-sm text-[#5c5852]">
            Loading corporate sample records…
          </div>
        </div>
      }
    >
      <SampleExplorerInner />
    </Suspense>
  );
}
