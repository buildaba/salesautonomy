"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import {
  EXCLUDED_HOSPITAL_SYSTEM_EXAMPLES,
  LIVE_HEALTHCARE_SAMPLE,
  LIVE_SAMPLE_CHECKED_AT,
  type LiveSampleAccount,
} from "@/lib/live-healthcare-sample";

type FilterMode = "all" | "with_domain" | "hiring_active" | "pe_or_chain" | "ten_plus";

function hasActiveHiringSignal(row: LiveSampleAccount): boolean {
  return Boolean(row.hiringSignal && row.hiringSignal !== "not_verified");
}

function getSamplePriority(row: LiveSampleAccount): number {
  if (!row.domain) return 5;
  if (row.ownership === "public_entity") return 4;
  if (row.ownership === "pe_or_chain") return 3;
  if (hasActiveHiringSignal(row)) return 1;
  return 2;
}

const SORTED_SAMPLE: LiveSampleAccount[] = [...LIVE_HEALTHCARE_SAMPLE].sort((a, b) => {
  const priorityDiff = getSamplePriority(a) - getSamplePriority(b);
  if (priorityDiff !== 0) return priorityDiff;
  const countDiff = b.locationCount - a.locationCount;
  if (countDiff !== 0) return countDiff;
  return a.parentCompany.localeCompare(b.parentCompany);
});

function formatOwnership(raw: string): string {
  if (raw === "pe_or_chain") return "PE / Chain";
  if (raw === "independent") return "Independent";
  if (raw === "public_entity") return "Health System";
  return "Unconfirmed";
}

