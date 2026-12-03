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
      className={`group relative inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ecfdf5]/90 border border-[#a7f3d0] backdrop-blur-md cursor-default overflow-hidden shadow-[0_2px_10px_rgba(20,20,19,0.03)] ${className}`}
      whileHover={{ scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
    >
      {/* Subtle warm light sweep */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/60 to-transparent skew-x-12"
        initial={{ x: '-200%' }}
        animate={{ x: '420%' }}
        transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut', repeatDelay: 2 }}
      />
      <span className="relative w-1.5 h-1.5 rounded-full bg-[#2e6f40] shrink-0" />
      <span className="relative text-xs font-medium text-[#2e6f40]">{children}</span>
    </motion.div>
  );
}
