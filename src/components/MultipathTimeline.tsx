import React from 'react';
import { MultipathTap } from '../types';

export const MultipathTimeline = ({ taps }: { taps: MultipathTap[] }) => {
  const maxDelay = Math.max(...taps.map(t => t.delay), 1e-6);

  return (
    <div className="relative h-32 w-full bg-alabaster/50 rounded-lg border border-coffee/10 p-4 overflow-hidden">
      <div className="absolute bottom-6 left-4 right-4 h-0.5 bg-coffee/20" />
      {taps.map((tap, i) => {
        const left = 4 + (tap.delay / maxDelay) * (100 - 8);
        const height = tap.gain * 60;
        return (
          <div
            key={tap.id}
            className="absolute bottom-6 flex flex-col items-center transition-all duration-500"
            style={{ left: `${left}%` }}
          >
            <div
              className={`w-1 rounded-t-full ${i === 0 ? 'bg-prussian-blue' : 'bg-amber-500/60'}`}
              style={{ height: `${height}px` }}
            />
            <div className="absolute -bottom-5 text-[8px] font-mono whitespace-nowrap">
              {(tap.delay * 1e6).toFixed(2)}μs
            </div>
            <div className="absolute -top-4 text-[8px] font-bold">
              {tap.gain.toFixed(2)}
            </div>
          </div>
        );
      })}
      <div className="absolute bottom-1 right-4 text-[8px] text-coffee/40 uppercase font-bold">Time (μs)</div>
    </div>
  );
};