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
    "Live automated compliance test results, Zero-PII pure corporate architecture, AES-256-GCM encryption, Postgres RLS isolation, subprocessors, and standard B2B DPA.",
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

const SUBPROCESSORS = [
  {
    vendor: "Supabase (AWS us-east)",
    purpose: "Encrypted Postgres database, Row-Level Security, and private deliverable storage",
    dataTouched: "Corporate account rows, tenant workspace config, AES-256-GCM encrypted CRM tokens",
    posture: "SOC 2 Type II · HIPAA-eligible infra",
  },
  {
    vendor: "Railway",
    purpose: "Production web application and REST/MCP API hosting",
    dataTouched: "Stateless HTTP traffic, tenant API request metadata",
    posture: "SOC 2 Type II · TLS 1.3 enforced",
  },
  {
    vendor: "Resend",
    purpose: "Transactional Monday digests, sample confirmations, and privacy request alerts",
    dataTouched: "Work emails submitted by clients or privacy requesters",
    posture: "SOC 2 Type II · DKIM/SPF/DMARC",
  },
  {
    vendor: "GitHub Actions",
    purpose: "Scheduled weekly sync pipelines and daily automated compliance test runs",
    dataTouched: "Public corporate filings and QA audit JSON summaries (zero client CSV exports stored)",
    posture: "SOC 2 Type II · OIDC build provenance",
  },
  {
    vendor: "OpenRouter (Google Gemini / Perplexity Sonar)",
    purpose: "Public corporate website extraction and business-criteria verification",
    dataTouched: "Public corporate website text only (zero personal PII sent)",
    posture: "Zero-training commercial API routes",
  },
  {
    vendor: "DataForSEO",
    purpose: "Official corporate domain discovery for public-filing entities",
    dataTouched: "Corporate legal names, city, and state from public registries only",
    posture: "B2B domain resolution API",
  },
];

