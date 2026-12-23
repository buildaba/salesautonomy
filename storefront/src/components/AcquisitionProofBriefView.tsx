"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  ExternalLink,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { DiagnosticBriefPayload } from "@/lib/brief-token";

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function AcquisitionProofBriefView({
  brief,
  loomEmbedUrl,
  loomExternalUrl,
  bookingUrl,
}: {
  brief: DiagnosticBriefPayload;
  loomEmbedUrl: string | null;
  loomExternalUrl: string | null;
  bookingUrl: string;
}) {
  const proof = brief.acquisitionProof!;
  const leak = proof.singleBiggestLeak;
  const preview = proof.funnelPreview;

  // Interactive branded qualification funnel preview state
  const [previewStep, setPreviewStep] = useState<number>(0); // 0 = hero, 1..N = questions, N+1 = qualified end
  const [selectedAnswers, setSelectedAnswers] = useState<string[]>([]);

  const totalQuestions = preview.questions.length;

  const handlePickOption = (option: string) => {
    setSelectedAnswers((prev) => [...prev, option]);
    setPreviewStep((s) => s + 1);
  };

  const resetPreview = () => {
    setPreviewStep(0);
    setSelectedAnswers([]);
  };

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-28 pb-28 px-5 sm:px-6 paper-grain">
      <div className="max-w-6xl mx-auto space-y-12">
        {brief.isDemo && (
          <div className="rounded-2xl bg-[#edeae2] border border-[#945b3a]/25 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#1e1c1a]">
              <Sparkles className="w-4 h-4 text-[#945b3a] shrink-0" />
              <span>
                <strong>Sample 10-Minute Acquisition Proof Brief:</strong> Every prospect receives
                a private signed readout like this showing their single biggest leak plus a working
                funnel preview.
              </span>
            </div>
            <Link
              href="/start"
              className="text-[#945b3a] font-semibold hover:text-[#1e1c1a] whitespace-nowrap inline-flex items-center gap-1"
            >
              <span>Check Fit for Yours</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* 1. Executive Header */}
        <header className="pb-10 border-b border-[#1e1c1a]/[0.09]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fcfbf8] border border-[#1e1c1a]/10 text-xs font-medium text-[#945b3a]">
              <Lock className="w-3.5 h-3.5" />
              <span>Private Acquisition Proof Brief &middot; {brief.preparedBy}</span>
            </div>
            <div className="text-xs text-[#5a564f]">
              Audited {brief.diagnosticDate} &middot; Domain:{" "}
              <span className="font-mono text-[#1e1c1a]">{proof.prospectDomain}</span>
            </div>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#78736a] mb-2">
            Prepared For: {brief.clientName}
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.022em] leading-[1.08] text-[#1e1c1a] mb-4 max-w-4xl">
            {leak.headline}
          </h1>
          <p className="text-base sm:text-lg text-[#5a564f] leading-relaxed max-w-3xl">
            {leak.explanation}
          </p>
        </header>

        {/* 2. Optional Loom Walkthrough */}
        {loomEmbedUrl && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-1">
                  01 &middot; Principal Teardown
                </p>
                <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#1e1c1a]">
                  {brief.loomTitle || "5-Minute Acquisition Teardown"}
                </h2>
              </div>
              {loomExternalUrl && (
                <a
                  href={loomExternalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#945b3a] hover:text-[#1e1c1a] underline underline-offset-4"
                >
                  <span>Open Loom in New Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            <div className="rounded-3xl overflow-hidden bg-[#1e1c1a] border border-[#1e1c1a]/15 shadow-[0_14px_40px_rgba(30,28,26,0.08)]">
              <div className="relative w-full aspect-video">
                <iframe
                  src={loomEmbedUrl}
                  title={brief.loomTitle || "Principal Walkthrough"}
                  allow="fullscreen; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 w-full h-full border-0"
                />
              </div>
            </div>
          </section>
        )}

        {/* 3. Single Biggest Dollar Leak + Live Technical Evidence */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 rounded-3xl bg-[#22201e] text-[#f6f4ef] border border-[#322f2b] p-7 sm:p-9 flex flex-col justify-between shadow-[0_18px_46px_rgba(30,28,26,0.16)]">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d8b796]">
                <AlertTriangle className="w-4 h-4" />
                <span>Single Biggest Revenue Leak</span>
              </div>
              <div>
                <div className="text-xs text-[#f6f4ef]/60 mb-1">Estimated Recoverable Upside</div>
                <div className="text-4xl sm:text-5xl font-serif font-medium text-[#fcfbf8]">
                  {formatUsd(leak.monthlyLeakUsd)}
                  <span className="text-lg font-sans text-[#d8b796]">/mo</span>
                </div>
                <div className="text-xs text-[#f6f4ef]/70 mt-1">
                  {formatUsd(leak.annualLeakUsd)}/yr annualized
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-xs text-[#f6f4ef]/85 leading-relaxed">
                <strong className="text-[#d8b796] block mb-1">Transparent Math:</strong>
                {leak.mathFormula}
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-white/[0.1] text-xs text-[#f6f4ef]/65">
              We focus on fixing this ONE bottleneck first instead of burying your team in a
              20-page slide deck.
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.1] p-7 sm:p-9 flex flex-col justify-between shadow-[0_4px_20px_rgba(30,28,26,0.03)]">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-1">
                  Verified Diagnostic Checks &middot; Powered by GrowthFetch
                </p>
                <h2 className="text-2xl font-serif font-medium text-[#1e1c1a]">
                  What our scanner observed live on {proof.prospectDomain}
                </h2>
              </div>

              <div className="divide-y divide-[#1e1c1a]/[0.08]">
                {proof.technicalChecks.map((chk) => (
                  <div
                    key={chk.label}
                    className="py-3.5 flex items-start justify-between gap-4 text-sm"
                  >
                    <div>
                      <div className="font-medium text-[#1e1c1a]">{chk.label}</div>
                      <div className="text-xs text-[#5a564f] mt-0.5">{chk.detail}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium shrink-0 ${
                        chk.status === "pass"
                          ? "bg-[#edeae2] text-[#1e1c1a]"
                          : "bg-[#f4ebe4] border border-[#e3cfc1] text-[#834e30]"
                      }`}
                    >
                      {chk.status === "pass" ? (
                        <Check className="w-3.5 h-3.5 text-[#945b3a]" />
                      ) : (
                        <X className="w-3.5 h-3.5 text-[#945b3a]" />
                      )}
                      <span>{chk.status === "pass" ? "Active" : "Gap Found"}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-[#1e1c1a]/[0.08] flex items-center gap-2 text-xs text-[#5a564f]">
              <ShieldCheck className="w-4 h-4 text-[#945b3a] shrink-0" />
              <span>Zero personal PII scraped or stored. Live public website &amp; search signals only.</span>
            </div>
          </div>
        </section>

        {/* 4. Working Branded Qualification Funnel Preview */}
        <section className="rounded-3xl bg-[#edeae2]/85 border border-[#1e1c1a]/[0.1] p-7 sm:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-medium text-[#945b3a]">
                Working Branded Prototype &middot; Tap to Test
              </p>
              <h2 className="text-3xl font-serif font-medium text-[#1e1c1a] leading-snug">
                Your mobile qualification funnel—built to filter buyers before they hit your
                calendar.
              </h2>
              <p className="text-sm text-[#5a564f] leading-relaxed">
                Tap through the interactive phone preview on the right. Every qualified buyer
                triggers split-pixel Meta CAPI and a 72-hour calendar; poor-fit clicks route to a
                clean resource page with zero pixel pollution.
              </p>
              <button
                type="button"
                onClick={resetPreview}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#945b3a] hover:text-[#1e1c1a] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart interactive preview</span>
              </button>
            </div>

            {/* Mobile Frame Interactive Preview */}
            <div className="lg:col-span-7 flex justify-center">
              <div className="w-full max-w-[390px] rounded-[2.2rem] bg-[#1e1c1a] p-3 shadow-[0_24px_64px_rgba(30,28,26,0.22)] border border-[#322f2b]">
                <div className="rounded-[1.7rem] bg-[#fcfbf8] text-[#1e1c1a] min-h-[470px] p-6 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[11px] text-[#78736a] pb-3 border-b border-[#1e1c1a]/[0.08]">
                    <span className="font-semibold text-[#1e1c1a]">{preview.brandName}</span>
                    <span>
                      {previewStep === 0
                        ? "Step 1"
                        : previewStep <= totalQuestions
                          ? `Q${previewStep} of ${totalQuestions}`
                          : "Qualified Path"}
                    </span>
                  </div>

                  <div className="py-5 flex-1 flex flex-col justify-center">
                    {previewStep === 0 && (
                      <div className="space-y-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#945b3a]">
                          {preview.heroEyebrow}
                        </div>
                        <h3 className="text-2xl font-serif font-medium leading-snug text-[#1e1c1a]">
                          {preview.heroHeadline}
                        </h3>
                        <p className="text-xs text-[#5a564f] leading-relaxed">
                          {preview.heroSubhead}
                        </p>
                        <div className="space-y-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setPreviewStep(1)}
                            className="w-full py-3 px-4 rounded-xl bg-[#211f1d] text-[#f6f4ef] text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>{preview.binaryYes}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#d8b796]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewStep(totalQuestions + 1)}
                            className="w-full py-2.5 px-4 rounded-xl bg-[#f6f4ef] border border-[#1e1c1a]/12 text-[#5a564f] text-xs font-medium cursor-pointer"
                          >
                            {preview.binaryNo}
                          </button>
                        </div>
                      </div>
                    )}

                    {previewStep >= 1 && previewStep <= totalQuestions && (
                      <div className="space-y-4">
                        <div className="text-[11px] font-medium text-[#945b3a]">
                          Question {previewStep} of {totalQuestions}
                        </div>
                        <h3 className="text-xl font-serif font-medium leading-snug text-[#1e1c1a]">
                          {preview.questions[previewStep - 1].prompt}
                        </h3>
                        <div className="space-y-2">
                          {preview.questions[previewStep - 1].options.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handlePickOption(opt)}
                              className="w-full text-left py-3 px-3.5 rounded-xl bg-[#f6f4ef] hover:bg-[#edeae2] border border-[#1e1c1a]/12 text-xs font-medium text-[#1e1c1a] flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span>{opt}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#945b3a] shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {previewStep > totalQuestions && (
                      <div className="space-y-4">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#f4ebe4] border border-[#e3cfc1] text-[11px] font-medium text-[#834e30]">
                          <Check className="w-3.5 h-3.5" />
                          <span>Split-Pixel Route Ready</span>
                        </div>
                        <h3 className="text-xl font-serif font-medium text-[#1e1c1a]">
                          Qualified buyer → Meta CAPI fires + 72h calendar unlocks.
                        </h3>
                        {selectedAnswers.length > 0 && (
                          <div className="p-3 rounded-xl bg-[#f6f4ef] border border-[#1e1c1a]/[0.08] text-[11px] text-[#5a564f] space-y-1">
                            <div className="font-semibold text-[#1e1c1a]">Captured Answers:</div>
                            {selectedAnswers.map((ans, idx) => (
                              <div key={`${ans}_${idx}`}>&bull; {ans}</div>
                            ))}
                          </div>
                        )}
                        <a
                          href={bookingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full py-3 px-4 rounded-xl bg-[#211f1d] text-[#f6f4ef] text-xs font-medium inline-flex items-center justify-center gap-2"
                        >
                          <span>{preview.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#d8b796]" />
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#1e1c1a]/[0.08] text-[10px] text-[#78736a] flex items-center justify-between">
                    <span>Owned by {preview.brandName}</span>
                    <span>Split-Pixel CAPI Ready</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. 14–21 Day Setup Sprint Proposal */}
        <section className="rounded-3xl bg-[#fcfbf8] border-2 border-[#1e1c1a] p-7 sm:p-10 shadow-[0_18px_48px_rgba(30,28,26,0.08)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#945b3a] mb-1.5">
                  Core Offer &middot; 14–21 Day Setup Sprint
                </p>
                <h2 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[#1e1c1a]">
                  Autonomous Acquisition Engine
                </h2>
                <p className="text-sm text-[#5a564f] leading-relaxed mt-2">
                  We install this full funnel, ad suite, split-pixel tracking, and daily/weekly
                  optimization routines inside accounts {brief.clientName} owns outright.
                </p>
              </div>

              <ul className="space-y-3 text-sm text-[#1e1c1a]">
                {brief.pilotProposal.scopeBullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#945b3a] shrink-0 mt-1" />
                    <span className="leading-relaxed">{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#f6f4ef] border border-[#1e1c1a]/12 p-6 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#78736a]">
                  Setup Sprint (14–21 Days)
                </div>
                <div className="text-3xl font-serif font-medium text-[#1e1c1a]">
                  $7,500–$10,000
                </div>
                <div className="text-xs font-medium text-[#945b3a]">
                  + $3,500–$5,000/mo Ongoing Autonomous Ops (90-day min)
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <a
                  href={bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Calendar className="w-4 h-4 text-[#d8b796]" />
                  <span>Book 25-Min Working Session</span>
                </a>
                <Link
                  href="/start"
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/14 hover:bg-[#edeae2] text-[#1e1c1a] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Or Run Full 60-Second Fit Check</span>
                  <ArrowRight className="w-4 h-4 text-[#945b3a]" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
