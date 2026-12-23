'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowDown,
  X,
  Check,
  RefreshCw,
  Compass,
  Building2,
  ShieldCheck,
  Layers,
} from 'lucide-react';

const OLD_WAY_STEPS = [
  {
    step: '01',
    title: 'Rented Agency Retainers',
    desc: 'Your campaigns, landing pages, and scripts live inside an agency account. Stop paying and you walk away with nothing.',
  },
  {
    step: '02',
    title: 'Stale, Shared Contact Lists',
    desc: 'Annual data contracts hand your reps the exact same outdated companies every competitor already emailed.',
  },
  {
    step: '03',
    title: 'Guesswork & Manual Busywork',
    desc: 'You cannot tell which ads drive real pipeline, while your team spends half the week on manual research and follow-up.',
  },
];

const PLAN_ITEMS = [
  'Audit your website, ads, data, and daily sales workflows',
  'Pinpoint the exact leaks costing you qualified calls',
  'Verify missed target companies in your real market',
  'Deliver a plain-English 90-day build plan with fixed pricing',
];

const BUILD_RULES = [
  'Built inside accounts your company owns from Day 1',
  'Custom account data included in the services engagement',
  'Clear tracking from first click or email to booked calls',
  'Human 1-click approvals before AI sends or posts anything',
];

const OUTCOMES = [
  {
    name: 'Inbound That Books Calls',
    note: 'Conversion site, instant lead recovery, visitor visibility, and tracked ads',
  },
  {
    name: 'Custom Account Data & Outbound',
    note: 'Private buyer lists synced weekly to your CRM plus safe cold outreach',
  },
  {
    name: 'Custom AI Workflows & Skills',
    note: 'Automated prep, content drafts, lead triage, and Monday executive briefs',
  },
  {
    name: 'Keep Us On, or Take the Keys',
    note: 'Continue with monthly growth management or graduate your internal team',
  },
];

