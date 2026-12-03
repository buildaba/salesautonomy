import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Standard B2B Data Processing Addendum (DPA) — Sales Autonomy",
  description:
    "Viewable and printable standard B2B Data Processing Addendum covering workspace metadata, encrypted CRM tokens, subprocessors, 72-hour breach notice, and 30-day deletion.",
};

export default function DPAPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="pb-10 mb-10 border-b border-black/10">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            Data Processing Addendum · Company Data Only · Zero Consumer Data
          </p>
          <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight text-[#141413] mb-3">
            Standard B2B Data Processing Addendum (DPA)
          </h1>
          <p className="text-sm text-[#6b665e]">
            Effective Date: December 3, 2026 · Counter-signed PDF copy available via{" "}
            <a
              href="mailto:legal@salesautonomy.com"
              className="text-[#2e6f40] font-medium underline underline-offset-4"
            >
              legal@salesautonomy.com
            </a>
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              1. Scope &amp; Company-Only Data Boundary
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              This Data Processing Addendum (&ldquo;DPA&rdquo;) forms part of the Sales Autonomy{" "}
              <Link
                href="/terms"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Terms of Service
              </Link>{" "}
              between Sales Autonomy LLC (&ldquo;Processor&rdquo; or &ldquo;Vendor&rdquo;) and
              Customer (&ldquo;Controller&rdquo;).
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Sales Autonomy delivers verified company datasets sourced from public government
              filings and live company websites. We never store or process consumer personal data,
              personal emails, mobile phones, or patient health data (PHI). This DPA covers the
              limited work-contact details needed to run your workspace (team work emails, billing
              contacts, API logs, and encrypted CRM or webhook keys).
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Technical &amp; Organizational Security Measures
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-[#5c5852] leading-relaxed">
              <li>
                <strong>Encryption:</strong> We protect all network traffic with TLS 1.2/1.3. We
                encrypt stored HubSpot, Salesforce, and webhook keys with AES-256 encryption and
                hash all API keys before storage.
              </li>
              <li>
                <strong>Workspace Isolation:</strong> Database-level access controls keep every
                customer and agency client workspace strictly separated across all tables and APIs.
              </li>
              <li>
                <strong>Automated Security Checks:</strong> Automated tests verify our privacy
                filters, encryption, signed webhooks, and network protections before every release.
                Live results are published in our{" "}
                <Link
                  href="/trust"
                  className="text-[#2e6f40] font-medium underline underline-offset-4"
                >
                  Trust Center
                </Link>
                .
              </li>
            </ul>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              3. Authorized Subprocessors
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Customer authorizes Sales Autonomy to use the vendors in our public{" "}
              <Link
                href="/trust#subprocessors"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Subprocessor Registry
              </Link>
              . Current subprocessors include Supabase, Railway, Resend, GitHub Actions, OpenRouter,
              and DataForSEO. We maintain written privacy terms with each vendor and give 30
              days&apos; notice before adding a new subprocessor.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Security Incident Notification (72-Hour SLA)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Sales Autonomy will notify Customer without delay—and within{" "}
              <strong>72 hours</strong>—after confirming a security breach affecting your workspace
              data or stored CRM keys. Our notice covers affected records, containment steps, and
              recommended next steps.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. Deletion on Termination &amp; International Transfers
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              When you cancel or request deletion in writing, we delete your encrypted CRM and
              webhook keys right away. We erase workspace settings and API logs within{" "}
              <strong>30 calendar days</strong>, keeping only billing records required by tax law.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Need EU Standard Contractual Clauses (2021/914) or the UK IDTA? Email{" "}
              <a
                href="mailto:legal@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                legal@salesautonomy.com
              </a>{" "}
              for a signed copy within 2 business days.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
