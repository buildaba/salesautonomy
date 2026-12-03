'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ScanSearch,
  Building2,
  Wrench,
  Truck,
  Landmark,
  Briefcase,
  Factory,
  Store,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  CATALOG_CATEGORIES,
  VERTICAL_CATALOG,
  VERIFIED_COLUMNS,
  VERIFIED_COLUMNS_BY_ID,
  type CatalogCategory,
  type VerticalBlueprint,
} from '@/lib/vertical-catalog';

const ICON_BY_SLUG: Record<string, typeof ScanSearch> = {
  healthcare: Building2,
  'tech-stack': ScanSearch,
  trades: Wrench,
  fleets: Truck,
  govcon: Landmark,
  'benefits-hr': Briefcase,
  industrial: Factory,
  franchises: Store,
};

const COLUMN_GROUPS = [
  'Company Structure',
  'Live Web & Tech',
  'Growth & Timing Signals',
] as const;

export function VerticalCatalogBuilder() {
  const [activeCategory, setActiveCategory] = useState<CatalogCategory>('All');
  const [selectedSlug, setSelectedSlug] = useState<string>('healthcare');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(
    VERTICAL_CATALOG[0].defaultColumns,
  );
  const [limitNotice, setLimitNotice] = useState(false);

  const visibleVerticals = useMemo(() => {
    if (activeCategory === 'All') return VERTICAL_CATALOG;
    return VERTICAL_CATALOG.filter((v) => v.category === activeCategory);
  }, [activeCategory]);

  const selectedVertical: VerticalBlueprint =
    VERTICAL_CATALOG.find((v) => v.slug === selectedSlug) || VERTICAL_CATALOG[0];

  const handleSelectVertical = (vertical: VerticalBlueprint) => {
    setSelectedSlug(vertical.slug);
    setSelectedColumns(vertical.defaultColumns);
    setLimitNotice(false);
    const builderEl = document.getElementById('column-builder');
    if (builderEl) {
      builderEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const toggleColumn = (colId: string) => {
    if (selectedColumns.includes(colId)) {
      setSelectedColumns((prev) => prev.filter((id) => id !== colId));
      setLimitNotice(false);
      return;
    }
    if (selectedColumns.length >= 5) {
      setLimitNotice(true);
      return;
    }
    setSelectedColumns((prev) => [...prev, colId]);
    setLimitNotice(false);
  };

  const pilotHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set('niche', selectedVertical.slug);
    if (selectedColumns.length > 0) {
      params.set('cols', selectedColumns.join(','));
    }
    return `/pilot?${params.toString()}`;
  }, [selectedVertical.slug, selectedColumns]);

  return (
    <div className="space-y-12">
      {/* Category Filter Rail */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter verified markets by category"
          className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#f0eee6] border border-black/[0.07]"
        >
          {CATALOG_CATEGORIES.map((cat) => {
            const count =
              cat === 'All'
                ? VERTICAL_CATALOG.length
                : VERTICAL_CATALOG.filter((v) => v.category === cat).length;
            const isActive = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#141413] shadow-[0_1px_4px_rgba(20,20,19,0.08)]'
                    : 'text-[#5c5852] hover:text-[#141413]'
                }`}
              >
                {cat} <span className="text-[#878177] ml-0.5">({count})</span>
              </button>
            );
          })}
        </div>

        <a
          href="#column-builder"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] hover:text-[#2e6f40] transition-colors"
        >
          <span>Jump to 5-Column Picker ({selectedColumns.length}/5 selected)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* 8 Verified Vertical Blueprints Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {visibleVerticals.map((item) => {
          const Icon = ICON_BY_SLUG[item.slug] || Building2;
          const isSelected = item.slug === selectedVertical.slug;

          return (
            <div
              key={item.slug}
              className={`rounded-3xl bg-white p-7 sm:p-8 flex flex-col justify-between transition-all duration-200 ${
                isSelected
                  ? 'border-2 border-[#141413] shadow-[0_16px_40px_rgba(20,20,19,0.08)]'
                  : 'border border-black/[0.1] hover:border-black/[0.2] shadow-[0_6px_22px_rgba(20,20,19,0.03)]'
              }`}
            >
              <div>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-4 pb-5 mb-5 border-b border-black/[0.08]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2.5">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]">
                        {item.badge}
                      </span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#141413] text-[#faf9f5] text-[11px] font-medium">
                          <Check className="w-3 h-3" />
                          <span>Selected</span>
                        </span>
                      )}
                    </div>
                    <h2 className="text-2xl font-serif font-medium text-[#141413] leading-snug">
                      {item.title}
                    </h2>
                    <p className="text-xs text-[#6b665e] mt-1">{item.whoBuys}</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#faf9f5] border border-black/[0.08] flex items-center justify-center text-[#141413] shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                {/* Compact 3-Stat Vitals Strip (Outcome-Only, Zero Source Recipes) */}
                <div className="mb-5 rounded-2xl bg-[#faf9f5] border border-black/[0.08] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.08]">
                  <div className="px-3.5 py-3">
                    <div className="text-[10px] font-medium text-[#6b665e]">Typical U.S. Market</div>
                    <div className="text-xs font-medium text-[#141413] mt-0.5 leading-snug">
                      {item.vitals.marketScale}
                    </div>
                  </div>
                  <div className="px-3.5 py-3">
                    <div className="text-[10px] font-medium text-[#6b665e]">Verified Per Account</div>
                    <div className="text-xs font-medium text-[#141413] mt-0.5 leading-snug">
                      {item.vitals.verifiedScope}
                    </div>
                  </div>
                  <div className="px-3.5 py-3">
                    <div className="text-[10px] font-medium text-[#6b665e]">Delivery &amp; Refresh</div>
                    <div className="text-xs font-medium text-[#141413] mt-0.5 leading-snug">
                      {item.vitals.delivery}
                    </div>
                  </div>
                </div>

                {/* Problem & Weekly Signal */}
                <div className="space-y-4 mb-6">
                  <div>
                    <div className="text-[11px] font-medium text-[#6b665e] mb-1">
                      What standard tools miss
                    </div>
                    <p className="text-sm text-[#5c5852] leading-relaxed">{item.whatToolsMiss}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#f5f2ea] border border-black/[0.07]">
                    <div className="text-[11px] font-medium text-[#2e6f40] mb-0.5">
                      Weekly Monday update
                    </div>
                    <p className="text-xs text-[#141413] leading-relaxed">{item.mondayTrigger}</p>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-[#6b665e] mb-2">
                      Recommended 5 verified columns
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.defaultColumns.map((colId) => {
                        const spec = VERIFIED_COLUMNS_BY_ID[colId];
                        if (!spec) return null;
                        return (
                          <span
                            key={colId}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#faf9f5] border border-black/[0.08] text-[11px] text-[#141413]"
                          >
                            <Check className="w-3 h-3 text-[#2e6f40] shrink-0" />
                            <span>{spec.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Action Footer */}
              <div className="pt-4 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectVertical(item)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#141413] text-[#faf9f5]'
                      : 'bg-[#f0eee6] hover:bg-[#e5e2d9] text-[#141413]'
                  }`}
                >
                  <span>{isSelected ? 'Customize 5 Columns Below' : 'Select & Pick Columns'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <Link
                  href={`/pilot?niche=${item.slug}&cols=${item.defaultColumns.join(',')}`}
                  className="text-xs font-medium text-[#5c5852] hover:text-[#141413] transition-colors"
                >
                  Skip to 50 free accounts &rarr;
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive 5-Column Picker */}
      <section
        id="column-builder"
        className="scroll-mt-24 rounded-3xl bg-white border-2 border-[#141413]/15 p-7 sm:p-10 shadow-[0_16px_44px_rgba(20,20,19,0.06)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 mb-7 border-b border-black/[0.08]">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5852] mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#2e6f40]" />
              <span>Interactive Spec Builder · 100% Verified Fields</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
              Pick up to 5 verified columns for your sample.
            </h2>
            <p className="text-sm text-[#5c5852] mt-1.5 leading-relaxed">
              Every field below maps to reliable public records and live web checks we verify
              automatically. Pick your exact 5 columns and we will pre-fill your free 50-account
              request.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedColumns(selectedVertical.defaultColumns);
                setLimitNotice(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#faf9f5] border border-black/[0.1] hover:bg-[#f0eee6] text-xs font-medium text-[#5c5852] hover:text-[#141413] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to recommended 5</span>
            </button>

            <div className="px-3.5 py-2 rounded-xl bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]">
              {selectedColumns.length} / 5 Columns Selected
            </div>
          </div>
        </div>

        {/* Selected Market Bar */}
        <div className="mb-7 p-4 rounded-2xl bg-[#faf9f5] border border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium text-[#6b665e]">Selected Market</div>
            <div className="text-sm font-medium text-[#141413] mt-0.5">
              {selectedVertical.badge} — {selectedVertical.title}
            </div>
          </div>
          <div className="text-xs text-[#5c5852]">
            Need a different niche? Pick any 5 columns and describe it on the next screen.
          </div>
        </div>

        {limitNotice && (
          <div className="mb-6 px-4 py-3 rounded-xl bg-[#f5f2ea] border border-[#141413]/20 text-xs font-medium text-[#141413]">
            Core builds include up to 5 custom verified columns—click any selected column below to
            deselect it and swap in another.
          </div>
        )}

        {/* 3 Grouped Column Pickers */}
        <div className="space-y-7 mb-9">
          {COLUMN_GROUPS.map((groupName) => {
            const cols = VERIFIED_COLUMNS.filter((c) => c.group === groupName);
            return (
              <div key={groupName}>
                <div className="text-xs font-semibold text-[#141413] mb-3">{groupName}</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {cols.map((col) => {
                    const checked = selectedColumns.includes(col.id);
                    const disabled = !checked && selectedColumns.length >= 5;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => toggleColumn(col.id)}
                        className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#141413] text-[#faf9f5] border-[#141413] shadow-[0_6px_18px_rgba(20,20,19,0.12)]'
                            : disabled
                              ? 'bg-[#faf9f5]/60 text-[#878177] border-black/[0.07] hover:border-black/[0.14]'
                              : 'bg-[#faf9f5] text-[#141413] border-black/[0.09] hover:bg-white hover:border-black/[0.2]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <span className="text-xs font-medium leading-snug">{col.label}</span>
                          <span
                            className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border ${
                              checked
                                ? 'bg-[#faf9f5] text-[#141413] border-[#faf9f5]'
                                : 'bg-white border-black/[0.15]'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                        </div>
                        <p
                          className={`text-[11px] leading-relaxed ${
                            checked ? 'text-[#faf9f5]/75' : 'text-[#6b665e]'
                          }`}
                        >
                          {col.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Sticky-Feel Action Footer */}
        <div className="pt-6 border-t border-black/[0.09] flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#6b665e]">
              Your 50-account sample spec ({selectedColumns.length}/5 columns)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedColumns.length === 0 ? (
                <span className="text-xs text-[#6b665e]">
                  Select 1–5 columns above (or continue and describe custom fields on the next page).
                </span>
              ) : (
                selectedColumns.map((colId) => {
                  const spec = VERIFIED_COLUMNS_BY_ID[colId];
                  if (!spec) return null;
                  return (
                    <span
                      key={colId}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]"
                    >
                      <Check className="w-3 h-3 text-[#2e6f40]" />
                      <span>{spec.label}</span>
                    </span>
                  );
                })
              )}
            </div>
          </div>

          <Link
            href={pilotHref}
            className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-all hover:-translate-y-0.5 shadow-[0_10px_28px_rgba(20,20,19,0.16)]"
          >
            <span>Get 50 Free Sample Accounts</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
