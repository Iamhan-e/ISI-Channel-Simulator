import React, { useState, useMemo } from 'react';
import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceLine, Brush, ResponsiveContainer } from 'recharts';
import { CableSpecification } from '../types';

export const AttenuationCurve = ({ cable, frequency, maxDistance, showAttenuationAsVoltage, currentDistance }: {
  cable: CableSpecification,
  frequency: number,
  maxDistance: number,
  showAttenuationAsVoltage: boolean,
  currentDistance: number
}) => {
  const [zoomKey, setZoomKey] = useState(0);

  const data = useMemo(() => {
    const points = [];
    const alphaDb = cable.attenuationCoeff(frequency);
    const numPoints = 200;
    const step = maxDistance / (numPoints - 1);
    for (let i = 0; i < numPoints; i++) {
      const d = i * step;
      const lossDb = alphaDb * d;
      const ratio = Math.pow(10, -lossDb / 20);
      points.push({
        distance: parseFloat(d.toFixed(1)),
        val: showAttenuationAsVoltage ? ratio : -lossDb
      });
    }
    return points;
  }, [cable, frequency, maxDistance, showAttenuationAsVoltage]);

  const alphaDb = cable.attenuationCoeff(frequency);
  const currentLossDb = alphaDb * currentDistance;
  const currentVal = showAttenuationAsVoltage
    ? Math.pow(10, -currentLossDb / 20)
    : -currentLossDb;

  return (
    <div key={zoomKey} className="space-y-2 border border-coffee/5 p-3 rounded-xl bg-alabaster/10">
      <div className="flex justify-between items-center px-1">
        <span className="text-[10px] text-coffee/60 uppercase tracking-wider font-semibold">Attenuation vs Distance</span>
        <button
          onClick={() => setZoomKey(prev => prev + 1)}
          className="text-[9px] px-2 py-0.5 bg-coffee/5 hover:bg-coffee/10 text-coffee/70 rounded border border-coffee/10 transition-colors font-medium cursor-pointer"
        >
          Reset Zoom
        </button>
      </div>
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
            <XAxis dataKey="distance" tick={{ fontSize: 8 }} label={{ value: 'Dist (m)', position: 'insideBottom', offset: -5, fontSize: 8 }} />
            <YAxis tick={{ fontSize: 8 }} label={{ value: showAttenuationAsVoltage ? 'V/V0' : 'Loss (dB)', angle: -90, position: 'insideLeft', fontSize: 8 }} />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="bg-white p-2 border border-coffee/20 rounded shadow-sm text-[10px]">
                      <div className="font-bold">{payload[0].payload.distance.toFixed(0)} m</div>
                      <div className="text-orange-600 font-mono">{payload[0].value?.toFixed(2)} {showAttenuationAsVoltage ? '' : 'dB'}</div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Line type="monotone" dataKey="val" stroke="#ea580c" dot={false} strokeWidth={2} isAnimationActive={false} />
            <ReferenceLine
              x={currentDistance}
              stroke="#ef4444"
              strokeDasharray="4 4"
              strokeWidth={2}
              label={{ value: `${currentDistance} m`, position: 'top', fill: '#ef4444', fontSize: 9, fontWeight: 'bold' }}
            />
            <Brush dataKey="distance" height={18} stroke="#ea580c" tickFormatter={(v) => v.toFixed(0)} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};