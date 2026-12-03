'use client';

import React, { useRef, type MouseEvent } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

interface TiltSurfaceProps {
  children: React.ReactNode;
  className?: string;
  intensity?: 'subtle' | 'medium';
}

/**
 * Clean light-mode tactile elevation card.
 * Uses subtle spring-damped micro-tilt without any colored cursor glow or haze.
 */
export function TiltSurface({
  children,
  className = '',
  intensity = 'subtle',
}: TiltSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const smoothX = useSpring(x, { stiffness: 300, damping: 28 });
  const smoothY = useSpring(y, { stiffness: 300, damping: 28 });

  const deg = intensity === 'medium' ? 2.6 : 1.5;
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [`${deg}deg`, `-${deg}deg`]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [`-${deg}deg`, `${deg}deg`]);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <div style={{ perspective: '1200px' }} className="h-full">
      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative h-full will-change-transform ${className}`}
      >
        <div className="relative z-10 h-full">{children}</div>
      </motion.div>
    </div>
  );
}
