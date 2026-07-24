import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../utils/cn';

export const ChangeIndicator = ({ current, previous }: { current: number; previous: number }) => {
  const diff = current - previous;
  const pct = previous !== 0 ? (diff / previous) * 100 : 0;

  if (Math.abs(diff) < 0.01) return null;

  return (
    <motion.span
      initial={{ opacity: 0, y: -5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn(
        "text-[9px] font-bold ml-2",
        diff > 0 ? "text-rose-400" : "text-emerald-400"
      )}
    >
      {diff > 0 ? '↑' : '↓'} {Math.abs(diff).toFixed(0)}
      {previous !== 0 && ` (${Math.abs(pct).toFixed(0)}%)`}
    </motion.span>
  );
};