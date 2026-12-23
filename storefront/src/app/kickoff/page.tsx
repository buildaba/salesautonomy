"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";

const VERTICAL_OPTIONS = [
  "Healthcare Multi-Site Groups",
  "Commercial Trucking & Fleets",
  "Commercial Construction & Permits",
  "K-12 Schools & Web Tech",
  "Federal / GovCon Contractors",
  "Employer Benefits (Form 5500)",
  "Industrial & Manufacturing (Custom Scope)",
  "Multi-Unit Franchises (Custom Scope)",
  "Custom Niche Market",
];

function matchVerticalOption(raw: string): string | null {
  const q = raw.trim().toLowerCase();
  if (!q) return null;
  if (q.includes("health") || q.includes("clinic") || q.includes("dental")) return VERTICAL_OPTIONS[0];
  if (q.includes("fleet") || q.includes("truck") || q.includes("freight")) return VERTICAL_OPTIONS[1];
  if (q.includes("trade") || q.includes("permit") || q.includes("construct") || q.includes("hvac")) {
    return VERTICAL_OPTIONS[2];
  }
  if (
    q.includes("k12") ||
    q.includes("k-12") ||
    q.includes("school") ||
    q.includes("edtech") ||
    q.includes("tech-stack") ||
    q.includes("web tech") ||
    q.includes("ats")
  ) {
    return VERTICAL_OPTIONS[3];
  }
  if (q.includes("gov") || q.includes("federal") || q.includes("defense")) return VERTICAL_OPTIONS[4];
  if (q.includes("benefit") || q.includes("5500") || q.includes("hr")) return VERTICAL_OPTIONS[5];
  if (q.includes("industrial") || q.includes("manufactur")) return VERTICAL_OPTIONS[6];
  if (q.includes("franchise") || q.includes("multi-unit")) return VERTICAL_OPTIONS[7];
  if (q.includes("custom")) return VERTICAL_OPTIONS[8];
  return null;
}

const EXCLUSION_PRESETS = [
  "Skip giant hospital & health systems",
  "Skip PE-backed & national chains",
  "Skip single-location / solo operators",
  "Skip government & public entities",
  "Skip brokers, recruiters, & staffing agencies",
];

const DELIVERY_STACKS = [
  "HubSpot",
  "Salesforce",
  "Clay Table",
  "CSV + Readout Room",
  "REST API / Private MCP",
];

function extractDomainsFromText(raw: string): string[] {
  if (!raw.trim()) return [];
  const matches = raw.match(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi) || [];
  const clean = new Set<string>();
  for (const m of matches) {
    const dom = m
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/?#]/)[0];
    if (dom && dom.includes(".") && !dom.endsWith(".csv") && !dom.endsWith(".txt")) {
      clean.add(dom);
    }
  }
  return Array.from(clean);
}

