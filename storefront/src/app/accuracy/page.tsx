import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, AlertTriangle } from "lucide-react";

export const metadata: Metadata = {
  title: "Data Accuracy, GAO/OIG Audits & Pure Corporate Standards — Sales Autonomy",
  description:
    "Raw public datasets carry a 40%–48% error rate on self-reported fields. See how our 4-Gate verification pipeline builds clean, source-linked corporate databases.",
};

const GAO_OIG_AUDIT_TABLE = [
  {
    agency: "CMS NPPES & Care Compare",
    auditFinding:
      "HHS-OIG audits found 48% of self-reported provider addresses were inaccurate and 67% of nursing facilities had reporting gaps.",
    whatRots:
      "Self-reported practice mailing addresses, disconnected call-center phones, and outsourced billing firms listed on raw forms.",
    whatWeTrust:
      "Organization NPI-2 entity records, FDA 510(k) clearances, and state clinic licenses cross-checked against each group's live website today.",
  },
  {
    agency: "DOL Form 5500 & H-1B LCA",
    auditFinding:
      "DOL-OIG and GAO audits documented a 7 to 9.5 month Form 5500 lag plus PEO holding-trust confusion and outside CPA signers.",
    whatRots:
      "Holding-trust mailing addresses, third-party CPA signers, and stale single-year headcount estimates.",
    whatWeTrust:
      "9-digit IRS EIN corporate spines and audited benefit schedules paired with current operational filings and live company websites.",
  },
  {
    agency: "U.S. DOT FMCSA (MCS-150 vs. L&I)",
    auditFinding:
      "DOT-OIG audits found self-reported MCS-150 truck counts go stale for up to 24 months and mix in single-truck permit runners.",
    whatRots:
      "Biennial self-reported vehicle guesses, third-party permit-runner webmail accounts, and inactive 1-truck operators.",
    whatWeTrust:
      "Underwriter-filed Form BMC-35 and BMC-91X insurance filings plus active weigh-station inspection records on 15–500+ truck commercial fleets.",
  },
  {
    agency: "SAM.gov & USAspending",
    auditFinding:
      "GAO procurement audits flagged virtual-office addresses, registered agents, and dormant shell registrants in raw SAM downloads.",
    whatRots:
      "Registered-agent mailing addresses, unverified size claims, and inactive registrations with zero contract awards.",
    whatWeTrust:
      "12-character UEI corporate records, verified entity domains, and expiration dates strictly paired with active USAspending awards.",
  },
  {
    agency: "OSHA, EPA, SBA & City Permits",
    auditFinding:
      "City permits and commercial loans routinely list single-purpose real estate LLCs ('1200 Main St LLC') or outside architects.",
    whatRots:
      "Raw permit shell LLC names and third-party expediter or engineering firm addresses.",
    whatWeTrust:
      "Federal OSHA inspection dates, bank-underwritten SBA 504 approvals, and state-licensed contractors matched by parcel address back to the operating company.",
  },
];

