"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Check,
  Compass,
  Handshake,
  AlertCircle,
  FileText,
} from "lucide-react";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";

type PartnerTrack = "pe_operating_partner" | "cro_advisor" | "gtm_partner";

interface TrackDefinition {
  id: PartnerTrack;
  badge: string;
  highlight: string;
  title: string;
  summary: string;
  bullets: string[];
  ctaLabel: string;
  urlFieldLabel: string;
  urlPlaceholder: string;
  notesPlaceholder: string;
  icon: typeof Briefcase;
}

const PARTNER_TRACKS: TrackDefinition[] = [
  {
    id: "pe_operating_partner",
    badge: "Track 01 · Private Equity & Holding Groups",
    highlight: "Portfolio-Wide Market Diagnostics",
    title: "PE Operating Partners",
    summary:
      "Deploy verified parent-company maps and buying signals across B2B portfolio companies without bloating headcount.",
    bullets: [
      "Standardize TAM coverage audits across multiple portfolio companies.",
      "Deliver private executive readout briefs with clickable public source links.",
      "Every $2,500 Executive Diagnostic credits 100% toward a $20,000 90-Day Pilot.",
    ],
    ctaLabel: "Request Portfolio Scope",
    urlFieldLabel: "Firm or Portfolio URL (optional)",
    urlPlaceholder: "https://yourfirm.com",
    notesPlaceholder:
      "Share your portfolio focus (healthcare, industrial, logistics, field services) and how many portfolio teams need market maps.",
    icon: Briefcase,
  },
  {
    id: "cro_advisor",
    badge: "Track 02 · Fractional CROs & Board Advisors",
    highlight: "Direct Principal Support",
    title: "CRO & Revenue Advisors",
    summary:
      "Introduce revenue leaders tired of dirty CRM lists. We audit their real addressable market and surface missed accounts fast.",
    bullets: [
      "Direct principal review within one business day—zero cold-sales handoffs.",
      "Private Loom walkthrough and scorecard ready for board or CRO review.",
      "Clean company data delivered directly into client-owned HubSpot, Salesforce, or Clay.",
    ],
    ctaLabel: "Introduce a Revenue Team",
    urlFieldLabel: "Firm or LinkedIn URL (optional)",
    urlPlaceholder: "https://linkedin.com/company/...",
    notesPlaceholder:
      "Share the target market, current CRM stack, and the commercial gap your advised company wants to close.",
    icon: Handshake,
  },
  {
    id: "gtm_partner",
    badge: "Track 03 · Enterprise GTM & RevOps Leaders",
    highlight: "CRM, Clay & Private API Delivery",
    title: "GTM & RevOps Leaders",
    summary:
      "Co-scope custom signal pipelines, Monday refresh cadences, and client-direct BYOK enrichment architectures.",
    bullets: [
      "Verified operating-company records only—zero Sales Autonomy-hosted personal contacts.",
      "Client-direct BYOK workflows covered by CCPA § 1798.140(ag) Service-Provider terms.",
      "Private REST API, MCP server, and non-destructive HubSpot or Salesforce sync.",
    ],
    ctaLabel: "Scope a Client Engagement",
    urlFieldLabel: "Company Website URL (optional)",
    urlPlaceholder: "https://yourcompany.com",
    notesPlaceholder:
      "Describe the vertical, target account criteria, and CRM or Clay workspace architecture.",
    icon: Compass,
  },
];

