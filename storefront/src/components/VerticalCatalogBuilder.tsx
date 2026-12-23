'use client';

import { useState, useMemo, type KeyboardEvent } from 'react';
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
  Plus,
  X,
  Database,
  Globe,
  SearchCheck,
  ChevronDown,
} from 'lucide-react';
import {
  ALWAYS_INCLUDED_FIELDS,
  CATALOG_CATEGORIES,
  CUSTOM_MARKET_EXAMPLES,
  SCRAPING_CAPABILITIES,
  VERTICAL_CATALOG,
  buildPilotSampleHref,
  type CatalogCategory,
  type ScrapingCapability,
  type VerticalBlueprint,
} from '@/lib/vertical-catalog';

const MAX_CUSTOM_COLUMNS = 5;
const MAX_COLUMN_LENGTH = 90;
const CUSTOM_MARKET_SLUG = 'custom';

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

const CAPABILITY_ICON: Record<ScrapingCapability['id'], typeof Database> = {
  'public-records': Database,
  'live-web': Globe,
  'fit-checks': SearchCheck,
};

export function VerticalCatalogBuilder() {
  const [activeCategory, setActiveCategory] = useState<CatalogCategory>('All');
  const [selectedSlug, setSelectedSlug] = useState<string>(VERTICAL_CATALOG[0].slug);
  const [customColumns, setCustomColumns] = useState<string[]>(() =>
    VERTICAL_CATALOG[0].customColumnExamples.slice(0, 3),
  );
  const [inputValue, setInputValue] = useState('');
  const [inputFeedback, setInputFeedback] = useState<string | null>(null);

  const visibleVerticals = useMemo(() => {
    if (activeCategory === 'All') return VERTICAL_CATALOG;
    return VERTICAL_CATALOG.filter((v) => v.category === activeCategory);
  }, [activeCategory]);

  const selectedVertical: VerticalBlueprint | null = useMemo(() => {
    if (selectedSlug === CUSTOM_MARKET_SLUG) return null;
    return VERTICAL_CATALOG.find((v) => v.slug === selectedSlug) ?? null;
  }, [selectedSlug]);

  const activeExamples = selectedVertical
    ? selectedVertical.customColumnExamples
    : CUSTOM_MARKET_EXAMPLES;

  const marketName = selectedVertical ? selectedVertical.badge : 'Custom Market';
  const isAtLimit = customColumns.length >= MAX_CUSTOM_COLUMNS;

  const handleSelectVertical = (vertical: VerticalBlueprint) => {
    setSelectedSlug(vertical.slug);
    setCustomColumns(vertical.customColumnExamples.slice(0, 3));
    setInputValue('');
    setInputFeedback(null);
    const builderEl = document.getElementById('column-builder');
    if (builderEl) {
      builderEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleMarketDropdownChange = (nextSlug: string) => {
    const prevPresetSet = new Set(activeExamples.map((e) => e.toLowerCase()));
    const userTyped = customColumns.filter((c) => !prevPresetSet.has(c.toLowerCase()));
    const nextVertical =
      nextSlug === CUSTOM_MARKET_SLUG
        ? null
        : VERTICAL_CATALOG.find((v) => v.slug === nextSlug) ?? null;
    const nextExamples = nextVertical ? nextVertical.customColumnExamples : CUSTOM_MARKET_EXAMPLES;

    setSelectedSlug(nextSlug);
    setInputFeedback(null);

    if (userTyped.length > 0) {
      if (nextSlug === CUSTOM_MARKET_SLUG) {
        setCustomColumns(userTyped.slice(0, MAX_CUSTOM_COLUMNS));
      } else {
        const merged = [...userTyped];
        for (const example of nextExamples) {
          if (merged.length >= 3) break;
          if (!merged.some((c) => c.toLowerCase() === example.toLowerCase())) {
            merged.push(example);
          }
        }
        setCustomColumns(merged.slice(0, MAX_CUSTOM_COLUMNS));
      }
      return;
    }

    setCustomColumns(nextExamples.slice(0, 3));
  };

  const handleAddColumn = () => {
    const cleaned = inputValue.replace(/\s+/g, ' ').trim().slice(0, MAX_COLUMN_LENGTH);
    if (!cleaned || isAtLimit) return;

    if (customColumns.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
      setInputFeedback('That column is already in your list.');
      return;
    }

    setCustomColumns((prev) => [...prev, cleaned]);
    setInputValue('');
    setInputFeedback(null);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddColumn();
    }
  };

  const handleRemoveColumn = (colToRemove: string) => {
    setCustomColumns((prev) => prev.filter((c) => c.toLowerCase() !== colToRemove.toLowerCase()));
    setInputFeedback(null);
  };

  const handleToggleExample = (example: string) => {
    const exists = customColumns.some((c) => c.toLowerCase() === example.toLowerCase());
    if (exists) {
      handleRemoveColumn(example);
      return;
    }
    if (isAtLimit) return;
    setCustomColumns((prev) => [...prev, example]);
    setInputFeedback(null);
  };

  const handleResetExamples = () => {
    setCustomColumns(activeExamples.slice(0, 3));
    setInputValue('');
    setInputFeedback(null);
  };

  const pendingColumn = useMemo(() => {
    const cleaned = inputValue.replace(/\s+/g, ' ').trim().slice(0, MAX_COLUMN_LENGTH);
    if (!cleaned || isAtLimit) return null;
    if (customColumns.some((c) => c.toLowerCase() === cleaned.toLowerCase())) return null;
    return cleaned;
  }, [inputValue, isAtLimit, customColumns]);

  const effectiveColumns = useMemo(
    () => (pendingColumn ? [...customColumns, pendingColumn] : customColumns),
    [customColumns, pendingColumn],
  );

  const pilotHref = useMemo(
    () => buildPilotSampleHref(selectedSlug, effectiveColumns),
    [selectedSlug, effectiveColumns],
  );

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
          <span>Define up to 5 custom columns</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* 8 Verified Vertical Blueprints Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {visibleVerticals.map((item) => {
          const Icon = ICON_BY_SLUG[item.slug] || Building2;
          const isSelected = selectedSlug === item.slug;
          const quickPilotHref = buildPilotSampleHref(
            item.slug,
            item.customColumnExamples.slice(0, 3),
          );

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
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          item.readiness === 'ready'
                            ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#065f46]'
                            : item.readiness === 'pilot_scope'
                              ? 'bg-[#faf9f5] border-black/12 text-[#5c5852]'
                              : 'bg-[#fef3c7]/70 border-[#fde68a] text-[#92400e]'
                        }`}
                      >
                        {item.readiness === 'ready'
                          ? 'Ready · 5–7 Days'
                          : item.readiness === 'pilot_scope'
                            ? 'Pilot Scope · 7–10 Days'
                            : 'Custom Scope · 14–21 Days'}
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

                {/* Compact 3-Stat Vitals Strip */}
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
                      Example custom columns we verify
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.customColumnExamples.slice(0, 4).map((example) => (
                        <span
                          key={example}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#faf9f5] border border-black/[0.08] text-[11px] text-[#141413]"
                        >
                          <Check className="w-3 h-3 text-[#2e6f40] shrink-0" />
                          <span>{example}</span>
                        </span>
                      ))}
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
                  <span>
                    {isSelected ? 'Editing Custom Columns Below' : 'Select & Set Custom Columns'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <Link
                  href={quickPilotHref}
                  className="text-xs font-medium text-[#5c5852] hover:text-[#141413] transition-colors"
                >
                  Scope diagnostic &rarr;
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Streamlined Custom Research Spec Card */}
      <section
        id="column-builder"
        className="scroll-mt-24 rounded-3xl bg-white border-2 border-[#141413]/15 p-7 sm:p-10 shadow-[0_16px_44px_rgba(20,20,19,0.06)]"
      >
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 mb-7 border-b border-black/[0.08]">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c5852] mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#2e6f40]" />
              <span>Custom Columns &middot; Verified in Plain English</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-serif font-medium text-[#141413]">
              Tell us up to 5 custom columns to verify.
            </h2>
            <p className="text-sm text-[#5c5852] mt-1.5 leading-relaxed">
              Every account already comes with clean parent grouping, verified domains, and source
              links. Spend your 5 custom slots on the exact facts your reps sell on.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-[#f0eee6] border border-black/[0.08] text-xs font-medium text-[#141413]">
              {customColumns.length} / {MAX_CUSTOM_COLUMNS} Custom Columns
            </div>

            <button
              type="button"
              onClick={handleResetExamples}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#faf9f5] border border-black/[0.1] hover:bg-[#f0eee6] text-xs font-medium text-[#5c5852] hover:text-[#141413] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset examples</span>
            </button>
          </div>
        </div>

        {/* Always-Included Backbone Bar */}
        <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-[#f5f2ea] border border-black/[0.08]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-xs font-semibold text-[#141413]">
              Always included on every account
            </div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#2e6f40]/12 border border-[#2e6f40]/20 text-[11px] font-medium text-[#2e6f40]">
              Uses 0 of 5 custom slots
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2">
            {ALWAYS_INCLUDED_FIELDS.map((field) => (
              <div
                key={field}
                className="flex items-start gap-2 text-xs text-[#141413] leading-snug"
              >
                <Check className="w-3.5 h-3.5 text-[#2e6f40] shrink-0 mt-0.5" />
                <span>{field}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 3-Column What We Can Scrape & Verify Mini-Guide */}
        <div className="mb-7">
          <div className="text-[11px] font-medium text-[#6b665e] mb-2.5">
            What we check &amp; verify
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {SCRAPING_CAPABILITIES.map((cap) => {
              const CapIcon = CAPABILITY_ICON[cap.id];
              return (
                <div
                  key={cap.id}
                  className="p-4 rounded-2xl bg-[#faf9f5] border border-black/[0.08]"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <CapIcon className="w-3.5 h-3.5 text-[#2e6f40] shrink-0" />
                    <div className="text-xs font-semibold text-[#141413]">{cap.title}</div>
                  </div>
                  <p className="text-xs text-[#5c5852] leading-relaxed">{cap.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Market Switcher + Plain-English Custom Column Builder */}
        <div className="space-y-6 mb-8">
          {/* Market Switcher */}
          <div className="p-4 rounded-2xl bg-[#faf9f5] border border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <label
                htmlFor="spec-market-select"
                className="block text-[11px] font-medium text-[#6b665e] mb-1"
              >
                Target market
              </label>
              <div className="relative inline-block w-full sm:w-auto sm:min-w-[300px]">
                <select
                  id="spec-market-select"
                  value={selectedSlug}
                  onChange={(e) => handleMarketDropdownChange(e.target.value)}
                  className="w-full appearance-none rounded-xl bg-white border border-black/14 pl-3.5 pr-9 py-2 text-xs sm:text-sm font-medium text-[#141413] focus:outline-none focus:border-[#141413] transition-colors cursor-pointer"
                >
                  {VERTICAL_CATALOG.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {v.badge}
                    </option>
                  ))}
                  <option value={CUSTOM_MARKET_SLUG}>Custom / Different Market</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none w-4 h-4 text-[#5c5852] absolute right-3 top-1/2 -translate-y-1/2"
                />
              </div>
            </div>
            <p className="text-xs text-[#5c5852] sm:text-right max-w-xs leading-relaxed">
              Switch markets anytime. Pick Custom / Different Market if you sell to another niche.
            </p>
          </div>

          {/* Your Custom Columns */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="text-xs font-semibold text-[#141413]">
                Your Custom Columns ({customColumns.length} / {MAX_CUSTOM_COLUMNS})
              </div>
              {customColumns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomColumns([]);
                    setInputFeedback(null);
                  }}
                  className="text-[11px] font-medium text-[#6b665e] hover:text-[#141413] transition-colors cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="min-h-[48px] p-3 rounded-2xl bg-[#faf9f5] border border-black/[0.08] flex flex-wrap items-center gap-2">
              {customColumns.length === 0 ? (
                <p className="text-xs text-[#6b665e] px-1">
                  No custom columns added yet. Type a fact below or click an example to add one.
                </p>
              ) : (
                customColumns.map((col) => (
                  <span
                    key={col}
                    className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl bg-[#141413] text-[#faf9f5] text-xs font-medium"
                  >
                    <span>{col}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveColumn(col)}
                      aria-label={`Remove ${col}`}
                      className="p-0.5 rounded-md text-[#faf9f5]/75 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Plain-English Input + Add Button */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (inputFeedback) setInputFeedback(null);
                }}
                onKeyDown={handleInputKeyDown}
                maxLength={MAX_COLUMN_LENGTH}
                disabled={isAtLimit}
                aria-label="Add a custom column to verify"
                placeholder='Type a custom fact to verify (e.g. "Uses ServiceTitan?", "Accepts Medicaid?")'
                className="flex-1 rounded-xl bg-[#faf9f5] border border-black/14 px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#878177] focus:outline-none focus:border-[#141413] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              />
              <button
                type="button"
                onClick={handleAddColumn}
                disabled={isAtLimit || !inputValue.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] disabled:opacity-45 disabled:cursor-not-allowed text-[#faf9f5] text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Column</span>
              </button>
            </div>

            {isAtLimit ? (
              <p className="text-xs font-medium text-[#2e6f40]">
                5 of 5 custom columns added. Remove one above to add another.
              </p>
            ) : inputFeedback ? (
              <p className="text-xs font-medium text-[#991b1b]">{inputFeedback}</p>
            ) : null}

            <p className="text-xs text-[#6b665e] leading-relaxed">
              Rule of thumb: if a human can verify it on a public record or company website, we can
              pull and prove it.
            </p>
          </div>

          {/* 1-Click Example Chips for Selected Market */}
          <div>
            <div className="text-xs font-medium text-[#5c5852] mb-2">
              Quick-add examples for {marketName}:
            </div>
            <div className="flex flex-wrap gap-2">
              {activeExamples.map((example) => {
                const isAdded = customColumns.some(
                  (c) => c.toLowerCase() === example.toLowerCase(),
                );
                const disabled = !isAdded && isAtLimit;

                return (
                  <button
                    key={example}
                    type="button"
                    aria-pressed={isAdded}
                    disabled={disabled}
                    onClick={() => handleToggleExample(example)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      isAdded
                        ? 'bg-[#2e6f40]/10 border-[#2e6f40]/35 text-[#141413] hover:bg-[#2e6f40]/15 cursor-pointer'
                        : disabled
                          ? 'bg-[#faf9f5]/60 border-black/[0.06] text-[#878177] cursor-not-allowed'
                          : 'bg-[#faf9f5] hover:bg-[#f0eee6] border-black/[0.1] text-[#141413] cursor-pointer'
                    }`}
                  >
                    {isAdded ? (
                      <Check className="w-3.5 h-3.5 text-[#2e6f40] shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 text-[#2e6f40] shrink-0" />
                    )}
                    <span>{example}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="pt-6 border-t border-black/[0.09] flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="text-xs font-medium text-[#6b665e]">Your Market Diagnostic scope</div>
            <div className="text-sm font-medium text-[#141413] mt-0.5">
              {marketName} &middot; {effectiveColumns.length} custom{' '}
              {effectiveColumns.length === 1 ? 'column' : 'columns'} + all standard fields
            </div>
          </div>

          <Link
            href={pilotHref}
            className="min-h-[50px] px-7 py-3.5 rounded-xl bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-all hover:-translate-y-0.5 shadow-[0_10px_28px_rgba(20,20,19,0.16)]"
          >
            <span>Start Your Diagnostic</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