export default function AccuracyPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24">
      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pb-16 border-b border-black/10">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            GAO &amp; OIG Audit-Informed Engineering · 4 Verification Gates · Pure Corporate Data
          </p>
          <h1 className="text-4xl sm:text-5xl md:text-[3.5rem] font-serif tracking-tight leading-[1.08] text-[#141413] font-medium mb-5">
            Raw public data is up to 48% broken. Here is how we clean it.
          </h1>
          <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
            Anyone can download a government CSV. Federal Inspector General (OIG) and GAO audits
            prove raw self-reported files are full of 9-month lags, real-estate shell LLCs, and
            stale addresses. We isolate <strong>enforced corporate filings</strong>, cross-check live
            company domains, and attach direct source links to every account.
          </p>
        </div>
      </section>

      {/* Section 1: Federal Audit Matrix */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-black/10">
        <div className="mb-12 max-w-3xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">
            01 · The Federal Watchdog Audit Matrix (GAO &amp; OIG Findings)
          </p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-3">
            We separate casual self-reports from enforced corporate truth.
          </h2>
          <p className="text-base text-[#5c5852] leading-relaxed">
            Inside every agency sit two very different kinds of fields: numbers a company casually
            typed two years ago, and records verified by an underwriter, bank, inspector, or payment
            system.
          </p>
        </div>

        <div className="space-y-4">
          {GAO_OIG_AUDIT_TABLE.map((row) => (
            <div
              key={row.agency}
              className="bg-white border border-black/10 rounded-2xl p-6 sm:p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-black/8">
                <h3 className="text-xl font-serif font-medium text-[#141413]">{row.agency}</h3>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#faf9f5] border border-black/10 text-xs text-[#5c5852]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#d97706] shrink-0" />
                  <span>{row.auditFinding}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#faf9f5] border border-black/8">
                  <div className="text-xs font-medium text-[#6b665e] mb-1">
                    What Rots in Raw Public Files (Quarantined)
                  </div>
                  <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
                    {row.whatRots}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#ecfdf5]/60 border border-[#a7f3d0]">
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">
                    What Our Pipeline Trusts &amp; Cross-Checks (Ground Truth)
                  </div>
                  <p className="text-xs sm:text-sm text-[#141413] leading-relaxed">
                    {row.whatWeTrust}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: 4 Pure Corporate Quality Gates */}
      <section className="py-20 bg-[#f0eee6]/55 border-b border-black/10">
        <div className="max-w-6xl mx-auto px-6">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              02 · Four Deterministic Gates Before Any Account Ships
            </p>
            <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-3">
              How every custom database passes QA before delivery.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Gate 1 · Source Authority Precedence
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Official filings always outrank web scrapes
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                We rank every data source from Tier 1 (federal filings) through Tier 5 (open web).
                Once an official filing or state license confirms a corporate fact, a lower-trust
                scrape can never overwrite it.
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Gate 2 · Parent-Company Rollup
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                One clean parent account instead of duplicate LLCs
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                We separate real-estate holding LLCs, registered agents, and local branch names from
                the operating parent company. Your CRM receives one clean company record with exact
                location counts.
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Gate 3 · Raw Facts Separated From Buyer Criteria
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Direct proof URLs and zero guessed fields
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Every custom column keeps the raw observed fact separate from your qualification
                note, paired with a clickable proof URL and checked date. Unconfirmed facts are
                marked <code className="font-mono text-xs text-[#141413]">not_verified</code>—never
                invented.
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Gate 4 · Live Domain Heartbeat &amp; Zero Personal PII
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Proves the company is active today—without selling PII
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Every corporate domain passes live DNS and website checks to confirm active
                operations and detect live software. We deliver enrichment-ready domains, public
                team URLs, and buyer titles—never personal emails or mobile numbers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Legal & Compliance */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              03 · Compliance &amp; Privacy Built Into Postgres
            </p>
            <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-4">
              Public-record provenance. Pure corporate data. Strictly Non-FCRA.
            </h2>
            <p className="text-base text-[#5c5852] leading-relaxed mb-6">
              Our legal and security guardrails live directly in our database schema across every
              webhook, CRM sync, REST API query, and private MCP call:
            </p>
            <ul className="space-y-3.5 text-sm text-[#141413]">
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>
                  <strong>17 U.S.C. § 105 &amp; OPEN Government Data Act:</strong> Official public
                  feeds are ingested via sanctioned downloads and APIs with immutable timestamps and
                  zero paywall circumvention.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>
                  <strong>Zero Personal PII Stored or Resold:</strong> We deliver verified
                  corporate entities only—never personal email lists, private mobile numbers,
                  patient PHI, or individual sole proprietors.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>
                  <strong>Strict Non-FCRA &amp; Isolated Multi-Tenant RLS:</strong> Built strictly
                  for B2B commercial research. Agency Partners can deliver into end-client CRMs
                  through isolated sub-tenants with optional white-label prefixes. See our{" "}
                  <Link
                    href="/terms"
                    className="text-[#2e6f40] underline underline-offset-4 font-medium"
                  >
                    Terms
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    className="text-[#2e6f40] underline underline-offset-4 font-medium"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-5 bg-[#f0eee6] border border-black/12 rounded-2xl p-8 space-y-5">
            <div className="text-xs font-medium text-[#2e6f40]">
              Audit Our Data Before Spending a Dollar
            </div>
            <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
              Test 50 real accounts from your market—free in 48 hours.
            </h3>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Check our parent matching, custom columns, verified domains, and source links
              yourself. Proven Vertical builds are $3,500 one-time in 5–7 days; Custom Builds are
              $4,500 one-time in 14 days (50% upfront after approval, 50% on delivery—second half
              waived if we miss the deadline), with optional $1,500/mo weekly sync. View our live
              automated compliance checks in our{" "}
              <Link
                href="/trust"
                className="text-[#2e6f40] underline underline-offset-4 font-medium"
              >
                Trust Center
              </Link>
              .
            </p>
            <div className="pt-2 flex flex-col gap-3">
              <Link
                href="/pilot"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <span>Get 50 Free Sample Accounts</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/sample"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#faf9f5] text-[#141413] text-sm font-medium flex items-center justify-center transition-colors"
              >
                Inspect Live Corporate Sample
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
