import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Download,
  ExternalLink,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  resolveBriefToken,
  sanitizeHttpsUrl,
  toSafeLoomEmbedUrl,
} from "@/lib/brief-token";
import { AcquisitionProofBriefView } from "@/components/AcquisitionProofBriefView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Private Executive Diagnostic Brief — Sales Autonomy",
  description:
    "Private executive market diagnostic readout, signal gap scorecard, verified corporate proof accounts, and 90-Day Pilot SOW.",
  robots: {
    index: false,
    follow: false,
  },
};

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatReadableDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function BriefReadoutPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const brief = await resolveBriefToken(token);

  if (!brief) {
    notFound();
  }

  const csvDownloadHref = `/api/brief/${encodeURIComponent(token)}/csv`;

  const loomEmbedUrl = toSafeLoomEmbedUrl(brief.loomUrl);
  const loomExternalUrl = sanitizeHttpsUrl(brief.loomUrl);

  const envCalendarUrl = sanitizeHttpsUrl(process.env.NEXT_PUBLIC_CALCOM_BOOKING_URL)
    || sanitizeHttpsUrl(process.env.NEXT_PUBLIC_EXECUTIVE_QA_URL)
    || "https://cal.com/salesautonomy/working-session";

  // Dual renderer: 10-minute Acquisition Proof Brief (Powered by GrowthFetch) vs. legacy TAM Diagnostic
  if (brief.briefKind === "acquisition_proof_brief" && brief.acquisitionProof) {
    const bookingUrl = sanitizeHttpsUrl(brief.pilotProposal.calendarUrl) || envCalendarUrl;
    return (
      <AcquisitionProofBriefView
        brief={brief}
        loomEmbedUrl={loomEmbedUrl}
        loomExternalUrl={loomExternalUrl}
        bookingUrl={bookingUrl}
      />
    );
  }

  const envStripePilotUrl = sanitizeHttpsUrl(process.env.NEXT_PUBLIC_STRIPE_PILOT_LINK);
  const stripeCheckoutUrl = sanitizeHttpsUrl(brief.pilotProposal.stripePaymentUrl) || envStripePilotUrl;
  const acceptSubject = encodeURIComponent(
    `Accept 90-Day Pilot SOW — ${brief.clientName} ($${brief.pilotProposal.netPilotFeeUsd.toLocaleString()} Net)`,
  );
  const acceptBody = encodeURIComponent(
    `We approve the 90-Day Signal & Targeting Pilot SOW (${formatUsd(brief.pilotProposal.pilotFeeUsd)} minus ${formatUsd(brief.pilotProposal.diagnosticCreditUsd)} Diagnostic Credit = ${formatUsd(brief.pilotProposal.netPilotFeeUsd)} net). Send the countersigned SOW and kickoff invoice.`,
  );
  const primaryAcceptHref =
    stripeCheckoutUrl || `mailto:hello@salesautonomy.com?subject=${acceptSubject}&body=${acceptBody}`;

  const qaCalendarUrl = sanitizeHttpsUrl(brief.pilotProposal.calendarUrl) || envCalendarUrl;
  const qaSubject = encodeURIComponent(`Optional 15-Min Executive Q&A — ${brief.clientName}`);
  const secondaryQaHref =
    qaCalendarUrl || `mailto:hello@salesautonomy.com?subject=${qaSubject}`;

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-28 pb-28 px-6">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Sample Preview Banner when viewing demo-healthcare */}
        {brief.isDemo && (
          <div className="rounded-2xl bg-[#f5f2ea] border border-[#2e6f40]/25 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#141413]">
              <Sparkles className="w-4 h-4 text-[#2e6f40] shrink-0" />
              <span>
                <strong>Anonymized Sample Executive Readout:</strong> Built from real CMS Type-2
                clinic filings with zero personal PII. Every client diagnostic ships in a private
                signed link like this.
              </span>
            </div>
            <Link
              href="/pilot"
              className="text-[#2e6f40] font-semibold hover:text-[#141413] whitespace-nowrap inline-flex items-center gap-1"
            >
              <span>Order Your Market Diagnostic</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* 1. Personalized Executive Brief Header */}
        <header className="pb-10 border-b border-black/10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-black/10 text-xs font-medium text-[#2e6f40]">
              <Lock className="w-3.5 h-3.5" />
              <span>Private Executive Readout · {brief.preparedBy}</span>
            </div>
            <div className="inline-flex items-center gap-4 text-xs text-[#5c5852]">
              <span>Diagnostic Date: {formatReadableDate(brief.diagnosticDate)}</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f0eee6] border border-black/10 text-[#141413] font-medium">
                <Clock className="w-3 h-3 text-[#2e6f40]" />
                <span>Expires {formatReadableDate(brief.expiresAt)}</span>
              </span>
            </div>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6b665e] mb-2">
            Prepared For: {brief.clientName}
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.022em] leading-[1.08] text-[#141413] mb-4 max-w-4xl">
            {brief.targetMarket}
          </h1>
          <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-3xl">
            {brief.executiveSummary}
          </p>
        </header>

        {/* 2. Personalized Loom Walkthrough Video Embed */}
        <section aria-labelledby="walkthrough-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
            <div>
              <p className="text-xs font-medium text-[#2e6f40] mb-1">
                01 · Personalized Principal Walkthrough
              </p>
              <h2
                id="walkthrough-heading"
                className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]"
              >
                {brief.loomTitle || "Executive Market Diagnostic Walkthrough"}
              </h2>
            </div>
            {loomExternalUrl && (
              <a
                href={loomExternalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] hover:text-[#141413] underline underline-offset-4"
              >
                <span>Open Loom in New Tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {loomEmbedUrl ? (
            <div className="rounded-3xl overflow-hidden bg-[#141413] border border-black/15 shadow-[0_14px_40px_rgba(20,20,19,0.08)]">
              <div className="relative w-full aspect-video">
                <iframe
                  src={loomEmbedUrl}
                  title={brief.loomTitle || "Personalized Loom Walkthrough"}
                  allow="fullscreen; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 w-full h-full border-0"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-[#141413] text-[#faf9f5] border border-black/15 p-7 sm:p-10 shadow-[0_14px_40px_rgba(20,20,19,0.08)]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-[#86efac] font-medium">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Loom Readout Frame · {brief.loomDuration || "6:00"} Walkthrough</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-serif font-medium leading-tight">
                    Every paid Executive Diagnostic includes a recorded principal walkthrough.
                  </h3>
                  <p className="text-sm text-[#faf9f5]/75 leading-relaxed">
                    Skip the 60-minute discovery call. We record a focused screen-share walking
                    your CRO and RevOps lead through parent rollups, CRM coverage gaps, and your
                    highest-intent accounts.
                  </p>
                </div>
                <div className="lg:col-span-5 rounded-2xl bg-white/[0.06] border border-white/12 p-5 space-y-3 text-xs">
                  <div className="font-semibold text-[#faf9f5] uppercase tracking-wider text-[11px]">
                    Walkthrough Chapters
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[#faf9f5]/85">00:00 — Parent Entity Rollup vs. CRM</span>
                    <span className="font-mono text-[#86efac]">1:45</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[#faf9f5]/85">01:45 — Live 30/90-Day Buying Signals</span>
                    <span className="font-mono text-[#86efac]">2:10</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[#faf9f5]/85">03:55 — Client-Direct BYOK Architecture</span>
                    <span className="font-mono text-[#86efac]">1:15</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#faf9f5]/85">05:10 — 90-Day Pilot Rollout Plan</span>
                    <span className="font-mono text-[#86efac]">1:04</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 3. TAM & Signal Gap Scorecard */}
        <section aria-labelledby="scorecard-heading">
          <div className="mb-5">
            <p className="text-xs font-medium text-[#2e6f40] mb-1">
              02 · TAM &amp; Signal Gap Scorecard
            </p>
            <h2
              id="scorecard-heading"
              className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]"
            >
              Verified market coverage and missed pipeline
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
              <div className="text-xs font-medium text-[#5c5852] mb-2">
                Verified Parent Accounts Found
              </div>
              <div className="text-4xl font-serif font-medium text-[#141413] tracking-tight">
                {brief.kpis.verifiedParentAccounts.toLocaleString()}
              </div>
              <p className="text-xs text-[#2e6f40] font-medium mt-2">
                100% backed by public filings
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
              <div className="text-xs font-medium text-[#5c5852] mb-2">
                Missed by Current CRM / ZoomInfo
              </div>
              <div className="text-4xl font-serif font-medium text-[#141413] tracking-tight">
                {brief.kpis.crmGapMeasured === false
                  ? "—"
                  : brief.kpis.missedByCurrentCrm.toLocaleString()}
              </div>
              <p className="text-xs text-[#5c5852] mt-2">{brief.kpis.missedPctLabel}</p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
              <div className="text-xs font-medium text-[#5c5852] mb-2">
                Active 30/90-Day Buying Signals
              </div>
              <div className="text-4xl font-serif font-medium text-[#2e6f40] tracking-tight">
                {brief.kpis.activeBuyingSignals.toLocaleString()}
              </div>
              <p className="text-xs text-[#5c5852] mt-2">
                {brief.kpis.signalsSubtitle}
              </p>
            </div>

            <div className="bg-[#f5f2ea] border border-black/12 rounded-2xl p-6 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
              <div className="text-xs font-medium text-[#5c5852] mb-2">
                Estimated Pipeline Value
              </div>
              <div className="text-4xl font-serif font-medium text-[#141413] tracking-tight">
                {brief.kpis.estimatedPipelineValue}
              </div>
              <p className="text-xs text-[#2e6f40] font-medium mt-2">
                Net-new addressable target whitespace
              </p>
            </div>
          </div>
        </section>

        {/* 4. Verified Proof Accounts & Live Signals Table */}
        <section aria-labelledby="proof-accounts-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
            <div>
              <p className="text-xs font-medium text-[#2e6f40] mb-1">
                03 · Verified Proof Accounts &amp; Live Signals
              </p>
              <h2
                id="proof-accounts-heading"
                className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]"
              >
                Click any source link to audit the raw public filing
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[#5c5852]">
                Showing {brief.proofAccounts.length} of {brief.exportableAccountCount} verified
                records · Company entities only
              </span>
              <a
                href={csvDownloadHref}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-black/15 hover:bg-[#f0eee6] text-xs font-medium text-[#141413] transition-colors shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-[#2e6f40]" />
                <span>Download Full Accounts CSV ({brief.exportableAccountCount})</span>
              </a>
            </div>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl overflow-hidden shadow-[0_4px_18px_rgba(20,20,19,0.03)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[#f5f2ea] border-b border-black/10 text-xs text-[#5c5852]">
                  <tr>
                    <th className="py-3.5 px-5 font-medium">Parent Company</th>
                    <th className="py-3.5 px-4 font-medium">Footprint</th>
                    <th className="py-3.5 px-4 font-medium">Specialty</th>
                    <th className="py-3.5 px-4 font-medium">Live 30/90-Day Signal</th>
                    <th className="py-3.5 px-4 font-medium text-right">Score</th>
                    <th className="py-3.5 px-5 font-medium text-right">Public Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/8">
                  {brief.proofAccounts.map((acc) => {
                    const safeProofUrl = sanitizeHttpsUrl(acc.sourceUrl);
                    return (
                      <tr key={acc.id} className="hover:bg-[#faf9f5]/70 align-top">
                        <td className="py-4 px-5">
                          <div className="font-medium text-[#141413]">{acc.parentCompany}</div>
                          {acc.brandName && (
                            <div className="text-xs text-[#5c5852] mt-0.5">
                              Brand: {acc.brandName}
                            </div>
                          )}
                          <div className="text-xs font-mono text-[#2e6f40] mt-1">
                            {acc.domain || "Domain verified in pilot"}
                          </div>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <div className="text-xs font-medium text-[#141413]">
                            {acc.locationCount} {acc.locationCount === 1 ? "site" : "sites"}
                          </div>
                          <div className="text-xs text-[#5c5852] mt-0.5">{acc.hq}</div>
                          <div className="text-[11px] font-mono text-[#6b665e] mt-0.5">
                            {acc.operatingStates.slice(0, 5).join(", ")}
                            {acc.operatingStates.length > 5
                              ? ` +${acc.operatingStates.length - 5}`
                              : ""}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-xs text-[#5c5852] max-w-[200px]">
                          {acc.specialty}
                        </td>
                        <td className="py-4 px-4 text-xs text-[#141413] leading-relaxed max-w-[280px]">
                          {acc.liveSignal}
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-mono font-medium text-[#065f46]">
                            {acc.priorityScore}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          {safeProofUrl ? (
                            <a
                              href={safeProofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#2e6f40] hover:text-[#141413] underline underline-offset-4"
                            >
                              <span>{acc.sourceLabel}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-xs text-[#6b665e]">Pending public filing link</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 text-xs text-[#5c5852]">
            <ShieldCheck className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Zero Personal PII Stored:</strong> This readout holds public operating-company
              filings only. During your 90-Day Pilot, contact discovery runs strictly inside your
              own CRM or Clay workspace via client-direct BYOK under{" "}
              <Link
                href="/legal/dpa#ccpa-service-provider"
                className="text-[#2e6f40] font-medium underline underline-offset-2"
              >
                CCPA § 1798.140(ag) Service-Provider terms
              </Link>
              .
            </p>
          </div>
        </section>

        {/* 4B. Live Buying Signals Feed (10–20 signals) */}
        {brief.buyingSignals && brief.buyingSignals.length > 0 && (
          <section aria-labelledby="signals-heading">
            <div className="mb-5">
              <p className="text-xs font-medium text-[#2e6f40] mb-1">
                04 · Live Buying Signals
              </p>
              <h2
                id="signals-heading"
                className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]"
              >
                {brief.buyingSignals.length} observed account triggers ranked by score
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {brief.buyingSignals.map((sig, idx) => {
                const safeSigUrl = sanitizeHttpsUrl(sig.sourceUrl);
                return (
                  <div
                    key={`${sig.accountId}_${idx}`}
                    className="bg-white border border-black/10 rounded-2xl p-5 shadow-[0_2px_10px_rgba(20,20,19,0.03)] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[11px] font-medium text-[#065f46] capitalize">
                          {sig.signalTag}
                        </span>
                        <span className="text-xs font-mono text-[#5c5852]">
                          Score {sig.priorityScore} · {sig.detectedAt}
                        </span>
                      </div>
                      <div className="font-medium text-[#141413] text-sm">
                        {sig.parentCompany}{" "}
                        <span className="text-xs font-normal text-[#5c5852]">· {sig.hq}</span>
                      </div>
                      <p className="text-xs text-[#5c5852] leading-relaxed">{sig.observedFact}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-black/8 text-xs">
                      <span className="font-mono text-[#2e6f40]">{sig.domain || "Domain pending"}</span>
                      {safeSigUrl ? (
                        <a
                          href={safeSigUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#2e6f40] hover:text-[#141413] underline underline-offset-4"
                        >
                          <span>{sig.sourceLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-[#6b665e]">Pending public filing link</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4C. Three Deep-Dive Account Briefs */}
        {brief.accountBriefs && brief.accountBriefs.length > 0 && (
          <section aria-labelledby="deep-dives-heading">
            <div className="mb-5">
              <p className="text-xs font-medium text-[#2e6f40] mb-1">
                05 · Top Account Deep-Dive Briefs
              </p>
              <h2
                id="deep-dives-heading"
                className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]"
              >
                Ready-to-work outreach briefs for your top {brief.accountBriefs.length} accounts
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {brief.accountBriefs.map((item) => {
                const safeSource = sanitizeHttpsUrl(item.sourceUrl);
                const safeTeam = sanitizeHttpsUrl(item.teamPageUrl);
                return (
                  <div
                    key={`${item.rank}_${item.parentCompany}`}
                    className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_2px_12px_rgba(20,20,19,0.03)] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-[#2e6f40]">
                          Brief #{item.rank}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-mono font-medium text-[#065f46]">
                          Score {item.priorityScore}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-lg font-serif font-medium text-[#141413] leading-snug">
                          {item.parentCompany}
                        </h3>
                        <p className="text-xs text-[#5c5852] mt-0.5">
                          {item.hq} · {item.locationCount}{" "}
                          {item.locationCount === 1 ? "site" : "sites"} ·{" "}
                          <span className="font-mono text-[#2e6f40]">
                            {item.domain || "Domain pending"}
                          </span>
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#faf9f5] border border-black/8 p-3 text-xs space-y-1">
                        <div className="font-semibold text-[#141413]">Why now</div>
                        <p className="text-[#5c5852] leading-relaxed">{item.whyNow}</p>
                      </div>

                      {item.verifiedAttributes.length > 0 && (
                        <ul className="space-y-1.5 text-xs">
                          {item.verifiedAttributes.map((attr) => (
                            <li
                              key={`${attr.label}_${attr.value}`}
                              className="flex items-start justify-between gap-2 border-b border-black/6 pb-1.5"
                            >
                              <span className="text-[#5c5852] capitalize">{attr.label}</span>
                              <span className="text-right font-medium text-[#141413]">
                                {attr.proofUrl ? (
                                  <a
                                    href={attr.proofUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#2e6f40] underline underline-offset-2"
                                  >
                                    {attr.value}
                                  </a>
                                ) : (
                                  attr.value
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {item.recommendedBuyers.length > 0 && (
                        <div className="text-xs">
                          <span className="font-semibold text-[#141413]">Target titles: </span>
                          <span className="text-[#5c5852]">
                            {item.recommendedBuyers.join(", ")}
                          </span>
                        </div>
                      )}

                      <div className="text-xs text-[#141413] leading-relaxed">
                        <span className="font-semibold">First-touch angle: </span>
                        {item.outreachAngle}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-black/8 text-xs">
                      {safeSource && (
                        <a
                          href={safeSource}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#2e6f40] underline underline-offset-4"
                        >
                          <span>Source filing</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {safeTeam && (
                        <a
                          href={safeTeam}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#141413] underline underline-offset-4"
                        >
                          <span>Leadership page</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4D. 90-Day Pilot Blueprint */}
        {brief.pilotBlueprint && brief.pilotBlueprint.length > 0 && (
          <section aria-labelledby="blueprint-heading">
            <div className="mb-5">
              <p className="text-xs font-medium text-[#2e6f40] mb-1">
                06 · 90-Day Rollout Blueprint
              </p>
              <h2
                id="blueprint-heading"
                className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]"
              >
                How your weekly signal sync launches across 90 days
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {brief.pilotBlueprint.map((step) => (
                <div
                  key={step.phase}
                  className="bg-white border border-black/10 rounded-2xl p-5 shadow-[0_2px_10px_rgba(20,20,19,0.03)] space-y-2"
                >
                  <div className="text-xs font-semibold text-[#2e6f40]">{step.phase}</div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">{step.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. 90-Day Pilot Proposal Box ($20,000 - $2,500 Credit = $17,500 Net) */}
        <section
          aria-labelledby="pilot-proposal-heading"
          className="rounded-3xl bg-white border-2 border-[#141413] p-7 sm:p-10 shadow-[0_18px_48px_rgba(20,20,19,0.08)]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#2e6f40] mb-1.5">
                  07 · Integrated Services SOW Proposal
                </p>
                <h2
                  id="pilot-proposal-heading"
                  className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#141413]"
                >
                  90-Day Signal &amp; Targeting Pilot
                </h2>
                <p className="text-sm text-[#5c5852] leading-relaxed mt-2">
                  Turn this diagnostic into a live weekly signal system inside your CRM and Clay
                  workspace. Your {formatUsd(brief.pilotProposal.diagnosticCreditUsd)} diagnostic
                  fee credits 100% when you approve within 30 days.
                </p>
              </div>

              <ul className="space-y-3 text-sm text-[#141413]">
                {brief.pilotProposal.scopeBullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-1" />
                    <span className="leading-relaxed">{bullet}</span>
                  </li>
                ))}
              </ul>

              <p className="text-xs text-[#6b665e] leading-relaxed pt-2 border-t border-black/8">
                Governed by our{" "}
                <Link
                  href="/terms"
                  className="text-[#2e6f40] font-medium underline underline-offset-2"
                >
                  Integrated Services SOW Terms
                </Link>{" "}
                and{" "}
                <Link
                  href="/legal/dpa"
                  className="text-[#2e6f40] font-medium underline underline-offset-2"
                >
                  Standard B2B DPA
                </Link>
                . Stated fees exclude itemized transaction taxes where required by law.
              </p>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#faf9f5] border border-black/12 p-6 space-y-5">
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between text-[#5c5852]">
                  <span>90-Day Signal &amp; Targeting Pilot</span>
                  <span className="font-mono font-medium text-[#141413]">
                    {formatUsd(brief.pilotProposal.pilotFeeUsd)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#2e6f40]">
                  <span>Diagnostic Credit Applied (100%)</span>
                  <span className="font-mono font-medium">
                    &minus;{formatUsd(brief.pilotProposal.diagnosticCreditUsd)}
                  </span>
                </div>
                <div className="pt-3 border-t border-black/12 flex items-baseline justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#5c5852]">
                      Net 90-Day Pilot Total
                    </div>
                    <div className="text-[11px] text-[#6b665e] mt-0.5">
                      Credit valid through {formatReadableDate(brief.pilotProposal.creditExpiresAt)}
                    </div>
                  </div>
                  <div className="text-3xl font-serif font-medium text-[#141413]">
                    {formatUsd(brief.pilotProposal.netPilotFeeUsd)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-black/8 px-3.5 py-3 text-xs text-[#5c5852] leading-relaxed">
                <strong className="text-[#141413] font-medium">Milestone Billing:</strong>{" "}
                {brief.pilotProposal.billingSchedule}
              </div>

              <div className="space-y-2.5 pt-1">
                <a
                  href={primaryAcceptHref}
                  target={stripeCheckoutUrl ? "_blank" : undefined}
                  rel={stripeCheckoutUrl ? "noreferrer" : undefined}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <span>Accept 90-Day Pilot SOW</span>
                  <ArrowRight className="w-4 h-4" />
                </a>

                <a
                  href={secondaryQaHref}
                  target={qaCalendarUrl ? "_blank" : undefined}
                  rel={qaCalendarUrl ? "noreferrer" : undefined}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-black/14 hover:bg-[#f0eee6] text-[#141413] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Calendar className="w-4 h-4 text-[#2e6f40]" />
                  <span>Optional 15-Min Executive Q&amp;A</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
