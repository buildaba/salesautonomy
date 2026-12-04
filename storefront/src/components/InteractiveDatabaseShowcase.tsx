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
  Sparkles,
} from 'lucide-react';

const TABS = [
  {
    id: 'organization',
    stepLabel: '01 · Clean Organization',
    windowTitle: 'Parent-Company Rollup',
    title: 'One Clean Record Per Company',
    description:
      'Instead of dozens of duplicate legal LLCs and clinic listings, we merge every site cleanly under one verified parent company.',
    icon: Database,
  },
  {
    id: 'details',
    stepLabel: '02 · Custom Details',
    windowTitle: '5-Column Verified Record',
    title: 'The Exact Details You Sell On',
    description:
      'We verify up to 5 custom fields directly from public records and live websites—with clickable proof attached to every row.',
    icon: FileCheck2,
  },
  {
    id: 'delivery',
    stepLabel: '03 · Automatic Updates',
    windowTitle: 'Your Own Updating Database',
    title: 'Updated Weekly Inside Your Database',
    description:
      'Every Monday, new companies and verified changes sync straight into your own database, CRM, Clay, or AI tools—and stay 100% yours.',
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
      <div className="lg:col-span-5 flex flex-col justify-between gap-3">
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = active === idx;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActive(idx)}
              className={`group relative w-full text-left p-4 sm:p-6 rounded-2xl border transition-all duration-300 cursor-pointer overflow-hidden ${
                isActive
                  ? 'bg-white border-[#141413]/22 shadow-[0_12px_32px_rgba(20,20,19,0.07)]'
                  : 'bg-[#faf9f5]/75 border-black/[0.08] hover:bg-white/95 hover:border-black/15'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="showcase-active-bar"
                  className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#141413]"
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
        <div className="relative h-full min-h-[380px] sm:min-h-[430px] rounded-2xl border border-black/[0.11] bg-white shadow-[0_20px_50px_rgba(20,20,19,0.07)] overflow-hidden flex flex-col">
          {/* Clean Window Top Bar */}
          <div className="min-h-[44px] px-4 sm:px-5 py-2.5 bg-[#faf9f5] border-b border-black/[0.08] flex items-center justify-between gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-black/14" />
              <span className="w-2.5 h-2.5 rounded-full bg-black/14" />
              <span className="w-2.5 h-2.5 rounded-full bg-black/14" />
            </div>
            <div className="text-xs font-medium text-[#5c5852] truncate">
              {TABS[active].windowTitle}
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2e6f40] shrink-0 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
              <span>Real Output</span>
            </div>
          </div>

          {/* Animated Body */}
          <div className="flex-1 p-4 sm:p-7 flex items-center justify-center bg-[#faf9f5]/40">
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.985 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="w-full"
              >
                {/* TAB 0: Real Cross-LLC Parent Rollup (Concentra) */}
                {active === 0 && (
                  <div className="space-y-4 sm:space-y-5 max-w-lg mx-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
                      {[
                        { tag: 'Legal Entity #1', label: 'American Current Care PA', sub: '179 sites · TX/OH/CA' },
                        { tag: 'Legal Entity #2', label: 'Concentra Health Services', sub: '50 sites · FL/OH/TX' },
                        { tag: 'Live Web Check', label: 'Concentra Urgent Care', sub: 'concentra.com verified' },
                      ].map((raw, i) => (
                        <motion.div
                          key={raw.label}
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="p-3 rounded-xl bg-[#faf9f5] border border-black/10 flex items-center justify-between gap-3 sm:block text-left"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-[#878177] sm:mb-1">
                              {raw.tag}
                            </div>
                            <div className="text-xs font-medium text-[#141413] leading-snug">
                              {raw.label}
                            </div>
                          </div>
                          <div className="text-[11px] text-[#6b665e] shrink-0 text-right sm:text-left sm:mt-1">
                            {raw.sub}
                          </div>
                        </motion.div>
                      ))}
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <div className="w-px h-3.5 bg-black/20" />
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f0eee6] border border-black/[0.09] text-xs font-medium text-[#141413]">
                        <Layers className="w-3.5 h-3.5 text-[#2e6f40] shrink-0" />
                        <span>Merged into 1 parent company</span>
                      </div>
                      <div className="w-px h-3.5 bg-black/20" />
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.32 }}
                      className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#141413]/15 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#2e6f40]">
                            Verified Parent Account
                          </div>
                          <h4 className="text-lg font-serif font-medium leading-tight text-[#141413] mt-1">
                            Concentra Urgent Care
                          </h4>
                          <div className="text-[11px] text-[#6b665e] mt-1">
                            Legal entity: American Current Care PA &middot; 7 operating states
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413] shrink-0 whitespace-nowrap">
                          229 Locations
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-3 border-t border-black/8">
                        <div>
                          <span className="text-[#6b665e] block">Verified Domain</span>
                          <a
                            href="https://concentra.com"
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[#2e6f40] hover:underline inline-flex items-center gap-1 mt-0.5"
                          >
                            <span>concentra.com</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div>
                          <span className="text-[#6b665e] block">Target Buyer Titles</span>
                          <span className="font-medium text-[#141413] block mt-0.5">
                            VP Clinical Ops &middot; Director of Ops
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                )}

                {/* TAB 1: Real 5-Column Verified Record (Action Behavior Centers) */}
                {active === 1 && (
                  <div className="space-y-3.5 sm:space-y-4 max-w-lg mx-auto">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-black/10">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#6b665e]">
                          Live Verified Record &middot; CO, IL, TX
                        </div>
                        <h4 className="text-lg sm:text-xl font-serif font-medium leading-snug text-[#141413] mt-0.5">
                          Action Behavior Centers LLC
                        </h4>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.09] text-xs font-medium text-[#141413] shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2e6f40]" />
                        <span>Verified</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                      {[
                        { col: 'Ownership', val: 'PE / Multi-State Chain' },
                        { col: 'Registered Sites', val: '118 Linked Clinics' },
                        { col: 'Clinical Specialty', val: 'Autism & ABA Therapy' },
                        { col: 'Growth Signal', val: 'Active Hiring & Fellowships' },
                      ].map((field, i) => (
                        <motion.div
                          key={field.col}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.08 }}
                          className="p-3 rounded-xl bg-[#faf9f5] border border-black/8 flex items-center justify-between gap-3 sm:block"
                        >
                          <div className="text-[11px] font-medium text-[#6b665e] shrink-0">
                            {field.col}
                          </div>
                          <div className="text-xs font-medium text-[#141413] sm:mt-1 flex items-center gap-1.5 text-right sm:text-left">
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
                      className="p-3.5 sm:p-4 rounded-xl bg-[#f5f2ea] border border-black/10 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#6b665e]">
                        <span>Observed Fact</span>
                        <span className="shrink-0">Public record + live site</span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#141413] leading-relaxed">
                        Operates center-based ABA therapy clinics across AZ, CO, IL, IN, MN, NC,
                        PA, SC, and TX with an active careers portal and verified parent domain.
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                        <a
                          href="https://actionbehavior.com"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2e6f40] hover:underline"
                        >
                          <span>actionbehavior.com</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href="https://npiregistry.cms.hhs.gov/provider-view/1225951536"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#141413] underline decoration-black/25 hover:decoration-[#141413]"
                        >
                          <span>Public record proof</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </motion.div>
                  </div>
                )}

                {/* TAB 2: Automatic Weekly Delivery + Real Matching Companies */}
                {active === 2 && (
                  <div className="space-y-3.5 sm:space-y-4 max-w-lg mx-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
                      {[
                        { dest: 'HubSpot / Salesforce', status: 'Safe fields updated' },
                        { dest: 'Clay / REST API', status: 'Updates synced weekly' },
                        { dest: 'Email Digest', status: 'Monday log sent' },
                      ].map((item, i) => (
                        <motion.div
                          key={item.dest}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="p-3 rounded-xl bg-[#faf9f5] border border-black/10 flex items-center justify-between gap-3 sm:block"
                        >
                          <div className="min-w-0">
                            <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#2e6f40] mb-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
                              <span>Synced</span>
                            </div>
                            <div className="text-xs font-medium text-[#141413]">{item.dest}</div>
                            <div className="text-[11px] text-[#6b665e] mt-0.5">{item.status}</div>
                          </div>
                          <div className="flex sm:hidden items-center gap-1.5 text-[11px] font-medium text-[#2e6f40] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#2e6f40]" />
                            <span>Synced</span>
                          </div>
                        </motion.div>
                      ))}
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 }}
                      className="rounded-xl bg-[#141413] text-[#faf9f5] p-4 sm:p-5 border border-black/20 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs font-medium">
                        <span className="inline-flex items-center gap-1.5 text-[#86efac]">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>Ask in Plain English</span>
                        </span>
                        <span className="text-[11px] sm:text-xs text-white/55">
                          Claude &amp; ChatGPT (MCP)
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-white/8 text-xs text-white/95 leading-relaxed">
                        &ldquo;Show multi-site physical therapy groups in North Carolina with
                        verified websites and active careers pages.&rdquo;
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="text-[#86efac] font-medium">
                          3 verified parent groups returned:
                        </div>
                        <div className="divide-y divide-white/10">
                          {[
                            { name: 'Architech Sports & PT', domain: 'architechsports.com', meta: '9 sites · NC, SC' },
                            { name: 'BenchMark Physical Therapy', domain: 'benchmarkpt.com', meta: '46 sites · NC' },
                            { name: 'Athletico Physical Therapy', domain: 'athletico.com', meta: '50 sites · NC, OH' },
                          ].map((row, idx) => (
                            <div
                              key={row.domain}
                              className="py-1.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5"
                            >
                              <div className="text-white/95 font-medium">
                                {idx + 1}. {row.name}
                              </div>
                              <div className="text-[11px] text-white/60 sm:text-right">
                                {row.domain} &middot; {row.meta}
                              </div>
                            </div>
                          ))}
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
