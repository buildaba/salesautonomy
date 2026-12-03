import React from 'react';

/**
 * Clean all-lowercase editorial wordmark for Sales Autonomy.
 */
export function SalesAutonomyWordmark({ className = '' }: { className?: string }) {
  return (
    <span
      className={`font-serif text-[23px] font-medium tracking-[-0.028em] leading-none text-[#141413] lowercase select-none ${className}`}
    >
      sales autonomy
    </span>
  );
}

/**
 * Minimal typographic `sa` monogram tile (kept for backwards compatibility on secondary routes).
 */
export function AutonomyWingLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="100" height="100" rx="22" fill="#141413" />
      <text
        x="50"
        y="65"
        textAnchor="middle"
        fill="#faf9f5"
        fontFamily="Newsreader, Georgia, serif"
        fontSize="52"
        fontWeight="500"
        letterSpacing="-2"
      >
        sa
      </text>
    </svg>
  );
}
