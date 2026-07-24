import React from 'react';

export const SectionHeader = ({ number, title, subtitle }: { number: string, title: string, subtitle: string }) => (
  <div className="mb-8 border-l-4 border-khaki pl-6">
    <div className="flex items-center gap-3">
      <span className="text-khaki font-mono font-bold text-xl">{number}</span>
      <h2 className="text-2xl font-display font-bold uppercase tracking-tight text-prussian-blue">{title}</h2>
    </div>
    <p className="text-coffee/70 text-sm font-medium mt-1">{subtitle}</p>
  </div>
);