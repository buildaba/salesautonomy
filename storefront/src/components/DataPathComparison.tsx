'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowDown,
  X,
  Check,
  RefreshCw,
  Filter,
  Database,
  Globe,
  Layers,
} from 'lucide-react';

const OLD_WAY_STEPS = [
  {
    step: '01',
    title: 'Rented Lists & Messy CRM',
    desc: 'Shared vendor exports, annual lock-in, and local sites scattered across duplicate records.',
  },
  {
    step: '02',
    title: 'Hours of Manual Digging',
    desc: 'Reps bounce between websites, browser tabs, and stale tools trying to verify who actually fits.',
  },
  {
    step: '03',
    title: 'Bad Fits & Missed Accounts',
    desc: 'Outdated info clogs sequences while real high-value companies stay invisible to your team.',
  },
];

const SOURCES = [
  'Public registries, state licenses & filings',
  'Live company websites & career pages',
  'Major-metro permits & expansion signals',
  'Verified domains & public leadership pages',
];

const ENGINE_RULES = [
  'Group all locations under true parent company',
  'Verify custom facts that qualify each buyer',
  'Separate raw facts from qualification notes',
  'Flag uncertain fields cleanly—never guess',
];

const DESTINATIONS = [
  { name: 'HubSpot & Salesforce', note: 'Safe CRM updates—never overwrites rep notes' },
  { name: 'Your Own DB (Postgres / Supabase)', note: 'Full enriched tables you own with zero lock-in' },
  { name: 'Clay, Webhooks & REST / MCP', note: 'Live sync for ops workflows and AI agents' },
  { name: 'Monday Digest & CSV', note: 'Clear summary of every weekly market change' },
];

export function DataPathComparison() {
  return (
    <div className="space-y-4">
      {/* TRACK 1: THE OLD WAY TODAY */}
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
            <span>The Old Way Today · Rented Lists &amp; Manual Digging</span>
          </div>
          <span className="text-xs text-[#6b665e]">What most sales teams burn hours doing</span>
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
          <span>The clean path with sales autonomy</span>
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
            <span>With sales autonomy · Your Own Self-Updating Account Database</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]">
            <RefreshCw className="w-3.5 h-3.5 text-[#2e6f40]" />
            <span>Verified &amp; synced every Monday</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3.5 items-stretch">
          {/* STAGE 1: DISPARATE SOURCES */}
          <div className="rounded-2xl bg-[#faf9f5] border border-black/[0.08] p-5 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5852] mb-3">
                <Globe className="w-3.5 h-3.5 text-[#141413]" />
                <span>1. Public Sources &amp; Live Web</span>
              </div>
              <div className="space-y-2">
                {SOURCES.map((source) => (
                  <div
                    key={source}
                    className="px-3 py-2 rounded-xl bg-white border border-black/[0.07] text-xs text-[#141413] leading-snug"
                  >
                    {source}
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 mt-4 border-t border-black/[0.07] text-[11px] text-[#6b665e]">
              Pulled from scratch for your market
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

          {/* STAGE 2: SALES AUTONOMY ENGINE (HERO DARK CARD) */}
          <div className="rounded-2xl bg-[#141413] text-[#faf9f5] border border-black p-5 flex flex-col justify-between shadow-[0_14px_34px_rgba(20,20,19,0.16)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#faf9f5]/70 mb-2.5">
                <Filter className="w-3.5 h-3.5 text-[#86efac]" />
                <span>2. Clean, Group &amp; Verify</span>
              </div>
              <h3 className="text-lg font-serif font-medium text-white mb-3 leading-snug">
                Only enriched, qualified accounts get through.
              </h3>
              <ul className="space-y-2.5 text-xs text-[#faf9f5]/90">
                {ENGINE_RULES.map((rule) => (
                  <li key={rule} className="flex items-start gap-2 leading-snug">
                    <Check className="w-3.5 h-3.5 text-[#86efac] shrink-0 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-3 mt-4 border-t border-white/12 text-[11px] text-[#faf9f5]/75 font-medium flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
              <span>Verified company data only. Zero filler.</span>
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

          {/* STAGE 3: YOUR OWN UPDATING DATABASE */}
          <div className="rounded-2xl bg-[#faf9f5] border border-black/[0.08] p-5 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5852] mb-3">
                <Database className="w-3.5 h-3.5 text-[#141413]" />
                <span>3. Your Own Updating Database</span>
              </div>
              <div className="space-y-2">
                {DESTINATIONS.map((dest) => (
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
              100% owned inside your stack—no new dashboard
            </div>
          </div>
        </div>

        {/* CONTINUOUS WEEKLY LOOP FOOTER */}
        <div className="mt-6 pt-4 border-t border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5c5852]">
          <div className="flex items-start sm:items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 text-[#2e6f40] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong className="text-[#141413] font-medium">Weekly auto-updates:</strong> New
              openings, permits, software changes, and acquisitions refresh your database every
              Monday.
            </span>
          </div>
          <span className="text-[#141413] font-medium shrink-0">100% yours to keep</span>
        </div>
      </motion.div>
    </div>
  );
}