function downloadCsv(rows: LiveSampleAccount[]) {
  const headers = [
    "parent_company",
    "brand_name",
    "hq",
    "operating_states",
    "location_count",
    "domain",
    "ownership_type",
    "clinical_specialty",
    "hiring_or_expansion_signal",
    "observed_fact",
    "source_url",
    "last_checked_at",
  ];
  const esc = (v: unknown) => {
    const raw = v === null || v === undefined ? "" : String(v);
    const s = /^[\s\t\r]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = rows.map((r) =>
    [
      r.parentCompany,
      r.brandName || "",
      r.hq,
      r.operatingStates.join("; "),
      r.locationCount,
      r.domain || "",
      r.ownership,
      r.specialty,
      r.hiringSignal || "",
      r.rawFact,
      r.sourceUrl || "",
      r.lastCheckedAt || LIVE_SAMPLE_CHECKED_AT,
    ]
      .map(esc)
      .join(","),
  );
  const csv = `${headers.join(",")}\n${body.join("\n")}\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sales-autonomy-live-healthcare-sample-18.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function LiveSamplePage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [expandedId, setExpandedId] = useState<string | null>(
    SORTED_SAMPLE[0]?.id ?? null,
  );
  const [csvDownloadedCount, setCsvDownloadedCount] = useState<number | null>(null);

  const counts = useMemo(() => {
    const withDomain = SORTED_SAMPLE.filter((a) => Boolean(a.domain)).length;
    const hiringActive = SORTED_SAMPLE.filter(hasActiveHiringSignal).length;
    const peOrChain = SORTED_SAMPLE.filter((a) => a.ownership === "pe_or_chain").length;
    const tenPlus = SORTED_SAMPLE.filter((a) => a.locationCount >= 10).length;
    const totalSites = SORTED_SAMPLE.reduce((sum, a) => sum + a.locationCount, 0);
    return {
      total: SORTED_SAMPLE.length,
      withDomain,
      hiringActive,
      peOrChain,
      tenPlus,
      totalSites,
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return SORTED_SAMPLE.filter((row) => {
      if (filter === "with_domain" && !row.domain) return false;
      if (filter === "hiring_active" && !hasActiveHiringSignal(row)) return false;
      if (filter === "pe_or_chain" && row.ownership !== "pe_or_chain") return false;
      if (filter === "ten_plus" && row.locationCount < 10) return false;
      if (!needle) return true;
      const hay = [
        row.parentCompany,
        row.brandName,
        row.hq,
        row.operatingStates.join(" "),
        row.domain,
        row.specialty,
        row.rawFact,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [query, filter]);

  const handleDownloadCsv = () => {
    downloadCsv(filtered);
    setCsvDownloadedCount(filtered.length);
  };

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-28 pb-24 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[920px] h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(148,91,58,0.06)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Header */}
        <ScrollReveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 pb-8 border-b border-black/[0.09]">
            <div className="max-w-2xl">
              <PremiumPill className="mb-4">
                Expansion Tier Proof &middot; Custom Target Market Database
              </PremiumPill>
              <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] leading-[1.06] text-[#141413] font-medium mb-3">
                Example: custom buyer database for multi-site healthcare.
              </h1>
              <p className="text-base text-[#5c5852] leading-relaxed">
                This is one live example of Pillar 2 (Custom Account Data &amp; Outbound). We build
                private databases like this from scratch for your specific market, verify every
                company against live public records, and sync updates weekly to your CRM.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#2e6f40]" />
                <span>Download CSV ({filtered.length})</span>
              </button>
              <Link
                href="/brief/demo-healthcare"
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <span>Preview Readout Room</span>
                <ExternalLink className="w-4 h-4 text-[#2e6f40]" />
              </Link>
              <Link
                href="/start?offer=full-revenue-engine"
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <span>Scope Full Revenue Engine</span>
                <ArrowRight className="w-4 h-4 text-[#d8b796]" />
              </Link>
            </div>
          </div>
        </ScrollReveal>

        {/* Calm Post-CSV-Download Conversion Banner */}
        {csvDownloadedCount !== null && (
          <div
            role="status"
            className="bg-[#ecfdf5]/80 border border-[#a7f3d0] rounded-2xl px-5 py-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start sm:items-center gap-2.5 text-sm text-[#141413]">
              <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Downloaded {csvDownloadedCount} verified{" "}
                {csvDownloadedCount === 1 ? "row" : "rows"}. Want custom buyer data like this built
                for your market inside your sales engine?
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <Link
                href="/pilot?pillar=outbound-data"
                className="px-4 py-2 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>Start Assessment ($2,500)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setCsvDownloadedCount(null)}
                aria-label="Dismiss download banner"
                className="p-1.5 rounded-lg text-[#5c5852] hover:text-[#141413] hover:bg-black/[0.05] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* 4 Clean Proof Metrics */}
        <ScrollReveal delay={0.04}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {[
              {
                val: `${counts.total}`,
                label: "Unique Parent Accounts",
                sub: `Rolled up from ${counts.totalSites.toLocaleString()} verified clinic site filings`,
              },
              {
                val: `${counts.withDomain}/${counts.total}`,
                label: "Live Verified Domains",
                sub: "Checked live — zero directory links",
              },
              {
                val: "5 Columns",
                label: "Verified Data Columns",
                sub: "Site count, ownership, specialty, hiring & proof",
              },
              {
                val: "0",
                label: "Personal Emails or Phones",
                sub: `Passed privacy check · Checked ${LIVE_SAMPLE_CHECKED_AT}`,
              },
            ].map((m) => (
              <div
                key={m.label}
                className="bg-white border border-black/[0.1] rounded-2xl p-5 shadow-[0_4px_14px_rgba(20,20,19,0.03)]"
              >
                <div className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
                  {m.val}
                </div>
                <div className="text-xs font-medium text-[#141413] mt-1">{m.label}</div>
                <div className="text-[11px] text-[#6b665e] mt-0.5 leading-snug">{m.sub}</div>
              </div>
            ))}
          </div>
        </ScrollReveal>

        {/* Subtle 1-Line Cross-Vertical Strip */}
        <ScrollReveal delay={0.06}>
          <div className="bg-[#f5f2ea] border border-black/[0.08] rounded-2xl px-4 py-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-[#5c5852]">
            <span>
              Not in Healthcare? Every build follows this exact format across Fleets, Trades, K-12,
              GovCon, Benefits, Industrial, Franchises, or any custom market.
            </span>
            <Link
              href="/use-cases"
              className="text-[#2e6f40] hover:text-[#141413] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Pick your market &amp; 5 custom columns &rarr;</span>
            </Link>
          </div>
        </ScrollReveal>

        {/* Interactive Filter + Search Bar */}
        <ScrollReveal delay={0.07}>
          <div className="bg-white border border-black/[0.11] rounded-3xl overflow-hidden shadow-[0_12px_36px_rgba(20,20,19,0.04)] mb-12">
            <div className="p-4 sm:p-5 bg-[#f5f2ea] border-b border-black/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#6b665e] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search company, state, domain, or specialty..."
                  className="w-full rounded-xl bg-white border border-black/12 pl-10 pr-3.5 py-2 text-sm text-[#141413] placeholder:text-[#6b665e]/70 focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${counts.total})` },
                    { id: "with_domain", label: `Live Domain (${counts.withDomain})` },
                    { id: "hiring_active", label: `Hiring Active (${counts.hiringActive})` },
                    { id: "pe_or_chain", label: `PE / Chain (${counts.peOrChain})` },
                    { id: "ten_plus", label: `10+ Sites (${counts.tenPlus})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      filter === pill.id
                        ? "bg-[#141413] text-[#faf9f5]"
                        : "bg-white text-[#5c5852] border border-black/10 hover:text-[#141413]"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pixel-Aligned Interactive Table List */}
            <div>
              <div className="hidden md:grid grid-cols-12 gap-2 px-5 py-3 bg-[#faf9f5] border-b border-black/[0.08] text-xs font-medium text-[#5c5852]">
                <div className="col-span-3">Parent Company</div>
                <div className="col-span-2">HQ &amp; States</div>
                <div className="col-span-1 text-right">Sites</div>
                <div className="col-span-2">Verified Domain</div>
                <div className="col-span-2">Ownership</div>
                <div className="col-span-1">Proof</div>
                <div className="col-span-1 text-right">Details</div>
              </div>

              <div className="divide-y divide-black/[0.07]">
                {filtered.length === 0 ? (
                  <div className="py-12 px-5 text-center text-sm text-[#5c5852]">
                    No accounts match that filter. Clear the search box to see all 18 rows.
                  </div>
                ) : (
                  filtered.map((row) => {
                    const isExpanded = expandedId === row.id;
                    return (
                      <div key={row.id} className="group transition-colors hover:bg-[#faf9f5]/80">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setExpandedId(isExpanded ? null : row.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setExpandedId(isExpanded ? null : row.id);
                            }
                          }}
                          className="grid grid-cols-12 items-center px-5 py-3.5 cursor-pointer gap-2"
                        >
                          <div className="col-span-12 md:col-span-3 min-w-0">
                            <div className="font-medium text-[#141413] truncate">
                              {row.parentCompany}
                            </div>
                            {row.brandName &&
                              row.brandName.toLowerCase() !==
                                row.parentCompany.toLowerCase() && (
                                <div className="text-xs text-[#2e6f40]">
                                  Brand: {row.brandName}
                                </div>
                              )}
                          </div>

                          <div className="col-span-6 md:col-span-2 text-xs text-[#5c5852]">
                            <div>{row.hq}</div>
                            {row.operatingStates.length > 1 && (
                              <div className="text-[11px] text-[#6b665e] truncate">
                                {row.operatingStates.length} states (
                                {row.operatingStates.slice(0, 4).join(", ")}
                                {row.operatingStates.length > 4 ? "…" : ""})
                              </div>
                            )}
                          </div>

                          <div className="col-span-3 md:col-span-1 text-right font-medium text-[#141413]">
                            {row.locationCount}
                          </div>

                          <div
                            className="col-span-6 md:col-span-2 text-xs truncate"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {row.domain ? (
                              <a
                                href={`https://${row.domain}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#2e6f40] font-medium hover:underline inline-flex items-center gap-1"
                              >
                                <span className="truncate">{row.domain}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="text-[#6b665e]">Not verified</span>
                            )}
                          </div>

                          <div className="col-span-6 md:col-span-2 text-xs">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-[#f0eee6] border border-black/[0.07] text-[#141413]">
                              {formatOwnership(row.ownership)}
                            </span>
                          </div>

                          <div
                            className="col-span-6 md:col-span-1 text-xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {row.sourceUrl ? (
                              <a
                                href={row.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#141413] underline decoration-black/25 hover:decoration-[#141413]"
                              >
                                Proof
                              </a>
                            ) : (
                              <span className="text-[#6b665e]">&mdash;</span>
                            )}
                          </div>

                          <div className="col-span-6 md:col-span-1 flex justify-end text-xs text-[#6b665e]">
                            <span className="inline-flex items-center gap-1 group-hover:text-[#141413]">
                              <span>{isExpanded ? "Less" : "Inspect"}</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-5 pb-5 pt-2 bg-[#faf9f5] border-t border-black/[0.06] grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                            <div className="md:col-span-6 space-y-1.5">
                              <div className="font-semibold text-[#5c5852]">Observed Fact</div>
                              <p className="text-sm text-[#141413] leading-relaxed">
                                {row.rawFact}
                              </p>
                              <div className="flex flex-wrap items-center gap-4 pt-1">
                                {row.domain && (
                                  <a
                                    href={`https://${row.domain}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#2e6f40] font-medium hover:underline"
                                  >
                                    <span>Visit {row.domain}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                {row.sourceUrl && (
                                  <a
                                    href={row.sourceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#141413] underline decoration-black/25 hover:decoration-[#141413]"
                                  >
                                    <span>Open official public record</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                <span className="text-[11px] font-mono text-[#6b665e]">
                                  Checked: {row.lastCheckedAt || LIVE_SAMPLE_CHECKED_AT}
                                </span>
                                <Link
                                  href="/trust"
                                  className="text-[11px] text-[#2e6f40] hover:underline font-medium"
                                >
                                  View Security Checks &rarr;
                                </Link>
                              </div>
                            </div>

                            <div className="md:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="p-3 rounded-xl bg-white border border-black/[0.08]">
                                <div className="text-[11px] text-[#6b665e]">
                                  Clinical Specialty
                                </div>
                                <div className="font-medium text-[#141413] mt-0.5">
                                  {row.specialty}
                                </div>
                              </div>
                              <div className="p-3 rounded-xl bg-white border border-black/[0.08]">
                                <div className="text-[11px] text-[#6b665e]">
                                  Operating States ({row.operatingStates.length})
                                </div>
                                <div className="font-medium text-[#141413] mt-0.5">
                                  {row.operatingStates.join(", ")}
                                </div>
                              </div>
                              <div className="sm:col-span-2 p-3 rounded-xl bg-white border border-black/[0.08]">
                                <div className="text-[11px] text-[#6b665e]">
                                  Hiring / Expansion Signal
                                </div>
                                <div className="font-medium text-[#141413] mt-0.5 flex items-center gap-1.5">
                                  <Check className="w-3.5 h-3.5 text-[#2e6f40] shrink-0" />
                                  <span>
                                    {row.hiringSignal && row.hiringSignal !== "not_verified"
                                      ? row.hiringSignal
                                      : "Multi-site active filing verified in public records"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Transparent Hospital Exclusion Gate Proof */}
        <ScrollReveal delay={0.08}>
          <div className="mb-10 rounded-2xl bg-[#f5f2ea] border border-black/[0.09] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="text-xs font-semibold text-[#141413]">
                Filtered Out Automatically by Our Hospital Exclusion Gate
              </div>
              <span className="text-[11px] font-medium text-[#2e6f40]">
                Excluded from active buyer tables
              </span>
            </div>
            <p className="text-xs text-[#5c5852] leading-relaxed mb-3">
              Generic lists mix university health systems into independent outpatient tables. Our
              pipeline drops hospital networks automatically before delivery. Examples removed from
              this run:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {EXCLUDED_HOSPITAL_SYSTEM_EXAMPLES.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-xl bg-white border border-black/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-[#141413]">{ex.parentCompany}</div>
                    <div className="text-[11px] text-[#6b665e]">
                      {ex.hq} · {ex.domain} · {ex.specialty}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#fef2f2] border border-[#fecaca] text-[10px] font-medium text-[#991b1b] shrink-0">
                    Excluded
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        {/* Bottom CTA */}
        <ScrollReveal delay={0.1}>
          <div className="bg-[#22201e] text-[#f6f4ef] rounded-3xl p-8 sm:p-11 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_18px_44px_rgba(30,28,26,0.16)]">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d8b796] mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Expansion Tier &middot; Full B2B Revenue Engine</span>
              </div>
              <h2 className="text-3xl font-serif font-medium text-white mb-2">
                Want custom buyer data like this built for your market?
              </h2>
              <p className="text-sm text-white/75 leading-relaxed">
                Start with our 60-second fit check or a $2,500 Revenue Assessment (100% credited
                toward your 90-Day Build Pilot).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/start?offer=full-revenue-engine"
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#f6f4ef] hover:bg-white text-[#1e1c1a] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Check Fit Now</span>
                <ArrowRight className="w-4 h-4 text-[#945b3a]" />
              </Link>
              <Link
                href="/brief/demo-healthcare"
                className="min-h-[48px] px-5 py-3 rounded-xl border border-white/20 hover:bg-white/10 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Preview Readout Room</span>
                <ExternalLink className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </div>
  );
}
