'use client';

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface PremiumPillProps {
  children: ReactNode;
  className?: string;
}

export function PremiumPill({ children, className = '' }: PremiumPillProps) {
  return (
    <motion.div
      className={`group relative inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/85 border border-black/[0.11] backdrop-blur-md cursor-default overflow-hidden shadow-[0_2px_14px_rgba(20,20,19,0.05)] ${className}`}
      whileHover={{ scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
    >
      {/* Subtle warm light sweep */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-[#d4a351]/20 to-transparent skew-x-12"
        initial={{ x: '-200%' }}
        animate={{ x: '420%' }}
        transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut', repeatDelay: 1.8 }}
      />
      <span className="relative w-1.5 h-1.5 rounded-full bg-[#2e6f40] shrink-0" />
      <span className="relative text-[11px] font-mono font-medium uppercase tracking-[0.16em] text-[#3d3a34]">
        {children}
      </span>
    </motion.div>
  );
}
