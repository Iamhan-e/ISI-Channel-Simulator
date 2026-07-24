import React, { useState, useMemo } from 'react';
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, Brush, ResponsiveContainer } from 'recharts';
import { CableSpecification } from '../types';

export const CableAttenuationGraph = ({ cable, occupiedBandwidth }: { cable: CableSpecification, occupiedBandwidth: number }) => {
  const [zoomKey, setZoomKey] = useState(0);

  const data = useMemo(() => {
    const points = [];
    const numPoints = 200;
    const step = (cable.maxFrequency - 1) / (numPoints - 1);
    for (let i = 0; i < numPoints; i++) {
      const f = 1 + i * step;
      points.push({
        freq: parseFloat(f.toFixed(1)),
        alpha: cable.attenuationCoeff(f)
      });
    }
    return points;
  }, [cable]);

  const effectiveFrequency = Math.min(occupiedBandwidth, cable.maxFrequency);

  return (
    <div key={zoomKey} className="space-y-2 border border-coffee/5 p-3 rounded-xl bg-alabaster/10">
      <div className="flex justify-between items-center px-1">
        <span className="text-[10px] text-coffee/60 uppercase tracking-wider font-semibold">Attenuation vs Frequency</span>
        <button
          onClick={() => setZoomKey(prev => prev + 1)}
          className="text-[9px] px-2 py-0.5 bg-coffee/5 hover:bg-coffee/10 text-coffee/70 rounded border border-coffee/10 transition-colors font-medium cursor-pointer"
        >
          Reset Zoom
        </button>
      </div>
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
            <XAxis dataKey="freq" tick={{ fontSize: 8 }} label={{ value: 'Freq (MHz)', position: 'insideBottom', offset: -5, fontSize: 8 }} />
            <YAxis tick={{ fontSize: 8 }} label={{ value: 'dB/m', angle: -90, position: 'insideLeft', fontSize: 8 }} />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="bg-white p-2 border border-coffee/20 rounded shadow-sm text-[10px]">
                      <div className="font-bold">{payload[0].payload.freq.toFixed(1)} MHz</div>
                      <div className="text-blue-600 font-mono">{payload[0].value?.toFixed(2)} dB/m</div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Area type="monotone" dataKey="alpha" stroke="#2563eb" fill="#2563eb" fillOpacity={0.1} isAnimationActive={false} />
            <ReferenceLine
              x={occupiedBandwidth}
              stroke="#ef4444"
              strokeDasharray="3 3"
              label={{ value: 'Occupied BW', position: 'top', fill: '#ef4444', fontSize: 8, fontWeight: 'bold' }}
            />
            <Brush dataKey="freq" height={18} stroke="#2563eb" tickFormatter={(v) => v.toFixed(0)} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};