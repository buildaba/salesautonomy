"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, ExternalLink, ShieldCheck, X } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";
import { trackMetaEvent } from "@/lib/meta-tracking";
import {
  getVerticalBySlug,
  VERTICAL_CATALOG,
  VERIFIED_COLUMNS_BY_ID,
  type VerticalBlueprint,
} from "@/lib/vertical-catalog";

type DiagnosticTierId = "diagnostic-lite" | "executive-diagnostic";

interface TierConfig {
  id: DiagnosticTierId;
  name: string;
  shortLabel: string;
  price: number;
  priceDisplay: string;
  timing: string;
  badge: string;
  summary: string;
  creditNote: string;
  deliverables: string[];
}

const DIAGNOSTIC_TIERS: Record<DiagnosticTierId, TierConfig> = {
  "diagnostic-lite": {
    id: "diagnostic-lite",
    name: "Diagnostic Lite",
    shortLabel: "Diagnostic Lite ($999)",
    price: 999,
    priceDisplay: "$999",
    timing: "5 Days · Async Loom",
    badge: "Self-Serve Audit",
    summary: "50 verified proof accounts, a TAM and CRM Gap Scorecard, and a 5-day async Loom.",
    creditNote: "Fixed scope · No pilot blueprint · No rollover credit",
    deliverables: [
      "50 verified proof accounts grouped under true parent companies",
      "TAM and CRM Gap Scorecard across your target territory",
      "5-day async Loom walkthrough with zero calls",
      "Verified domains, public source links, and target buyer titles",
    ],
  },
  "executive-diagnostic": {
    id: "executive-diagnostic",
    name: "Executive Market & Signal Diagnostic",
    shortLabel: "Executive Market & Signal Diagnostic ($2,500)",
    price: 2500,
    priceDisplay: "$2,500",
    timing: "7–10 Days · 100% Pilot Credit",
    badge: "Recommended",
    summary:
      "100 proof accounts, 10–20 live buying signals, 3 account briefs, 90-Day Pilot Blueprint, and private Readout Room.",
    creditNote: "100% credited toward a $20,000 pilot signed within 30 days",
    deliverables: [
      "100 verified proof accounts with parent rollups and proof links",
      "10–20 live buying signals (openings, ownership shifts, hiring, tech moves)",
      "3 executive account briefs + full 90-Day Pilot Blueprint",
      "Private Executive Readout Room (/brief) with async Loom walkthrough",
    ],
  },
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

const ACV_OPTIONS = ["<$25k", "$25k–$75k", "$75k+"] as const;
const TEAM_SIZE_OPTIONS = ["Founder-led", "3–10 reps", "10+ reps"] as const;

const CRM_STACK_OPTIONS = [
  "HubSpot",
  "Salesforce",
  "Clay + CRM",
  "Postgres / Supabase",
  "CSV / Sheets",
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

function DiagnosticGateFormInner() {
  const searchParams = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [qualifiedResult, setQualifiedResult] = useState<boolean | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);

  const [selectedTier, setSelectedTier] = useState<DiagnosticTierId>("executive-diagnostic");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [dealAcv, setDealAcv] = useState<(typeof ACV_OPTIONS)[number]>("$25k–$75k");
  const [salesTeamSize, setSalesTeamSize] =
    useState<(typeof TEAM_SIZE_OPTIONS)[number]>("3–10 reps");
  const [crmStack, setCrmStack] = useState("HubSpot");
  const [targetBuyers, setTargetBuyers] = useState("");
  const [dreamCustomers, setDreamCustomers] = useState("");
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

    const tierParam = searchParams.get("tier") || searchParams.get("plan");
    if (tierParam === "diagnostic-lite" || tierParam === "lite" || tierParam === "999") {
      setSelectedTier("diagnostic-lite");
    } else if (
      tierParam === "executive-diagnostic" ||
      tierParam === "executive" ||
      tierParam === "2500"
    ) {
      setSelectedTier("executive-diagnostic");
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

  const activeTier = DIAGNOSTIC_TIERS[selectedTier];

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

    const selectedPrice = activeTier.price;
    const selectedTierLabel = activeTier.shortLabel;

    void trackMetaEvent({
      eventName: "InitiateCheckout",
      value: selectedPrice,
      currency: "USD",
      contentName: selectedTierLabel,
      email: contactEmail,
    });

    try {
      const res = await fetch("/api/sample-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName,
          contactEmail,
          companyWebsite,
          dreamCustomers,
          diagnosticTier: selectedTier,
          projectOption: selectedTierLabel,
          dealAcv,
          salesTeamSize,
          crmStack,
          deliveryMethod: crmStack,
          targetBuyers,
          selectedColumns: selectedColLabels,
          "cf-turnstile-response": turnstileToken,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requestId?: string;
        qualified?: boolean;
        checkoutUrl?: string | null;
      };

      if (!res.ok || !data.ok) {
        setErrorMessage(data.error || "Check your required fields and try submitting again.");
        return;
      }

      void trackMetaEvent({
        eventName: "Lead",
        value: selectedPrice,
        currency: "USD",
        contentName: selectedTierLabel,
        email: contactEmail,
      });

      setRequestId(data.requestId || null);
      setQualifiedResult(typeof data.qualified === "boolean" ? data.qualified : null);
      setCheckoutUrl(data.checkoutUrl || null);
      setSubmitted(true);

      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorMessage(
        "Your connection dropped before the form finished sending. Check your connection and try again.",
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
          <div className="mb-10 max-w-3xl">
            <PremiumPill className="mb-4">
              Paid Market Diagnostic &middot; 4 Slots Per Month &middot; Zero Cold Calls
            </PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] text-[#141413] font-medium leading-[1.06]">
              Reserve your Market &amp; Signal Diagnostic.
            </h1>
            <p className="text-base text-[#5c5852] mt-3 leading-relaxed">
              Skip discovery call loops. Pick your diagnostic tier, share your target market and
              CRM stack, and lock your slot in under two minutes.
            </p>
          </div>
        </ScrollReveal>

        {submitted ? (
          <div className="max-w-3xl bg-white border border-black/[0.11] rounded-3xl p-8 md:p-11 space-y-7 shadow-[0_14px_40px_rgba(20,20,19,0.06)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] bg-[#f0eee6] border border-black/[0.08] px-2.5 py-1 rounded-md mb-3">
                <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                <span>
                  Diagnostic Brief Received{requestId ? ` · #${requestId.slice(0, 8)}` : ""}
                </span>
              </div>
              <h2 className="text-3xl font-serif font-medium text-[#141413] mb-2">
                {checkoutUrl
                  ? `Redirecting you to ${activeTier.priceDisplay} checkout now.`
                  : `We locked your ${activeTier.name} request.`}
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                {checkoutUrl ? (
                  <>
                    If your browser did not open checkout automatically, use the button below to
                    complete payment for{" "}
                    <strong className="text-[#141413] font-medium">{activeTier.shortLabel}</strong>.
                  </>
                ) : (
                  <>
                    We are reviewing your market brief for{" "}
                    <strong className="text-[#141413] font-medium">
                      {companyWebsite || contactEmail}
                    </strong>{" "}
                    and will email your direct Stripe invoice and kickoff link to{" "}
                    <strong className="text-[#141413] font-medium">{contactEmail}</strong> within
                    one business day.
                  </>
                )}
              </p>
              {qualifiedResult !== null && (
                <p className="text-xs font-medium text-[#2e6f40] mt-2">
                  {qualifiedResult
                    ? "Your ACV and team profile match our 90-day pilot acceptance floor ($25k+ ACV)."
                    : "Note: Our 90-day pilot fits $25k+ ACV teams best. We will confirm whether Diagnostic Lite ($999) fits your scope."}
                </p>
              )}
            </div>

            <div>
              <div className="text-xs font-medium text-[#2e6f40] mb-3">What happens next</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    step: "1. Confirm Slot",
                    body: `Complete ${activeTier.priceDisplay} payment to lock one of this month's 4 diagnostic slots.`,
                  },
                  {
                    step: "2. Scope Intake",
                    body: `Lock your exclusions, target signals, and existing customer domains for ${crmStack}.`,
                  },
                  {
                    step: activeTier.id === "diagnostic-lite" ? "3. Day-5 Loom" : "3. Day 7–10 Room",
                    body:
                      activeTier.id === "diagnostic-lite"
                        ? "Receive 50 proof accounts, your TAM Gap Scorecard, and an async Loom."
                        : "Open your private Readout Room with 100 accounts, 10–20 live signals, and your 90-Day Blueprint.",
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
                {checkoutUrl ? (
                  <a
                    href={checkoutUrl}
                    className="flex-1 min-h-[48px] bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] font-medium py-3 px-5 rounded-xl text-center transition-colors text-sm flex items-center justify-center gap-2"
                  >
                    <span>Continue to {activeTier.priceDisplay} Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                ) : (
                  <Link
                    href="/brief/demo-healthcare"
                    className="flex-1 min-h-[48px] bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] font-medium py-3 px-5 rounded-xl text-center transition-colors text-sm flex items-center justify-center gap-2"
                  >
                    <span>Preview an Executive Readout Room</span>
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                )}
                <Link
                  href={`/kickoff?email=${encodeURIComponent(contactEmail)}`}
                  className="flex-1 min-h-[48px] bg-[#faf9f5] hover:bg-[#f0eee6] border border-black/15 text-[#141413] font-medium py-3 px-5 rounded-xl text-center transition-colors text-sm flex items-center justify-center gap-2"
                >
                  <span>Pre-Fill Scope Intake Rules</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="text-xs font-medium text-[#5c5852] hover:text-[#141413] underline decoration-black/20 hover:decoration-[#141413] transition-colors cursor-pointer"
                >
                  Edit Application
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: Qualification Gate & Checkout Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-8 space-y-6 shadow-[0_10px_32px_rgba(20,20,19,0.04)]"
            >
              {/* Tier Selector */}
              <div>
                <div className="text-xs font-medium text-[#5c5852] mb-2.5">
                  1. Choose Your Diagnostic Tier *
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(["executive-diagnostic", "diagnostic-lite"] as const).map((tierId) => {
                    const tier = DIAGNOSTIC_TIERS[tierId];
                    const isSelected = selectedTier === tierId;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSelectedTier(tier.id)}
                        aria-pressed={isSelected}
                        className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-[#141413] text-[#faf9f5] border-[#141413] shadow-[0_8px_22px_rgba(20,20,19,0.16)]"
                            : "bg-[#faf9f5] text-[#141413] border-black/12 hover:bg-[#f0eee6]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                              isSelected
                                ? "bg-white/15 text-[#86efac]"
                                : "bg-white text-[#5c5852] border border-black/[0.08]"
                            }`}
                          >
                            {tier.badge}
                          </span>
                          <span
                            className={`text-lg font-serif font-medium ${
                              isSelected ? "text-white" : "text-[#141413]"
                            }`}
                          >
                            {tier.priceDisplay}
                          </span>
                        </div>
                        <div className="text-sm font-medium leading-snug">{tier.name}</div>
                        <div
                          className={`text-[11px] mt-1 leading-snug ${
                            isSelected ? "text-white/75" : "text-[#5c5852]"
                          }`}
                        >
                          {tier.timing}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pre-selected catalog columns pill if coming from /use-cases */}
              {(selectedVerticalName || selectedColLabels.length > 0) && (
                <div className="p-4 rounded-2xl bg-[#f5f2ea] border border-black/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#141413]">
                      Selected Market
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

              {/* Sponsor Name, Work Email, Company Website */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Executive Sponsor Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Jordan Taylor, VP Sales"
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

              <div>
                <label
                  htmlFor="company-website"
                  className="block text-xs font-medium text-[#5c5852] mb-1.5"
                >
                  Company Website / Domain *
                </label>
                <input
                  id="company-website"
                  type="text"
                  required
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                  placeholder="company.com"
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] transition-colors"
                />
              </div>

              {/* Qualification Gate: ACV + Sales Team Size */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="block text-xs font-medium text-[#5c5852] mb-2">
                    Average Deal ACV *
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ACV_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDealAcv(opt)}
                        aria-pressed={dealAcv === opt}
                        className={`px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          dealAcv === opt
                            ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                            : "bg-[#faf9f5] text-[#141413] border-black/14 hover:bg-[#f0eee6]"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="block text-xs font-medium text-[#5c5852] mb-2">
                    Sales Team Size *
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TEAM_SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSalesTeamSize(opt)}
                        aria-pressed={salesTeamSize === opt}
                        className={`px-2 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          salesTeamSize === opt
                            ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                            : "bg-[#faf9f5] text-[#141413] border-black/14 hover:bg-[#f0eee6]"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {dealAcv === "<$25k" && (
                <div className="p-3.5 rounded-xl bg-[#f5f2ea] border border-black/[0.09] text-xs text-[#5c5852] leading-relaxed">
                  <strong className="text-[#141413]">Fit check:</strong> Our 90-day pilot fits
                  teams with $25k+ ACV best. If your average deal sits under $25k, the $999
                  Diagnostic Lite gives you a fast, fixed-scope territory audit.
                </div>
              )}

              {/* Target Market / Vertical */}
              <div className="space-y-2">
                <label
                  htmlFor="target-buyers"
                  className="block text-xs font-medium text-[#5c5852]"
                >
                  Target Market &amp; Buying Signals (Pick a starter or describe your vertical) *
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
                  placeholder="Example: Multi-location medical, dental, or ABA therapy groups in TX and FL (3+ clinics). Track new clinic openings, ownership shifts, and EHR portals."
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] resize-y transition-colors"
                />
              </div>

              {/* Current CRM / Data Stack */}
              <div>
                <div className="block text-xs font-medium text-[#5c5852] mb-2">
                  Current CRM &amp; Data Stack *
                </div>
                <div className="flex flex-wrap gap-2">
                  {CRM_STACK_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setCrmStack(option)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        crmStack === option
                          ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                          : "bg-[#faf9f5] text-[#141413] border-black/14 hover:bg-[#f0eee6]"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2–3 Dream Target Accounts */}
              <div>
                <label
                  htmlFor="dream-customers"
                  className="block text-xs font-medium text-[#5c5852] mb-1.5"
                >
                  2&ndash;3 Dream Target Accounts{" "}
                  <span className="text-[#6b665e] font-normal">
                    (Optional &mdash; speeds up parent-rollup calibration)
                  </span>
                </label>
                <input
                  id="dream-customers"
                  type="text"
                  value={dreamCustomers}
                  onChange={(e) => setDreamCustomers(e.target.value)}
                  placeholder="e.g. hopebridge.com, benchmarkpt.com, architechsports.com"
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] transition-colors"
                />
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
                  {submitting
                    ? "Locking your diagnostic brief..."
                    : `Reserve ${activeTier.name} (${activeTier.priceDisplay})`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* RIGHT COLUMN: Dynamic Diagnostic Summary */}
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
              <div className="bg-[#f0eee6] border border-black/[0.11] rounded-3xl p-7 space-y-5 shadow-[0_8px_24px_rgba(20,20,19,0.04)]">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded-md bg-[#2e6f40] text-white text-xs font-medium mb-3">
                    {activeTier.priceDisplay} &middot; {activeTier.timing}
                  </span>
                  <h2 className="text-2xl font-serif font-medium text-[#141413]">
                    {activeTier.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5c5852] mt-1.5 leading-relaxed">
                    {activeTier.summary}
                  </p>
                </div>

                {/* Live-Spec Recap Box */}
                <div className="bg-white border border-black/[0.08] rounded-2xl p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Market</span>
                    <span className="font-medium text-[#141413] text-right">
                      {selectedVerticalName ||
                        (targetBuyers.trim() ? "Custom market brief" : "Healthcare / B2B")}
                    </span>
                  </div>
                  <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Deal ACV / Team</span>
                    <span className="font-medium text-[#141413] text-right">
                      {dealAcv} &middot; {salesTeamSize}
                    </span>
                  </div>
                  <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Primary Stack</span>
                    <span className="font-medium text-[#141413] text-right">{crmStack}</span>
                  </div>
                  <div className="border-t border-black/[0.06] pt-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#6b665e] shrink-0">Pilot Credit</span>
                    <span className="font-medium text-[#2e6f40] text-right">
                      {activeTier.id === "executive-diagnostic"
                        ? "100% credited within 30 days"
                        : "Fixed scope (no rollover)"}
                    </span>
                  </div>
                </div>

                <ul className="space-y-3 text-sm text-[#141413]">
                  {activeTier.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2 border-t border-black/[0.08]">
                  <Link
                    href="/brief/demo-healthcare"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] hover:text-[#141413] transition-colors"
                  >
                    <span>Preview an example Executive Readout Room</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-2xl p-5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#2e6f40] shrink-0 mt-0.5" />
                <div className="text-xs text-[#3d3a34] leading-relaxed">
                  <strong className="text-[#141413] block mb-0.5">
                    Day-7 Deliverable Guarantee
                  </strong>
                  We deliver your exact agreed accounts, signals, and gap scorecard on time, or we
                  refund 100%. Strictly B2B company records and client-direct BYOK compliance.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DiagnosticCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 px-6">
          <div className="max-w-5xl mx-auto text-sm text-[#5c5852]">
            Loading diagnostic intake...
          </div>
        </div>
      }
    >
      <DiagnosticGateFormInner />
    </Suspense>
  );
}
