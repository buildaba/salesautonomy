import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, AlertTriangle } from "lucide-react";

export const metadata: Metadata = {
  title: "Data Accuracy & Verification Standards — Sales Autonomy",
  description:
    "Raw public files have up to 48% errors on self-reported fields. See the 4 checks we run to build clean, source-linked company databases.",
};

const GAO_OIG_AUDIT_TABLE = [
  {
    agency: "CMS Clinic & Care Directories",
    auditFinding:
      "Federal audits found 48% of self-reported clinic addresses were wrong and 67% of nursing facilities had reporting gaps.",
    whatRots:
      "Self-reported mailing addresses, disconnected call-center phones, and outsourced billing firms listed on raw forms.",
    whatWeTrust:
      "Official CMS NPPES Type-2 organization filings and opening dates cross-checked against each group's live website today.",
  },
  {
    agency: "DOL Form 5500 Benefit Filings",
    auditFinding:
      "Federal audits found a 7 to 9.5 month filing lag plus holding-trust confusion and outside CPA signers.",
    whatRots:
      "Holding-trust mailing addresses, outside CPA signers, and stale single-year headcount estimates.",
    whatWeTrust:
      "Verified 9-digit IRS tax IDs (EINs) and audited benefit schedules paired with current operating filings and live websites.",
  },
  {
    agency: "U.S. DOT Commercial Fleet Records",
    auditFinding:
      "DOT audits found self-reported truck counts go stale for up to 24 months and mix in single-truck operators.",
    whatRots:
      "Self-reported truck guesses, permit-runner Gmail addresses, and inactive 1-truck operators.",
    whatWeTrust:
      "Official DOT FMCSA carrier census filings filtered by active power units, cargo focus, and live company websites.",
  },
  {
    agency: "SAM.gov & Federal Contract Awards",
    auditFinding:
      "GAO audits flagged virtual offices, registered agents, and inactive shell accounts in raw SAM downloads.",
    whatRots:
      "Registered-agent mailing addresses, unverified size claims, and inactive registrations with zero contract awards.",
    whatWeTrust:
      "Active federal contractor IDs (UEIs), verified company domains, and renewal dates paired with live contract awards.",
  },
  {
    agency: "City Commercial Permits & NCES Directories",
    auditFinding:
      "City permits routinely list single-purpose real estate LLCs ('1200 Main St LLC') or outside architects, while school lists miss live career portals.",
    whatRots:
      "Raw permit shell LLC names, unissued applications, and third-party expediter or engineering firm addresses.",
    whatWeTrust:
      "Issued $250K+ municipal commercial permits and official NCES district records verified against live operating websites.",
  },
];

