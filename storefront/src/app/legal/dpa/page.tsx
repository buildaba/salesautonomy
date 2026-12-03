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
            Data Processing Addendum · Pure Corporate Data · Zero Consumer PII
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
              1. Scope &amp; Pure Corporate Data Boundary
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
              Sales Autonomy delivers pure corporate account datasets sourced from public
              government registries and live company websites. We do not ingest, store, or process
              consumer personal data, personal emails, mobile phones, or HIPAA Protected Health
              Information (PHI). This DPA governs limited business-contact metadata required to
              operate Customer&apos;s workspace (team member work emails, billing contacts, API
              audit logs, and encrypted CRM/webhook tokens).
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              2. Technical &amp; Organizational Security Measures
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm text-[#5c5852] leading-relaxed">
              <li>
                <strong>Encryption in Transit &amp; at Rest:</strong> TLS 1.2/1.3 for all network
                traffic; AES-256-GCM application-layer encryption for stored HubSpot, Salesforce,
                and webhook credentials; SHA-256 hashing for API keys and one-time connect tokens.
              </li>
              <li>
                <strong>Logical Multi-Tenant Isolation:</strong> Postgres Row-Level Security (RLS)
                and strict per-tenant <code className="font-mono text-xs">tenant_id</code> scoping
                across all private tables, APIs, and Agency Partner sub-tenants.
              </li>
              <li>
                <strong>Automated Compliance Verification:</strong> Continuous CI tests verify
                Zero-PII output gates, cryptographic integrity, HMAC-SHA256 webhook signing, and
                SSRF protections. Live verification results are published on our{" "}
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
              Customer grants general authorization for Sales Autonomy to engage the subprocessors
              listed in our public{" "}
              <Link
                href="/trust#subprocessors"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                Subprocessor Registry
              </Link>{" "}
              (Supabase, Railway, Resend, GitHub Actions, OpenRouter, and DataForSEO). We maintain
              written data-protection obligations with each subprocessor and give 30 days&apos;
              advance notice before adding a new subprocessor.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              4. Security Incident Notification (72-Hour SLA)
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Sales Autonomy will notify Customer without undue delay—and no later than{" "}
              <strong>72 hours</strong>—after confirming a security breach affecting Customer&apos;s
              workspace data or stored CRM credentials. Notice includes the scope of affected
              records, containment steps taken, and recommended remediation actions.
            </p>
          </div>

          <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
            <h2 className="text-lg font-serif font-medium text-[#141413] mb-2">
              5. Deletion on Termination &amp; International Transfers
            </h2>
            <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
              Upon Customer&apos;s written termination or deletion request, Sales Autonomy revokes
              and purges encrypted CRM/webhook credentials immediately and deletes residual
              workspace configuration and API logs within <strong>30 calendar days</strong>, except
              minimal billing invoices required by tax law.
            </p>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              For EU, EEA, UK, or Swiss customers requiring EU Standard Contractual Clauses
              (2021/914) or the UK IDTA, email{" "}
              <a
                href="mailto:legal@salesautonomy.com"
                className="text-[#2e6f40] font-medium underline underline-offset-4"
              >
                legal@salesautonomy.com
              </a>{" "}
              for a countersigned copy within 2 business days.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
