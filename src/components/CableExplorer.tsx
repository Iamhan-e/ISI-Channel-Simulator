import React from 'react';
import { CABLE_TYPES } from '../constants';

export const CableExplorer = ({ selectedId, onSelect }: { selectedId: string, onSelect: (id: string) => void }) => {
  return (
    <div className="grid grid-cols-1 gap-2">
      {CABLE_TYPES.map(cable => (
        <button
          key={cable.id}
          onClick={() => onSelect(cable.id)}
          className={`p-3 rounded-xl border text-left transition-all ${
            selectedId === cable.id
              ? 'bg-prussian-blue text-white border-prussian-blue shadow-lg'
              : 'bg-white text-coffee border-coffee/10 hover:border-coffee/30'
          }`}
        >
          <div className="flex justify-between items-center mb-1">
            <span className="font-bold text-xs">{cable.name}</span>
            <span className={`text-[8px] px-1.5 py-0.5 rounded-full uppercase ${selectedId === cable.id ? 'bg-white/20' : 'bg-coffee/5'}`}>
              {cable.type}
            </span>
          </div>
          <p className={`text-[9px] leading-tight ${selectedId === cable.id ? 'text-white/70' : 'text-coffee/60'}`}>
            {cable.description}
          </p>
        </button>
      ))}
    </div>
  );
};