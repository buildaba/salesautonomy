"use client";

import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Table2,
  X,
} from "lucide-react";
import { LIVE_HEALTHCARE_SAMPLE } from "@/lib/live-healthcare-sample";

const STORAGE_KEY = "sa_exit_modal_seen_v1";
const COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MIN_DWELL_MS = 20_000; // 20 seconds before arming
const BLOCKED_PATHS = [
  "/pilot",
  "/kickoff",
  "/brief",
  "/terms",
  "/privacy",
  "/trust",
  "/legal",
  "/dashboard",
  "/connect",
  "/login",
  "/signup",
];
const PREFILL_EMAIL_SESSION_KEY = "sa_pilot_prefill_email_v1";

function formatOwnershipLabel(raw: string): string {
  if (raw === "pe_or_chain") return "PE / Chain";
  if (raw === "independent") return "Independent";
  if (raw === "public_entity") return "Health System";
  return "Unconfirmed";
}

function downloadSampleCsv() {
  const headers = [
    "parent_company",
    "brand_name",
    "hq",
    "operating_states",
    "location_count",
    "domain",
    "ownership_type",
    "clinical_specialty",
    "raw_fact",
    "source_url",
  ];
  const esc = (v: unknown) => {
    const raw = v === null || v === undefined ? "" : String(v);
    const s = /^[\s\t\r]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = LIVE_HEALTHCARE_SAMPLE.map((a) =>
    [
      a.parentCompany,
      a.brandName || "",
      a.hq,
      a.operatingStates.join("; "),
      a.locationCount,
      a.domain || "",
      a.ownership,
      a.specialty,
      a.rawFact,
      a.sourceUrl || "",
    ]
      .map(esc)
      .join(","),
  );
  const csv = `${headers.join(",")}\n${rows.join("\n")}\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sales-autonomy-live-healthcare-sample-18.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ExitIntentModal() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [email, setEmail] = useState("");

  const isBlockedRoute = BLOCKED_PATHS.some((p) => pathname?.startsWith(p));

  const dismiss = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || isBlockedRoute) return;

    // Explicit preview query param for instant testing
    const params = new URLSearchParams(window.location.search);
    if (params.get("previewExitModal") === "1") {
      setOpen(true);
      return;
    }

    // Desktop only — never interrupt mobile visitors
    if (window.innerWidth < 1024) return;

    try {
      const lastSeen = Number(window.localStorage.getItem(STORAGE_KEY) || "0");
      if (lastSeen && Date.now() - lastSeen < COOLDOWN_MS) return;
    } catch {
      // continue if storage unavailable
    }

    let dwellReady = false;
    let scrollReady = false;
    let triggered = false;

    const timer = window.setTimeout(() => {
      dwellReady = true;
    }, MIN_DWELL_MS);

    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0 || window.scrollY / scrollable >= 0.25) {
        scrollReady = true;
      }
    };

    const onMouseLeave = (e: MouseEvent) => {
      if (triggered || !dwellReady || !scrollReady) return;
      if (e.clientY <= 8) {
        triggered = true;
        setOpen(true);
        try {
          window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
        } catch {
          // ignore
        }
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseout", onMouseLeave);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onMouseLeave);
    };
  }, [isBlockedRoute]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismiss]);

  if (!open || isBlockedRoute) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    dismiss();
    if (cleaned) {
      try {
        window.sessionStorage.setItem(PREFILL_EMAIL_SESSION_KEY, cleaned);
      } catch {
        // ignore storage errors
      }
    }
    router.push("/pilot");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-modal-title"
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-[#141413]/50 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        className={`w-full ${
          showTable ? "max-w-4xl" : "max-w-lg"
        } bg-[#faf9f5] text-[#141413] border border-black/[0.14] rounded-3xl shadow-[0_28px_72px_rgba(20,20,19,0.28)] transition-all duration-200 overflow-hidden max-h-[90vh] flex flex-col`}
      >
        {/* Top Content */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#6b665e] tracking-[0.02em] mb-1.5">
                Before you go
              </p>
              <h2
                id="exit-modal-title"
                className="text-2xl sm:text-3xl font-serif font-medium tracking-[-0.02em] text-[#141413]"
              >
                Inspect real verified data before you leave.
              </h2>
              <p className="text-sm text-[#5c5852] mt-1.5 leading-relaxed">
                Open a real 18-company sample build with live domains and source links. No sales
                call.
              </p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close modal"
              className="p-2 rounded-xl text-[#6b665e] hover:text-[#141413] hover:bg-[#f0eee6] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Clickable Ungated Real Sample Proof Card */}
          <div className="rounded-2xl bg-white border border-black/[0.1] overflow-hidden shadow-[0_4px_18px_rgba(20,20,19,0.03)]">
            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-[#faf9f5]/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-[#f0eee6] border border-black/[0.08] flex flex-col items-center justify-center shrink-0">
                  <Table2 className="w-4 h-4 text-[#2e6f40]" />
                  <span className="text-[10px] font-semibold text-[#141413] mt-0.5">18 rows</span>
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#141413]">
                    Healthcare Clinic Groups &middot; Live Sample
                  </div>
                  <div className="text-xs text-[#5c5852] mt-0.5">
                    Parent rollups, live websites, 5 custom columns &amp; clickable source links
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2e6f40] shrink-0">
                <span>{showTable ? "Hide" : "Inspect"}</span>
                {showTable ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {showTable && (
              <div className="border-t border-black/[0.08]">
                <div className="px-4 py-2.5 bg-[#f5f2ea] border-b border-black/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5c5852]">
                  <span>
                    18 parent companies &middot; 14 live websites &middot; 0 personal emails
                  </span>
                  <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="inline-flex items-center gap-1.5 font-medium text-[#141413] hover:text-[#2e6f40] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download CSV</span>
                  </button>
                </div>

                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#faf9f5] border-b border-black/[0.08] text-[#5c5852]">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">Parent Company</th>
                        <th className="py-2.5 px-3 font-medium">HQ</th>
                        <th className="py-2.5 px-3 font-medium text-right">Sites</th>
                        <th className="py-2.5 px-3 font-medium">Domain</th>
                        <th className="py-2.5 px-3 font-medium">Ownership</th>
                        <th className="py-2.5 px-3 font-medium">Proof</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {LIVE_HEALTHCARE_SAMPLE.map((row) => (
                        <tr key={row.id} className="hover:bg-[#faf9f5]/80">
                          <td className="py-2.5 px-3 font-medium text-[#141413]">
                            <div>{row.parentCompany}</div>
                            {row.brandName &&
                              row.brandName.toLowerCase() !== row.parentCompany.toLowerCase() && (
                                <div className="text-[11px] font-normal text-[#6b665e]">
                                  Brand: {row.brandName}
                                </div>
                              )}
                          </td>
                          <td className="py-2.5 px-3 text-[#5c5852] whitespace-nowrap">
                            {row.hq}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-[#141413]">
                            {row.locationCount}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.domain ? (
                              <a
                                href={`https://${row.domain}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#2e6f40] hover:underline inline-flex items-center gap-1"
                              >
                                <span>{row.domain}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-[#6b665e]">&mdash;</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[#5c5852] whitespace-nowrap">
                            {formatOwnershipLabel(row.ownership)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.sourceUrl ? (
                              <a
                                href={row.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#141413] underline decoration-black/25 hover:decoration-[#141413]"
                              >
                                Source
                              </a>
                            ) : (
                              <span className="text-[#6b665e]">&mdash;</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Divider + 1-Field Work Email Capture */}
          <div className="pt-5 border-t border-black/[0.09]">
            <div className="text-sm font-medium text-[#141413]">
              Ready to audit your market with zero cold sales calls?
            </div>
            <p className="text-xs text-[#5c5852] mt-0.5 mb-3.5">
              Enter your work email to pre-fill your $999 or $2,500 Market Diagnostic brief.
            </p>

            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="flex-1 min-h-[44px] rounded-xl bg-white border border-black/15 px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#6b665e]/70 focus:outline-none focus:border-[#141413] transition-colors"
              />
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <span>Start Diagnostic</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b665e] mt-2.5">
              <span>4 diagnostic slots per month &middot; Day-7 Deliverable Guarantee.</span>
              <button
                type="button"
                onClick={() => {
                  dismiss();
                  router.push("/brief/demo-healthcare");
                }}
                className="text-[#2e6f40] hover:text-[#141413] font-medium cursor-pointer"
              >
                Preview Readout Room &rarr;
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
