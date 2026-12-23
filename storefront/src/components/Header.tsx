'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ArrowRight } from 'lucide-react';
import { AutonomyWingLogo, SalesAutonomyWordmark } from '@/components/AutonomyWingLogo';

// Re-export under previous alias so any secondary route imports remain intact
export const IsometricCubesLogo = AutonomyWingLogo;

const NAV_LINKS = [
  { label: 'How It Works', href: '/how-it-works' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Live Proof', href: '/#live-proof' },
];

export function Header() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 14);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-[100] h-16 lg:h-[70px] flex items-center transition-all duration-300 ${
        isScrolled || isOpen
          ? 'bg-[#f6f4ef]/92 backdrop-blur-xl border-b border-[#1e1c1a]/[0.08] shadow-[0_4px_24px_rgba(30,28,26,0.04)]'
          : 'bg-[#f6f4ef]/75 backdrop-blur-md border-b border-[#1e1c1a]/[0.05]'
      }`}
    >
      <div className="max-w-6xl w-full mx-auto px-6 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center text-[#141413] hover:opacity-75 transition-opacity shrink-0"
        >
          <SalesAutonomyWordmark />
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[#edeae2]/90 border border-[#1e1c1a]/[0.07]"
        >
          {NAV_LINKS.map((item) => {
            const isActive = !item.href.startsWith('/#') && pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-[#fcfbf8] text-[#1e1c1a] shadow-[0_1px_4px_rgba(30,28,26,0.08)]'
                    : 'text-[#5a564f] hover:text-[#1e1c1a]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/start"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#211f1d] hover:bg-[#312e2b] text-[#f6f4ef] text-[13px] font-medium transition-all hover:-translate-y-[1px] shadow-[0_2px_10px_rgba(30,28,26,0.14)] ring-1 ring-inset ring-white/[0.06]"
          >
            <span>See If You Qualify</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#d8b796]" />
          </Link>

          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="md:hidden w-10 h-10 flex items-center justify-center rounded-full text-[#141413] hover:bg-[#f0eee6] transition-colors cursor-pointer"
            aria-label="Toggle menu"
          >
            {isOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="fixed inset-x-0 top-16 bg-[#f6f4ef]/98 backdrop-blur-xl border-b border-[#1e1c1a]/10 p-5 md:hidden space-y-3 shadow-xl">
          <div className="bg-[#fcfbf8] border border-[#1e1c1a]/10 rounded-2xl divide-y divide-[#1e1c1a]/[0.06] overflow-hidden">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className="px-4 py-3.5 flex items-center justify-between text-sm font-medium text-[#1e1c1a]"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-4 h-4 text-[#78736a]" />
              </Link>
            ))}
          </div>

          <Link
            href="/start"
            onClick={() => setIsOpen(false)}
            className="w-full py-3.5 rounded-xl bg-[#211f1d] text-[#f6f4ef] text-sm font-medium flex items-center justify-center gap-2"
          >
            <span>See If You Qualify</span>
            <ArrowRight className="w-4 h-4 text-[#d8b796]" />
          </Link>
        </div>
      )}
    </header>
  );
}
