import { motion, useReducedMotion } from 'motion/react';
import { OFFICIAL_LOGO_PATH } from '../data/defaults.ts';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animateOnMount?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-9 w-auto',
  md: 'h-12 w-auto',
  lg: 'h-16 w-auto',
  xl: 'h-24 w-auto',
};

export function BrandLogo({
  size = 'md',
  animateOnMount = false,
  className = '',
}: BrandLogoProps) {
  const shouldReduceMotion = useReducedMotion();

  if (animateOnMount && !shouldReduceMotion) {
    return (
      <motion.img
        src={OFFICIAL_LOGO_PATH}
        alt="Smart Teach Consultancy Official Logo"
        referrerPolicy="no-referrer"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={`${SIZE_MAP[size]} object-contain bg-white rounded-lg p-1 ${className}`}
      />
    );
  }

  return (
    <img
      src={OFFICIAL_LOGO_PATH}
      alt="Smart Teach Consultancy Official Logo"
      referrerPolicy="no-referrer"
      className={`${SIZE_MAP[size]} object-contain bg-white rounded-lg p-1 ${className}`}
    />
  );
}
