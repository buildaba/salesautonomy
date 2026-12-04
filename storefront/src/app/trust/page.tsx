import type { Metadata } from "next";
import Link from "next/link";
import {
  Check,
  ShieldCheck,
  Lock,
  FileText,
  Server,
  KeyRound,
  ArrowRight,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import attestation from "@/lib/trust-attestation.json";

export const metadata: Metadata = {
  title: "Trust & Security Center — Sales Autonomy",
  description:
    "Live automated security checks, company-only data rules, CCPA § 1798.140(ag) BYOK service-provider terms, AES-256 encryption, subprocessor registry, and standard B2B DPA.",
};

interface SuiteResult {
  id: string;
  name: string;
  claim: string;
  passed: boolean;
  tests_total: number;
  tests_passed: number;
  duration_ms: number;
}

const SUITE_DISPLAY: Record<string, { label: string; title: string; summary: string }> = {
  "suite-01-zero-pii": {
    label: "Check 01 · Privacy",
    title: "Zero Personal Data Filter",
    summary:
      "Blocks personal emails, mobile phones, home addresses, and opted-out domains before we save or deliver any record.",
  },
  "suite-02-crypto-ssrf": {
    label: "Check 02 · Encryption",
    title: "Encrypted Keys & Signed Webhooks",
    summary:
      "Verifies AES-256 encryption for stored CRM tokens, signed webhook checks, and blocks against unsafe webhook redirects.",
  },
  "suite-03-rls-isolation": {
    label: "Check 03 · Isolation",
    title: "Isolated Client Workspaces",
    summary:
      "Confirms every client lives in a locked workspace with private file storage and strict API key checks.",
  },
  "suite-04-headers-auth": {
    label: "Check 04 · Web Security",
    title: "Security Headers & Safe API Keys",
    summary:
      "Checks strict browser security headers, header-only API key rules, and fail-closed privacy request handling.",
  },
  "suite-05-provenance-crm": {
    label: "Check 05 · Data Safety",
    title: "Source Proof & Safe CRM Sync",
    summary:
      "Confirms official filings outrank open-web lookups, weekly updates stay accurate, and CRM syncs never overwrite rep notes.",
  },
  "suite-06-anti-scraping-abuse": {
    label: "Check 06 · Abuse Defense",
    title: "Rate Limits & Abuse Protection",
    summary:
      "Verifies rate limits, Turnstile spam checks on public forms, CSV formula safety, and strict sandbox row caps.",
  },
};

const SUBPROCESSORS = [
  {
    vendor: "Supabase (AWS us-east)",
    purpose: "Encrypted database, isolated client workspaces, and private file storage",
    dataTouched: "Company records, workspace settings, and AES-256 encrypted CRM tokens",
    posture: "SOC 2 Type II",
  },
  {
    vendor: "Railway",
    purpose: "Production web app and REST/MCP API hosting",
    dataTouched: "Web traffic and workspace API request metadata",
    posture: "SOC 2 Type II · TLS 1.3",
  },
  {
    vendor: "Stripe",
    purpose: "Payment processing and invoicing for Diagnostics, Pilots, and Managed SOWs",
    dataTouched: "Billing contact name, work email, and tokenized payment details",
    posture: "PCI-DSS Level 1 · SOC 2 Type II",
  },
  {
    vendor: "Meta Platforms",
    purpose: "Website ad measurement and Conversions API (subject to GPC and opt-out)",
    dataTouched: "Page events, click IDs (_fbc/_fbp), and SHA-256 hashed work emails when opted in",
    posture: "CPRA Opt-Out & GPC Honored",
  },
  {
    vendor: "Cloudflare",
    purpose: "Bot protection (Cloudflare Turnstile) on public intake forms",
    dataTouched: "Request integrity signals and short-lived challenge tokens",
    posture: "SOC 2 Type II · ISO 27001",
  },
  {
    vendor: "Resend",
    purpose: "Monday update summaries, diagnostic confirmations, and privacy alerts",
    dataTouched: "Work emails submitted by clients or privacy requesters",
    posture: "SOC 2 Type II · DKIM/SPF/DMARC",
  },
  {
    vendor: "GitHub Actions",
    purpose: "Scheduled weekly updates and daily automated security checks",
    dataTouched: "Public business filings and test summaries (never stores client exports)",
    posture: "SOC 2 Type II",
  },
  {
    vendor: "OpenRouter (Google Gemini / Perplexity Sonar)",
    purpose: "Public company website reading and buyer-criteria checks",
    dataTouched: "Public company website text only (zero personal data sent)",
    posture: "Commercial API (no model training)",
  },
  {
    vendor: "DataForSEO",
    purpose: "Official company website discovery for public-filing records",
    dataTouched: "Company legal names, city, and state from public filings only",
    posture: "B2B domain lookup API",
  },
];

const SIG_LITE_QA = [
  {
    q: "Do you store personal emails, mobile phones, or consumer data?",
    a: "No. We deliver verified company records only. Automated checks strip personal data before we save or deliver any record.",
  },
  {
    q: "How do client-direct BYOK enrichment workflows stay compliant under CCPA?",
    a: "All BYOK contact tools run strictly inside your own CRM or Clay workspace. Under Cal. Civ. Code § 1798.140(ag), we act solely as your Service Provider with zero SA-hosted contact storage and zero cross-client reuse.",
  },
  {
    q: "How do you protect client CRM tokens and webhook secrets?",
    a: "We encrypt every HubSpot, Salesforce, and webhook key at rest using AES-256 encryption with a dedicated master key. Unencrypted keys never appear in our logs.",
  },
  {
    q: "How do you keep client workspaces isolated?",
    a: "Every client lives in a locked workspace enforced at the database level. Every API request checks your private hashed key and returns only your records.",
  },
  {
    q: "How do you keep webhooks secure?",
    a: "Every webhook carries a signed, time-limited verification code valid for 5 minutes. We also block private network targets and HTTP redirects.",
  },
  {
    q: "Are you a Consumer Reporting Agency (FCRA) or HIPAA Business Associate?",
    a: "No to both. Our records come from public business filings and cannot serve credit, hiring, housing, or insurance decisions. We never handle patient health data (PHI).",
  },
  {
    q: "How does the California Delete Act (SB 362 / DROP) and GPC apply?",
    a: "Our company datasets index public operating businesses—never consumer profiles. For website ad measurement, we honor browser Global Privacy Control (GPC) automatically and provide an instant opt-out toggle.",
  },
  {
    q: "What is your incident notice and cancellation deletion timeline?",
    a: "We notify affected clients within 72 hours of any confirmed security incident. When you cancel, we delete your CRM keys right away and erase workspace logs within 30 days on request.",
  },
];

export default function TrustCenterPage() {
  const suites = (attestation.suites || []) as SuiteResult[];
  const allPassed =
    attestation.status === "passed" &&
    attestation.total_tests > 0 &&
    attestation.failed_tests === 0;

  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24">
      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pb-14 border-b border-black/10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8">
            <p className="text-xs font-medium text-[#2e6f40] mb-3">
              Trust &amp; Security · Live Automated Checks · Company Data Only
            </p>
            <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight leading-[1.08] text-[#141413] mb-4">
              Don&apos;t take our word for it. Check our live security tests.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-2xl">
              Most data vendors hide behind static badges. We run live automated checks on our
              privacy rules, encryption, and workspace isolation—and publish signed results.
            </p>
          </div>

          <div className="lg:col-span-4 bg-white border border-black/12 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#5c5852]">
                Live Security Status
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                  allPassed
                    ? "bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]"
                    : "bg-[#fefce8] text-[#854d0e] border border-[#fde68a]"
                }`}
              >
                {allPassed ? (
                  <Check className="w-3.5 h-3.5 text-[#2e6f40]" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                <span>{allPassed ? "All Checks Passing" : "Verification Pending"}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-3 rounded-xl bg-[#faf9f5] border border-black/8">
                <div className="text-2xl font-serif font-medium text-[#141413]">
                  {attestation.passed_tests}/{attestation.total_tests}
                </div>
                <div className="text-[11px] text-[#5c5852]">Checks Passed</div>
              </div>
              <div className="p-3 rounded-xl bg-[#faf9f5] border border-black/8">
                <div className="text-2xl font-serif font-medium text-[#2e6f40]">
                  {attestation.aggregate_pass_rate}%
                </div>
                <div className="text-[11px] text-[#5c5852]">Pass Rate</div>
              </div>
            </div>

            <dl className="space-y-1.5 text-xs text-[#5c5852] border-t border-black/8 pt-3 mb-4">
              <div className="flex justify-between gap-2">
                <dt>Last Verified</dt>
                <dd className="font-mono text-[#141413]">
                  {String(attestation.audited_at).slice(0, 19).replace("T", " ")}Z
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Commit SHA</dt>
                <dd className="font-mono text-[#141413]">
                  {String(attestation.git_sha || "local").slice(0, 10)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Payload SHA-256</dt>
                <dd className="font-mono text-[#141413]">
                  {attestation.payload_sha256
                    ? `${String(attestation.payload_sha256).slice(0, 12)}…`
                    : "pending"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Signature</dt>
                <dd className="font-mono text-[#2e6f40]">
                  {attestation.signature_base64 ? "Ed25519 Signed" : "Unsigned"}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2 text-xs">
              <a
                href="/api/trust/attestation"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#141413] text-[#faf9f5] hover:bg-[#2a2927] font-medium transition-colors"
              >
                <span>Raw JSON</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/.well-known/salesautonomy-trust.pub"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#faf9f5] border border-black/14 text-[#141413] hover:bg-[#f0eee6] font-medium transition-colors"
              >
                <span>Public Key</span>
                <KeyRound className="w-3 h-3" />
              </a>
              <a
                href="/api/health"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#faf9f5] border border-black/14 text-[#141413] hover:bg-[#f0eee6] font-medium transition-colors"
              >
                <span>System Status</span>
              </a>
              <a
                href="https://developer.mozilla.org/en-US/observatory/analyze?host=www.salesautonomy.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] hover:bg-[#d1fae5] font-medium transition-colors"
              >
                <span>Mozilla Observatory</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Automated Compliance Suites */}
      <section className="max-w-6xl mx-auto px-6 py-16 border-b border-black/10">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">
            01 · Live Automated Security Checks
          </p>
          <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-2">
            {suites.length} automated security suites run before every update.
          </h2>
          <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
            Every test runs automatically before we ship any change. If even one check fails, the
            release stops and the status badge above flips.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {suites.map((suite) => {
            const display = SUITE_DISPLAY[suite.id];
            return (
              <div
                key={suite.id}
                className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-medium text-[#2e6f40]">
                      {display?.label || "Automated Check"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                        suite.passed
                          ? "bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]"
                          : "bg-[#fef2f2] text-[#991b1b] border border-[#fecaca]"
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>
                        {suite.tests_passed}/{suite.tests_total} passed
                      </span>
                    </span>
                  </div>
                  <h3 className="text-lg font-serif font-medium text-[#141413] mb-2">
                    {display?.title || suite.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
                    {display?.summary || suite.claim}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Security & Privacy Architecture */}
      <section className="py-16 bg-[#f0eee6]/55 border-b border-black/10">
        <div className="max-w-6xl mx-auto px-6">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              02 · Security &amp; Privacy Controls
            </p>
            <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-2">
              Built to protect your team from data risk.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <ShieldCheck className="w-4 h-4" />
                Company Data Only &amp; California DROP
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Public company records—not a consumer data broker
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
                We collect public federal, state, and city filings for operating companies under 17
                U.S.C. § 105 and Cal. Civ. Code § 1798.140(v)(2). We never store or sell personal
                emails, mobile numbers, home addresses, or consumer profiles.
              </p>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Any business can request domain removal from future builds anytime on our{" "}
                <Link
                  href="/privacy#opt-out"
                  className="text-[#2e6f40] font-medium underline underline-offset-4"
                >
                  Privacy &amp; Domain Opt-Out Portal
                </Link>
                . We verify ownership and complete removals within 2 business days.
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <Lock className="w-4 h-4" />
                Encryption, Workspaces &amp; Webhooks
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Locked boundaries around every client workspace
              </h3>
              <ul className="space-y-2 text-sm text-[#5c5852]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Encrypted CRM Keys:</strong> We encrypt HubSpot, Salesforce, and webhook
                    keys at rest with AES-256 encryption.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Locked Client Workspaces:</strong> Database access controls keep every
                    client workspace separated with zero public tables.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Signed Webhooks:</strong> Every webhook includes a 5-minute signed
                    check and blocks unsafe private-network redirects.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Private API Keys:</strong> We hash every key before storage and accept
                    keys in request headers only—never in URLs.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Strict Browser Protection:</strong> Every page ships strict per-request
                    CSP headers to block injected scripts and clickjacking.
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-white border border-[#2e6f40]/25 rounded-2xl p-6 sm:p-7 md:col-span-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <FileText className="w-4 h-4" />
                CCPA § 1798.140(ag) Service-Provider Addendum · Client-Direct BYOK
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Clear service-provider guardrails for client-direct BYOK enrichment
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-4 max-w-3xl">
                When clients connect their own contact-enrichment keys inside their CRM or Clay
                workspace, Sales Autonomy operates strictly as a Service Provider under Cal. Civ.
                Code § 1798.140(ag).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-[#141413]">
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="font-semibold mb-1">Written Instructions Only</div>
                  <p className="text-[#5c5852] leading-relaxed">
                    We configure BYOK steps solely under your signed SOW scope.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="font-semibold mb-1">Zero SA Contact Storage</div>
                  <p className="text-[#5c5852] leading-relaxed">
                    Enriched contacts stay inside your CRM or Clay—never on our servers.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="font-semibold mb-1">Zero Cross-Client Reuse</div>
                  <p className="text-[#5c5852] leading-relaxed">
                    We never share, pool, or resell data across client workspaces.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="font-semibold mb-1">Zero Patient PHI</div>
                  <p className="text-[#5c5852] leading-relaxed">
                    We index public clinic groups only and never touch clinical records.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <FileText className="w-4 h-4" />
                Non-FCRA &amp; Healthcare Scope
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Clear regulatory scope for healthcare and enterprise buyers
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
                Sales Autonomy is <strong>not</strong> a Consumer Reporting Agency under the Fair
                Credit Reporting Act (15 U.S.C. § 1681). Do not use our records for credit,
                employment, insurance, or housing decisions.
              </p>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                For healthcare verticals, we index public CMS Type-2 clinic organizations only—zero
                patient PHI and zero clinical records. Sales Autonomy does not act as a HIPAA
                Business Associate.
              </p>
            </div>

            <div
              id="disclosure"
              className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <Server className="w-4 h-4" />
                Incident Response, Retention &amp; Disclosure
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                72-hour incident SLA and responsible disclosure
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
                We notify affected clients within <strong>72 hours</strong> of any confirmed breach
                involving client credentials or workspace records. When a client cancels, we purge
                encrypted CRM credentials right away and delete workspace logs within 30 days on
                request.
              </p>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Found a security issue? Email{" "}
                <a
                  href="mailto:security@salesautonomy.com"
                  className="text-[#2e6f40] font-medium underline underline-offset-4"
                >
                  security@salesautonomy.com
                </a>{" "}
                or read our RFC 9116{" "}
                <a
                  href="/.well-known/security.txt"
                  className="text-[#2e6f40] font-medium underline underline-offset-4"
                >
                  /.well-known/security.txt
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Subprocessor Registry */}
      <section id="subprocessors" className="max-w-6xl mx-auto px-6 py-16 border-b border-black/10">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">
            03 · Public Subprocessor Registry
          </p>
          <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-2">
            Every third-party vendor in our stack.
          </h2>
          <p className="text-sm text-[#5c5852] leading-relaxed">
            Email{" "}
            <a
              href="mailto:privacy@salesautonomy.com"
              className="text-[#2e6f40] font-medium underline underline-offset-4"
            >
              privacy@salesautonomy.com
            </a>{" "}
            to receive 30-day advance email notice before we add a new subprocessor.
          </p>
        </div>

        <div className="bg-white border border-black/10 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-[#faf9f5] border-b border-black/10 text-xs text-[#5c5852]">
                <tr>
                  <th className="py-3.5 px-5 font-medium">Vendor</th>
                  <th className="py-3.5 px-5 font-medium">Role</th>
                  <th className="py-3.5 px-5 font-medium">Data Touched</th>
                  <th className="py-3.5 px-5 font-medium">Security Posture</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/8">
                {SUBPROCESSORS.map((sp) => (
                  <tr key={sp.vendor} className="hover:bg-[#faf9f5]/60">
                    <td className="py-3.5 px-5 font-medium text-[#141413] whitespace-nowrap">
                      {sp.vendor}
                    </td>
                    <td className="py-3.5 px-5 text-[#5c5852]">{sp.purpose}</td>
                    <td className="py-3.5 px-5 text-[#5c5852]">{sp.dataTouched}</td>
                    <td className="py-3.5 px-5 text-xs font-medium text-[#2e6f40] whitespace-nowrap">
                      {sp.posture}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 4: Instant SIG-Lite Security Q&A & Legal Docs */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-8">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              04 · Security &amp; Legal Q&amp;A
            </p>
            <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-6">
              Fast answers for legal and security reviews.
            </h2>

            <div className="space-y-4">
              {SIG_LITE_QA.map((item) => (
                <div
                  key={item.q}
                  className="bg-white border border-black/10 rounded-2xl p-5 sm:p-6"
                >
                  <h3 className="text-base font-medium text-[#141413] mb-1.5">{item.q}</h3>
                  <p className="text-sm text-[#5c5852] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div className="bg-[#f0eee6] border border-black/12 rounded-2xl p-6">
              <div className="text-xs font-medium text-[#2e6f40] mb-2">
                Compliance Documents
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-4">
                Ready for legal sign-off
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/legal/dpa"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Standard B2B DPA &amp; CCPA Addendum</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy#opt-out"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Domain Opt-Out &amp; Privacy Portal</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/accuracy"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>4-Check Data Accuracy Guide</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terms"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Terms &amp; Integrated Services SOW</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/legal/aup"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Acceptable Use Policy</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/legal/refund"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Refund &amp; Deliverable Guarantee</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
              </ul>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6">
              <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
                Executive Market Diagnostic
              </div>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-4">
                See every verified parent account, signal gap, and public source link in your
                market within 7 days—100% credited to your 90-Day Pilot.
              </p>
              <Link
                href="/pilot"
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Start Your Market Diagnostic</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