export function PartnerProgramClient() {
  const [selectedTrack, setSelectedTrack] = useState<PartnerTrack>("pe_operating_partner");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [companyOrHandle, setCompanyOrHandle] = useState("");
  const [workflowUrl, setWorkflowUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [successData, setSuccessData] = useState<{
    application_id: string;
    track: PartnerTrack;
    message: string;
  } | null>(null);

  const activeTrack =
    PARTNER_TRACKS.find((t) => t.id === selectedTrack) || PARTNER_TRACKS[0];

  const handleSelectTrackAndScroll = (track: PartnerTrack) => {
    setSelectedTrack(track);
    setSuccessData(null);
    setErrorMessage(null);
    const el = document.getElementById("apply");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/partners/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          track: selectedTrack,
          name: name.trim(),
          email: email.trim(),
          company_or_handle: companyOrHandle.trim() || undefined,
          workflow_url: workflowUrl.trim() || undefined,
          notes: notes.trim() || undefined,
          "cf-turnstile-response": turnstileToken,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        application_id?: string;
        track?: PartnerTrack;
        message?: string;
      } | null;

      if (!res.ok || !payload?.ok) {
        setErrorMessage(
          payload?.error || "Check the required fields and try submitting again."
        );
        return;
      }

      setSuccessData({
        application_id: payload.application_id || "submitted",
        track: payload.track || selectedTrack,
        message:
          payload.message ||
          "Referral note received. A principal replies within one business day.",
      });
    } catch {
      setErrorMessage("Your connection dropped before the form finished sending. Try again.");
    } finally {
      setSubmitting(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <div className="space-y-14">
      {/* 3 Executive Referral Track Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {PARTNER_TRACKS.map((track) => {
          const Icon = track.icon;
          const isSelected = selectedTrack === track.id;
          return (
            <div
              key={track.id}
              className={`bg-white rounded-2xl p-7 flex flex-col justify-between transition-all ${
                isSelected
                  ? "border-2 border-[#141413] shadow-[0_12px_32px_rgba(20,20,19,0.08)]"
                  : "border border-black/[0.11] shadow-[0_4px_18px_rgba(20,20,19,0.03)]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-[#faf9f5] border border-black/10 flex items-center justify-center text-[#2e6f40]">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-medium text-[#5c5852]">
                    {track.badge}
                  </span>
                </div>

                <div className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40] mb-3">
                  {track.highlight}
                </div>

                <h2 className="text-2xl font-serif font-medium text-[#141413] mb-2">
                  {track.title}
                </h2>
                <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
                  {track.summary}
                </p>

                <ul className="space-y-2.5 text-xs sm:text-sm text-[#141413] mb-7">
                  {track.bullets.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleSelectTrackAndScroll(track.id)}
                className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5]"
                    : "bg-[#f0eee6] hover:bg-[#e5e2d9] text-[#141413]"
                }`}
              >
                <span>{track.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Private Executive Readout Callout */}
      <div className="bg-[#f0eee6] border border-black/[0.11] rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-10 h-10 rounded-xl bg-white border border-black/10 flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-[#2e6f40] mb-1">
              See What Portfolio Leadership Receives
            </div>
            <h3 className="text-xl font-serif font-medium text-[#141413] mb-1">
              Inspect a sample Executive Diagnostic Readout Room.
            </h3>
            <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
              Review our TAM coverage scorecard, verified CMS proof records, and 90-Day Pilot SOW
              box before making an introduction.
            </p>
          </div>
        </div>
        <Link
          href="/brief/demo-healthcare"
          className="min-h-[46px] px-5 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <span>View Sample Brief</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Referral Form Section */}
      <section
        id="apply"
        className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-7 bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-9 shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">Direct Principal Intake</p>
          <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
            Start a portfolio diagnostic or executive referral.
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
            Select your role and share brief context below. A Sales Autonomy principal responds
            directly within one business day.
          </p>

          {successData ? (
            <div className="bg-[#faf9f5] border border-black/10 rounded-2xl p-6 space-y-5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40]">
                <Check className="w-3.5 h-3.5" />
                <span>Note Received · Ref #{successData.application_id.slice(0, 8)}</span>
              </div>
              <div>
                <h3 className="text-2xl font-serif font-medium text-[#141413] mb-1.5">
                  We received your {activeTrack.title} note.
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed">
                  {successData.message}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/brief/demo-healthcare"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>View Sample Readout</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSuccessData(null);
                    setWorkflowUrl("");
                    setNotes("");
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-xs sm:text-sm font-medium cursor-pointer"
                >
                  Send Another Referral
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Track Selector */}
              <div>
                <div className="block text-xs font-medium text-[#5c5852] mb-2">
                  Select Partner Role *
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PARTNER_TRACKS.map((track) => {
                    const active = selectedTrack === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => setSelectedTrack(track.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                            : "bg-[#faf9f5] text-[#141413] border-black/12 hover:border-black/30"
                        }`}
                      >
                        <div className="text-xs font-semibold">{track.title}</div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            active ? "text-[#86efac]" : "text-[#2e6f40]"
                          }`}
                        >
                          {track.id === "pe_operating_partner"
                            ? "Portfolio Diagnostics"
                            : track.id === "cro_advisor"
                              ? "Executive Referrals"
                              : "CRM & Clay Delivery"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="partner-name"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Your Name *
                  </label>
                  <input
                    id="partner-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="partner-email"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Work Email *
                  </label>
                  <input
                    id="partner-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@firm.com"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              {/* Firm & URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="partner-company"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Firm or Organization (optional)
                  </label>
                  <input
                    id="partner-company"
                    type="text"
                    value={companyOrHandle}
                    onChange={(e) => setCompanyOrHandle(e.target.value)}
                    placeholder="Northstar Capital Partners"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="partner-url"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    {activeTrack.urlFieldLabel}
                  </label>
                  <input
                    id="partner-url"
                    type="text"
                    value={workflowUrl}
                    onChange={(e) => setWorkflowUrl(e.target.value)}
                    placeholder={activeTrack.urlPlaceholder}
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label
                  htmlFor="partner-notes"
                  className="block text-xs font-medium text-[#5c5852] mb-1.5"
                >
                  Portfolio or Client Context (optional)
                </label>
                <textarea
                  id="partner-notes"
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={activeTrack.notesPlaceholder}
                  className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413] resize-y"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-sm text-[#991b1b] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <TurnstileWidget
                action="partner_apply"
                onTokenChange={setTurnstileToken}
                resetCounter={turnstileReset}
              />

              <button
                type="submit"
                disabled={submitting || (isTurnstileClientEnabled && !turnstileToken)}
                className="w-full min-h-[50px] bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] font-medium py-3 px-6 rounded-xl transition-colors text-sm cursor-pointer inline-flex items-center justify-center gap-2 shadow-sm"
              >
                <span>
                  {submitting ? "Sending inquiry..." : `Send ${activeTrack.title} Note`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Right Side: Services Ladder & Compliance Guardrails */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-3xl p-7 space-y-5">
            <div>
              <div className="text-xs font-medium text-[#2e6f40] mb-1">
                Engagement Ladder
              </div>
              <h3 className="text-2xl font-serif font-medium text-[#141413]">
                How referred teams start
              </h3>
            </div>

            <div className="space-y-3 text-sm">
              <div className="bg-white border border-black/8 rounded-xl p-4">
                <div className="text-xs font-medium text-[#2e6f40] mb-0.5">
                  Step 01 · 7–10 Business Days
                </div>
                <div className="font-semibold text-[#141413]">
                  $2,500 Executive Market &amp; Signal Diagnostic
                </div>
                <p className="text-xs text-[#5c5852] mt-1 leading-relaxed">
                  Full parent-company map, CRM gap audit, and private readout brief—100% credited
                  toward a 90-Day Pilot signed within 30 days.
                </p>
              </div>

              <div className="bg-white border border-black/8 rounded-xl p-4">
                <div className="text-xs font-medium text-[#2e6f40] mb-0.5">
                  Step 02 · Integrated Services SOW
                </div>
                <div className="font-semibold text-[#141413]">
                  $20,000 90-Day Pilot &rarr; $96k–$120k/yr Managed
                </div>
                <p className="text-xs text-[#5c5852] mt-1 leading-relaxed">
                  Delivered directly into client-owned HubSpot, Salesforce, or Clay workspaces.
                  Bespoke referral terms arranged by written agreement.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-black/[0.1] rounded-2xl p-6 space-y-2.5">
            <div className="text-xs font-semibold text-[#141413]">
              Built for Board &amp; Legal Sign-Off
            </div>
            <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
              We deliver verified operating-company data with clickable public source links. Zero
              personal emails stored on our servers, and clear CCPA § 1798.140(ag) Service-Provider
              terms for client-direct BYOK workflows.
            </p>
            <div className="pt-2 flex flex-wrap gap-3 text-xs font-medium">
              <Link
                href="/trust"
                className="text-[#2e6f40] hover:text-[#141413] underline underline-offset-2"
              >
                Trust &amp; Security Center
              </Link>
              <Link
                href="/legal/dpa"
                className="text-[#2e6f40] hover:text-[#141413] underline underline-offset-2"
              >
                Standard B2B DPA
              </Link>
              <Link
                href="/pilot"
                className="text-[#2e6f40] hover:text-[#141413] underline underline-offset-2"
              >
                Start a Diagnostic
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
