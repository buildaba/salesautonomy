"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, ShieldCheck, X } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";
import {
  getVerticalBySlug,
  VERTICAL_CATALOG,
  VERIFIED_COLUMNS_BY_ID,
  type VerticalBlueprint,
} from "@/lib/vertical-catalog";

const PLAN_LABELS: Record<string, string> = {
  "proven-vertical": "Proven Vertical Build ($3,500 · 5–7 days)",
  "custom-build": "Custom Build ($4,500 · 14 days)",
  "sample-only": "50 Free Sample Accounts ($0 · 48 hours)",
};

const VERTICAL_CHIP_LABELS: Record<string, string> = {
  healthcare: "Healthcare Clinics",
  "tech-stack": "K-12 & Web Tech",
  trades: "Commercial Trades",
  fleets: "Trucking Fleets",
  govcon: "Federal Contractors",
  "benefits-hr": "Employer Benefits",
  industrial: "Industrial & Plants",
  franchises: "Multi-Unit Franchises",
};

const DELIVERY_OPTIONS = [
  "CSV Spreadsheet",
  "Clay",
  "HubSpot",
  "Salesforce",
  "Postgres / Supabase",
  "API / Private MCP",
];

const MAX_CUSTOM_COLUMNS = 5;
const MAX_CUSTOM_COLUMN_CHARS = 100;

function parseCustomColumnsFromSearchParams(
  params: Pick<URLSearchParams, "get" | "getAll">,
): string[] {
  const seen = new Set<string>();
  const results: string[] = [];

  const pushUnique = (raw: string) => {
    if (results.length >= MAX_CUSTOM_COLUMNS) return;
    const cleaned = raw.replace(/\s+/g, " ").trim().slice(0, MAX_CUSTOM_COLUMN_CHARS);
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push(cleaned);
  };

  for (const raw of params.getAll("col")) {
    pushUnique(raw);
  }
  if (results.length > 0) return results;

  const legacyColsParam = params.get("cols");
  if (!legacyColsParam) return [];

  for (const id of legacyColsParam.split(",")) {
    const label = VERIFIED_COLUMNS_BY_ID[id.trim()]?.label;
    if (label) pushUnique(label);
  }
  return results;
}

function formatRequestedColumnsLine(cols: string[]): string {
  return `Requested custom columns: ${cols.join(" · ")}.`;
}

function syncColumnsInPrompt(currentText: string, nextCols: string[]): string {
  const hasRequestedLine = /^Requested (?:custom|verified) columns:.*$/m.test(currentText);
  if (!hasRequestedLine) return currentText;

  if (nextCols.length === 0) {
    return currentText
      .replace(/\n?\n?^Requested (?:custom|verified) columns:.*$/gm, "")
      .trim();
  }

  return currentText.replace(
    /^Requested (?:custom|verified) columns:.*$/gm,
    formatRequestedColumnsLine(nextCols),
  );
}

