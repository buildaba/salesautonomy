import React from 'react';

/**
 * Sales Autonomy geometric 4-blade wing mark.
 * Uses currentColor so it stays crisp in charcoal ink (#141413) on matte tan
 * and warm cream (#faf9f5) on dark surfaces.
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
      {/* Top ascending blade */}
      <path
        fill="currentColor"
        d="M22 10 C38 27 57 41 78 51 C76.5 55 75.5 58 75 61 C51 52 31 35 22 10 Z"
      />
      {/* Second sweeping blade */}
      <path
        fill="currentColor"
        d="M19 29 C35 45 54 57 75 65 C75.5 68.5 76.5 71.5 77.5 74.5 C51 69 28 53 19 29 Z"
      />
      {/* Third sweeping blade */}
      <path
        fill="currentColor"
        d="M27 50 C43 64 59 73 79 78 C80.5 81 82 83.5 83.5 86 C56 84 36 71 27 50 Z"
      />
      {/* Bottom grounding blade */}
      <path
        fill="currentColor"
        d="M44 72 C57 81 70 86.5 85 89.5 C86.8 91.8 88.5 93.8 90 95.5 C69 94.5 53 86 44 72 Z"
      />
    </svg>
  );
}
