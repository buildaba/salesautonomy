'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ArrowRight } from 'lucide-react';
import { AutonomyWingLogo, SalesAutonomyWordmark } from '@/components/AutonomyWingLogo';

// Re-export under previous alias so any secondary route imports remain intact
export const IsometricCubesLogo = AutonomyWingLogo;

const NAV_LINKS = [
  { label: 'Use Cases', href: '/use-cases' },
  { label: 'How It Works', href: '/how-it-works' },
  { label: 'Trust', href: '/trust' },
  { label: 'Partners', href: '/partners' },
  { label: 'Pricing', href: '/pricing' },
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
          ? 'bg-[#faf9f5]/92 backdrop-blur-xl border-b border-black/[0.09] shadow-[0_4px_24px_rgba(20,20,19,0.04)]'
          : 'bg-[#faf9f5]/75 backdrop-blur-md border-b border-black/[0.05]'
      }`}
    >
      <div className="max-w-6xl w-full mx-auto px-6 flex items-center justify-between gap-4">
        {/* Clean Brand */}
        <Link
          href="/"
          className="inline-flex items-center text-[#141413] hover:opacity-75 transition-opacity shrink-0"
        >
          <SalesAutonomyWordmark />
        </Link>

        {/* Clean Center Nav */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[#f0eee6]/90 border border-black/[0.07]"
        >
          {NAV_LINKS.map((item) => {
            const isActive =
              (item.href === '/pricing' && pathname.startsWith('/pricing')) ||
              (item.href === '/use-cases' && pathname.startsWith('/use-cases')) ||
              (item.href === '/how-it-works' && pathname.startsWith('/how-it-works')) ||
              (item.href === '/trust' && pathname.startsWith('/trust')) ||
              (item.href === '/partners' && pathname.startsWith('/partners'));
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-white text-[#141413] shadow-[0_1px_4px_rgba(20,20,19,0.08)]'
                    : 'text-[#5c5852] hover:text-[#141413]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Single Clear CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/pilot"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#141413] hover:bg-[#2a2927] text-[#faf9f5] text-[13px] font-medium transition-all hover:-translate-y-[1px] shadow-[0_2px_10px_rgba(20,20,19,0.14)]"
          >
            <span>Get 50 Free Accounts</span>
            <ArrowRight className="w-3.5 h-3.5" />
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

      {/* Mobile Menu */}
      {isOpen && (
        <div className="fixed inset-x-0 top-16 bg-[#faf9f5]/98 backdrop-blur-xl border-b border-black/10 p-5 md:hidden space-y-3 shadow-xl">
          <div className="bg-white border border-black/10 rounded-2xl divide-y divide-black/[0.06] overflow-hidden">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className="px-4 py-3.5 flex items-center justify-between text-sm font-medium text-[#141413]"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-4 h-4 text-[#6b665e]" />
              </Link>
            ))}
          </div>

          <Link
            href="/pilot"
            onClick={() => setIsOpen(false)}
            className="w-full py-3.5 rounded-xl bg-[#141413] text-[#faf9f5] text-sm font-medium flex items-center justify-center gap-2"
          >
            <span>Get 50 Free Accounts</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </header>
  );
}
