"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShieldCheck, Check, Mail, AlertCircle } from "lucide-react";

const REQUEST_TYPES = [
  "Remove or correct my company domain",
  "Delete my prior sample or website inquiry",
  "Request a Data Processing Addendum (DPA)",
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePrivacySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    const summary = [
      `[PRIVACY / SUPPRESSION REQUEST]`,
      `Request Type: ${requestType}`,
      `Domain: ${companyWebsite.trim()}`,
      details.trim()
        ? `Details: ${details.trim()}`
        : "Details: Please process this privacy or suppression request and confirm by email.",
    ].join("\n");

    try {
      const res = await fetch("/api/sample-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: contactName.trim() || "Privacy Request",
          contactEmail: contactEmail.trim(),
          companyWebsite: companyWebsite.trim(),
          isAgency: false,
          projectOption: "Privacy & Domain Suppression Request",
          targetBuyers: summary,
          deliveryMethod: "Privacy Email Confirmation",
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requestId?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMessage(
          data.error ||
            "We could not log that request. Check your details or email privacy@salesautonomy.com directly."
        );
        return;
      }

      setRequestId(data.requestId || null);
      setSubmitted(true);
    } catch {
      setErrorMessage(
        "We could not connect to the server. Try again or email privacy@salesautonomy.com directly."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Pure Corporate Data · Zero Personal PII Stored · Direct Privacy Support
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Privacy Policy &amp; Data Request Portal
          </h1>
          <p className="text-sm text-[#6b665e]">Last Updated: December 3, 2026</p>
        </div>

        {/* Verified Privacy & Corporate Domain Suppression Form */}
        <div
          id="opt-out"
          className="bg-white border border-black/12 rounded-2xl p-6 sm:p-8 mb-10 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#2e6f40] mb-2">
            <ShieldCheck className="w-4 h-4" />
            Corporate Domain Suppression &amp; Inquiry Deletion
          </div>
          <h2 className="text-xl sm:text-2xl font-serif font-medium text-[#141413] mb-2">
            Request a company correction, domain suppression, or inquiry deletion
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed mb-5">
            Sales Autonomy indexes public corporate entities—never personal contact emails, mobile
            numbers, or consumer profiles. If you want us to delete a prior inquiry you submitted on{" "}
            <Link
              href="/pilot"
              className="text-[#2e6f40] font-medium underline underline-offset-4"
            >
              /pilot
            </Link>{" "}
            or suppress a corporate domain from future builds, submit this form or email{" "}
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
                <strong>Request Logged{requestId ? ` (#${requestId.slice(0, 8)})` : ""}:</strong> We
                received your request for <span className="font-mono">{companyWebsite}</span>. Our
                team reviews every privacy request manually and confirms completion to{" "}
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
                    Work Email *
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
                    Company Domain *
                  </label>
                  <input
                    id="privacy-domain"
                    type="text"
                    required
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
                  disabled={submitting}
                  className="min-h-[42px] rounded-xl bg-[#141413] hover:bg-[#2a2927] disabled:opacity-60 text-[#faf9f5] text-xs sm:text-sm font-medium px-5 py-2.5 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{submitting ? "Sending request..." : "Submit Privacy Request"}</span>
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
              <strong>Public Corporate Entity Data:</strong> We collect public federal, state, and
              city business filings (including CMS Type-2 organization records, FMCSA commercial
              fleets, OSHA inspections, EPA facility logs, SAM.gov entities, state licenses, and
              commercial permits). We pair these filings with live public company websites, verified
              business domains, public team page URLs, and general buyer role titles.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              <strong>Visitor Inquiries:</strong> When you request 50 free sample accounts on{" "}
              <Link
                href="/pilot"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                /pilot
              </Link>{" "}
              or email us, we collect the name, work email, company website, and market brief you
              choose to send.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. What We Never Store or Resell
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Sales Autonomy is a pure corporate database builder—not a consumer or personal contact
              data broker. We never build, store, or resell:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#5c5852] leading-relaxed">
              <li>Personal contact email lists or private webmail addresses (Gmail, Yahoo, iCloud).</li>
              <li>Personal mobile phone numbers, home phone numbers, or residential addresses.</li>
              <li>HIPAA Protected Health Information (PHI) or patient medical records.</li>
              <li>Individual clinician NPI Type-1 records or single-truck sole proprietors.</li>
              <li>Consumer credit profiles, background checks, or FCRA-regulated reports.</li>
            </ul>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. How We Use Visitor &amp; Client Information
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              We use sample request submissions solely to prepare your 50 free sample accounts and
              follow up on your project. We never sell or rent visitor contact details.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              For active clients, we store isolated tenant configuration, encrypted CRM/webhook
              credentials (AES-256-GCM), billing records, and API/MCP access logs needed to run
              weekly syncs securely.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Security, Tenant Isolation &amp; Privacy Contact
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Client databases run in encrypted Postgres tables protected by strict Row-Level
              Security (RLS) and per-tenant API keys passed via headers only. You may request access
              to, correction of, or deletion of your inquiry data at any time by emailing{" "}
              <a
                href="mailto:privacy@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                privacy@salesautonomy.com
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
