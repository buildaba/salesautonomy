"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Check,
  Code2,
  Handshake,
  KeyRound,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";

type PartnerTrack = "builder_bounty" | "agency_partner" | "tech_partner";

interface TrackDefinition {
  id: PartnerTrack;
  badge: string;
  reward: string;
  title: string;
  summary: string;
  bullets: string[];
  ctaLabel: string;
  urlFieldLabel: string;
  urlPlaceholder: string;
  notesPlaceholder: string;
  icon: typeof Award;
}

const PARTNER_TRACKS: TrackDefinition[] = [
  {
    id: "builder_bounty",
    badge: "Track 01 · Open to Any GTM Engineer",
    reward: "$250–$500 Cash or 1,000 Free Lookups",
    title: "Builder Bounty",
    summary:
      "Build a Clay table, n8n workflow (n8n-nodes-salesautonomy), or short demo pairing Sales Autonomy upstream with LeadMagic, Instantly, or Smartlead.",
    bullets: [
      "Earn $250–$500 cash or 1,000 free vertical lookups after review.",
      "Start right now with a free 50-lookup sandbox key on /dashboard.",
      "Submit a public Clay template, n8n JSON file, or Loom demo link.",
    ],
    ctaLabel: "Submit a Builder Bounty",
    urlFieldLabel: "Clay Template, n8n Workflow, or Demo URL (optional)",
    urlPlaceholder: "https://loom.com/... or https://github.com/...",
    notesPlaceholder:
      "Share what vertical you targeted, which tools you paired downstream (LeadMagic, Instantly, Smartlead), and whether you prefer cash or 1,000 free lookups.",
    icon: Award,
  },
  {
    id: "agency_partner",
    badge: "Track 02 · Clay & Outbound Agencies",
    reward: "20% Recurring ($300/mo) + $500 Build Bonus",
    title: "Clay & Outbound Agency Partners",
    summary:
      "Earn 20% recurring commission on every $1,500/mo Weekly Live Sync retainer ($300/mo per active client), plus $500 per referred $4,500 Custom Vertical Build.",
    bullets: [
      "Keep a public slot in our Agency Directory for buyers needing campaign help.",
      "Pure data partner: we never run outbound campaigns or compete for client retainers.",
      "Get isolated client sub-tenants, white-label CRM prefixes, and non-solicitation.",
    ],
    ctaLabel: "Join Agency Partner Track",
    urlFieldLabel: "Agency Website or LinkedIn URL (optional)",
    urlPlaceholder: "https://youragency.com",
    notesPlaceholder:
      "Tell us the industries your clients sell into, your main outbound stack (Clay, Smartlead, Instantly, HubSpot), and how many active retainers you run.",
    icon: Handshake,
  },
  {
    id: "tech_partner",
    badge: "Track 03 · Workflow, Sequencer & AI Tools",
    reward: "OpenAPI 3.1 + Native MCP",
    title: "Technology Partners",
    summary:
      "Ship native integrations for workflow tools, email sequencers, and AI agents using our OpenAPI 3.1 spec and Streamable HTTP MCP server.",
    bullets: [
      "Pure corporate records only—zero personal PII stored or returned.",
      "Flat JSON responses charge 1 credit on match and 0 credits on miss.",
      "Get direct engineering support for /openapi.json, /api/mcp, and custom connectors.",
    ],
    ctaLabel: "Propose a Tech Integration",
    urlFieldLabel: "Product or Docs URL (optional)",
    urlPlaceholder: "https://yourproduct.com/integrations",
    notesPlaceholder:
      "Describe the native integration, trigger, or co-marketing play you want to build with our REST API or MCP server.",
    icon: Code2,
  },
];

