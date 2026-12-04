"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShieldCheck, Check, Mail, AlertCircle, SlidersHorizontal } from "lucide-react";
import { TurnstileWidget, isTurnstileClientEnabled } from "@/components/TurnstileWidget";
import { PrivacyChoicesButton } from "@/components/MetaPixelConsent";

const REQUEST_TYPES = [
  "Remove or suppress my company domain",
  "Correct my company record",
  "Delete my prior diagnostic, sandbox, or website inquiry",
  "California CCPA / CPRA / Delete Act (DROP) inquiry",
  "Request a signed Data Processing Addendum (DPA)",
] as const;

export default function PrivacyPage() {
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [requestType, setRequestType] = useState<string>(REQUEST_TYPES[0]);
  const [details, setDetails] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [autoSuppressed, setAutoSuppressed] = useState(false);
  const [confirmedDomain, setConfirmedDomain] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);

  const requiresDomain =
    requestType === REQUEST_TYPES[0] || requestType === REQUEST_TYPES[1];

  const handlePrivacySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/privacy/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: contactName.trim(),
          contactEmail: contactEmail.trim(),
          companyWebsite: companyWebsite.trim(),
          requestType,
          details: details.trim(),
          "cf-turnstile-response": turnstileToken,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requestId?: string;
        autoSuppressed?: boolean;
        rootDomain?: string | null;
      };

      if (!res.ok || !data.ok) {
        setErrorMessage(
          data.error ||
            "We could not record that request. Email privacy@salesautonomy.com directly."
        );
        return;
      }

      setRequestId(data.requestId || null);
      setAutoSuppressed(Boolean(data.autoSuppressed));
      setConfirmedDomain(data.rootDomain || companyWebsite.trim() || null);
      setSubmitted(true);
    } catch {
      setErrorMessage(
        "We could not connect to the server. Try again or email privacy@salesautonomy.com directly."
      );
    } finally {
      setSubmitting(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Company Data Only · GPC Honored Automatically · Domain Opt-Out Portal
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Privacy Policy &amp; Data Request Portal
          </h1>
          <p className="text-sm text-[#6b665e]">Last Updated: December 4, 2026</p>
        </div>

        {/* Instant Browser Privacy Choices Bar */}
        <div className="bg-[#f5f2ea] border border-black/12 rounded-2xl p-5 sm:p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>CPRA Ad Measurement Controls &amp; Global Privacy Control</span>
            </div>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              We honor browser Global Privacy Control (GPC) signals right away. You can also opt
              out of Meta Pixel and Conversions API measurement in one click.
            </p>
          </div>
          <PrivacyChoicesButton className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer" />
        </div>

        {/* Verified Privacy & Corporate Domain Suppression Form */}
        <div
          id="opt-out"
          className="bg-white border border-black/12 rounded-2xl p-6 sm:p-8 mb-10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#2e6f40] mb-2">
            <ShieldCheck className="w-4 h-4" />
            Domain Opt-Out &amp; Privacy Requests
          </div>
          <h2 className="text-xl sm:text-2xl font-serif font-medium text-[#141413] mb-2">
            Remove a company domain, delete an inquiry, or request a DPA
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
            Sales Autonomy indexes public operating companies—never personal emails, mobile numbers,
            or consumer profiles. We verify domain ownership on every request to prevent abuse and
            complete approved removals within 2 business days. You can also email{" "}
            <a
              href="mailto:privacy@salesautonomy.com"
              className="text-[#2e6f40] font-medium underline underline-offset-4"
            >
              privacy@salesautonomy.com
            </a>
            .
          </p>

          {submitted ? (
            <div className="p-4 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-xs sm:text-sm text-[#065f46] flex items-start gap-2.5">
              <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
              <div>
                <strong>
                  Request Recorded{requestId ? ` (#${requestId.slice(0, 8)})` : ""}:
                </strong>{" "}
                {autoSuppressed && confirmedDomain ? (
                  <>
                    We added <span className="font-mono">{confirmedDomain}</span> to our active
                    domain suppression list immediately.
                  </>
                ) : (
                  <>
                    We logged your request
                    {confirmedDomain ? (
                      <>
                        {" "}
                        for <span className="font-mono">{confirmedDomain}</span>
                      </>
                    ) : null}
                    .
                  </>
                )}{" "}
                Our privacy team will send written confirmation to{" "}
                <span className="font-mono">{contactEmail}</span> within 2 business days.
              </div>
            </div>
          ) : (
            <form onSubmit={handlePrivacySubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="privacy-name"
                    className="block text-xs font-medium text-[#5c5852] mb-1"
                  >
                    Your Name *
                  </label>
                  <input
                    id="privacy-name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#141413] focus:outline-none focus:border-black/40"
                  />
                </div>
                <div>
                  <label
                    htmlFor="privacy-email"
                    className="block text-xs font-medium text-[#5c5852] mb-1"
                  >
                    Email for Confirmation *
                  </label>
                  <input
                    id="privacy-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#141413] focus:outline-none focus:border-black/40"
                  />
                </div>
                <div>
                  <label
                    htmlFor="privacy-domain"
                    className="block text-xs font-medium text-[#5c5852] mb-1"
                  >
                    Company Domain {requiresDomain ? "*" : "(Optional)"}
                  </label>
                  <input
                    id="privacy-domain"
                    type="text"
                    required={requiresDomain}
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    placeholder="company.com"
                    className="w-full bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#141413] focus:outline-none focus:border-black/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="privacy-type"
                    className="block text-xs font-medium text-[#5c5852] mb-1"
                  >
                    Request Type
                  </label>
                  <select
                    id="privacy-type"
                    value={requestType}
                    onChange={(e) => setRequestType(e.target.value)}
                    className="w-full bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#141413] focus:outline-none focus:border-black/40"
                  >
                    {REQUEST_TYPES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-7">
                  <label
                    htmlFor="privacy-details"
                    className="block text-xs font-medium text-[#5c5852] mb-1"
                  >
                    Optional Notes
                  </label>
                  <input
                    id="privacy-details"
                    type="text"
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Share any specific record ID or correction note"
                    className="w-full bg-[#faf9f5] border border-black/12 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#141413] focus:outline-none focus:border-black/40"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs sm:text-sm text-[#991b1b] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <TurnstileWidget
                action="privacy_request"
                onTokenChange={setTurnstileToken}
                resetCounter={turnstileReset}
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#6b665e]">
                  Prefer email? Write directly to{" "}
                  <a
                    href="mailto:privacy@salesautonomy.com"
                    className="text-[#141413] font-medium underline underline-offset-2"
                  >
                    privacy@salesautonomy.com
                  </a>
                  .
                </p>
                <button
                  type="submit"
                  disabled={submitting || (isTurnstileClientEnabled && !turnstileToken)}
                  className="min-h-[42px] rounded-xl bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] text-xs sm:text-sm font-medium px-5 py-2.5 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{submitting ? "Recording request..." : "Submit Privacy Request"}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Policy Sections */}
        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. What Data We Collect
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Public Company Data:</strong> We collect public government business filings,
              licenses, and permits (such as clinic groups, commercial fleets, contractors, and
              federal vendors). We pair those filings with live company websites, verified domains,
              public team pages, and general buyer titles.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Form Submissions &amp; Diagnostics:</strong> When you{" "}
              <Link
                href="/pilot"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                start a Market Diagnostic
              </Link>
              ,{" "}
              <Link
                href="/dashboard"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                get a sandbox API key
              </Link>
              , or{" "}
              <Link
                href="/partners"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                submit an executive referral
              </Link>
              , we save the name, work email, company domain, and scope notes you submit.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>Ad Measurement (Meta Pixel &amp; Conversions API):</strong> Unless you opt
              out or send a Global Privacy Control signal, we run the Meta Pixel and server-side
              Meta Conversions API (CAPI) to measure our ad campaigns. We share page views,
              conversion events, click IDs (<code className="text-xs font-mono">_fbc</code>/
              <code className="text-xs font-mono">_fbp</code>), browser details, and SHA-256 hashed
              work emails when you submit a form.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Browser Storage:</strong> We also use lightweight browser storage to save
              your opt-out choice and remember dismissed modals without exposing your email in URLs.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. What We Never Store or Resell
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy delivers verified company intelligence—we are not a consumer or
              personal contact broker. Automated checks block any company dataset record containing:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#5c5852] leading-relaxed">
              <li>Personal email lists or private webmail addresses (Gmail, Yahoo, iCloud).</li>
              <li>Personal mobile numbers, home phone numbers, or residential addresses.</li>
              <li>HIPAA Protected Health Information (PHI) or patient medical records.</li>
              <li>Individual doctors (NPI Type-1) or one-person sole proprietors.</li>
              <li>Consumer credit profiles, background checks, or FCRA-regulated reports.</li>
            </ul>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. California CCPA/CPRA, &ldquo;Sharing&rdquo; Opt-Out &amp; Delete Act (DROP)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>CPRA &ldquo;Sharing&rdquo; Disclosure &amp; GPC:</strong> We never sell
              visitor data for money. Under California law (Cal. Civ. Code § 1798.140(ah)), using
              the Meta Pixel and Conversions API counts as &ldquo;sharing&rdquo; for cross-context
              behavioral advertising. We detect and honor browser Global Privacy Control
              (<code className="text-xs font-mono">Sec-GPC: 1</code> and{" "}
              <code className="text-xs font-mono">navigator.globalPrivacyControl</code>) signals
              automatically.
            </p>
            <div className="mb-3">
              <PrivacyChoicesButton className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#f0eee6] hover:bg-[#e5e2d9] border border-black/12 text-xs font-medium text-[#141413] transition-colors cursor-pointer" />
            </div>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              <strong>California Delete Act (SB 362 / DROP) &amp; Public Records Basis:</strong>{" "}
              Under Cal. Civ. Code § 1798.99.80 and § 1798.140(v)(2), our B2B company datasets
              contain public government filings and company websites only—never consumer profiles.
              Any company can still suppress its domain using the form above.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Client-Direct BYOK Workflows:</strong> When clients connect third-party
              contact tools inside their own CRM or Clay workspace, we act strictly as a Service
              Provider under Cal. Civ. Code § 1798.140(ag). See our{" "}
              <Link
                href="/legal/dpa"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Standard B2B DPA
              </Link>{" "}
              for those binding rules.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Subprocessors, Retention &amp; Security
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              See our full vendor list (including Stripe, Meta Platforms, and Cloudflare), security
              practices, and live checks in our{" "}
              <Link
                href="/trust"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Trust &amp; Security Center
              </Link>{" "}
              and{" "}
              <Link
                href="/legal/dpa"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Standard B2B DPA
              </Link>
              .
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Retention:</strong> We delete inquiry records within 2 business days of a
              verified deletion request. When you cancel, we delete your CRM keys right away and
              erase workspace logs within 30 days on request. Contact{" "}
              <a
                href="mailto:privacy@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                privacy@salesautonomy.com
              </a>{" "}
              with any privacy question.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
