"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Loader2, ShieldCheck } from "lucide-react";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";
import { getOrCreateRadarSessionId, trackRadarEvent } from "@/lib/traffic-radar";

type StepId = "opener" | "model" | "leak" | "fit" | "analyzing" | "optin";

const MODEL_OPTIONS = [
  { id: "advisory", label: "B2B Advisory / Fractional Exec", desc: "Solo principal or small partner bench selling high-ticket retainers." },
  { id: "consulting", label: "Boutique Consulting / Recruiting", desc: "Specialized B2B service firm selling $15k–$100k+ engagements." },
  { id: "b2b_team", label: "B2B Services or SaaS ($1M–$25M)", desc: "Founder-led or rep-driven team scaling predictable pipeline." },
  { id: "other", label: "Other B2B Offer", desc: "High-value offer sold through booked sales conversations." },
];

const LEAK_OPTIONS = [
  { id: "referrals_only", label: "Referrals and word of mouth only", desc: "No reliable paid acquisition engine running yet." },
  { id: "homepage_ads", label: "Sending ads straight to our homepage", desc: "Traffic arrives without a qualification funnel or split tracking." },
  { id: "rented_outbound", label: "Outbound on rented contact lists", desc: "Reply rates dropped and lists miss ideal accounts." },
  { id: "low_show_rate", label: "Running ads, but show rate or fit is weak", desc: "Calendars fill with bad-fit leads or no-shows." },
];

const REVENUE_OPTIONS = [
  { id: "under_25k", label: "Under $25k / month" },
  { id: "25k_100k", label: "$25k – $100k / month" },
  { id: "100k_500k", label: "$100k – $500k / month" },
  { id: "500k_plus", label: "$500k+ / month" },
];

const TIMELINE_OPTIONS = [
  { id: "immediate", label: "Next 14–30 days" },
  { id: "quarter", label: "This quarter" },
  { id: "researching", label: "Just researching" },
];

const ANALYZING_CHECKS = [
  "Checking offer and buyer-stage fit…",
  "Mapping split-pixel funnel architecture…",
  "Checking 72-hour working session slots…",
];

const ATTRIBUTION_STORAGE_KEY = "sa_acquisition_utm_v1";

interface AttributionParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
  ref?: string;
}

function captureAttributionParams(): AttributionParams {
  if (typeof window === "undefined") return {};
  const keys: Array<keyof AttributionParams> = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "campaign_id",
    "adset_id",
    "ad_id",
    "ref",
  ];
  let stored: AttributionParams = {};
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) as AttributionParams;
  } catch {
    // ignore storage errors
  }

  const sp = new URLSearchParams(window.location.search);
  let changed = false;
  for (const key of keys) {
    const val = sp.get(key)?.trim();
    if (val) {
      stored[key] = val.slice(0, 120);
      changed = true;
    }
  }
  if (changed) {
    try {
      window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // ignore storage errors
    }
  }
  return stored;
}

function AdaptiveQuizInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState<StepId>("opener");
  const [offerHint, setOfferHint] = useState<string>("");
  const [model, setModel] = useState<string>("");
  const [leak, setLeak] = useState<string>("");
  const [revenueBand, setRevenueBand] = useState<string>("");
  const [timeline, setTimeline] = useState<string>("");
  const [analyzingStage, setAnalyzingStage] = useState<number>(0);

  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attribution, setAttribution] = useState<AttributionParams>({});

  useEffect(() => {
    setAttribution(captureAttributionParams());
    const hint = searchParams.get("offer") || searchParams.get("focus") || "";
    if (hint) setOfferHint(hint);
    const emailParam = searchParams.get("email");
    if (emailParam && emailParam.includes("@")) {
      setContactEmail((prev) => (prev ? prev : emailParam.trim()));
    }
  }, [searchParams]);

  // Emit first-party Traffic Radar quiz step events for drop-off analysis
  useEffect(() => {
    trackRadarEvent({
      eventType: "quiz_step",
      path: "/start",
      eventName: `step:${step}`,
    });
  }, [step]);

  // 4.5-second analyzing interstitial before opt-in screen
  useEffect(() => {
    if (step !== "analyzing") return;
    setAnalyzingStage(0);
    const t1 = window.setTimeout(() => setAnalyzingStage(1), 1400);
    const t2 = window.setTimeout(() => setAnalyzingStage(2), 2900);
    const t3 = window.setTimeout(() => setStep("optin"), 4400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [step]);

  const modelLabel = MODEL_OPTIONS.find((m) => m.id === model)?.label || "B2B business";
  const leakLabel = LEAK_OPTIONS.find((l) => l.id === leak)?.label || "predictable call flow";
  const revenueLabel = REVENUE_OPTIONS.find((r) => r.id === revenueBand)?.label || "";

  const progressPct =
    step === "opener"
      ? 15
      : step === "model"
        ? 35
        : step === "leak"
          ? 55
          : step === "fit"
            ? 75
            : step === "analyzing"
              ? 90
              : 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName,
          contactEmail,
          companyWebsite,
          model: model || "other",
          modelLabel,
          leak: leak || "referrals_only",
          leakLabel,
          revenueBand: revenueBand || "under_25k",
          revenueLabel,
          timeline: timeline || "quarter",
          offerHint,
          sessionId: getOrCreateRadarSessionId(),
          attribution,
          "cf-turnstile-response": turnstileToken,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        redirectPath?: string;
      };

      if (!res.ok || !data.ok || !data.redirectPath) {
        setErrorMessage(data.error || "Check the required fields and try again.");
        return;
      }

      // IMPORTANT: Zero Meta conversion pixel fires on submit button click.
      // Split-pixel conversion fires strictly on the verified /start/book route.
      router.push(data.redirectPath);
    } catch {
      setErrorMessage("Your connection dropped before sending. Try again.");
    } finally {
      setSubmitting(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-28 sm:pt-32 pb-24 px-5 sm:px-6 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[820px] h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(148,91,58,0.065)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-xl mx-auto">
        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between text-xs text-[#78736a] mb-2">
            <span className="font-medium text-[#945b3a]">60-Second Acquisition Fit Check</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#e3ded3] overflow-hidden">
            <div
              className="h-full bg-[#945b3a] transition-all duration-500 ease-out rounded-full"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Main Adaptive Card */}
        <div className="bg-[#fcfbf8] border border-[#1e1c1a]/[0.1] rounded-3xl p-7 sm:p-10 shadow-[0_14px_40px_rgba(30,28,26,0.05)]">
          {/* STEP 1: ABOVE-THE-FOLD BINARY OPENER */}
          {step === "opener" && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-2.5">
                  Step 1 of 4 &middot; Quick Start
                </p>
                <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-[-0.022em] leading-[1.1] text-[#1e1c1a]">
                  Are you looking to add predictable B2B sales calls in the next 90 days?
                </h1>
                <p className="text-sm sm:text-base text-[#5a564f] mt-3 leading-relaxed">
                  Five quick taps. We check if our Autonomous Acquisition Engine fits your offer
                  and unlock calendar slots inside the next 72 hours.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep("model")}
                  className="min-h-[58px] px-6 py-4 rounded-2xl bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 cursor-pointer shadow-[0_8px_24px_rgba(30,28,26,0.14)]"
                >
                  <span>Yes, check my fit</span>
                  <ArrowRight className="w-4 h-4 text-[#d8b796]" />
                </button>
                <Link
                  href="/start/resources"
                  className="min-h-[58px] px-6 py-4 rounded-2xl bg-[#f6f4ef] hover:bg-[#edeae2] border border-[#1e1c1a]/14 text-[#1e1c1a] text-sm font-medium inline-flex items-center justify-center transition-colors"
                >
                  Just exploring right now
                </Link>
              </div>

              <p className="text-xs text-[#78736a] pt-2 border-t border-[#1e1c1a]/[0.07]">
                Core setup sprints start at $7,500 + $3,500/mo (90-day min). Zero spam, zero cold
                handoffs.
              </p>
            </div>
          )}

          {/* STEP 2: BUSINESS MODEL */}
          {step === "model" && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-2">Step 2 of 4</p>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a] leading-snug">
                  Which best describes your business?
                </h2>
              </div>

              <div className="space-y-2.5">
                {MODEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setModel(opt.id);
                      setStep("leak");
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                      model === opt.id
                        ? "bg-[#211f1d] text-[#f6f4ef] border-[#211f1d]"
                        : "bg-[#f6f4ef]/80 hover:bg-[#edeae2] text-[#1e1c1a] border-[#1e1c1a]/[0.1]"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{opt.label}</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          model === opt.id ? "text-[#f6f4ef]/75" : "text-[#5a564f]"
                        }`}
                      >
                        {opt.desc}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setStep("opener")}
                className="inline-flex items-center gap-1.5 text-xs text-[#78736a] hover:text-[#1e1c1a] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>
          )}

          {/* STEP 3: BEHAVIORAL PROXY (CURRENT ACQUISITION LEAK) */}
          {step === "leak" && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-2">Step 3 of 4</p>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a] leading-snug">
                  How do new sales calls land on your calendar today?
                </h2>
              </div>

              <div className="space-y-2.5">
                {LEAK_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setLeak(opt.id);
                      setStep("fit");
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                      leak === opt.id
                        ? "bg-[#211f1d] text-[#f6f4ef] border-[#211f1d]"
                        : "bg-[#f6f4ef]/80 hover:bg-[#edeae2] text-[#1e1c1a] border-[#1e1c1a]/[0.1]"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{opt.label}</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          leak === opt.id ? "text-[#f6f4ef]/75" : "text-[#5a564f]"
                        }`}
                      >
                        {opt.desc}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setStep("model")}
                className="inline-flex items-center gap-1.5 text-xs text-[#78736a] hover:text-[#1e1c1a] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>
          )}

          {/* STEP 4: REVENUE FLOOR + URGENCY (SPLIT-PIXEL GATE) */}
          {step === "fit" && (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-2">Step 4 of 4</p>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a] leading-snug">
                  Two quick numbers so we match the right track.
                </h2>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#1e1c1a]">
                  Current monthly company revenue
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {REVENUE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRevenueBand(opt.id)}
                      className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-colors cursor-pointer ${
                        revenueBand === opt.id
                          ? "bg-[#211f1d] text-[#f6f4ef] border-[#211f1d]"
                          : "bg-[#f6f4ef] text-[#1e1c1a] border-[#1e1c1a]/12 hover:border-[#945b3a]/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#1e1c1a]">
                  How soon do you want this engine live?
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {TIMELINE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTimeline(opt.id)}
                      className={`p-3.5 rounded-xl border text-center text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                        timeline === opt.id
                          ? "bg-[#211f1d] text-[#f6f4ef] border-[#211f1d]"
                          : "bg-[#f6f4ef] text-[#1e1c1a] border-[#1e1c1a]/12 hover:border-[#945b3a]/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep("leak")}
                  className="inline-flex items-center gap-1.5 text-xs text-[#78736a] hover:text-[#1e1c1a] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  disabled={!revenueBand || !timeline}
                  onClick={() => setStep("analyzing")}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-[#211f1d] hover:bg-[#312e2b] disabled:opacity-40 text-[#f6f4ef] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Check My Fit</span>
                  <ArrowRight className="w-4 h-4 text-[#d8b796]" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 5: 4.5-SECOND ANALYZING INTERSTITIAL */}
          {step === "analyzing" && (
            <div className="py-10 text-center space-y-6">
              <div className="w-12 h-12 rounded-2xl bg-[#f4ebe4] border border-[#e3cfc1] text-[#945b3a] flex items-center justify-center mx-auto">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
              <div>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a]">
                  Matching your acquisition blueprint…
                </h2>
                <p className="text-sm text-[#5a564f] mt-1.5">
                  Checking fit for {modelLabel} ({revenueLabel}).
                </p>
              </div>
              <div className="max-w-sm mx-auto space-y-2.5 text-left pt-2">
                {ANALYZING_CHECKS.map((line, i) => {
                  const done = analyzingStage > i;
                  const active = analyzingStage === i;
                  return (
                    <div
                      key={line}
                      className={`flex items-center gap-2.5 text-xs sm:text-sm transition-opacity duration-300 ${
                        done || active ? "opacity-100" : "opacity-35"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          done
                            ? "bg-[#945b3a] text-white"
                            : "bg-[#edeae2] text-[#945b3a]"
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                      <span className="text-[#1e1c1a]">{line}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 6: OPT-IN BEFORE CALENDAR WITH @VARIABLE ANSWER ECHO */}
          {step === "optin" && (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#834e30] bg-[#f4ebe4] border border-[#e3cfc1] px-2.5 py-1 rounded-md mb-3">
                  <Check className="w-3.5 h-3.5" />
                  <span>Blueprint Ready</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a] leading-snug">
                  Where should we send your plan and booking link?
                </h2>
              </div>

              {/* Dynamic @variable answer recap */}
              <div className="rounded-2xl bg-[#f6f4ef] border border-[#1e1c1a]/[0.09] p-4 text-xs text-[#433f39] space-y-1.5">
                <div className="font-semibold text-[#1e1c1a] uppercase tracking-wide text-[10px]">
                  Your Answers
                </div>
                <p className="leading-relaxed">
                  <strong>{modelLabel}</strong> at <strong>{revenueLabel}</strong> fixing{" "}
                  <strong>{leakLabel.toLowerCase()}</strong>.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="quiz-name"
                    className="block text-xs font-medium text-[#5a564f] mb-1.5"
                  >
                    Full Name *
                  </label>
                  <input
                    id="quiz-name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full rounded-xl bg-[#f6f4ef] border border-[#1e1c1a]/14 px-3.5 py-2.5 text-sm text-[#1e1c1a] focus:outline-none focus:border-[#945b3a]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="quiz-email"
                    className="block text-xs font-medium text-[#5a564f] mb-1.5"
                  >
                    Work Email *
                  </label>
                  <input
                    id="quiz-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="jordan@company.com"
                    className="w-full rounded-xl bg-[#f6f4ef] border border-[#1e1c1a]/14 px-3.5 py-2.5 text-sm text-[#1e1c1a] focus:outline-none focus:border-[#945b3a]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="quiz-website"
                    className="block text-xs font-medium text-[#5a564f] mb-1.5"
                  >
                    Company Website *
                  </label>
                  <input
                    id="quiz-website"
                    type="text"
                    required
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    placeholder="company.com"
                    className="w-full rounded-xl bg-[#f6f4ef] border border-[#1e1c1a]/14 px-3.5 py-2.5 text-sm text-[#1e1c1a] focus:outline-none focus:border-[#945b3a]"
                  />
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
                action="quiz_submit"
                onTokenChange={setTurnstileToken}
                resetCounter={turnstileReset}
              />

              <button
                type="submit"
                disabled={submitting || (isTurnstileClientEnabled && !turnstileToken)}
                className="w-full min-h-[52px] bg-[#211f1d] hover:bg-[#312e2b] disabled:opacity-60 text-[#f6f4ef] font-medium py-3.5 px-6 rounded-xl transition-all text-sm cursor-pointer flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(30,28,26,0.14)]"
              >
                <span>{submitting ? "Unlocking your next step…" : "Unlock My Recommended Path"}</span>
                <ArrowRight className="w-4 h-4 text-[#d8b796]" />
              </button>

              <div className="flex items-center justify-between text-xs text-[#78736a] pt-1">
                <button
                  type="button"
                  onClick={() => setStep("fit")}
                  className="inline-flex items-center gap-1 hover:text-[#1e1c1a] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Edit answers</span>
                </button>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#945b3a]" />
                  <span>Private &amp; spam-free</span>
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdaptiveQuizFunnel() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-32 pb-28 px-6">
          <div className="max-w-xl mx-auto text-sm text-[#5a564f]">Loading fit check…</div>
        </div>
      }
    >
      <AdaptiveQuizInner />
    </Suspense>
  );
}
