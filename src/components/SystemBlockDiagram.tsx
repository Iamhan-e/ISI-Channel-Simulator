import React from 'react';
import { ChevronRight, Zap, ArrowUpRight, Activity, ArrowDownLeft, CheckCircle } from 'lucide-react';
import { SimulationParams, SimulationResult } from '../types';

export const SystemBlockDiagram = ({ params, results }: { params: SimulationParams, results: SimulationResult }) => {
  const isWired = params.channelType === 'wired';
  const blocks = [
    {
      id: 'source',
      name: 'Source',
      icon: <Zap size={16} />,
      color: 'bg-amber-500',
      info: `${params.symbolRate}MBd | ${params.pulseShape === 'rectangular' ? 'Rect' : 'RRC'}`
    },
    {
      id: 'tx',
      name: 'Transmitter',
      icon: <ArrowUpRight size={16} />,
      color: 'bg-prussian-blue',
      info: isWired
        ? `${params.txPowerDbm}dBm | ${params.cableTypeId.toUpperCase()}`
        : `${params.frequencyMHz}MHz | ${params.txPowerDbm}dBm`
    },
    {
      id: 'channel',
      name: isWired ? 'Wired' : 'Wireless',
      icon: <Activity size={16} />,
      color: 'bg-khaki',
      info: isWired
        ? `${params.distance}m | α·d model`
        : `${params.distance}m | FSPL`
    },
    {
      id: 'rx',
      name: 'Receiver',
      icon: <ArrowDownLeft size={16} />,
      color: 'bg-prussian-blue',
      info: isWired
        ? `NF: ${params.noiseFigure}dB`
        : `RX Gain: ${params.rxAntennaGain}dBi | NF: ${params.noiseFigure}dB`
    },
    {
      id: 'sink',
      name: 'Sink',
      icon: <CheckCircle size={16} />,
      color: 'bg-emerald-500',
      info: `BER: ${results.ber.toExponential(0)}`
    },
  ];

  return (
    <div className="flex items-center justify-between w-full px-4 py-8 bg-alabaster/30 rounded-xl border border-coffee/10">
      {blocks.map((block, i) => (
        <React.Fragment key={block.id}>
          <div className="flex flex-col items-center gap-2">
            <div className={`w-12 h-12 rounded-xl ${block.color} text-white flex items-center justify-center shadow-lg border-2 border-white/20 group relative`}>
              {block.icon}
              <div className="absolute -top-10 scale-0 group-hover:scale-100 transition-all bg-prussian-blue text-white text-[8px] font-bold px-2 py-1 rounded whitespace-nowrap z-10 shadow-xl">
                {block.info}
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-tighter text-coffee/60">{block.name}</span>
            <span className="text-[8px] text-coffee/30 font-mono">{block.info}</span>
          </div>
          {i < blocks.length - 1 && (
            <div className="flex-1 h-px bg-gradient-to-r from-coffee/20 via-coffee/40 to-coffee/20 relative mx-2">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                <ChevronRight size={12} className="text-coffee/40" />
              </div>
              {block.id === 'channel' && (
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[9px] font-mono whitespace-nowrap bg-white px-2 py-0.5 rounded-full border border-coffee/10">
                  {params.distance}m
                </div>
              )}
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  );
};