const SIG_LITE_QA = [
  {
    q: "Do you store personal emails, direct mobile phones, or consumer PII?",
    a: "No. Sales Autonomy delivers pure corporate account records only. Every dataset passes an automated adversarial PII gate before storage or delivery.",
  },
  {
    q: "How do you protect client CRM tokens and webhook secrets?",
    a: "We encrypt every HubSpot token, Salesforce OAuth credential, and webhook signing secret at rest with AES-256-GCM using a dedicated server master key. Plaintext tokens never touch logs.",
  },
  {
    q: "How do you isolate customer and agency sub-tenant data?",
    a: "Every private Postgres table runs Row-Level Security with anon and authenticated grants revoked. Every API query enforces tenant_id scoping with SHA-256 hashed header-only API keys.",
  },
  {
    q: "How do you prevent webhook forgery and SSRF attacks?",
    a: "Every outbound webhook carries an HMAC-SHA256 signature with a 300-second anti-replay window. We resolve DNS before dispatch, block private/metadata IP ranges, and disable HTTP redirects.",
  },
  {
    q: "Are you a Consumer Reporting Agency (FCRA) or HIPAA Business Associate?",
    a: "No to both. Our records are strictly Non-FCRA commercial intelligence derived from public registries. We never ingest, store, or transmit patient Protected Health Information (PHI).",
  },
  {
    q: "How does California Delete Act (SB 362 / DROP) apply to Sales Autonomy?",
    a: "Sales Autonomy indexes public corporate entities—not consumer personal profiles—and does not sell consumer personal information. Any company can still suppress its domain immediately via /privacy#opt-out.",
  },
  {
    q: "What is your breach notification and post-cancellation deletion SLA?",
    a: "We notify affected clients within 72 hours of any confirmed security incident affecting client credentials or workspace data. Upon cancellation, we purge stored CRM tokens immediately and delete workspace logs within 30 days on request.",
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
              Trust &amp; Security Center · Continuous Automated Proof · Pure Corporate Data
            </p>
            <h1 className="text-4xl sm:text-5xl font-serif font-medium tracking-tight leading-[1.08] text-[#141413] mb-4">
              Don&apos;t take our word for it. Check our live compliance tests.
            </h1>
            <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed max-w-2xl">
              Most data vendors hide behind vague PDF badges. We prove our Zero-PII rules,
              AES-256-GCM vault, Postgres tenant isolation, and SSRF blocks with automated tests
              and cryptographically signed results.
            </p>
          </div>

          <div className="lg:col-span-4 bg-white border border-black/12 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#5c5852]">
                Live Attestation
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
                <span>{allPassed ? "All Gates Passing" : "Verification Pending"}</span>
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
            01 · Automated Verification Suites
          </p>
          <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-2">
            Five adversarial test suites run on every release.
          </h2>
          <p className="text-sm sm:text-base text-[#5c5852] leading-relaxed">
            Each check runs in CI with zero manual editing. A single failed check blocks deployment
            and flips the status badge above.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {suites.map((suite) => (
            <div
              key={suite.id}
              className="bg-white border border-black/10 rounded-2xl p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03)] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-mono text-[11px] text-[#6b665e]">{suite.id}</span>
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
                  {suite.name}
                </h3>
                <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">{suite.claim}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-black/6 text-[11px] font-mono text-[#6b665e]">
                Runtime: {suite.duration_ms}ms
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Security & Privacy Architecture */}
      <section className="py-16 bg-[#f0eee6]/55 border-b border-black/10">
        <div className="max-w-6xl mx-auto px-6">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              02 · Security &amp; Regulatory Architecture
            </p>
            <h2 className="text-3xl font-serif font-medium tracking-tight text-[#141413] mb-2">
              Built to minimize liability by design.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <ShieldCheck className="w-4 h-4" />
                Zero Personal PII &amp; California DROP Posture
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Pure corporate entities—not a consumer data broker
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-3">
                We collect public federal, state, and municipal filings for operating companies
                under 17 U.S.C. § 105 and Cal. Civ. Code § 1798.140(v)(2). We never store or sell
                personal emails, private mobile numbers, home addresses, or consumer profiles.
              </p>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Any business can suppress its corporate domain from future builds immediately on our{" "}
                <Link
                  href="/privacy#opt-out"
                  className="text-[#2e6f40] font-medium underline underline-offset-4"
                >
                  Privacy &amp; Domain Suppression Portal
                </Link>
                .
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <Lock className="w-4 h-4" />
                Encryption, RLS &amp; Webhook Defense
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Database-enforced tenant boundaries
              </h3>
              <ul className="space-y-2 text-sm text-[#5c5852]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>AES-256-GCM Vault:</strong> Encrypts CRM OAuth tokens and webhook
                    secrets with a dedicated master key.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Strict Postgres RLS:</strong> Revokes anon and authenticated access on
                    all private sync, vault, and suppression tables.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>HMAC-SHA256 &amp; SSRF Blocks:</strong> Signs webhooks with 300s replay
                    protection, blocks private/metadata IPs, and rejects HTTP redirects.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Header-Only API Keys:</strong> Stores SHA-256 hashes only and rejects{" "}
                    <code className="font-mono text-xs">?api_key=</code> query parameters.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                  <span>
                    <strong>Strict Nonce CSP &amp; Zero Public Tables:</strong> Every page ships a
                    per-request cryptographic nonce CSP (<code className="font-mono text-xs">strict-dynamic</code>)
                    and every Postgres table blocks <code className="font-mono text-xs">anon</code>{" "}
                    and <code className="font-mono text-xs">authenticated</code> queries.
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] mb-3">
                <FileText className="w-4 h-4" />
                Non-FCRA &amp; HIPAA Non-BAA Boundary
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
                encrypted CRM credentials immediately and delete workspace logs within 30 days on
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
              04 · Procurement &amp; InfoSec Q&amp;A (SIG-Lite Summary)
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
                    <span>Standard B2B DPA</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy#opt-out"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Domain Opt-Out &amp; DSR Portal</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/accuracy"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>4-Gate Accuracy Methodology</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terms"
                    className="flex items-center justify-between p-3 rounded-xl bg-white border border-black/8 hover:border-black/25 text-[#141413] font-medium transition-colors"
                  >
                    <span>Terms &amp; Data License</span>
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
                    <span>Refund &amp; Delivery Guarantee</span>
                    <ArrowRight className="w-4 h-4 text-[#2e6f40]" />
                  </Link>
                </li>
              </ul>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-6">
              <div className="text-xs font-medium text-[#2e6f40] mb-1.5">
                Audit Real Data Free
              </div>
              <p className="text-sm text-[#5c5852] leading-relaxed mb-4">
                Test 50 verified corporate accounts from your target market with source links before
                signing a contract.
              </p>
              <Link
                href="/pilot"
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Get 50 Free Sample Accounts</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
