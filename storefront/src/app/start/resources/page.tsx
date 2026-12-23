import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acquisition Architecture Playbook",
  description:
    "The 5-point owned paid acquisition checklist for B2B founders preparing to launch ads and qualification funnels.",
  robots: { index: false, follow: false },
};

const PLAYBOOK_STEPS = [
  {
    num: "01",
    title: "Set Target Cost Per Booked Call Before Writing an Ad",
    body: "Multiply client value by the share you will spend to win one client, then multiply by your call close rate. Never judge ads on cheap lead cost.",
  },
  {
    num: "02",
    title: "Match Funnel Type to Buyer Awareness",
    body: "Ready-to-buy prospects go straight into a qualification quiz and calendar. Problem-aware buyers need a short 5–10 minute case study VSL first.",
  },
  {
    num: "03",
    title: "Fire Your Meta Pixel Strictly on Qualified Bookings",
    body: "Never fire a Lead event on a blank form submit button or an unqualified lead. Split your thank-you pages so Meta only learns from real buyers.",
  },
  {
    num: "04",
    title: "Validate Promises With Plain Native Statics First",
    body: "Test 3–5 blunt angles using Apple Notes screenshots or white-on-black ICP callouts in ABO ad sets before spending money on video production.",
  },
  {
    num: "05",
    title: "Cap Your Calendar at 72 Hours and Send a 5-Minute 'Reply Yes' Note",
    body: "Calls booked 10 days out no-show. Cap slots to 3 rolling days and trigger a plain-text confirmation email five minutes after booking.",
  },
];

const DEFAULT_CALCOM_URL = "https://cal.com/salesautonomy/working-session";

/**
 * IMPORTANT: Unqualified / early-stage / salvage route.
 * ZERO Meta conversion events (`Lead` / `Schedule`) fire on this page.
 */
export default function ResourcesSalvagePage() {
  const calUrl = process.env.NEXT_PUBLIC_CALCOM_BOOKING_URL?.trim() || DEFAULT_CALCOM_URL;

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1e1c1a] pt-28 pb-24 px-5 sm:px-6 paper-grain">
      <div className="max-w-4xl mx-auto space-y-10">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#945b3a] tracking-[0.02em] mb-3">
            Free Operator Playbook
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-medium tracking-[-0.024em] leading-[1.08] text-[#1e1c1a]">
            The 5-point B2B acquisition checklist.
          </h1>
          <p className="text-sm sm:text-base text-[#5a564f] mt-3 leading-relaxed">
            Use this exact checklist to tighten your funnel, tracking, and show-up rate before
            putting ad dollars behind your offer.
          </p>
        </div>

        <div className="space-y-4">
          {PLAYBOOK_STEPS.map((item) => (
            <div
              key={item.num}
              className="rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.09] p-6 sm:p-7 flex items-start gap-4 shadow-[0_2px_12px_rgba(30,28,26,0.03)]"
            >
              <span className="font-serif text-2xl text-[#945b3a]/55 leading-none shrink-0 mt-0.5">
                {item.num}
              </span>
              <div>
                <h2 className="text-lg sm:text-xl font-serif font-medium text-[#1e1c1a] mb-1.5">
                  {item.title}
                </h2>
                <p className="text-sm text-[#5a564f] leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Transparent Upfront Pricing Salvage Box (Zero Meta Pixel Fire) */}
        <div className="rounded-3xl bg-[#22201e] text-[#f6f4ef] border border-[#322f2b] p-7 sm:p-10 space-y-5">
          <div className="text-xs font-medium text-[#d8b796]">
            Funded or Ready to Install Now?
          </div>
          <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#fcfbf8]">
            Transparent pricing upfront—book directly if you have the capital.
          </h2>
          <p className="text-sm text-[#f6f4ef]/75 leading-relaxed max-w-2xl">
            Our Core Autonomous Acquisition Engine is <strong>$7,500–$10,000</strong> for the
            14–21 day setup sprint plus <strong>$3,500–$5,000/mo</strong> (90-day minimum), plus
            your direct ad spend. If you are funded and ready to move this month, grab a slot
            directly below.
          </p>
          <ul className="space-y-2 text-xs sm:text-sm text-[#f6f4ef]/85">
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-[#d8b796] shrink-0" />
              <span>100% built inside ad accounts, domains, and funnels you own</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-[#d8b796] shrink-0" />
              <span>All campaigns launch PAUSED with 1-click human approvals</span>
            </li>
          </ul>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={calUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#f6f4ef] hover:bg-white text-[#1e1c1a] text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <span>I Have Budget &mdash; Book Working Session</span>
              <ExternalLink className="w-4 h-4 text-[#945b3a]" />
            </a>
            <Link
              href="/"
              className="min-h-[48px] px-5 py-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-[#f6f4ef] text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <span>Back to Homepage</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
