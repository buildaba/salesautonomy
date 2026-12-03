'use client';

import React, { useRef, type MouseEvent } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

interface TiltSurfaceProps {
  children: React.ReactNode;
  className?: string;
  intensity?: 'subtle' | 'medium';
}

/**
 * Light-mode tactile elevation card inspired by Immersive Funnels' HolographicCard.
 * Uses spring-damped micro-tilt and a warm specular cursor sheen without blurring crisp text.
 */
export function TiltSurface({
  children,
  className = '',
  intensity = 'subtle',
}: TiltSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const glareOpacity = useMotionValue(0);

  const smoothX = useSpring(x, { stiffness: 280, damping: 24 });
  const smoothY = useSpring(y, { stiffness: 280, damping: 24 });
  const smoothGlare = useSpring(glareOpacity, { stiffness: 260, damping: 24 });

  const deg = intensity === 'medium' ? 4 : 2.2;
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [`${deg}deg`, `-${deg}deg`]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [`-${deg}deg`, `${deg}deg`]);

  const glareX = useTransform(smoothX, [-0.5, 0.5], ['10%', '90%']);
  const glareY = useTransform(smoothY, [-0.5, 0.5], ['10%', '90%']);
  const glareBg = useTransform(
    [glareX, glareY],
    ([gx, gy]) =>
      `radial-gradient(420px circle at ${gx} ${gy}, rgba(212, 163, 81, 0.14) 0%, rgba(255, 255, 255, 0.18) 32%, transparent 72%)`,
  );

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
    glareOpacity.set(1);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
    glareOpacity.set(0);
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
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 rounded-[inherit]"
          style={{
            opacity: smoothGlare,
            background: glareBg,
          }}
        />
        <div className="relative z-10 h-full">{children}</div>
      </motion.div>
    </div>
  );
}
