'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database,
  FileCheck2,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Layers,
  Terminal,
  Sparkles,
} from 'lucide-react';

const TABS = [
  {
    id: 'rollup',
    stepLabel: 'Step 01 · Market Rollup',
    windowTitle: 'Parent-Matched Account Preview',
    title: 'Parent-Matched Accounts',
    description:
      'Every local branch, clinic, or operating site rolls cleanly under one true parent company—zero duplicate rows.',
    icon: Database,
  },
  {
    id: 'fit-columns',
    stepLabel: 'Step 02 · Custom Fit Fields',
    windowTitle: 'Facts & Reasons Separated',
    title: '5 Custom Fit Columns',
    description:
      'Researched yes/no answers tailored to your exact market—with raw facts, the rule passed, and a live proof link kept separate.',
    icon: FileCheck2,
  },
  {
    id: 'sync-mcp',
    stepLabel: 'Step 03 · Monday Sync & MCP',
    windowTitle: 'Direct Delivery (No New Dashboard)',
    title: 'Live CRM, Clay & MCP',
    description:
      'Fresh Monday changes push straight to HubSpot, Salesforce, or Clay—plus query your account universe privately in Claude or ChatGPT.',
    icon: RefreshCw,
  },
];

export function InteractiveDatabaseShowcase() {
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
      className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Left Interactive Selector Rail */}
      <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = active === idx;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActive(idx)}
              className={`group relative w-full text-left p-6 rounded-2xl border transition-all duration-300 cursor-pointer overflow-hidden ${
                isActive
                  ? 'bg-white border-[#141413]/22 shadow-[0_12px_32px_rgba(20,20,19,0.07)]'
                  : 'bg-[#faf9f5]/75 border-black/[0.08] hover:bg-white/95 hover:border-black/15'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="showcase-active-bar"
                  className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#2e6f40]"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                />
              )}

              <div className="flex items-start gap-4">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors duration-300 ${
                    isActive
                      ? 'bg-[#141413] text-[#faf9f5] border-[#141413]'
                      : 'bg-[#f0eee6] text-[#5c5852] border-black/8 group-hover:text-[#141413]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-xs font-medium mb-1 ${
                      isActive ? 'text-[#2e6f40]' : 'text-[#7c766d]'
                    }`}
                  >
                    {tab.stepLabel}
                  </div>
                  <h3
                    className={`text-xl font-serif font-medium tracking-tight mb-1.5 transition-colors ${
                      isActive ? 'text-[#141413]' : 'text-[#5c5852] group-hover:text-[#141413]'
                    }`}
                  >
                    {tab.title}
                  </h3>
                  <p
                    className={`text-xs sm:text-sm leading-relaxed transition-colors ${
                      isActive ? 'text-[#5c5852]' : 'text-[#7c766d]'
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

      {/* Right Interactive Preview Window */}
      <div className="lg:col-span-7">
        <div className="relative h-full min-h-[430px] rounded-2xl border border-black/[0.11] bg-white shadow-[0_20px_50px_rgba(20,20,19,0.07)] overflow-hidden flex flex-col">
          {/* Clean Studio Window Top Bar */}
          <div className="h-11 px-5 bg-[#faf9f5] border-b border-black/[0.08] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-black/14" />
              <span className="w-2.5 h-2.5 rounded-full bg-black/14" />
              <span className="w-2.5 h-2.5 rounded-full bg-black/14" />
            </div>
            <div className="text-xs font-medium text-[#5c5852]">{TABS[active].windowTitle}</div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40] animate-pulse" />
              <span>Live Sample</span>
            </div>
          </div>

          {/* Animated Body */}
          <div className="flex-1 p-6 sm:p-8 flex items-center justify-center bg-[radial-gradient(circle_at_top_right,rgba(212,163,81,0.07),transparent_55%)]">
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.985 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="w-full"
              >
                {/* TAB 0: Parent-Company Rollup */}
                {active === 0 && (
                  <div className="space-y-5 max-w-lg mx-auto">
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { label: 'Columbus East Clinic', sub: 'Registry ID #4182' },
                        { label: 'Dublin Care LLC', sub: 'State license #9014' },
                        { label: 'Westerville Site #4', sub: 'Locations page match' },
                      ].map((raw, i) => (
                        <motion.div
                          key={raw.label}
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="p-3 rounded-xl bg-[#faf9f5] border border-black/10 text-left"
                        >
                          <div className="text-[11px] font-medium text-[#878177] mb-1">
                            Raw Record
                          </div>
                          <div className="text-xs font-medium text-[#141413] leading-snug">
                            {raw.label}
                          </div>
                          <div className="text-[11px] text-[#6b665e] mt-1">{raw.sub}</div>
                        </motion.div>
                      ))}
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <div className="w-px h-4 bg-[#2e6f40]/35" />
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40]">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Deduped &amp; matched to true parent</span>
                      </div>
                      <div className="w-px h-4 bg-[#2e6f40]/35" />
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.32 }}
                      className="p-5 rounded-2xl bg-[#faf9f5] border-2 border-[#2e6f40]/35 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div>
                          <div className="text-xs font-medium text-[#2e6f40]">
                            Clean Parent Account · ID SA-4092
                          </div>
                          <h4 className="text-lg font-serif font-medium text-[#141413] mt-0.5">
                            Midwest Dental Partners
                          </h4>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-white border border-black/10 text-xs font-medium text-[#141413]">
                          7 Verified Clinics
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-black/8">
                        <div>
                          <span className="text-[#6b665e] block">Verified Domain</span>
                          <span className="font-medium text-[#141413]">
                            midwestdentalpartners.com
                          </span>
                        </div>
                        <div>
                          <span className="text-[#6b665e] block">Target Buyer Titles</span>
                          <span className="font-medium text-[#141413]">
                            Practice Admin · Managing Partner
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                )}

                {/* TAB 1: 5 Custom Researched Fit Columns */}
                {active === 1 && (
                  <div className="space-y-4 max-w-lg mx-auto">
                    <div className="flex items-center justify-between pb-3 border-b border-black/10">
                      <div>
                        <div className="text-xs font-medium text-[#6b665e]">
                          Verified Account Record
                        </div>
                        <h4 className="text-xl font-serif font-medium text-[#141413]">
                          Summit Cold Storage Group
                        </h4>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#2e6f40]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Passed your bar</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { col: '01 · Independent Owned', val: 'Yes (Family-Owned)' },
                        { col: '02 · Multi-Site Footprint', val: 'Yes — 6 Warehouses' },
                        { col: '03 · Active Expansion', val: 'New 45K sq ft Permit' },
                        { col: '04 · Fleet / Cold Chain', val: 'Yes — 42 Active Units' },
                      ].map((field, i) => (
                        <motion.div
                          key={field.col}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.08 }}
                          className="p-3 rounded-xl bg-[#faf9f5] border border-black/8"
                        >
                          <div className="text-[11px] font-medium text-[#6b665e]">{field.col}</div>
                          <div className="text-xs font-medium text-[#141413] mt-1 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#2e6f40] shrink-0" />
                            <span>{field.val}</span>
                          </div>
                        </motion.div>
                      ))}
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.35 }}
                      className="p-4 rounded-xl bg-[#f5f2ea] border border-black/10 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[#6b665e]">
                        <span>05 · Why They Qualify (Separate From Raw Fact)</span>
                        <span>Checked Monday</span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#141413] leading-relaxed">
                        Filed commercial cold-storage expansion permit in Columbus, OH with 6 active
                        regional facilities and verified leadership page ready for enrichment.
                      </p>
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40]">
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Direct source link attached to record</span>
                      </div>
                    </motion.div>
                  </div>
                )}

                {/* TAB 2: Live Monday Sync + Private MCP */}
                {active === 2 && (
                  <div className="space-y-4 max-w-lg mx-auto">
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { dest: 'HubSpot CRM', status: '14 Accounts Upserted' },
                        { dest: 'Clay Webhook', status: 'Delta Rows Pushed' },
                        { dest: 'Monday Digest', status: 'CSV + Summary Sent' },
                      ].map((item, i) => (
                        <motion.div
                          key={item.dest}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="p-3 rounded-xl bg-[#faf9f5] border border-black/10"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#2e6f40] mb-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
                            <span>Synced</span>
                          </div>
                          <div className="text-xs font-medium text-[#141413]">{item.dest}</div>
                          <div className="text-[11px] text-[#6b665e] mt-0.5">{item.status}</div>
                        </motion.div>
                      ))}
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 }}
                      className="rounded-xl bg-[#141413] text-[#faf9f5] p-5 border border-black/20 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[#86efac]">
                        <span className="inline-flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5" />
                          <span>Private MCP inside Claude or ChatGPT</span>
                        </span>
                        <span className="text-white/55">Scoped client key</span>
                      </div>

                      <div className="p-3 rounded-lg bg-white/8 text-xs text-white/95">
                        &ldquo;Show independent clinics in OH or IL that opened a new site in the
                        last 30 days.&rdquo;
                      </div>

                      <div className="space-y-1.5 text-xs text-white/80">
                        <div className="flex items-center gap-2 text-[#86efac] font-medium">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>Found 6 verified parent accounts · domains &amp; proof links ready</span>
                        </div>
                        <div className="text-white/70 pl-5">
                          1. Midwest Dental Partners (7 sites · +2 Columbus · source verified)
                        </div>
                        <div className="text-white/70 pl-5">
                          2. Oakridge Physical Therapy (5 sites · independent · source verified)
                        </div>
                      </div>
                    </motion.div>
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
