'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldAlert,
  Split,
  Sparkles,
  LineChart,
  Check,
  CalendarCheck,
  TrendingUp,
} from 'lucide-react';

const TABS = [
  {
    id: 'morning-guardrail',
    stepLabel: 'Daily 8:00 AM · Ad Guardrail',
    windowTitle: 'Morning Spend Guardrail · Suggest & Approve',
    title: 'Catch Wasted Ad Spend Early',
    description:
      'Flags ads spending 2x target cost per call with zero bookings. Waits for your 1-click yes before pausing.',
    icon: ShieldAlert,
  },
  {
    id: 'weekly-ab',
    stepLabel: 'Every Monday · Funnel A/B Test',
    windowTitle: 'Weekly Split Test · Fixed Math Verdict',
    title: 'Fix the Sharpest Funnel Leak',
    description:
      'Spots where buyers drop off, runs a 50/50 split, and ships winners only at 95% confidence.',
    icon: Split,
  },
  {
    id: 'creative-sprints',
    stepLabel: 'Bi-Weekly · Creative Sprints',
    windowTitle: 'Angle-Isolated Creative Testing · Zero Slop',
    title: 'Test Real Promises, Not Avatars',
    description:
      'Tests blunt static hooks first, isolates starved Underspenders, and scales winners with real human video.',
    icon: Sparkles,
  },
  {
    id: 'closed-won-attribution',
    stepLabel: 'Continuous · Closed-Won MER',
    windowTitle: 'Split-Pixel + Traffic Radar Attribution',
    title: 'Optimize for Shows & Revenue',
    description:
      'Joins ad spend, Traffic Radar visits, show-up rates, and closed deals so you never chase cheap bad leads.',
    icon: LineChart,
  },
];

