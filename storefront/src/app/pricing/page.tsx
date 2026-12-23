import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { PricingTierCards } from "@/components/PricingTierCards";
import { FAQAccordion, type FAQItem } from "@/components/FAQAccordion";

export const metadata: Metadata = {
  title: "Pricing | Autonomous Acquisition Engine & Full B2B Revenue Engine",
  description:
    "Core Offer: Autonomous Acquisition Engine ($7,500–$10,000 setup sprint + $3,500–$5,000/mo, 90-day min). Expansion Tier: Full B2B Revenue Engine ($15,000–$25,000 90-day pilot).",
};

const PRICING_FAQS: FAQItem[] = [
  {
    q: "How do I pick between the Core Offer and the Expansion Tier?",
    a: "Pick the Autonomous Acquisition Engine ($7,500–$10,000 setup + $3,500–$5,000/mo, 90-day minimum) if you want predictable qualified calls from paid acquisition fast. Pick the Full B2B Revenue Engine ($15,000–$25,000 90-day pilot) if your sales team also wants a custom Target Market Database, owned outbound campaigns, and custom AI workflows.",
  },
  {
    q: "Why does Ongoing Autonomous Ops carry a 90-day minimum?",
    a: "Paid acquisition needs clean testing cycles to compound. Ninety days gives our morning ad guardrails, weekly funnel split tests, and bi-weekly creative sprints time to dial in Cost-per-Show and closed-won ROI.",
  },
  {
    q: "Do we own the ad accounts, funnels, domains, and data?",
    a: "Yes. You pay ad platforms and workspace software directly inside accounts your company owns. That removes agency markups and guarantees you keep every pixel, funnel, and playbook from Day 1.",
  },
  {
    q: "Do autonomous routines change budgets or pause ads without asking?",
    a: "No. Every morning spend check, weekly A/B rollout, and new creative launch runs in suggest-and-approve mode. Nothing goes live or spends money until a human clicks yes.",
  },
  {
    q: "How do integrations, privacy, and team handover work?",
    a: "Everything connects cleanly into HubSpot, Salesforce, Cal.com, and your existing tools with zero personal PII stored on our servers. Technical details and live security checks sit in our Trust Center.",
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-32 pb-24 relative overflow-hidden paper-grain">
      <div className="relative z-10 max-w-5xl mx-auto px-6">
        <ScrollReveal>
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-3">
              Transparent Pricing
            </p>
            <h1 className="text-4xl sm:text-5xl font-serif tracking-[-0.024em] leading-[1.06] text-[#1e1c1a] font-medium mb-3">
              One clean offer ladder. Owned by you from Day 1.
            </h1>
            <p className="text-base text-[#5a564f] leading-relaxed">
              Clear setup sprints, clear monthly routines, and zero rented black boxes. Take the
              60-second fit check to confirm which track matches your stage.
            </p>
          </div>
        </ScrollReveal>

        <div className="mb-10">
          <PricingTierCards />
        </div>

        <ScrollReveal delay={0.12}>
          <div className="bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] rounded-2xl p-6 sm:p-7 mb-16 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="w-9 h-9 rounded-xl bg-[#f4ebe4] border border-[#e3cfc1] flex items-center justify-center text-[#945b3a] shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#1e1c1a] mb-1">
                  Zero Surprise Ad Spend &amp; 100% Assessment Credit
                </div>
                <p className="text-xs sm:text-sm text-[#5a564f] leading-relaxed">
                  All campaigns launch PAUSED until you approve budgets in writing. For B2B teams
                  starting with our $2,500 Assessment, we deliver on schedule or refund 100%, and
                  credit the full $2,500 toward the Expansion Tier within 30 days.
                </p>
              </div>
            </div>
            <Link
              href="/start"
              className="px-5 py-2.5 rounded-xl bg-[#211f1d] text-[#f6f4ef] hover:bg-[#312e2b] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <span>See If You Qualify</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#d8b796]" />
            </Link>
          </div>
        </ScrollReveal>

        <section>
          <ScrollReveal>
            <div className="mb-6">
              <div className="text-xs font-medium text-[#945b3a] mb-1.5">Common Questions</div>
              <h2 className="text-2xl sm:text-3xl font-serif font-medium tracking-[-0.02em] text-[#1e1c1a]">
                Straight answers before we talk.
              </h2>
            </div>
          </ScrollReveal>
          <FAQAccordion items={PRICING_FAQS} />
        </section>
      </div>
    </div>
  );
}
