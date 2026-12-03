"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { PremiumPill } from "@/components/ui/PremiumPill";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import {
  getVerticalBySlug,
  VERIFIED_COLUMNS_BY_ID,
} from "@/lib/vertical-catalog";

const PROJECT_OPTIONS = [
  {
    id: "proven-vertical",
    label: "Proven Vertical Build",
    priceHint: "$3,500 one-time · 5–7 days",
    desc: "Start from one of our 8 ready verticals, built fresh for your exact states, buyer criteria, and up to 5 custom columns.",
  },
  {
    id: "custom-build",
    label: "Custom Build From Scratch",
    priceHint: "$4,500 one-time · 14 days",
    desc: "Brand-new public sources and custom website verification checks built around your exact buyer criteria.",
  },
  {
    id: "sample-only",
    label: "Just show me 50 free sample accounts first",
    priceHint: "$0 · Delivered in 48 hours",
    desc: "Test our accuracy, live proof links, and custom fit columns before deciding on a full build.",
  },
];

const DELIVERY_OPTIONS = [
  "HubSpot",
  "Salesforce",
  "Clay",
  "CSV Spreadsheet",
  "API / Private MCP",
];

function FreeSampleFormInner() {
  const searchParams = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);

  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [isAgency, setIsAgency] = useState(false);
  const [projectId, setProjectId] = useState("proven-vertical");
  const [wantWeeklySync, setWantWeeklySync] = useState(true);
  const [targetBuyers, setTargetBuyers] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState("Clay");
  const [selectedVerticalName, setSelectedVerticalName] = useState<string | null>(null);
  const [selectedColLabels, setSelectedColLabels] = useState<string[]>([]);

  useEffect(() => {
    const emailParam = searchParams.get("email");
    if (emailParam && emailParam.includes("@")) {
      setContactEmail((prev) => (prev.trim() ? prev : emailParam.trim()));
    }

    const planParam = searchParams.get("plan");
    if (planParam === "one-time") {
      setProjectId("custom-build");
      setWantWeeklySync(false);
    } else if (planParam === "live-sync") {
      setProjectId("custom-build");
      setWantWeeklySync(true);
    } else if (planParam && PROJECT_OPTIONS.some((p) => p.id === planParam)) {
      setProjectId(planParam);
    }

    const syncParam = searchParams.get("sync");
    if (syncParam === "weekly") {
      setWantWeeklySync(true);
    } else if (planParam === "proven-vertical" || planParam === "custom-build") {
      setWantWeeklySync(false);
    }

    const nicheParam = searchParams.get("niche");
    const vertical = getVerticalBySlug(nicheParam);
    const colsParam = searchParams.get("cols");
    const parsedCols = colsParam
      ? colsParam
          .split(",")
          .map((id) => VERIFIED_COLUMNS_BY_ID[id.trim()]?.label)
          .filter((lbl): lbl is string => Boolean(lbl))
          .slice(0, 5)
      : [];

    if (vertical) {
      setSelectedVerticalName(vertical.badge);
    }
    if (parsedCols.length > 0) {
      setSelectedColLabels(parsedCols);
    }

    if (vertical || parsedCols.length > 0) {
      const parts: string[] = [];
      if (vertical) parts.push(vertical.starterPrompt);
      if (parsedCols.length > 0) {
        parts.push(`Requested verified columns: ${parsedCols.join(" · ")}.`);
      }
      const prefill = parts.join("\n\n");
      setTargetBuyers((prev) => (prev.trim() ? prev : prefill));
    }
  }, [searchParams]);

  const activeProject =
    PROJECT_OPTIONS.find((item) => item.id === projectId) || PROJECT_OPTIONS[0];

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
          companyWebsite,
          isAgency,
          projectOption:
            projectId !== "sample-only" && wantWeeklySync
              ? `${activeProject.label} + Weekly Monday Sync ($1,500/mo)`
              : activeProject.label,
          targetBuyers,
          deliveryMethod,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requestId?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMessage(
          data.error || "Please check your details and try submitting again."
        );
        return;
      }

      setRequestId(data.requestId || null);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrorMessage(
        "Your connection dropped before the form finished sending. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-32 pb-28 px-6 relative overflow-hidden paper-grain">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(46,111,64,0.045)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-5xl mx-auto">
        {/* Top Header */}
        <ScrollReveal>
          <div className="mb-12 pb-8 border-b border-black/[0.09] max-w-2xl">
            <PremiumPill className="mb-5">
              Free 50-Account Sample · Delivered Within 48 Hours
            </PremiumPill>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] text-[#141413] font-medium leading-[1.06]">
              See 50 real accounts from your market&mdash;free.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] mt-3 leading-relaxed">
              Tell us which companies qualify in 60 seconds. We will research 50 real accounts
              grouped by parent company, custom-researched fields, verified domains, and source
              links&mdash;then email them within 48 hours.
            </p>
          </div>
        </ScrollReveal>

        {submitted ? (
          <div className="max-w-3xl mx-auto bg-white border border-black/[0.11] rounded-3xl p-8 md:p-12 space-y-8 shadow-[0_14px_40px_rgba(20,20,19,0.06)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] bg-[#f0eee6] border border-black/[0.08] px-2.5 py-1 rounded-md mb-3">
                <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                <span>Request Received{requestId ? ` · #${requestId.slice(0, 8)}` : ""}</span>
              </div>
              <h2 className="text-3xl font-serif font-medium text-[#141413] mb-2">
                We are researching 50 sample accounts for {companyWebsite || "your team"}.
              </h2>
              <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
                Within 48 hours, we will email your clean sample database formatted for{" "}
                <strong className="text-[#141413] font-medium">{deliveryMethod}</strong> straight
                to{" "}
                <strong className="text-[#141413] font-medium">
                  {contactEmail || "your work email"}
                </strong>
                .
              </p>
            </div>

            <div className="p-6 bg-[#faf9f5] border border-black/[0.08] rounded-2xl space-y-3.5">
              <div className="text-xs font-semibold text-[#141413]">What Happens Next</div>
              <ul className="space-y-2.5 text-sm text-[#5c5852]">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#141413]">50 Real Accounts (48 Hours):</strong> Every
                    row includes parent-company matching, custom fit columns, verified domains, live
                    source URLs, and checked dates.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#141413]">Approve Before Scale:</strong> Inspect the
                    fields and accuracy yourself with zero sales pressure.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#141413]">Optional 14-Day Full Build:</strong> If the
                    sample fits, we build your complete vertical database in 14 days&mdash;backed by
                    our live-or-free guarantee.
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href="/"
                className="flex-1 min-h-[48px] bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] font-medium py-3 px-5 rounded-xl text-center transition-colors text-sm flex items-center justify-center gap-2"
              >
                <span>Back to Homepage</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-6 py-3 rounded-xl border border-black/14 bg-white hover:bg-[#f0eee6] text-sm font-medium text-[#141413] cursor-pointer"
              >
                Edit Request
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* LEFT COLUMN: Clean 3-Step Form */}
            <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
              {/* Step 1: Contact Info */}
              <div className="bg-white border border-black/[0.1] rounded-2xl p-7 space-y-5 shadow-[0_6px_22px_rgba(20,20,19,0.03)]">
                <div>
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">Step 1 of 3</div>
                  <h2 className="text-xl font-serif font-medium text-[#141413]">
                    Where should we send your 50 sample accounts?
                  </h2>
                </div>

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

                <div>
                  <label
                    htmlFor="company-website"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Company Website *
                  </label>
                  <input
                    id="company-website"
                    type="text"
                    required
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    placeholder="yourcompany.com"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] transition-colors"
                  />
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isAgency}
                    onChange={(e) => setIsAgency(e.target.checked)}
                    className="mt-0.5 rounded border-black/25 text-[#2e6f40] focus:ring-[#2e6f40]"
                  />
                  <span className="text-xs text-[#5c5852] leading-relaxed">
                    I am an agency or GTM consultant scoping a database for a client (white-label
                    delivery and non-solicitation available).
                  </span>
                </label>
              </div>

              {/* Step 2: Project Focus */}
              <div className="bg-white border border-black/[0.1] rounded-2xl p-7 space-y-4 shadow-[0_6px_22px_rgba(20,20,19,0.03)]">
                <div>
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">Step 2 of 3</div>
                  <h2 className="text-xl font-serif font-medium text-[#141413]">
                    What kind of database are you looking for?
                  </h2>
                </div>

                <div className="space-y-3">
                  {PROJECT_OPTIONS.map((item) => {
                    const selected = projectId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setProjectId(item.id)}
                        className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? "bg-[#141413] text-[#faf9f5] border-[#141413] shadow-[0_6px_20px_rgba(20,20,19,0.14)]"
                            : "bg-[#faf9f5] text-[#141413] border-black/12 hover:border-black/30"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium">{item.label}</span>
                          <span
                            className={`text-xs font-medium ${
                              selected ? "text-[#86efac]" : "text-[#2e6f40]"
                            }`}
                          >
                            {item.priceHint}
                          </span>
                        </div>
                        <div
                          className={`text-xs mt-1 leading-relaxed ${
                            selected ? "text-[#faf9f5]/75" : "text-[#5c5852]"
                          }`}
                        >
                          {item.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {projectId !== "sample-only" && (
                  <label className="flex items-start gap-3 p-4 rounded-xl bg-[#f0eee6]/75 border border-black/[0.09] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={wantWeeklySync}
                      onChange={(e) => setWantWeeklySync(e.target.checked)}
                      className="mt-0.5 rounded border-black/25 text-[#2e6f40] focus:ring-[#2e6f40]"
                    />
                    <span className="text-xs text-[#141413] leading-relaxed">
                      <strong>Add optional Weekly Monday Sync (+$1,500/mo):</strong> Automatically
                      add new companies, flag closures, and sync fresh changes every Monday. Cancel
                      anytime and keep 100% of delivered data.
                    </span>
                  </label>
                )}
              </div>

              {/* Step 3: Target Market & Delivery */}
              <div className="bg-white border border-black/[0.1] rounded-2xl p-7 space-y-5 shadow-[0_6px_22px_rgba(20,20,19,0.03)]">
                <div>
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">Step 3 of 3</div>
                  <h2 className="text-xl font-serif font-medium text-[#141413]">
                    Which companies qualify in your market?
                  </h2>
                </div>

                {(selectedVerticalName || selectedColLabels.length > 0) && (
                  <div className="p-4 rounded-xl bg-[#faf9f5] border border-black/[0.09] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#141413]">
                        Pre-Selected From Catalog
                        {selectedVerticalName ? ` · ${selectedVerticalName}` : ""}
                      </span>
                      <Link
                        href="/use-cases#column-builder"
                        className="text-[11px] font-medium text-[#2e6f40] hover:text-[#141413] transition-colors"
                      >
                        Change columns &rarr;
                      </Link>
                    </div>
                    {selectedColLabels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedColLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-[11px] font-medium text-[#141413]"
                          >
                            <Check className="w-3 h-3 text-[#2e6f40]" />
                            <span>{lbl}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="target-buyers"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Vertical, Geography, Location Count, Custom Fit Columns, or Target Titles *
                  </label>
                  <textarea
                    id="target-buyers"
                    rows={3}
                    required
                    value={targetBuyers}
                    onChange={(e) => setTargetBuyers(e.target.value)}
                    placeholder="Example: Independent dental or dermatology groups in TX and FL with 4+ locations, no national parent, verified domains, and leadership page links."
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] resize-y transition-colors"
                  />
                </div>

                <div>
                  <div className="block text-xs font-medium text-[#5c5852] mb-2">
                    Where should we deliver your sample and finished database?
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {DELIVERY_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setDeliveryMethod(option)}
                        className={`px-4 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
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
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-sm text-[#991b1b]"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[52px] bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] font-medium py-3.5 px-6 rounded-xl transition-all hover:-translate-y-0.5 text-sm cursor-pointer flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(20,20,19,0.16)]"
              >
                <span>
                  {submitting ? "Sending your request..." : "Send My 50 Free Sample Accounts"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* RIGHT COLUMN: Clear Summary + Best Fit */}
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
              <div className="bg-[#f0eee6] border border-black/[0.11] rounded-3xl p-7 space-y-6 shadow-[0_8px_24px_rgba(20,20,19,0.04)]">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded-md bg-[#2e6f40] text-white text-xs font-medium mb-3">
                    Free Sample · Ready in 48 Hours
                  </span>
                  <h3 className="text-2xl font-serif font-medium text-[#141413]">
                    What arrives in your inbox
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5c5852] mt-1.5 leading-relaxed">
                    Zero cost and zero sales pressure. Judge real accounts from your market first.
                  </p>
                </div>

                <ul className="space-y-3 text-sm text-[#141413]">
                  {[
                    "50 real target companies matched to your exact buyer criteria",
                    "Parent-company rollups, exact location counts, and duplicates cleaned",
                    "Up to 5 custom fit columns, live source URLs, and checked dates",
                    "Verified domains and target buyer titles ready for your CRM, Clay, or API",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-5 border-t border-black/10 space-y-2 text-xs text-[#5c5852]">
                  <div>
                    <strong className="text-[#141413]">Selected Option:</strong>{" "}
                    {activeProject.label}
                    {projectId !== "sample-only" && wantWeeklySync ? " + Weekly Sync" : ""}
                  </div>
                  <div>
                    <strong className="text-[#141413]">Preferred Delivery:</strong>{" "}
                    {deliveryMethod}
                  </div>
                  {isAgency && (
                    <div className="text-[#2e6f40] font-medium">
                      Agency Partner Mode: White-label &amp; non-solicitation noted
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-2xl p-5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#2e6f40] shrink-0 mt-0.5" />
                <div className="text-xs text-[#3d3a34] leading-relaxed">
                  <strong className="text-[#141413] block mb-0.5">
                    Verified Company Data Only
                  </strong>
                  We build clean company datasets with verified domains so they plug right into your
                  own email tool. No personal email reselling and no new dashboard to manage.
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