function FreeSampleFormInner() {
  const searchParams = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);

  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [dreamCustomers, setDreamCustomers] = useState("");
  const [isAgency, setIsAgency] = useState(false);
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string | null>(null);
  const [targetBuyers, setTargetBuyers] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState("CSV Spreadsheet");
  const [selectedVerticalSlug, setSelectedVerticalSlug] = useState<string | null>(null);
  const [selectedVerticalName, setSelectedVerticalName] = useState<string | null>(null);
  const [selectedColLabels, setSelectedColLabels] = useState<string[]>([]);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);

  useEffect(() => {
    try {
      const storedEmail = window.sessionStorage.getItem("sa_pilot_prefill_email_v1");
      if (storedEmail && storedEmail.includes("@")) {
        setContactEmail((prev) => (prev.trim() ? prev : storedEmail.trim()));
        window.sessionStorage.removeItem("sa_pilot_prefill_email_v1");
      }
    } catch {
      // ignore storage errors
    }

    const emailParam = searchParams.get("email");
    if (emailParam && emailParam.includes("@")) {
      setContactEmail((prev) => (prev.trim() ? prev : emailParam.trim()));
    }

    const planParam = searchParams.get("plan");
    const syncParam = searchParams.get("sync");
    if (planParam && planParam !== "sample-only") {
      const normalizedKey =
        planParam === "one-time" || planParam === "live-sync" ? "custom-build" : planParam;
      const base = PLAN_LABELS[normalizedKey];
      if (base) {
        const withSync =
          syncParam === "weekly" || planParam === "live-sync"
            ? `${base} + Weekly Sync ($1,500/mo)`
            : base;
        setSelectedPlanLabel(withSync);
      }
    }

    const nicheParam = searchParams.get("niche");
    const isCustomNiche = nicheParam === "custom";
    const vertical = isCustomNiche ? undefined : getVerticalBySlug(nicheParam);
    const parsedCols = parseCustomColumnsFromSearchParams(searchParams);

    if (vertical) {
      setSelectedVerticalSlug(vertical.slug);
      setSelectedVerticalName(vertical.badge);
    } else if (isCustomNiche && parsedCols.length > 0) {
      setSelectedVerticalSlug(null);
      setSelectedVerticalName("Custom Market");
    } else {
      setSelectedVerticalSlug(null);
      setSelectedVerticalName(null);
    }
    setSelectedColLabels(parsedCols);

    if (vertical || parsedCols.length > 0) {
      const parts: string[] = [];
      if (vertical) parts.push(vertical.starterPrompt);
      if (parsedCols.length > 0) {
        parts.push(formatRequestedColumnsLine(parsedCols));
      }
      const prefill = parts.join("\n\n");
      setTargetBuyers((prev) => (prev.trim() ? prev : prefill));
    }
  }, [searchParams]);

  const handleRemoveSelectedColumn = (colToRemove: string) => {
    const nextCols = selectedColLabels.filter(
      (lbl) => lbl.toLowerCase() !== colToRemove.toLowerCase(),
    );
    setSelectedColLabels(nextCols);
    if (nextCols.length === 0 && selectedVerticalName === "Custom Market") {
      setSelectedVerticalName(null);
    }
    setTargetBuyers((prev) => syncColumnsInPrompt(prev, nextCols));
  };

  const handleSelectStarterChip = (vertical: VerticalBlueprint) => {
    setSelectedVerticalSlug(vertical.slug);
    setSelectedVerticalName(vertical.badge);
    if (selectedColLabels.length > 0) {
      setTargetBuyers(
        `${vertical.starterPrompt}\n\n${formatRequestedColumnsLine(selectedColLabels)}`,
      );
      return;
    }
    setTargetBuyers(vertical.starterPrompt);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/sample-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName,
          contactEmail,
          dreamCustomers,
          isAgency,
          projectOption: selectedPlanLabel || PLAN_LABELS["sample-only"],
          targetBuyers,
          deliveryMethod,
          "cf-turnstile-response": turnstileToken,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requestId?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMessage(
          data.error || "Please check your details and try submitting again.",
        );
        return;
      }

      setRequestId(data.requestId || null);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorMessage(
        "Your connection dropped before the form finished sending. Please try again.",
      );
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

      <div className="relative z-10 max-w-5xl mx-auto">
        {/* Clean Header */}
        <ScrollReveal>
          <div className="mb-10 max-w-2xl">
            <PremiumPill className="mb-4">
              Free 50-Account Sample &middot; Delivered in 48 Hours
            </PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] text-[#141413] font-medium leading-[1.06]">
              Get 50 real accounts from your market&mdash;free.
            </h1>
            <p className="text-base text-[#5c5852] mt-3 leading-relaxed">
              Takes 30 seconds. No credit card and no sales call. Inspect 50 enriched parent
              accounts with live proof links before we build your own updating database.
            </p>
          </div>
        </ScrollReveal>

        {submitted ? (
          <div className="max-w-3xl bg-white border border-black/[0.11] rounded-3xl p-8 md:p-11 space-y-7 shadow-[0_14px_40px_rgba(20,20,19,0.06)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] bg-[#f0eee6] border border-black/[0.08] px-2.5 py-1 rounded-md mb-3">
                <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                <span>Request Received{requestId ? ` · #${requestId.slice(0, 8)}` : ""}</span>
              </div>
              <h2 className="text-3xl font-serif font-medium text-[#141413] mb-2">
                We are pulling your 50 sample accounts now.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Within 48 hours, we will send your verified sample formatted for{" "}
                <strong className="text-[#141413] font-medium">{deliveryMethod}</strong> straight to{" "}
                <strong className="text-[#141413] font-medium">
                  {contactEmail || "your work email"}
                </strong>
                .
              </p>
            </div>

            <div>
              <div className="text-xs font-medium text-[#2e6f40] mb-3">What happens next</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    step: "Today",
                    body: "We pull, parent-group, and verify 50 real accounts matching your brief.",
                  },
                  {
                    step: "Within 48 Hours",
                    body: `Your sample lands at ${contactEmail || "your work email"} formatted for ${deliveryMethod}.`,
                  },
                  {
                    step: "Your Call",
                    body: "Approve a full build (5–7 or 14 days) or walk away owing $0.",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="p-4 bg-[#faf9f5] border border-black/[0.08] rounded-2xl space-y-1.5"
                  >
                    <div className="text-xs font-semibold text-[#141413]">{item.step}</div>
                    <p className="text-xs text-[#5c5852] leading-relaxed">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href="/sample"
                  className="flex-1 min-h-[48px] bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] font-medium py-3 px-5 rounded-xl text-center transition-colors text-sm flex items-center justify-center gap-2"
                >
                  <span>Inspect 18 Verified Sample Accounts</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href={`/kickoff?email=${encodeURIComponent(contactEmail)}`}
                  className="flex-1 min-h-[48px] bg-[#faf9f5] hover:bg-[#f0eee6] border border-black/15 text-[#141413] font-medium py-3 px-5 rounded-xl text-center transition-colors text-sm flex items-center justify-center gap-2"
                >
                  <span>Ready to move fast? Lock Kickoff Rules</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="text-xs font-medium text-[#5c5852] hover:text-[#141413] underline decoration-black/20 hover:decoration-[#141413] transition-colors cursor-pointer"
                >
                  Edit Request
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: Single Clean 30-Second Form Card */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-8 space-y-5 shadow-[0_10px_32px_rgba(20,20,19,0.04)]"
            >
              {/* Quiet pre-selected context pill (only shown when arriving from /pricing or /use-cases) */}
              {(selectedPlanLabel || selectedVerticalName || selectedColLabels.length > 0) && (
                <div className="p-4 rounded-2xl bg-[#f5f2ea] border border-black/[0.08] space-y-2">
                  {selectedPlanLabel && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#141413]">
                        Interested in: <span className="text-[#2e6f40]">{selectedPlanLabel}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedPlanLabel(null)}
                        className="text-[11px] text-[#6b665e] hover:text-[#141413] cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  {(selectedVerticalName || selectedColLabels.length > 0) && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#141413]">
                          Catalog Selection
                          {selectedVerticalName ? ` · ${selectedVerticalName}` : ""}
                        </span>
                        <Link
                          href="/use-cases#column-builder"
                          className="text-[11px] font-medium text-[#2e6f40] hover:text-[#141413]"
                        >
                          Change columns &rarr;
                        </Link>
                      </div>
                      {selectedColLabels.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedColLabels.map((lbl) => (
                            <span
                              key={lbl}
                              className="inline-flex items-center gap-1 pl-2 pr-1.5 py-0.5 rounded-md bg-white border border-black/[0.08] text-[11px] font-medium text-[#141413]"
                            >
                              <Check className="w-3 h-3 text-[#2e6f40] shrink-0" />
                              <span>{lbl}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSelectedColumn(lbl)}
                                aria-label={`Remove ${lbl}`}
                                className="ml-0.5 p-0.5 rounded text-[#6b665e] hover:text-[#141413] hover:bg-[#f0eee6] transition-colors cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Field 1 & 2: Name + Work Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Your Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Work Email *
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="jordan@company.com"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] transition-colors"
                  />
                </div>
              </div>

              {/* Field 3: 1-Click Starter Chips + Target Market Brief */}
              <div className="space-y-2">
                <label
                  htmlFor="target-buyers"
                  className="block text-xs font-medium text-[#5c5852]"
                >
                  Who do you sell to? (Pick a starter or describe your market) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {VERTICAL_CATALOG.map((vertical) => {
                    const isActive = selectedVerticalSlug === vertical.slug;
                    const chipLabel = VERTICAL_CHIP_LABELS[vertical.slug] || vertical.badge;
                    return (
                      <button
                        key={vertical.slug}
                        type="button"
                        onClick={() => handleSelectStarterChip(vertical)}
                        aria-pressed={isActive}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                            : "bg-[#f0eee6] hover:bg-[#e5e2d9] border-black/[0.07] text-[#141413]"
                        }`}
                      >
                        {isActive ? chipLabel : `+ ${chipLabel}`}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  id="target-buyers"
                  rows={3}
                  required
                  value={targetBuyers}
                  onChange={(e) => setTargetBuyers(e.target.value)}
                  placeholder="Example: Multi-location dental or PT clinics in TX and FL with 3+ sites, independent vs. PE ownership, verified domains, and active careers pages."
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] resize-y transition-colors"
                />
              </div>

              {/* Field 4: 2–3 Dream Customer Websites (Highest-Signal Optional Input) */}
              <div>
                <label
                  htmlFor="dream-customers"
                  className="block text-xs font-medium text-[#5c5852] mb-1.5"
                >
                  2&ndash;3 Dream Customer Websites{" "}
                  <span className="text-[#6b665e] font-normal">
                    (Optional &mdash; fastest way for us to match your exact fit)
                  </span>
                </label>
                <input
                  id="dream-customers"
                  type="text"
                  value={dreamCustomers}
                  onChange={(e) => setDreamCustomers(e.target.value)}
                  placeholder="e.g. architechsports.com, hopebridge.com, benchmarkpt.com"
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] transition-colors"
                />
              </div>

              {/* Field 5: Preferred Delivery Format */}
              <div>
                <div className="block text-xs font-medium text-[#5c5852] mb-2">
                  Where should we deliver your 50 sample accounts?
                </div>
                <div className="flex flex-wrap gap-2">
                  {DELIVERY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setDeliveryMethod(option)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        deliveryMethod === option
                          ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                          : "bg-[#faf9f5] text-[#141413] border-black/14 hover:bg-[#f0eee6]"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Agency Note */}
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAgency}
                  onChange={(e) => setIsAgency(e.target.checked)}
                  className="mt-0.5 rounded border-black/25 text-[#2e6f40] focus:ring-[#2e6f40]"
                />
                <span className="text-xs text-[#5c5852] leading-relaxed">
                  I am an agency or consultant scoping a database for a client (white-label &amp;
                  non-solicitation available).
                </span>
              </label>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-sm text-[#991b1b]"
                >
                  {errorMessage}
                </div>
              )}

              <TurnstileWidget
                action="sample_request"
                onTokenChange={setTurnstileToken}
                resetCounter={turnstileReset}
              />

              <button
                type="submit"
                disabled={submitting || (isTurnstileClientEnabled && !turnstileToken)}
                className="w-full min-h-[52px] bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] font-medium py-3.5 px-6 rounded-xl transition-all hover:-translate-y-0.5 text-sm cursor-pointer flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(20,20,19,0.16)]"
              >
                <span>
                  {submitting ? "Sending your request..." : "Send My 50 Free Sample Accounts"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* RIGHT COLUMN: Dynamic Sample Brief Summary */}
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
              <div className="bg-[#f0eee6] border border-black/[0.11] rounded-3xl p-7 space-y-5 shadow-[0_8px_24px_rgba(20,20,19,0.04)]">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded-md bg-[#2e6f40] text-white text-xs font-medium mb-3">
                    $0 &middot; Ready in 48 Hours
                  </span>
                  <h2 className="text-2xl font-serif font-medium text-[#141413]">
                    Your 50-account sample brief
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5c5852] mt-1.5 leading-relaxed">
                    Zero cost and zero sales pressure. Judge real verified accounts first.
                  </p>
                </div>

                {/* Live-Spec Recap Box */}
                <div className="bg-white border border-black/[0.08] rounded-2xl p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Market</span>
                    <span className="font-medium text-[#141413] text-right">
                      {selectedVerticalName ||
                        (targetBuyers.trim() ? "Custom market brief" : "Not selected yet")}
                    </span>
                  </div>
                  <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Delivery Format</span>
                    <span className="font-medium text-[#141413] text-right">{deliveryMethod}</span>
                  </div>
                  <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Custom Columns</span>
                    <span className="font-medium text-[#141413] text-right">
                      {selectedColLabels.length > 0
                        ? `${selectedColLabels.length} custom ${
                            selectedColLabels.length === 1 ? "column" : "columns"
                          } selected`
                        : "Up to 5 custom columns"}
                    </span>
                  </div>
                  {selectedPlanLabel && (
                    <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                      <span className="text-[#6b665e] shrink-0">Selected Path</span>
                      <span className="font-medium text-[#2e6f40] text-right">
                        {selectedPlanLabel}
                      </span>
                    </div>
                  )}
                  <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Included Free</span>
                    <span className="font-medium text-[#141413] text-right">
                      Parent grouping &middot; Verified domains &middot; Proof links
                    </span>
                  </div>
                </div>

                <ul className="space-y-3 text-sm text-[#141413]">
                  {[
                    "50 real target companies matched to your exact buyer criteria",
                    "Parent-company rollups, site counts, and duplicates cleaned",
                    "Up to 5 custom fit columns with live proof links on every row",
                    "Verified domains and target buyer titles ready for your stack",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-2xl p-5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#2e6f40] shrink-0 mt-0.5" />
                <div className="text-xs text-[#3d3a34] leading-relaxed">
                  <strong className="text-[#141413] block mb-0.5">
                    Company Data Only
                  </strong>
                  Clean company records with verified domains and public proof links. Zero personal
                  email reselling and no new dashboard to manage.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function FreeSamplePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 px-6">
          <div className="max-w-5xl mx-auto text-sm text-[#5c5852]">Loading sample form...</div>
        </div>
      }
    >
      <FreeSampleFormInner />
    </Suspense>
  );
}
