import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../utils/cn';

export const HeaderMetric = ({ label, value, unit, color = "text-alabaster" }: { label: string, value: string | number, unit?: string, color?: string }) => (
  <div className="flex flex-col items-center">
    <span className="text-[10px] uppercase tracking-widest text-alabaster/60 font-bold mb-1">{label}</span>
    <div className="flex items-baseline gap-1">
      <motion.span
        key={value}
        initial={{ y: -5, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className={cn("text-lg font-mono font-bold leading-none", color)}
      >
        {value}
      </motion.span>
      {unit && <span className="text-[10px] text-alabaster/40 font-mono font-bold">{unit}</span>}
    </div>
  </div>
);