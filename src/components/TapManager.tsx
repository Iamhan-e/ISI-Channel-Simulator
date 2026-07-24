import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { MultipathTap } from '../types';

export const TapManager = ({ taps, onChange }: { taps: MultipathTap[], onChange: (taps: MultipathTap[]) => void }) => {
  const [editingValues, setEditingValues] = useState<Record<string, string>>({});

  const addTap = () => {
    if (taps.length >= 8) return;
    const lastTap = taps[taps.length - 1];
    const newTap: MultipathTap = {
      id: Math.random().toString(36).substr(2, 9),
      delay: lastTap.delay + 0.2e-6,
      gain: Math.max(0.1, lastTap.gain * 0.7)
    };
    onChange([...taps, newTap]);
  };

  const removeTap = (id: string) => {
    if (taps.length <= 1) return;
    onChange(taps.filter(t => t.id !== id));
  };

  const updateTap = (id: string, field: keyof MultipathTap, value: number) => {
    onChange(taps.map(t => t.id === id ? { ...t, [field]: value } : t));
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <div className="space-y-1">
          <h4 className="text-[10px] font-bold uppercase tracking-wider text-coffee/60">Channel Taps</h4>
          <p className="text-[9px] text-coffee/40 leading-relaxed">
            Tap gains are <span className="font-bold">relative amplitudes</span> (LOS tap = 1.0 = full signal).
            Path loss from distance and frequency is applied globally after all taps are summed —
            it is not included in these gain values.
          </p>
        </div>
        <button
          onClick={addTap}
          disabled={taps.length >= 8}
          className="p-1 rounded-full bg-prussian-blue text-white disabled:opacity-30 hover:scale-110 transition-transform"
        >
          <Plus size={14} />
        </button>
      </div>
      <div className="space-y-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
        {taps.map((tap, i) => (
          <div key={tap.id} className="p-3 bg-white rounded-xl border border-coffee/10 shadow-sm relative group">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-prussian-blue">Tap {i} {i === 0 && '(LOS)'}</span>
              {i > 0 && (
                <button onClick={() => removeTap(tap.id)} className="text-red-400 hover:text-red-600 transition-colors">
                  <Trash2 size={12} />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] text-coffee/60 block">Delay (μs)</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={i === 0}
                  value={editingValues[`delay-${tap.id}`] ?? (tap.delay * 1e6).toFixed(2)}
                  onChange={(e) => {
                    setEditingValues(prev => ({ ...prev, [`delay-${tap.id}`]: e.target.value }));
                  }}
                  onBlur={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!isNaN(val) && val >= 0) {
                      updateTap(tap.id, 'delay', val * 1e-6);
                      setEditingValues(prev => {
                        const next = { ...prev };
                        delete next[`delay-${tap.id}`];
                        return next;
                      });
                    } else {
                      setEditingValues(prev => {
                        const next = { ...prev };
                        delete next[`delay-${tap.id}`];
                        return next;
                      });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = parseFloat((e.target as HTMLInputElement).value);
                      if (!isNaN(val) && val >= 0) {
                        updateTap(tap.id, 'delay', val * 1e-6);
                        setEditingValues(prev => {
                          const next = { ...prev };
                          delete next[`delay-${tap.id}`];
                          return next;
                        });
                      }
                    }
                  }}
                  className="w-full bg-alabaster border-none rounded p-1 text-[10px] font-mono focus:ring-1 focus:ring-prussian-blue disabled:opacity-50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] text-coffee/60 block">Gain (linear)</label>
                <input
                   type="number"
                   step="0.01"
                   min="0"
                   max="1"
                   value={editingValues[tap.id] ?? tap.gain.toFixed(2)}
                   onChange={(e) => {
                     setEditingValues(prev => ({ ...prev, [tap.id]: e.target.value }));
                   }}
                   onBlur={(e) => {
                     const val = parseFloat(e.target.value);
                     if (!isNaN(val) && val >= 0 && val <= 1) {
                       updateTap(tap.id, 'gain', val);
                       setEditingValues(prev => {
                         const next = { ...prev };
                         delete next[tap.id];
                         return next;
                       });
                     } else {
                       setEditingValues(prev => {
                         const next = { ...prev };
                         delete next[tap.id];
                         return next;
                       });
                     }
                   }}
                   onKeyDown={(e) => {
                     if (e.key === 'Enter') {
                       const val = parseFloat((e.target as HTMLInputElement).value);
                       if (!isNaN(val) && val >= 0 && val <= 1) {
                         updateTap(tap.id, 'gain', val);
                         setEditingValues(prev => {
                           const next = { ...prev };
                           delete next[tap.id];
                           return next;
                         });
                       }
                     }
                   }}
                   className="w-full bg-alabaster border-none rounded p-1 text-[10px] font-mono focus:ring-1 focus:ring-prussian-blue"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};