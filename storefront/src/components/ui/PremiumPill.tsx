'use client';

import type { ReactNode } from 'react';

interface PremiumPillProps {
  children: ReactNode;
  className?: string;
}

/**
 * Understated editorial eyebrow label with a crisp hairline rule.
 * Replaces bright green dot-pills for a refined matte-tan print aesthetic.
 */
export function PremiumPill({ children, className = '' }: PremiumPillProps) {
  return (
    <div
      className={`inline-flex items-center text-[13px] font-medium tracking-[0.005em] text-[#5c5852] pb-1.5 border-b border-[#141413]/15 ${className}`}
    >
      <span>{children}</span>
    </div>
  );
}