export default function AccuracyPage() {
  return (
    <div className="min-h-screen bg-[#faf9f5] text-[#141413] pt-28 pb-24">
      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pb-16 border-b border-black/10">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-3">
            How We Verify Data · 4 Quality Checks · Company Records Only
          </p>
          <h1 className="text-4xl sm:text-5xl md:text-[3.5rem] font-serif tracking-tight leading-[1.08] text-[#141413] font-medium mb-5">
            Raw public data is up to 48% broken. Here is how we clean it.
          </h1>
          <p className="text-base sm:text-lg text-[#5c5852] leading-relaxed">
            Anyone can download a government CSV. Federal Inspector General and GAO audits show raw
            self-reported files are full of 9-month lags, real-estate shell LLCs, and stale
            addresses. We isolate <strong>verified official filings</strong>, check live websites,
            and attach direct source links to every account.
          </p>
        </div>
      </section>

      {/* Section 1: Federal Audit Breakdown */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-black/10">
        <div className="mb-12 max-w-3xl">
          <p className="text-xs font-medium text-[#2e6f40] mb-2">
            01 · Why Raw Government Files Fail (GAO &amp; OIG Audits)
          </p>
          <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-3">
            We separate self-reported guesses from verified filings.
          </h2>
          <p className="text-base text-[#5c5852] leading-relaxed">
            Government files mix two kinds of data. Some fields come from old numbers a company
            typed years ago. An insurer, bank, inspector, or payment system verifies the rest.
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
                    What we filter out
                  </div>
                  <p className="text-xs sm:text-sm text-[#5c5852] leading-relaxed">
                    {row.whatRots}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#ecfdf5]/60 border border-[#a7f3d0]">
                  <div className="text-xs font-medium text-[#2e6f40] mb-1">
                    What we verify and keep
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

      {/* Section 2: 4 Quality Checks */}
      <section className="py-20 bg-[#f0eee6]/55 border-b border-black/10">
        <div className="max-w-6xl mx-auto px-6">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-medium text-[#2e6f40] mb-2">
              02 · Four Checks Every Account Must Pass
            </p>
            <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-3">
              How every database passes quality review before delivery.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Check 1 · Official Filings Win
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Official filings always outrank open web lookups
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                We rank every source from Tier 1 (federal filings) through Tier 5 (open web). Once
                an official federal or municipal filing confirms a fact, a lower-trust web source
                can never overwrite it.
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Check 2 · Parent-Company Grouping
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
                Check 3 · Source Facts Separate From Fit Notes
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Direct proof links and zero guessed fields
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                Every custom column separates the source fact from your qualification note, paired
                with a clickable proof link and check date. If we cannot verify a detail, we mark it
                unverified—we never guess.
              </p>
            </div>

            <div className="bg-white border border-black/10 rounded-2xl p-7 shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-0.5 rounded-md mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                Check 4 · Active Website Check &amp; No Personal Data
              </div>
              <h3 className="text-xl font-serif font-medium text-[#141413] mb-2">
                Confirms the company is active today—with zero personal emails
              </h3>
              <p className="text-sm text-[#5c5852] leading-relaxed">
                We test every website to confirm the company is active and see what software they
                run. You get clean company domains, public team pages, and buyer titles—never
                personal emails or mobile numbers.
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
              03 · Compliance &amp; Privacy Built In
            </p>
            <h2 className="text-3xl sm:text-4xl font-serif tracking-tight text-[#141413] font-medium mb-4">
              Verified public sources. Company data only. Strictly Non-FCRA.
            </h2>
            <p className="text-base text-[#5c5852] leading-relaxed mb-6">
              Our privacy and compliance rules apply automatically to every file, CRM sync, API
              call, and AI lookup:
            </p>
            <ul className="space-y-3.5 text-sm text-[#141413]">
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>
                  <strong>Public Records Only (17 U.S.C. § 105):</strong> We pull directly from
                  official government downloads and APIs with clear timestamps. We never bypass
                  paywalls.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>
                  <strong>Zero Personal Data Stored or Resold:</strong> We deliver verified
                  operating companies only—never personal emails, mobile numbers, patient health
                  records, or solo individuals.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>
                  <strong>Client-Direct BYOK &amp; Separate Workspaces:</strong> We build strictly
                  for B2B revenue teams. Contact enrichment runs inside your own Clay or CRM account
                  using your keys under CCPA &sect; 1798.140(ag). See our{" "}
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
              Audit Our Accuracy on Your Market
            </div>
            <h3 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
              Start with a paid Market Diagnostic in 5&ndash;10 days.
            </h3>
            <p className="text-sm text-[#5c5852] leading-relaxed">
              Inspect 50&ndash;100 verified proof accounts, live buying signals, and clickable source
              links yourself. Pick Diagnostic Lite ($999) or our Executive Diagnostic ($2,500, 100%
              credited toward a $20,000 90-day pilot). Ready catalog verticals (Healthcare and
              Commercial Fleets) carry our Day-7 Deliverable Guarantee. Check live security controls
              in our{" "}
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
                <span>Start Your Diagnostic</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/sample"
                className="min-h-[46px] px-6 py-3 rounded-xl bg-white border border-black/14 hover:bg-[#faf9f5] text-[#141413] text-sm font-medium flex items-center justify-center transition-colors"
              >
                Inspect Live Proof
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