export function DataPathComparison() {
  return (
    <div className="space-y-4">
      {/* TRACK 1: THE OLD WAY */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[#f5f2ea] border border-black/[0.09] rounded-2xl p-6 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#6b665e]">
            <span className="w-2 h-2 rounded-full bg-[#b91c1c]/65" />
            <span>The Old Way &middot; Renting Agencies &amp; Disconnected Tools</span>
          </div>
          <span className="text-xs text-[#6b665e]">High monthly burn, nothing owned when you stop</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3 items-stretch">
          {OLD_WAY_STEPS.map((item, idx) => (
            <div key={item.step} className="contents">
              <div className="h-full rounded-xl bg-white/75 border border-dashed border-black/[0.13] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[#b91c1c] mb-1.5">
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.title}</span>
                </div>
                <p className="text-xs text-[#5c5852] leading-relaxed">{item.desc}</p>
              </div>

              {idx < OLD_WAY_STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className="flex items-center justify-center px-1 py-0.5 text-black/25"
                >
                  <ArrowRight className="hidden lg:block w-4 h-4" />
                  <ArrowDown className="lg:hidden w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>
      </motion.div>

      {/* TRANSITION CONNECTOR */}
      <div className="flex flex-col items-center justify-center py-1" aria-hidden="true">
        <div className="w-px h-4 bg-black/15" />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-black/[0.11] text-[11px] font-medium text-[#141413] shadow-[0_2px_8px_rgba(20,20,19,0.04)]">
          <ArrowDown className="w-3 h-3 text-[#2e6f40]" />
          <span>The owned path with sales autonomy</span>
        </div>
        <div className="w-px h-4 bg-black/15" />
      </div>

      {/* TRACK 2: WITH SALES AUTONOMY */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border-2 border-[#141413]/15 rounded-3xl p-6 sm:p-8 shadow-[0_14px_40px_rgba(20,20,19,0.06)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-black/[0.08]">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#141413]">
            <span className="w-2 h-2 rounded-full bg-[#2e6f40]" />
            <span>With sales autonomy &middot; A Sales Engine Built Inside Your Business</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2e6f40]" />
            <span>100% yours to keep</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3.5 items-stretch">
          {/* STAGE 1: WE BRING THE PLAN */}
          <div className="rounded-2xl bg-[#faf9f5] border border-black/[0.08] p-5 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5852] mb-3">
                <Compass className="w-3.5 h-3.5 text-[#141413]" />
                <span>1. Assessment &amp; Clear Plan</span>
              </div>
              <div className="space-y-2">
                {PLAN_ITEMS.map((item) => (
                  <div
                    key={item}
                    className="px-3 py-2 rounded-xl bg-white border border-black/[0.07] text-xs text-[#141413] leading-snug"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 mt-4 border-t border-black/[0.07] text-[11px] text-[#6b665e]">
              Delivered in 7&ndash;10 days &middot; 100% credited
            </div>
          </div>

          {/* ARROW 1 -> 2 */}
          <div
            aria-hidden="true"
            className="flex items-center justify-center px-0.5 py-0.5 text-[#141413]/45"
          >
            <ArrowRight className="hidden lg:block w-5 h-5" />
            <ArrowDown className="lg:hidden w-5 h-5" />
          </div>

          {/* STAGE 2: 90-DAY BUILD PILOT (HERO DARK CARD) */}
          <div className="rounded-2xl bg-[#141413] text-[#faf9f5] border border-black p-5 flex flex-col justify-between shadow-[0_14px_34px_rgba(20,20,19,0.16)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#faf9f5]/70 mb-2.5">
                <Layers className="w-3.5 h-3.5 text-[#86efac]" />
                <span>2. 90-Day Build Pilot</span>
              </div>
              <h3 className="text-lg font-serif font-medium text-white mb-3 leading-snug">
                We build the exact systems that move revenue first.
              </h3>
              <ul className="space-y-2.5 text-xs text-[#faf9f5]/90">
                {BUILD_RULES.map((rule) => (
                  <li key={rule} className="flex items-start gap-2 leading-snug">
                    <Check className="w-3.5 h-3.5 text-[#86efac] shrink-0 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-3 mt-4 border-t border-white/12 text-[11px] text-[#faf9f5]/75 font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
              <span>Integrated services engagement. Data included.</span>
            </div>
          </div>

          {/* ARROW 2 -> 3 */}
          <div
            aria-hidden="true"
            className="flex items-center justify-center px-0.5 py-0.5 text-[#141413]/45"
          >
            <ArrowRight className="hidden lg:block w-5 h-5" />
            <ArrowDown className="lg:hidden w-5 h-5" />
          </div>

          {/* STAGE 3: OWNED REVENUE SYSTEMS */}
          <div className="rounded-2xl bg-[#faf9f5] border border-black/[0.08] p-5 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5852] mb-3">
                <Building2 className="w-3.5 h-3.5 text-[#141413]" />
                <span>3. Systems Your Business Owns</span>
              </div>
              <div className="space-y-2">
                {OUTCOMES.map((dest) => (
                  <div
                    key={dest.name}
                    className="px-3 py-2 rounded-xl bg-white border border-black/[0.07]"
                  >
                    <div className="text-xs font-medium text-[#141413]">{dest.name}</div>
                    <div className="text-[11px] text-[#5c5852] mt-0.5 leading-snug">{dest.note}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 mt-4 border-t border-black/[0.07] text-[11px] text-[#6b665e]">
              Every account, list, and playbook stays yours
            </div>
          </div>
        </div>

        {/* BOTTOM STRIP */}
        <div className="mt-6 pt-4 border-t border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5c5852]">
          <div className="flex items-start sm:items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 text-[#2e6f40] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong className="text-[#141413] font-medium">No vendor lock-in:</strong> Keep us on
              as your ongoing growth partner after Day 90, or have us train your team to run
              everything in-house.
            </span>
          </div>
          <span className="text-[#141413] font-medium shrink-0">Built to stay yours</span>
        </div>
      </motion.div>
    </div>
  );
}