export function InteractiveEngineShowcase() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActive((prev) => (prev + 1) % TABS.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [paused]);

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = active === idx;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActive(idx)}
              className={`group relative w-full text-left p-4 sm:p-5 rounded-2xl border transition-all duration-300 cursor-pointer overflow-hidden ${
                isActive
                  ? 'bg-[#fcfbf8] border-[#945b3a]/30 shadow-[0_10px_28px_rgba(30,28,26,0.06)]'
                  : 'bg-[#f6f4ef]/80 border-[#1e1c1a]/[0.08] hover:bg-[#fcfbf8] hover:border-[#1e1c1a]/15'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="engine-active-bar"
                  className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#945b3a]"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                />
              )}

              <div className="flex items-start gap-3.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors duration-300 ${
                    isActive
                      ? 'bg-[#211f1d] text-[#d8b796] border-[#211f1d]'
                      : 'bg-[#edeae2] text-[#5a564f] border-[#1e1c1a]/[0.07] group-hover:text-[#1e1c1a]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-[11px] font-medium mb-0.5 ${
                      isActive ? 'text-[#945b3a]' : 'text-[#78736a]'
                    }`}
                  >
                    {tab.stepLabel}
                  </div>
                  <h3
                    className={`text-lg font-serif font-medium tracking-tight mb-1 transition-colors ${
                      isActive ? 'text-[#1e1c1a]' : 'text-[#5a564f] group-hover:text-[#1e1c1a]'
                    }`}
                  >
                    {tab.title}
                  </h3>
                  <p
                    className={`text-xs leading-relaxed transition-colors ${
                      isActive ? 'text-[#5a564f]' : 'text-[#78736a]'
                    }`}
                  >
                    {tab.description}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-7">
        <div className="relative h-full min-h-[410px] rounded-2xl border border-[#1e1c1a]/[0.1] bg-[#fcfbf8] shadow-[0_18px_46px_rgba(30,28,26,0.06)] overflow-hidden flex flex-col">
          <div className="min-h-[44px] px-4 sm:px-5 py-2.5 bg-[#f2efe8] border-b border-[#1e1c1a]/[0.07] flex items-center justify-between gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1e1c1a]/15" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#1e1c1a]/15" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#1e1c1a]/15" />
            </div>
            <div className="text-xs font-medium text-[#5a564f] truncate">
              {TABS[active].windowTitle}
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#945b3a] shrink-0 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-[#945b3a]" />
              <span>1-Click Approval</span>
            </div>
          </div>

          <div className="flex-1 p-5 sm:p-8 flex items-center justify-center bg-[#f6f4ef]/55">
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="w-full"
              >
                {active === 0 && (
                  <div className="space-y-4 max-w-lg mx-auto">
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      {[
                        { val: '8:00 AM', label: 'Daily Run' },
                        { val: '2x tCPA', label: 'Pause Trigger' },
                        { val: '0 Auto-Spend', label: 'Human Gate' },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="p-3.5 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.08]"
                        >
                          <div className="text-lg font-serif font-medium text-[#1e1c1a]">
                            {stat.val}
                          </div>
                          <div className="text-[11px] text-[#78736a] mt-0.5">{stat.label}</div>
                        </div>
                      ))}
                    </div>

                    <div className="p-5 rounded-2xl bg-[#22201e] text-[#f6f4ef] border border-[#322f2b] ring-1 ring-inset ring-white/[0.06] space-y-4 shadow-md">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#d8b796]">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Morning Ad Check · Waiting for Approval</span>
                        </span>
                        <span className="text-[#f6f4ef]/55 text-[11px]">Target: $250 / Show</span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="p-3 rounded-xl bg-white/[0.06] border border-white/[0.09] flex items-center justify-between gap-3">
                          <div>
                            <div className="font-medium text-[#fcfbf8]">
                              Angle 03 · Generic Offer Copy
                            </div>
                            <div className="text-[#f6f4ef]/65 mt-0.5">
                              Spent $512 · 0 qualified shows (over 2x ceiling)
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-md bg-[#945b3a]/30 border border-[#d8b796]/35 text-[#d8b796] font-medium shrink-0">
                            Suggest Pause
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between gap-3">
                          <div>
                            <div className="font-medium text-[#fcfbf8]">
                              Angle 01 · Apple Notes Callout
                            </div>
                            <div className="text-[#f6f4ef]/65 mt-0.5">
                              Spent $468 · 3 qualified shows ($156 / show)
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-md bg-white/[0.1] text-[#fcfbf8] font-medium shrink-0">
                            Winner
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f6f4ef] text-[#1e1c1a] text-xs font-medium">
                          <Check className="w-3.5 h-3.5 text-[#945b3a]" />
                          <span>Approve Suggested Pause</span>
                        </span>
                        <span className="text-[11px] text-[#f6f4ef]/55">
                          Never raises budgets alone
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {active === 1 && (
                  <div className="space-y-4 max-w-lg mx-auto">
                    <div className="p-5 rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.11] shadow-sm space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-[#945b3a]">
                            Monday CRO Verdict &middot; Screen 02 Question Order
                          </div>
                          <h4 className="text-xl font-serif font-medium text-[#1e1c1a] mt-1">
                            Variant B beats Control by +31%
                          </h4>
                          <p className="text-xs text-[#78736a] mt-0.5">
                            Swapped budget question for behavioral urgency proxy. Sample split passed.
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-[#f4ebe4] border border-[#e3cfc1] text-xs font-medium text-[#834e30] shrink-0">
                          97.4% Certain
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-3 pt-3.5 border-t border-[#1e1c1a]/[0.08] text-xs">
                        <div>
                          <span className="text-[#78736a] block text-[11px]">Control</span>
                          <span className="font-medium text-[#1e1c1a] mt-0.5 block">18.4% opt-in</span>
                        </div>
                        <div>
                          <span className="text-[#78736a] block text-[11px]">Variant B</span>
                          <span className="font-medium text-[#945b3a] mt-0.5 block">24.1% opt-in</span>
                        </div>
                        <div>
                          <span className="text-[#78736a] block text-[11px]">Pixel QA</span>
                          <span className="font-medium text-[#1e1c1a] mt-0.5 block">Qualified Only</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#edeae2]/85 border border-[#1e1c1a]/[0.08] flex items-center justify-between gap-3 text-xs">
                      <span className="text-[#433f39]">
                        Logged to B2B vertical playbook so future tests start smarter.
                      </span>
                      <span className="font-medium text-[#945b3a] shrink-0">Ready to Ship</span>
                    </div>
                  </div>
                )}

                {active === 2 && (
                  <div className="space-y-4 max-w-lg mx-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        {
                          step: '1. Validate Promise',
                          title: '$0 Native Statics',
                          sub: 'Apple Notes & ICP callouts',
                        },
                        {
                          step: '2. Isolate Spend',
                          title: 'ABO + Underspenders',
                          sub: 'Advantage+ noise forced off',
                        },
                        {
                          step: '3. Scale Winners',
                          title: 'Real Human Video',
                          sub: 'Zero AI-avatar slop',
                        },
                      ].map((item) => (
                        <div
                          key={item.step}
                          className="p-3.5 rounded-xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.08]"
                        >
                          <div className="text-[11px] font-medium text-[#945b3a] mb-1">
                            {item.step}
                          </div>
                          <div className="text-xs font-semibold text-[#1e1c1a]">{item.title}</div>
                          <div className="text-[11px] text-[#78736a] mt-0.5">{item.sub}</div>
                        </div>
                      ))}
                    </div>

                    <div className="p-5 rounded-2xl bg-[#22201e] text-[#f6f4ef] border border-[#322f2b] space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#d8b796] font-medium">
                          Placement &amp; Account Guardrails Locked
                        </span>
                        <span className="text-[#f6f4ef]/55">Created PAUSED</span>
                      </div>
                      <p className="text-xs text-[#f6f4ef]/80 leading-relaxed">
                        IG Reels, IG Feed, IG Stories, and FB Feed only. Audience Network, Threads,
                        and Advantage+ creative rewrites stay off by default.
                      </p>
                    </div>
                  </div>
                )}

                {active === 3 && (
                  <div className="space-y-4 max-w-lg mx-auto">
                    <div className="p-5 rounded-2xl bg-[#fcfbf8] border border-[#1e1c1a]/[0.11] shadow-sm space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#945b3a]">
                            <CalendarCheck className="w-3.5 h-3.5" />
                            <span>Qualified Call Booked &rarr; Show Confirmed</span>
                          </div>
                          <h4 className="text-xl font-serif font-medium text-[#1e1c1a] mt-1">
                            Closed-Won MER Warehouse
                          </h4>
                          <p className="text-xs text-[#78736a] mt-0.5">
                            Hidden Meta ad IDs joined with Traffic Radar, show status, and CRM deals.
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f4ebe4] border border-[#e3cfc1] text-xs font-medium text-[#834e30] shrink-0">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>MER First</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-3 pt-3.5 border-t border-[#1e1c1a]/[0.08] text-xs">
                        <div>
                          <span className="text-[#78736a] block text-[11px]">Pixel Rule</span>
                          <span className="font-medium text-[#1e1c1a] mt-0.5 block">
                            Qualified Only
                          </span>
                        </div>
                        <div>
                          <span className="text-[#78736a] block text-[11px]">Calendar Window</span>
                          <span className="font-medium text-[#1e1c1a] mt-0.5 block">
                            72-Hour Cap
                          </span>
                        </div>
                        <div>
                          <span className="text-[#78736a] block text-[11px]">Show-Up Note</span>
                          <span className="font-medium text-[#945b3a] mt-0.5 block">
                            5-Min Reply Yes
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
