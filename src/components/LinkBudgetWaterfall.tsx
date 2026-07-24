import React from 'react';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, Cell, ResponsiveContainer } from 'recharts';
import { SimulationResult } from '../types';

export const LinkBudgetWaterfall = ({ budget }: { budget: SimulationResult['linkBudget'] }) => {
  const data = [
    { name: 'Tx Power', value: budget.txPower, color: '#003049' },
    { name: 'Antenna Gain', value: budget.antennaGains || 0, color: '#10b981' },
    { name: 'Path Loss', value: -budget.pathLoss, color: '#ef4444' },
    { name: 'Cable Loss', value: -(budget.cableLoss || 0), color: '#f59e0b' },
    { name: 'Rx Power', value: budget.rxPower, color: '#6366f1', isResult: true },
    { name: 'Noise Floor', value: budget.noiseFloor, color: '#94a3b8', isThreshold: true },
  ];

  let current = 0;
  const waterfallData = data.map(d => {
    const start = current;
    current += d.value;
    return { ...d, start, end: current };
  });

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={waterfallData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis unit=" dBm" tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
          <Tooltip
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const d = payload[0].payload;
                return (
                  <div className="bg-white p-2 border border-coffee/20 rounded shadow-xl text-[10px]">
                    <div className="font-bold">{d.name}</div>
                    <div>Value: {d.value.toFixed(1)} dB</div>
                    <div>Level: {d.end.toFixed(1)} dBm</div>
                  </div>
                );
              }
              return null;
            }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {waterfallData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>
          <ReferenceLine
            y={budget.interferencePower}
            stroke="#a855f7"
            strokeDasharray="4 4"
            label={{ value: `Interference: ${budget.interferencePower.toFixed(1)} dBm`, position: 'insideRight', fill: '#a855f7', fontSize: 9 }}
          />
          <ReferenceLine
            y={budget.noiseFloor}
            stroke="#ef4444"
            strokeDasharray="3 3"
            label={{ value: `Noise floor: ${budget.noiseFloor.toFixed(1)} dBm`, position: 'insideLeft', fill: '#ef4444', fontSize: 9 }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};