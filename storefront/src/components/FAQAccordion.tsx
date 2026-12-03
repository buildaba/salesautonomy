'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

export interface FAQItem {
  q: string;
  a: string;
}

export function FAQAccordion({ items }: { items: FAQItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-3.5">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <ScrollReveal key={item.q} delay={idx * 0.06}>
            <div
              className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
                isOpen
                  ? 'bg-white border-black/18 shadow-[0_8px_24px_rgba(20,20,19,0.05)]'
                  : 'bg-white/80 border-black/10 hover:border-black/18'
              }`}
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left cursor-pointer"
              >
                <div className="flex items-baseline gap-3.5">
                  <span className="text-[11px] font-mono text-[#2e6f40] shrink-0">
                    0{idx + 1}
                  </span>
                  <span className="font-serif text-lg sm:text-xl font-medium text-[#141413]">
                    {item.q}
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[#6b665e] shrink-0 transition-transform duration-300 ${
                    isOpen ? 'rotate-180 text-[#141413]' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <div className="px-6 pb-6 pt-1 pl-[3.25rem] text-sm sm:text-base text-[#5c5852] leading-relaxed border-t border-black/[0.06]">
                      {item.a}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </ScrollReveal>
        );
      })}
    </div>
  );
}
