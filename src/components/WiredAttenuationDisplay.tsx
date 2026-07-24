import React from 'react';
import { CableSpecification } from '../types';

export const WiredAttenuationDisplay = ({ cable, distance, frequency, symbolRate, pulseShape, rolloffFactor, showAttenuationAsVoltage, onToggle }: {
  cable: CableSpecification,
  distance: number,
  frequency: number,
  symbolRate: number,
  pulseShape: 'rectangular' | 'raisedCosine',
  rolloffFactor: number,
  showAttenuationAsVoltage: boolean,
  onToggle: () => void
}) => {
  // Calculate the signal's actual frequency content for attenuation
  const occupiedBandwidth = pulseShape === 'raisedCosine'
    ? symbolRate * (1 + rolloffFactor) / 2
    : symbolRate;
  const effectiveFrequency = Math.min(occupiedBandwidth, cable.maxFrequency);
  const alphaDbPerMeter = cable.attenuationCoeff(effectiveFrequency);
  const lossDb = alphaDbPerMeter * distance;
  const alphaNp = alphaDbPerMeter / 8.686;
  const voltageRatio = Math.exp(-alphaNp * distance);

  return (
    <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10 space-y-3">
      <div className="flex justify-between items-center">
        <h4 className="text-[9px] font-bold uppercase text-coffee/40 tracking-widest">Wired Propagation Model</h4>
        <button
          onClick={onToggle}
          className="text-[9px] font-bold uppercase text-khaki hover:underline"
        >
          Switch to {showAttenuationAsVoltage ? 'dB' : 'V/V₀'}
        </button>
      </div>
      <div className="flex items-baseline gap-2">
        {showAttenuationAsVoltage ? (
          <>
            <span className="text-2xl font-mono font-bold text-prussian-blue">{voltageRatio.toFixed(2)}</span>
            <span className="text-[10px] font-bold text-coffee/40 uppercase">V(d)/V(0)</span>
          </>
        ) : (
          <>
            <span className="text-2xl font-mono font-bold text-rose-500">-{lossDb.toFixed(1)}</span>
            <span className="text-[10px] font-bold text-coffee/40 uppercase">dB Loss</span>
          </>
        )}
      </div>
      <p className="text-[9px] text-coffee/60 leading-relaxed italic">
        {showAttenuationAsVoltage
          ? `Voltage decays exponentially: V(d) = V(0)e⁻ᵅᵈ, where α = ${alphaNp.toFixed(2)} Np/m`
          : `Attenuation is linear in dB: L(d) = α·d, where α = ${alphaDbPerMeter.toFixed(2)} dB/m`}
      </p>
    </div>
  );
};