export function PartnerProgramClient() {
  const [selectedTrack, setSelectedTrack] = useState<PartnerTrack>("builder_bounty");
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
          "Application received. We review partner submissions within 2 business days.",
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
      {/* 3 Partner Track Cards */}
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
                  {track.reward}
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

      {/* Quick Sandbox Key Callout */}
      <div className="bg-[#f0eee6] border border-black/[0.11] rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-10 h-10 rounded-xl bg-white border border-black/10 flex items-center justify-center text-[#2e6f40] shrink-0 mt-0.5">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Start Building Before You Apply</span>
            </div>
            <h3 className="text-xl font-serif font-medium text-[#141413] mb-1">
              Mint a free 50-lookup sandbox key in 10 seconds.
            </h3>
            <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
              Test <code className="font-mono text-[#141413]">POST /api/v1/accounts/enrich</code>,{" "}
              <code className="font-mono text-[#141413]">n8n-nodes-salesautonomy</code>, and{" "}
              <code className="font-mono text-[#141413]">/api/mcp</code> right away with zero
              credit card.
            </p>
          </div>
        </div>
        <Link
          href="/dashboard"
          className="min-h-[46px] px-5 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <span>Get Free Sandbox Key</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Application Form Section */}
      <section
        id="apply"
        className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-7 bg-white border border-black/[0.11] rounded-3xl p-7 sm:p-9 shadow-[0_8px_28px_rgba(20,20,19,0.04)]">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">Partner Application</p>
          <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413] mb-2">
            Apply for a track or submit your bounty.
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed mb-6">
            Pick your track below and send your details. Our team reviews every submission within 2
            business days.
          </p>

          {successData ? (
            <div className="bg-[#faf9f5] border border-black/10 rounded-2xl p-6 space-y-5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40]">
                <Check className="w-3.5 h-3.5" />
                <span>Submission Logged · #{successData.application_id.slice(0, 12)}</span>
              </div>
              <div>
                <h3 className="text-2xl font-serif font-medium text-[#141413] mb-1.5">
                  We got your {activeTrack.title} submission.
                </h3>
                <p className="text-sm text-[#5c5852] leading-relaxed">
                  {successData.message}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/dashboard"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Grab Free Sandbox Key</span>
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
                  Submit Another Entry
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Track Selector */}
              <div>
                <div className="block text-xs font-medium text-[#5c5852] mb-2">
                  Select Partner Track *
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
                          {track.id === "builder_bounty"
                            ? "$250–$500 / 1K lookups"
                            : track.id === "agency_partner"
                              ? "20% recurring + $500"
                              : "OpenAPI 3.1 + MCP"}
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
                    placeholder="alex@company.com"
                    className="w-full rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              {/* Company / Handle & URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="partner-company"
                    className="block text-xs font-medium text-[#5c5852] mb-1.5"
                  >
                    Company or Social Handle (optional)
                  </label>
                  <input
                    id="partner-company"
                    type="text"
                    value={companyOrHandle}
                    onChange={(e) => setCompanyOrHandle(e.target.value)}
                    placeholder="Northstar Outbound or @alexgtm"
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
                  Details &amp; Notes (optional)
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
                  {submitting
                    ? "Sending application..."
                    : `Submit ${activeTrack.title} Application`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Right Side: Payout Math & Pure Corporate Guardrails */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#f5f2ea] border border-black/[0.11] rounded-3xl p-7 space-y-5">
            <div>
              <div className="text-xs font-medium text-[#2e6f40] mb-1">
                Simple Partner Math
              </div>
              <h3 className="text-2xl font-serif font-medium text-[#141413]">
                How partner payouts work
              </h3>
            </div>

            <div className="space-y-3 text-sm">
              <div className="bg-white border border-black/8 rounded-xl p-4">
                <div className="text-xs font-medium text-[#2e6f40] mb-0.5">
                  Builder Bounty Payout
                </div>
                <div className="font-semibold text-[#141413]">
                  $250–$500 cash or 1,000 free lookups
                </div>
                <p className="text-xs text-[#5c5852] mt-1 leading-relaxed">
                  We pay out after verifying your working Clay table, n8n workflow, or demo video.
                </p>
              </div>

              <div className="bg-white border border-black/8 rounded-xl p-4">
                <div className="text-xs font-medium text-[#2e6f40] mb-0.5">
                  Agency Weekly Sync Split
                </div>
                <div className="font-semibold text-[#141413]">
                  $300/mo recurring per active client (20%)
                </div>
                <p className="text-xs text-[#5c5852] mt-1 leading-relaxed">
                  Refer 5 clients on $1,500/mo Weekly Live Sync and earn $1,500/mo recurring.
                </p>
              </div>

              <div className="bg-white border border-black/8 rounded-xl p-4">
                <div className="text-xs font-medium text-[#2e6f40] mb-0.5">
                  Custom Build Referral Bonus
                </div>
                <div className="font-semibold text-[#141413]">
                  $500 flat per $4,500 Custom Vertical Build
                </div>
                <p className="text-xs text-[#5c5852] mt-1 leading-relaxed">
                  We pay once your referred client approves their Day-14 vertical database delivery.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-black/[0.1] rounded-2xl p-6 space-y-2.5">
            <div className="text-xs font-semibold text-[#141413]">
              Why Clay &amp; Outbound Operators Pair Us Upstream
            </div>
            <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
              Standard email finders need clean company domains first. We supply parent-matched
              corporate accounts with verified domains and proof URLs—never personal emails.
            </p>
            <div className="pt-2 flex flex-wrap gap-3 text-xs font-medium">
              <Link
                href="/openapi.json"
                className="text-[#2e6f40] hover:text-[#141413] underline underline-offset-2"
              >
                Read /openapi.json
              </Link>
              <Link
                href="/llms.txt"
                className="text-[#2e6f40] hover:text-[#141413] underline underline-offset-2"
              >
                Read /llms.txt
              </Link>
              <Link
                href="/dashboard"
                className="text-[#2e6f40] hover:text-[#141413] underline underline-offset-2"
              >
                Open Sandbox Key Generator
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