function KickoffFormInner() {
  const searchParams = useSearchParams();

  const [companyName, setCompanyName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [vertical, setVertical] = useState(VERTICAL_OPTIONS[0]);
  const [statesOrGeography, setStatesOrGeography] = useState("");
  const [sizeRule, setSizeRule] = useState("");
  const [targetBuyerTitles, setTargetBuyerTitles] = useState(
    "Director of Operations, VP of Operations, Managing Partner",
  );
  const [columns, setColumns] = useState<string[]>([
    "Independent vs. PE Ownership",
    "Verified Location Count",
    "New Clinic Opening Signal",
    "Active Clinical Hiring Signal",
  ]);
  const [newColumn, setNewColumn] = useState("");
  const [exclusions, setExclusions] = useState<string[]>([
    "Skip giant hospital & health systems",
    "Skip single-location / solo operators",
  ]);
  const [customExclusionNote, setCustomExclusionNote] = useState("");
  const [suppressionText, setSuppressionText] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [deliveryStack, setDeliveryStack] = useState("HubSpot");
  const [connectUrl, setConnectUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [result, setResult] = useState<{
    kickoffId: string;
    excludedDomainsCount: number;
    pipelineManifest: Record<string, unknown>;
  } | null>(null);

  useEffect(() => {
    const comp = searchParams.get("company");
    const email = searchParams.get("email");
    const vertParam = searchParams.get("vertical") || searchParams.get("niche");
    const colsParam = searchParams.get("columns");
    const stackParam = searchParams.get("stack");
    const dreamParam = searchParams.get("dream");
    const conn = searchParams.get("connect");
    if (comp) setCompanyName((prev) => prev || comp);
    if (email) setContactEmail((prev) => prev || email);
    if (vertParam) {
      const matched = matchVerticalOption(vertParam);
      if (matched) setVertical(matched);
    }
    if (colsParam) {
      const parsedCols = colsParam
        .split(colsParam.includes("|") ? "|" : ",")
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 5);
      if (parsedCols.length > 0) setColumns(parsedCols);
    }
    if (stackParam) {
      const matchedStack = DELIVERY_STACKS.find(
        (s) => s.toLowerCase().includes(stackParam.trim().toLowerCase()),
      );
      if (matchedStack) setDeliveryStack(matchedStack);
    }
    if (dreamParam) {
      setCustomExclusionNote((prev) =>
        prev ? prev : `Reference dream accounts from scoping: ${dreamParam.slice(0, 400)}`,
      );
    }
    if (conn) {
      // Strictly allow only same-origin /connect/... links (blocks phishing open redirects)
      if (conn.startsWith("/connect/") && !conn.startsWith("//")) {
        setConnectUrl(conn);
      } else {
        try {
          const parsed = new URL(conn);
          const host = parsed.hostname.toLowerCase();
          if (
            parsed.protocol === "https:" &&
            (host === "www.salesautonomy.com" || host === "salesautonomy.com") &&
            parsed.pathname.startsWith("/connect/")
          ) {
            setConnectUrl(`${parsed.pathname}${parsed.search}`);
          }
        } catch {
          // Ignore malformed or untrusted connect URLs
        }
      }
    }
  }, [searchParams]);

  const parsedExcludedDomains = useMemo(
    () => extractDomainsFromText(suppressionText),
    [suppressionText],
  );

  const toggleExclusion = (label: string) => {
    setExclusions((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label],
    );
  };

  const addColumn = () => {
    const cleaned = newColumn.replace(/\s+/g, " ").trim();
    if (
      !cleaned ||
      columns.length >= 5 ||
      columns.some((c) => c.toLowerCase() === cleaned.toLowerCase())
    ) {
      return;
    }
    setColumns((prev) => [...prev, cleaned]);
    setNewColumn("");
  };

  const removeColumn = (col: string) => {
    if (columns.length <= 1) return;
    setColumns((prev) => prev.filter((c) => c !== col));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setSuppressionText((prev) => (prev.trim() ? `${prev}\n${text}` : text));
    };
    reader.readAsText(file);
  };

  const downloadManifest = () => {
    if (!result?.pipelineManifest) return;
    const blob = new Blob([`${JSON.stringify(result.pipelineManifest, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${companyName.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "client"}_diagnostic_scope.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/kickoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          contactEmail,
          vertical,
          statesOrGeography,
          sizeRule,
          targetBuyerTitles,
          lockedColumns: columns,
          exclusions,
          customExclusionNote,
          excludedDomains: parsedExcludedDomains.slice(0, 500),
          deliveryStack,
          "cf-turnstile-response": turnstileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMessage(data.error || "Check the required fields and try again.");
        return;
      }
      setResult({
        kickoffId: data.kickoffId,
        excludedDomainsCount: data.excludedDomainsCount,
        pipelineManifest: data.pipelineManifest,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorMessage("Your connection dropped before saving. Check your connection and try again.");
    } finally {
      setSubmitting(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-4xl mx-auto">
        <ScrollReveal>
          <div className="mb-10 max-w-2xl">
            <PremiumPill className="mb-4">
              Post-Payment Diagnostic Scope Intake &middot; 3 Minutes
            </PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] text-[#141413] font-medium leading-[1.06]">
              Lock your diagnostic scope, signals, and exclusions.
            </h1>
            <p className="text-base text-[#5c5852] mt-3 leading-relaxed">
              After diagnostic payment, confirm your target territory, buying signals, hard
              exclusions, and current customer domains. Our Day-7 delivery clock starts once you
              submit.
            </p>
          </div>
        </ScrollReveal>

        {result ? (
          <div className="bg-white border border-black/[0.11] rounded-3xl p-8 md:p-11 space-y-7 shadow-[0_14px_40px_rgba(20,20,19,0.06)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] bg-[#f0eee6] border border-black/[0.08] px-2.5 py-1 rounded-md mb-3">
                <Lock className="w-3.5 h-3.5 text-[#2e6f40]" />
                <span>Diagnostic Scope Locked &middot; #{result.kickoffId.slice(0, 8)}</span>
              </div>
              <h2 className="text-3xl font-serif font-medium text-[#141413] mb-2">
                We have everything needed to run {companyName}&rsquo;s diagnostic.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                We locked your custom signals, exclusions, and{" "}
                <strong className="text-[#141413]">
                  {result.excludedDomainsCount} suppressed customer domain
                  {result.excludedDomainsCount === 1 ? "" : "s"}
                </strong>
                . Next, connect your CRM or Clay workspace if needed, or watch for your private
                Readout Room link.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {connectUrl && (
                <a
                  href={connectUrl}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <span>Connect {deliveryStack} Now (2 Min)</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={downloadManifest}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-white border border-black/15 hover:bg-[#f0eee6] text-[#141413] text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-[#2e6f40]" />
                <span>Download Diagnostic Scope</span>
              </button>
              <Link
                href="/brief/demo-healthcare"
                className="min-h-[48px] px-5 py-3 rounded-xl border border-black/12 text-sm font-medium text-[#5c5852] hover:text-[#141413] inline-flex items-center gap-1.5"
              >
                <span>Preview Readout Room</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Block 1: Scope & Size Rules */}
            <div className="bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-8 space-y-5 shadow-[0_8px_28px_rgba(20,20,19,0.03)]">
              <div className="text-xs font-medium text-[#2e6f40]">
                1 of 4 &middot; Diagnostic Territory Scope
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5c5852] mb-1.5">
                    Your Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Revenue Systems"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5c5852] mb-1.5">
                    Executive Sponsor Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="cro@company.com"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5c5852] mb-1.5">
                    Vertical *
                  </label>
                  <select
                    value={vertical}
                    onChange={(e) => setVertical(e.target.value)}
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {VERTICAL_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5c5852] mb-1.5">
                    Target States / Regions *
                  </label>
                  <input
                    type="text"
                    required
                    value={statesOrGeography}
                    onChange={(e) => setStatesOrGeography(e.target.value)}
                    placeholder="e.g. TX, FL, OH, NC (or All US)"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5c5852] mb-1.5">
                    Minimum Size Rule *
                  </label>
                  <input
                    type="text"
                    required
                    value={sizeRule}
                    onChange={(e) => setSizeRule(e.target.value)}
                    placeholder="e.g. 3+ clinics or 20–250 trucks"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5c5852] mb-1.5">
                  Target Buyer Titles (comma-separated)
                </label>
                <input
                  type="text"
                  value={targetBuyerTitles}
                  onChange={(e) => setTargetBuyerTitles(e.target.value)}
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            {/* Block 2: Hard Exclusions */}
            <div className="bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-8 space-y-4 shadow-[0_8px_28px_rgba(20,20,19,0.03)]">
              <div className="text-xs font-medium text-[#2e6f40]">
                2 of 4 &middot; Hard Exclusions (Who We Filter Out)
              </div>
              <div className="flex flex-wrap gap-2">
                {EXCLUSION_PRESETS.map((rule) => {
                  const active = exclusions.includes(rule);
                  return (
                    <button
                      key={rule}
                      type="button"
                      onClick={() => toggleExclusion(rule)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        active
                          ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                          : "bg-[#faf9f5] text-[#141413] border-black/14 hover:bg-[#f0eee6]"
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 text-[#86efac]" />}
                      <span>{rule}</span>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={customExclusionNote}
                onChange={(e) => setCustomExclusionNote(e.target.value)}
                placeholder="Any other hard exclusion? (e.g. Skip nonprofits, skip residential-only firms)"
                className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
              />
            </div>

            {/* Block 3: Locked Signals & Custom Columns */}
            <div className="bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-8 space-y-4 shadow-[0_8px_28px_rgba(20,20,19,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-[#2e6f40]">
                  3 of 4 &middot; Priority Signals &amp; Custom Columns ({columns.length}/5)
                </div>
                <span className="text-xs text-[#6b665e]">Click &times; to remove</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {columns.map((col) => (
                  <span
                    key={col}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]"
                  >
                    <span>{col}</span>
                    {columns.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(col)}
                        aria-label={`Remove ${col}`}
                        className="text-[#6b665e] hover:text-[#141413] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {columns.length < 5 && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newColumn}
                    onChange={(e) => setNewColumn(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addColumn();
                      }
                    }}
                    placeholder="Add signal or column (e.g. EHR Software, Ownership Shift, New Clinic Opening)"
                    className="flex-1 rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  />
                  <button
                    type="button"
                    onClick={addColumn}
                    className="px-4 py-2 rounded-xl bg-[#f0eee6] hover:bg-[#e5e2d9] border border-black/10 text-xs font-medium text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              )}
            </div>

            {/* Block 4: Existing Customer Suppression + Target Stack */}
            <div className="bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-8 space-y-5 shadow-[0_8px_28px_rgba(20,20,19,0.03)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-[#2e6f40]">
                  4 of 4 &middot; Customer Suppression &amp; Target Stack
                </div>
                {parsedExcludedDomains.length > 0 && (
                  <span className="text-xs font-medium text-[#2e6f40]">
                    {parsedExcludedDomains.length} domains ready to suppress
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#5c5852]">
                    Optional: Upload CSV or paste current customer domains so we exclude them
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f0eee6] hover:bg-[#e5e2d9] border border-black/[0.08] text-xs font-medium text-[#141413] cursor-pointer">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#2e6f40]" />
                    <span>{uploadedFileName || "Upload CSV / TXT"}</span>
                    <input
                      type="file"
                      accept=".csv,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={suppressionText}
                  onChange={(e) => setSuppressionText(e.target.value)}
                  placeholder="Paste customer domains (one per line or comma-separated) — e.g. concentra.com, actionbehavior.com"
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-xs font-mono text-[#141413] focus:outline-none focus:border-[#141413]"
                />
                {parsedExcludedDomains.length > 500 && (
                  <p className="text-xs text-[#92400e] bg-[#fef3c7] border border-[#fde68a] rounded-xl px-3 py-2">
                    This form stores the first 500 customer domains right away. Email larger CRM
                    suppression CSVs to <strong>ops@salesautonomy.com</strong> so we exclude your
                    full customer list before your run starts.
                  </p>
                )}
              </div>

              <div>
                <div className="block text-xs font-medium text-[#5c5852] mb-2">
                  Target CRM / Delivery Stack
                </div>
                <div className="flex flex-wrap gap-2">
                  {DELIVERY_STACKS.map((stack) => (
                    <button
                      key={stack}
                      type="button"
                      onClick={() => setDeliveryStack(stack)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        deliveryStack === stack
                          ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                          : "bg-[#faf9f5] text-[#141413] border-black/14 hover:bg-[#f0eee6]"
                      }`}
                    >
                      {stack}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-sm text-[#991b1b]"
              >
                {errorMessage}
              </div>
            )}

            <TurnstileWidget
              action="kickoff"
              onTokenChange={setTurnstileToken}
              resetCounter={turnstileReset}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-2 text-xs text-[#5c5852]">
                <ShieldCheck className="w-4 h-4 text-[#2e6f40] shrink-0" />
                <span>Company and signal data only. Your customer domains stay private.</span>
              </div>
              <button
                type="submit"
                disabled={submitting || (isTurnstileClientEnabled && !turnstileToken)}
                className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-[0_10px_28px_rgba(20,20,19,0.16)]"
              >
                <span>
                  {submitting ? "Saving diagnostic scope..." : "Lock Diagnostic Scope & Start"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function KickoffPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-24 px-6">
          <div className="max-w-4xl mx-auto text-sm text-[#5c5852]">
            Loading diagnostic scope intake...
          </div>
        </div>
      }
    >
      <KickoffFormInner />
    </Suspense>
  );
}
