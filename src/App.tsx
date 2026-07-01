import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area, BarChart, Bar, ComposedChart, Cell, Scatter, ReferenceLine, Brush
} from 'recharts';
import { 
  Activity, 
  Zap, 
  BarChart3, 
  Eye,
  Sliders,
  ChevronRight,
  Info,
  RefreshCw,
  Signal,
  Radio,
  Waves,
  Database,
  Network,
  AlertTriangle,
  CheckCircle2,
  Split,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle,
  Plus,
  Trash2,
  Shuffle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Constants ---
const SAMPLES_PER_SYMBOL = 32;
const SYMBOL_COUNT = 64; 
const TOTAL_SAMPLES = SYMBOL_COUNT * SAMPLES_PER_SYMBOL;

// --- Types ---

interface MultipathTap {
  id: string;
  delay: number; // seconds
  gain: number; // 0.0 to 1.0 (linear)
  phase?: number; // degrees
}

interface CableSpecification {
  id: string;
  name: string;
  type: 'coax' | 'twisted-pair' | 'fiber';
  attenuationCoeff: (frequencyMHz: number) => number; // Returns dB/m
  maxFrequency: number; // MHz
  description: string;
}

const CABLE_TYPES: CableSpecification[] = [
  {
    id: 'rg58',
    name: 'RG-58 Coax',
    type: 'coax',
    attenuationCoeff: (f) => 0.02 * Math.sqrt(f),
    maxFrequency: 1000,
    description: 'Standard 50Ω coaxial cable for radio signals.'
  },
  {
    id: 'rg213',
    name: 'RG-213 Coax',
    type: 'coax',
    attenuationCoeff: (f) => 0.01 * Math.sqrt(f),
    maxFrequency: 1000,
    description: 'Low-loss 50Ω coaxial cable for high power.'
  },
  {
    id: 'cat5e',
    name: 'Cat5e UTP',
    type: 'twisted-pair',
    attenuationCoeff: (f) => 0.015 * Math.sqrt(f),
    maxFrequency: 100,
    description: 'Standard Ethernet cable for data networking.'
  },
  {
    id: 'cat6',
    name: 'Cat6 UTP',
    type: 'twisted-pair',
    attenuationCoeff: (f) => 0.012 * Math.sqrt(f),
    maxFrequency: 250,
    description: 'Higher performance Ethernet cable.'
  },
  {
    id: 'smf',
    name: 'Single-Mode Fiber',
    type: 'fiber',
    attenuationCoeff: () => 0.0002, // Essentially flat
    maxFrequency: 100000,
    description: 'High-bandwidth optical fiber.'
  }
];

interface SimulationParams {
  sourceType: 'random' | 'alternating' | 'allOnes' | 'impulse';
  symbolRate: number; // symbols per second (normalized)
  txPowerDbm: number;
  channelType: 'wired' | 'wireless';
  distance: number; // meters
  cableTypeId: string;
  pathLossModel: 'free-space' | 'log-distance';
  taps: MultipathTap[];
  txAntennaGain: number;
  rxAntennaGain: number;
  useMatchedFilter: boolean;
  pulseShape: 'rectangular' | 'raisedCosine';
  rolloffFactor: number;
  frequencyMHz: number; // Carrier frequency in MHz
  temperature: number; // Kelvin
  noiseFigure: number; // dB
  showIsiOverlay: boolean;
  showErrorOverlay: boolean;
  showPatternColors: boolean;
  showIdealComparison: boolean;
  highlightPattern: string; // e.g. "101"
  showAttenuationAsVoltage: boolean;
  showCleanEye: boolean;
}

interface SimulationResult {
  txSignal: number[];
  rxSignal: number[];
  rxSignalClean: number[];
  rxSignalNoisy: number[];
  rxSignalIdealNoisy: number[];
  txAmp: number;
  channelGain: number;
  linkBudget: {
    txPower: number;
    pathLoss: number;
    cableLoss?: number;
    antennaGains?: number;
    rxPower: number;
    noiseFloor: number;
    interferencePower: number;
    sinr: number;
    margin: number;
  };
  ber: number;
  measuredBer: number;
  actualSnrDb: number;
  eyeOpening: number;
  occupiedBandwidth: number;
  rmsDelaySpread: number;
  eyeOpeningIdeal: number;
  isiPenaltyDb: number;
  worstCaseIsi: number;
  symbolBoundaries: number[];
  nyquistWarning: boolean;
  bandwidthEfficiency: number;
  timeArray: number[];
  sampleDuration: number;
}

// --- Math Utilities ---

function qFunction(x: number): number {
  if (x < 0) return 1 - qFunction(-x);
  if (x === 0) return 0.5;
  return 0.5 * Math.exp(-x * x / 2) / (Math.sqrt(2 * Math.PI) * (0.8 * x + 0.5 * Math.sqrt(x * x + 2)));
}

// --- Utility for ETB Currency ---
const formatETB = (value: number, decimals: number = 0) => {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
};

// --- Components ---

const AnimatedValue = ({ value, prefix = '', suffix = '', decimals = 0, duration = 500 }: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
}) => {
  const [displayValue, setDisplayValue] = useState(value);
  const previousValue = useRef(value);
  
  useEffect(() => {
    const startValue = previousValue.current;
    const diff = value - startValue;
    const startTime = performance.now();
    
    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startValue + diff * eased;
      setDisplayValue(current);
      
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    
    requestAnimationFrame(animate);
    previousValue.current = value;
  }, [value, duration]);
  
  return (
    <span>
      {prefix}{displayValue.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}
    </span>
  );
};

const ChangeIndicator = ({ current, previous }: { current: number; previous: number }) => {
  const diff = current - previous;
  const pct = previous !== 0 ? (diff / previous) * 100 : 0;
  
  if (Math.abs(diff) < 0.01) return null;
  
  return (
    <motion.span 
      initial={{ opacity: 0, y: -5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn(
        "text-[9px] font-bold ml-2",
        diff > 0 ? "text-rose-400" : "text-emerald-400"
      )}
    >
      {diff > 0 ? '↑' : '↓'} {Math.abs(diff).toFixed(0)}
      {previous !== 0 && ` (${Math.abs(pct).toFixed(0)}%)`}
    </motion.span>
  );
};

const CableAttenuationGraph = ({ cable, occupiedBandwidth }: { cable: CableSpecification, occupiedBandwidth: number }) => {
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

const AttenuationCurve = ({ cable, frequency, maxDistance, showAttenuationAsVoltage, currentDistance }: { 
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

const SectionHeader = ({ number, title, subtitle }: { number: string, title: string, subtitle: string }) => (
  <div className="mb-8 border-l-4 border-khaki pl-6">
    <div className="flex items-center gap-3">
      <span className="text-khaki font-mono font-bold text-xl">{number}</span>
      <h2 className="text-2xl font-display font-bold uppercase tracking-tight text-prussian-blue">{title}</h2>
    </div>
    <p className="text-coffee/70 text-sm font-medium mt-1">{subtitle}</p>
  </div>
);

const HeaderMetric = ({ label, value, unit, color = "text-alabaster" }: { label: string, value: string | number, unit?: string, color?: string }) => (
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

const SystemBlockDiagram = ({ params, results }: { params: SimulationParams, results: SimulationResult }) => {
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


const WiredAttenuationDisplay = ({ cable, distance, frequency, symbolRate, pulseShape, rolloffFactor, showAttenuationAsVoltage, onToggle }: { 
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
const LinkBudgetWaterfall = ({ budget }: { budget: SimulationResult['linkBudget'] }) => {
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

const MultipathTimeline = ({ taps }: { taps: MultipathTap[] }) => {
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

const CableExplorer = ({ selectedId, onSelect }: { selectedId: string, onSelect: (id: string) => void }) => {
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

const TapManager = ({ taps, onChange }: { taps: MultipathTap[], onChange: (taps: MultipathTap[]) => void }) => {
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

const EyeDiagram = ({ 
  signal, 
  rxSignalClean,
  signalIdeal,
  samplesPerSymbol, 
  symbolRate, 
  eyeOpening,
  eyeOpeningIdeal = 1.0,
  taps,
  showIsiOverlay,
  symbols,
  txAmp,
  channelGain,
  txSignal,
  showErrorOverlay = true,
  showPatternColors = true,
  highlightPattern = '',
  showIdealComparison = false
}: { 
  signal: number[], 
  rxSignalClean: number[],
  signalIdeal?: number[],
  samplesPerSymbol: number, 
  symbolRate: number, 
  eyeOpening: number,
  eyeOpeningIdeal?: number,
  taps: MultipathTap[],
  showIsiOverlay: boolean,
  symbols: number[],
  txAmp: number,
  channelGain: number,
  txSignal: number[],
  showErrorOverlay?: boolean,
  showPatternColors?: boolean,
  highlightPattern?: string,
  showIdealComparison?: boolean
}) => {
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    symbolIdx: number;
    sent: number;
    received: number;
    noise: number;
    isi: number;
    x: number;
    y: number;
  } | null>(null);

  // Draw the static eye diagram (traces, grid, headers)
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;

    const drawBase = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      
      if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
      }
      
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const width = rect.width;
      const height = rect.height;
      ctx.clearRect(0, 0, width, height);

      const drawSingleEye = (
        data: number[], 
        opening: number, 
        xOffset: number, 
        eyeWidth: number, 
        title: string,
        isActual: boolean
      ) => {
        let maxAmp = 0;
        for (let i = 0; i < data.length; i++) {
          maxAmp = Math.max(maxAmp, Math.abs(data[i]));
        }
        const scale = maxAmp > 0 ? (height * 0.35) / maxAmp : 1;
        const symbolsToShow = 2;
        const traceLength = symbolsToShow * samplesPerSymbol;
        const symbolPeriod = 1 / (symbolRate * 1e6);

        // Header Background
        ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
        ctx.fillRect(xOffset, 0, eyeWidth, 48);

        // Header Text
        ctx.fillStyle = '#1e1b4b';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${title.toUpperCase()}`, xOffset + eyeWidth / 2, 24);
        ctx.fillStyle = opening < 0.3 ? '#ef4444' : '#059669';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.fillText(`EYE OPENING: ${(opening * 100).toFixed(1)}%`, xOffset + eyeWidth / 2, 40);
        ctx.textAlign = 'left';

        // Traces
        for (let startIdx = 0; startIdx < data.length - traceLength; startIdx += samplesPerSymbol) {
          const n = startIdx / samplesPerSymbol;
          const curr = symbols[n];
          const prev = n > 0 ? symbols[n - 1] : curr;
          const next = symbols[n + 1];
          
          const baseColor = getTraceColor(curr, prev, next);
          const highlighted = highlightPattern ? isPatternMatch(n) : false;

          ctx.beginPath();
          ctx.globalAlpha = highlighted ? 0.8 : (showPatternColors ? 0.3 : 0.12);
          ctx.strokeStyle = baseColor;
          ctx.lineWidth = highlighted ? 3 : 1;
          
          for (let j = 0; j < traceLength; j++) {
            const x = xOffset + (j / (traceLength - 1)) * eyeWidth;
            const y = height / 2 - (data[startIdx + j] * scale);
            if (j === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Grid
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(94, 80, 63, 0.1)';
        ctx.lineWidth = 0.5;
        for (let symbol = 0; symbol <= symbolsToShow; symbol++) {
          const x = xOffset + (symbol / symbolsToShow) * eyeWidth;
          ctx.beginPath();
          ctx.moveTo(x, 45);
          ctx.lineTo(x, height - 20);
          ctx.stroke();
        }

        // Threshold
        const threshold = height / 2;
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.3)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(xOffset, threshold);
        ctx.lineTo(xOffset + eyeWidth, threshold);
        ctx.stroke();
        ctx.setLineDash([]);

        // ISI Overlay
        if (isActual && showIsiOverlay) {
          const samplingPoint = xOffset + eyeWidth / 2;
          const symbolPeriod = 1 / (symbolRate * 1e6);
          const pixelsPerSample = eyeWidth / traceLength;

          ctx.strokeStyle = '#ea580c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(samplingPoint, 45);
          ctx.lineTo(samplingPoint, height - 20);
          ctx.stroke();

          taps.slice(1).forEach(tap => {
            const tapDelaySamples = (tap.delay / symbolPeriod) * samplesPerSymbol;
            const ghostX = samplingPoint + (tapDelaySamples * pixelsPerSample);
            if (ghostX < xOffset + eyeWidth) {
              ctx.strokeStyle = 'rgba(168, 85, 247, 0.5)'; // Purple for interference
              ctx.setLineDash([3, 3]);
              ctx.beginPath();
              ctx.moveTo(ghostX, 45);
              ctx.lineTo(ghostX, height - 20);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          });
        }

        // Errors
        if (isActual && showErrorOverlay) {
          const samplingIdxInSymbol = Math.floor(samplesPerSymbol / 2);
          for (let n = 0; n < symbols.length - 1; n++) {
            const sampleIdx = n * samplesPerSymbol + samplingIdxInSymbol;
            if (sampleIdx >= data.length) continue;
            const receivedVal = data[sampleIdx];
            const sentVal = symbols[n];
            if ((sentVal === 1 && receivedVal < 0) || (sentVal === -1 && receivedVal > 0)) {
              ctx.strokeStyle = '#ef4444';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(xOffset + eyeWidth / 2, height / 2 - (receivedVal * scale), 4, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
      };

      const getTraceColor = (curr: number, prev: number, next: number) => {
        if (!showPatternColors) return '#312e81';
        if (curr === 1 && prev === 1) return '#1e40af';
        if (curr === 1 && prev === -1) return '#60a5fa';
        if (curr === -1 && prev === 1) return '#c2410c';
        if (curr === -1 && prev === -1) return '#fb923c';
        return '#9333ea';
      };

      const isPatternMatch = (idx: number) => {
        if (!highlightPattern) return false;
        const pattern = highlightPattern.split('').map(s => s === '1' ? 1 : -1);
        for (let i = 0; i < pattern.length; i++) {
          if (symbols[idx + i] !== pattern[i]) return false;
        }
        return true;
      };

      if (showIdealComparison && signalIdeal) {
        const eyeWidth = width / 2;
        drawSingleEye(signalIdeal, eyeOpeningIdeal, 0, eyeWidth, 'Ideal Channel', false);
        drawSingleEye(signal, eyeOpening, eyeWidth, eyeWidth, 'Actual Channel', true);

        // Separation Line
        ctx.fillStyle = '#22333B';
        ctx.fillRect(width / 2 - 2, 0, 4, height);
        ctx.fillStyle = '#C6AC8F';
        ctx.fillRect(width / 2 - 0.5, 0, 1, height);
      } else {
        drawSingleEye(signal, eyeOpening, 0, width, 'Received Eye Diagram', true);
      }
    };

    const resizeObserver = new ResizeObserver(() => drawBase());
    resizeObserver.observe(canvas.parentElement!);
    drawBase();
    return () => resizeObserver.disconnect();
  }, [signal, signalIdeal, samplesPerSymbol, symbolRate, eyeOpening, eyeOpeningIdeal, taps, showIsiOverlay, symbols, showErrorOverlay, showPatternColors, highlightPattern, showIdealComparison]);

  // Draw the dynamic overlay (hover lines)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const width = rect.width;
    const height = rect.height;
    ctx.clearRect(0, 0, width, height);

    if (hoverInfo && showIdealComparison && signalIdeal) {
      ctx.strokeStyle = 'rgba(34, 51, 59, 0.3)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;

      // Main line
      ctx.beginPath();
      ctx.moveTo(hoverInfo.x, 0);
      ctx.lineTo(hoverInfo.x, height);
      ctx.stroke();
      
      // Mirror line
      const mirrorX = hoverInfo.x > width / 2 ? hoverInfo.x - width / 2 : hoverInfo.x + width / 2;
      ctx.beginPath();
      ctx.moveTo(mirrorX, 0);
      ctx.lineTo(mirrorX, height);
      ctx.stroke();

      // Horizontal connection
      ctx.beginPath();
      ctx.moveTo(hoverInfo.x, hoverInfo.y);
      ctx.lineTo(mirrorX, hoverInfo.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [hoverInfo, showIdealComparison, signalIdeal]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const isSplit = showIdealComparison && signalIdeal;
    const eyeWidth = isSplit ? rect.width / 2 : rect.width;
    const mouseX = e.clientX - rect.left;
    const relativeX = isSplit ? mouseX % eyeWidth : mouseX;
    const xFromCenter = relativeX - eyeWidth / 2;

    if (Math.abs(xFromCenter) < 20) {
      const mouseY = e.clientY - rect.top;
      const activeSignal = (isSplit && mouseX < eyeWidth) ? signalIdeal! : signal;
      
      let maxAmp = 0;
      for (let i = 0; i < activeSignal.length; i++) maxAmp = Math.max(maxAmp, Math.abs(activeSignal[i]));
      const scale = (rect.height * 0.32) / maxAmp;
      const threshold = rect.height / 2;

      let bestIdx = -1;
      let minDist = Infinity;
      const samplingIdx = Math.floor(samplesPerSymbol / 2);

      for (let n = 0; n < symbols.length - 1; n++) {
        const sIdx = n * samplesPerSymbol + samplingIdx;
        if (sIdx >= activeSignal.length) continue;
        const dist = Math.abs(mouseY - (threshold - activeSignal[sIdx] * scale));
        if (dist < minDist) { minDist = dist; bestIdx = n; }
      }

      if (bestIdx !== -1 && minDist < 30) {
        const n = bestIdx;
        const sIdx = n * samplesPerSymbol + samplingIdx;
        const clean = rxSignalClean[sIdx];
        let effectiveMainGain = taps[0].gain;
        for (let i = 1; i < taps.length; i++) {
          if (taps[i].delay === 0) {
            effectiveMainGain += taps[i].gain;
          }
        }
        setHoverInfo({
          symbolIdx: n,
          sent: symbols[n],
          received: activeSignal[sIdx],
          noise: activeSignal[sIdx] - clean,
          isi: clean - (txSignal[sIdx] * txAmp * effectiveMainGain * channelGain),
          x: mouseX,
          y: mouseY
        });
      } else {
        setHoverInfo({ symbolIdx: -1, sent: 0, received: 0, noise: 0, isi: 0, x: mouseX, y: mouseY });
      }
    } else {
      setHoverInfo({ symbolIdx: -1, sent: 0, received: 0, noise: 0, isi: 0, x: mouseX, y: e.clientY - rect.top });
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-full bg-white rounded-xl border border-coffee/20 overflow-hidden shadow-inner group">
      <canvas ref={baseCanvasRef} className="absolute inset-0 w-full h-full" />
      <canvas 
        ref={overlayCanvasRef} 
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverInfo(null)}
        className="absolute inset-0 w-full h-full cursor-crosshair z-10"
      />
      
      <AnimatePresence>
        {hoverInfo && hoverInfo.symbolIdx !== -1 && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute z-50 bg-prussian-blue/95 text-alabaster p-3 rounded-lg shadow-2xl border border-khaki/20 text-[10px] font-mono pointer-events-none"
            style={{ 
              left: hoverInfo.x > (containerRef.current?.clientWidth || 0) * 0.7 ? hoverInfo.x - 160 : hoverInfo.x + 15, 
              top: hoverInfo.y - 40 
            }}
          >
            <div className="font-bold text-khaki mb-1 uppercase tracking-wider">Symbol {hoverInfo.symbolIdx}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <span className="text-alabaster/60">Sent:</span>
              <span className="text-right font-bold">{hoverInfo.sent > 0 ? '+1' : '-1'}</span>
              <span className="text-alabaster/60">Received:</span>
              <span className="text-right font-bold">{hoverInfo.received.toFixed(2)}V</span>
              <span className="text-alabaster/60">Noise:</span>
              <span className="text-right font-bold text-red-400">{hoverInfo.noise.toFixed(2)}V</span>
              <span className="text-alabaster/60">ISI:</span>
              <span className="text-right font-bold text-amber-400">{hoverInfo.isi.toFixed(2)}V</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface FrequencyDataPoint {
  freq: number;           // Actual frequency in MHz
  freqDisplay: string;    // Formatted for X-axis label
  tx: number;             // TX spectrum in dBm/Hz or dB
  channel: number;        // Channel response H(f) in dB
  rx: number;             // RX spectrum in dBm/Hz or dB
  noiseFloor?: number;    // Optional: show noise floor
}

const calculateWiredFrequencyData = (
  cable: CableSpecification,
  distance: number,
  symbolRate: number,
  pulseShape: 'rectangular' | 'raisedCosine',
  rolloffFactor: number,
  txPowerDbm: number,
  noiseFloorDbm: number
): FrequencyDataPoint[] => {
  const numPoints = 128;
  const maxFreq = cable.maxFrequency;
  const data: FrequencyDataPoint[] = [];

  for (let i = 0; i < numPoints; i++) {
    const f_MHz = 1 + (i / (numPoints - 1)) * (maxFreq - 1);
    const alphaDbPerMeter = cable.attenuationCoeff(f_MHz);
    const totalLossDb = alphaDbPerMeter * distance;
    const channelResponseDb = -totalLossDb;

    // TX Spectrum (baseband equivalent for wired)
    const f_norm = f_MHz / symbolRate;
    let txSpecDbRelative = -100;

    if (pulseShape === 'rectangular') {
      const sinc = f_MHz === 0 ? 1 : Math.sin(Math.PI * f_norm) / (Math.PI * f_norm);
      txSpecDbRelative = 20 * Math.log10(Math.max(Math.abs(sinc), 1e-5));
    } else {
      const alpha = rolloffFactor;
      if (f_norm <= (1 - alpha) / 2) {
        txSpecDbRelative = 0;
      } else if (f_norm <= (1 + alpha) / 2) {
        const cos_arg = (Math.PI / alpha) * (f_norm - (1 - alpha) / 2);
        txSpecDbRelative = 20 * Math.log10(Math.max(0.5 * (1 + Math.cos(cos_arg)), 1e-5));
      } else {
        txSpecDbRelative = -100;
      }
    }

    const txSpecDb = txPowerDbm + txSpecDbRelative;
    const rxSpecDb = Math.max(txSpecDb + channelResponseDb, noiseFloorDbm);

    data.push({
      freq: f_MHz,
      freqDisplay: f_MHz.toFixed(0),
      tx: txSpecDb,
      channel: channelResponseDb,
      rx: rxSpecDb,
      noiseFloor: noiseFloorDbm
    });
  }
  return data;
};

const calculateWirelessFrequencyData = (
  taps: MultipathTap[],
  carrierFreqMHz: number,
  occupiedBandwidthMHz: number,
  distance: number,
  symbolRateMHz: number,
  pulseShape: 'rectangular' | 'raisedCosine',
  rolloffFactor: number,
  txPowerDbm: number,
  noiseFloorDbm: number
): FrequencyDataPoint[] => {
  const numPoints = 128;
  const data: FrequencyDataPoint[] = [];
  // Widen span to show multipath frequency selectivity clearly
  const spanMHz = Math.max(occupiedBandwidthMHz * 10, 5); // At least 5MHz span
  const startFreq = carrierFreqMHz - spanMHz / 2;
  const endFreq = carrierFreqMHz + spanMHz / 2;

  for (let i = 0; i < numPoints; i++) {
    const f_MHz = startFreq + (i / (numPoints - 1)) * (endFreq - startFreq);
    const basebandFreqMHz = f_MHz - carrierFreqMHz;
    
    // Multipath H(f)
    let H_real = 0;
    let H_imag = 0;
    taps.forEach(tap => {
      H_real += tap.gain * Math.cos(2 * Math.PI * basebandFreqMHz * 1e6 * tap.delay);
      H_imag -= tap.gain * Math.sin(2 * Math.PI * basebandFreqMHz * 1e6 * tap.delay);
    });
    const multipathDb = 20 * Math.log10(Math.max(Math.sqrt(H_real**2 + H_imag**2), 1e-5));

    // Free-space path loss
    const frequencyHz = f_MHz * 1e6;
    const c = 3e8;
    const fspl = 20 * Math.log10(distance) + 20 * Math.log10(frequencyHz) + 20 * Math.log10(4 * Math.PI / c);
    const channelResponseDb = multipathDb - fspl;

    // TX Spectrum centered at carrier
    const f_norm = Math.abs(basebandFreqMHz) / symbolRateMHz;
    let txSpecDbRelative = -100;

    if (pulseShape === 'rectangular') {
      const sinc = basebandFreqMHz === 0 ? 1 : Math.sin(Math.PI * f_norm) / (Math.PI * f_norm);
      txSpecDbRelative = 20 * Math.log10(Math.max(Math.abs(sinc), 1e-5));
    } else {
      const alpha = rolloffFactor;
      if (f_norm <= (1 - alpha) / 2) {
        txSpecDbRelative = 0;
      } else if (f_norm <= (1 + alpha) / 2) {
        const cos_arg = (Math.PI / alpha) * (f_norm - (1 - alpha) / 2);
        txSpecDbRelative = 20 * Math.log10(Math.max(0.5 * (1 + Math.cos(cos_arg)), 1e-5));
      } else {
        txSpecDbRelative = -100;
      }
    }

    const txSpecDb = txPowerDbm + txSpecDbRelative;
    const rxSpecDb = Math.max(txSpecDb + channelResponseDb, noiseFloorDbm);

    data.push({
      freq: f_MHz,
      freqDisplay: f_MHz.toFixed(1),
      tx: txSpecDb,
      channel: channelResponseDb,
      rx: rxSpecDb,
      noiseFloor: noiseFloorDbm
    });
  }
  return data;
};

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('Signal Origin');
  const [params, setParams] = useState<SimulationParams>({
    sourceType: 'random',
    symbolRate: 1,
    txPowerDbm: 0,
    channelType: 'wireless',
    distance: 100,
    cableTypeId: 'rg58',
    pathLossModel: 'free-space',
    taps: [
      { id: '0', delay: 0, gain: 1.0 },
      { id: '1', delay: 0.5e-6, gain: 0.3 }
    ],
    txAntennaGain: 0,
    rxAntennaGain: 0,
    useMatchedFilter: false,
    pulseShape: 'rectangular',
    rolloffFactor: 0.5,
    frequencyMHz: 2400, // 2.4 GHz
    temperature: 290,
    noiseFigure: 5,
    showIsiOverlay: true,
    showErrorOverlay: true,
    showPatternColors: true,
    showIdealComparison: true,
    showCleanEye: false,
    highlightPattern: '',
    showAttenuationAsVoltage: false,
  });

  const [symbols, setSymbols] = useState(() => 
    Array.from({length: SYMBOL_COUNT}, () => Math.random() < 0.5 ? 1 : -1)
  );

  useEffect(() => {
    let newSymbols: number[];
    switch (params.sourceType) {
      case 'alternating':
        newSymbols = Array.from({length: SYMBOL_COUNT}, (_, i) => i % 2 === 0 ? 1 : -1);
        break;
      case 'allOnes':
        newSymbols = Array.from({length: SYMBOL_COUNT}, () => 1);
        break;
      case 'impulse':
        newSymbols = Array.from({length: SYMBOL_COUNT}, (_, i) => i === Math.floor(SYMBOL_COUNT / 2) ? 1 : -1);
        break;
      case 'random':
      default:
        // Keep existing random symbols if they are already random
        return; 
    }
    setSymbols(newSymbols);
  }, [params.sourceType]);

  const results = useMemo(() => {
    const txSignal: number[] = new Array(TOTAL_SAMPLES).fill(0);
    
    const symbolDuration = 1 / (params.symbolRate * 1e6); // seconds
    const sampleDuration = symbolDuration / SAMPLES_PER_SYMBOL;
    const timeArray = Array.from({ length: TOTAL_SAMPLES }, (_, i) => i * sampleDuration);

    // 1. Source Generation & Pulse Shaping
    const alpha = params.pulseShape === 'raisedCosine' ? params.rolloffFactor : 0;
    const occupiedBandwidth = params.pulseShape === 'raisedCosine'
      ? params.symbolRate * (1 + params.rolloffFactor) / 2
      : params.symbolRate;
    const span = 4; // span of the pulse filter in symbols

    if (params.pulseShape === 'rectangular') {
      for (let n = 0; n < SYMBOL_COUNT; n++) {
        const start = n * SAMPLES_PER_SYMBOL;
        for (let i = 0; i < SAMPLES_PER_SYMBOL; i++) {
          if (start + i < TOTAL_SAMPLES) txSignal[start + i] = symbols[n];
        }
      }
    } else {
      for (let n = 0; n < SYMBOL_COUNT; n++) {
        const center = n * SAMPLES_PER_SYMBOL;
        for (let i = -span * SAMPLES_PER_SYMBOL; i <= span * SAMPLES_PER_SYMBOL; i++) {
          const idx = center + i;
          if (idx >= 0 && idx < TOTAL_SAMPLES) {
            const t_T = i / SAMPLES_PER_SYMBOL;
            let p_t = 0;
            if (t_T === 0) {
              p_t = 1;
            } else if (Math.abs(Math.abs(2 * alpha * t_T) - 1) < 1e-10) {
              p_t = (Math.PI / 4) * (Math.sin(Math.PI / (2 * alpha)) / (Math.PI / (2 * alpha)));
            } else {
              const sinc = Math.sin(Math.PI * t_T) / (Math.PI * t_T);
              const cosPart = Math.cos(Math.PI * alpha * t_T) / (1 - Math.pow(2 * alpha * t_T, 2));
              p_t = sinc * cosPart;
            }
            txSignal[idx] += symbols[n] * p_t;
          }
        }
      }
    }

    const txPowerWatts = Math.pow(10, (params.txPowerDbm - 30) / 10);
    const txAmp = Math.sqrt(txPowerWatts * 50); // For 50Ω impedance
    const txSignalScaled = txSignal.map(v => v * txAmp);

    // 2. Channel Modeling
    let pathLossDb = 0;
    let cableLossDb = 0;
    let antennaGains = 0;

    if (params.channelType === 'wireless') {
      const frequencyHz = params.frequencyMHz * 1e6;
      const c = 3e8;
      if (params.pathLossModel === 'free-space') {
        pathLossDb = 20 * Math.log10(params.distance) + 20 * Math.log10(frequencyHz) + 20 * Math.log10(4 * Math.PI / c);
      } else {
        const d0 = 1;
        const pl0 = 20 * Math.log10(d0) + 20 * Math.log10(frequencyHz) + 20 * Math.log10(4 * Math.PI / c);
        pathLossDb = pl0 + 10 * 3 * Math.log10(params.distance / d0);
      }
      antennaGains = params.txAntennaGain + params.rxAntennaGain;
    } else {
      const cable = CABLE_TYPES.find(c => c.id === params.cableTypeId) || CABLE_TYPES[0];
      const effectiveFrequency = Math.min(occupiedBandwidth, cable.maxFrequency);
      const alphaDbPerMeter = cable.attenuationCoeff(effectiveFrequency);
      cableLossDb = alphaDbPerMeter * params.distance;
      pathLossDb = cableLossDb;
    }

    const rxPowerDbm = params.txPowerDbm - pathLossDb + antennaGains;
    const channelGain = Math.pow(10, (-pathLossDb + antennaGains) / 20);
    
    // 3. Multipath Convolution (N-Tap) with Fractional Delay
    let rawReceivedSignal: number[] = new Array(TOTAL_SAMPLES).fill(0);
    for (const tap of params.taps) {
      const delaySamples = (tap.delay / symbolDuration) * SAMPLES_PER_SYMBOL;
      const integerDelay = Math.floor(delaySamples);
      const fractionalDelay = delaySamples - integerDelay;
      
      for (let i = integerDelay; i < TOTAL_SAMPLES; i++) {
        const prev = txSignalScaled[i - integerDelay];
        const next = (i - integerDelay - 1 >= 0) ? txSignalScaled[i - integerDelay - 1] : 0;
        // Linear interpolation for fractional delay
        const delayedValue = prev * (1 - fractionalDelay) + next * fractionalDelay;
        rawReceivedSignal[i] += tap.gain * delayedValue;
      }
    }

    // Apply path loss and antenna gains ONCE after multipath summation
    const rxSignalClean = rawReceivedSignal.map(v => v * channelGain);

    // 4. Noise & SINR Calculation
    const bandwidthHz = params.symbolRate * 1e6;
    const k = 1.38e-23;
    const T = params.temperature;
    const noiseFloorWatts = k * T * bandwidthHz * Math.pow(10, params.noiseFigure / 10);
    const noiseFloorDbm = 10 * Math.log10(noiseFloorWatts) + 30;

    let effectiveMainGain = params.taps[0].gain;
    for (let i = 1; i < params.taps.length; i++) {
      if (params.taps[i].delay === 0) {
        effectiveMainGain += params.taps[i].gain;
      }
    }
    const signalPowerWatts = Math.pow(effectiveMainGain * txAmp * channelGain, 2) / 50;
    const interferencePowerWatts = params.taps.slice(1).reduce((sum, tap) => {
      if (tap.delay === 0) return sum;
      return sum + Math.pow(tap.gain * txAmp * channelGain, 2) / 50;
    }, 0);
    
    const sinrLinear = signalPowerWatts / (interferencePowerWatts + noiseFloorWatts);
    const sinrDb = 10 * Math.log10(sinrLinear);

    const noiseStdDev = Math.sqrt(noiseFloorWatts * 50); 
    const rxSignalNoisy = rxSignalClean.map(v => {
      const u1 = Math.random();
      const u2 = Math.random();
      const noise = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2) * noiseStdDev;
      return v + noise;
    });

    const rxSignalIdealClean = txSignalScaled.map(v => v * channelGain);
    const rxSignalIdealNoisy = rxSignalIdealClean.map(v => {
      const u1 = Math.random();
      const u2 = Math.random();
      const noise = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2) * noiseStdDev;
      return v + noise;
    });

    if (params.useMatchedFilter) {
      const filteredSignal = new Array(TOTAL_SAMPLES).fill(0);
      for (let i = 0; i < rxSignalNoisy.length; i += SAMPLES_PER_SYMBOL) {
        let symbolEnergy = 0;
        for (let j = 0; j < SAMPLES_PER_SYMBOL && i + j < rxSignalNoisy.length; j++) {
          symbolEnergy += rxSignalNoisy[i + j];
        }
        const symbolDecision = symbolEnergy / SAMPLES_PER_SYMBOL;
        for (let j = 0; j < SAMPLES_PER_SYMBOL && i + j < rxSignalNoisy.length; j++) {
          filteredSignal[i + j] = symbolDecision;
        }
      }
    }

    // 5. Performance Metrics
    const h_main = effectiveMainGain;
    
    // Calculate symbol period
    const symbolPeriod = 1 / (params.symbolRate * 1e6); // seconds

    // Calculate ISI at the sampling instant for each interfering tap
    const getPulseValue = (t_normalized: number): number => {
      // t_normalized = time offset in symbol periods (e.g., 0.5 = half a symbol)
      if (params.pulseShape === 'rectangular') {
        // Rectangular pulse: interference if delay is within same symbol period
        const fracDelay = ((t_normalized % 1) + 1) % 1; // Normalize to [0, 1)
        return fracDelay <= 0.5 ? 1 : 0;
      } else {
        // Raised cosine: use sinc * cos rolloff formula at the delay offset
        const t = t_normalized;
        const alpha = params.rolloffFactor;
        if (Math.abs(t) < 1e-10) return 1;
        if (Math.abs(Math.abs(2 * alpha * t) - 1) < 1e-10) {
          return (Math.PI / 4) * (Math.sin(Math.PI / (2 * alpha)) / (Math.PI / (2 * alpha)));
        }
        const sinc = Math.sin(Math.PI * t) / (Math.PI * t);
        const cosPart = Math.cos(Math.PI * alpha * t) / (1 - Math.pow(2 * alpha * t, 2));
        return sinc * cosPart;
      }
    };

    // Calculate weighted ISI: sum of |gain_i × pulse(delay_i / symbolPeriod)|
    let isi_weighted = 0;
    for (let i = 1; i < params.taps.length; i++) {
      const tap = params.taps[i];
      if (tap.delay === 0) continue; // Skip zero-delay taps since they are merged into coherent main gain
      const delayInSymbols = tap.delay / symbolPeriod;
      const pulseValue = getPulseValue(delayInSymbols);
      isi_weighted += Math.abs(tap.gain * pulseValue);
    }

    const eyeOpening = Math.max(0, (h_main - isi_weighted) / h_main);
    
    let errors = 0;
    const samplingPoint = Math.floor(SAMPLES_PER_SYMBOL / 2);
    for (let i = 0; i < SYMBOL_COUNT; i++) {
      const sampleIdx = i * SAMPLES_PER_SYMBOL + samplingPoint;
      if (sampleIdx < rxSignalNoisy.length) {
        const receivedBit = rxSignalNoisy[sampleIdx] > 0 ? 1 : -1;
        if (receivedBit !== symbols[i]) errors++;
      }
    }
    const measuredBer = errors / SYMBOL_COUNT;

    // RMS Delay Spread calculation
    const totalPower = params.taps.reduce((acc, t) => acc + t.gain**2, 0);
    const meanDelay = params.taps.reduce((acc, t) => acc + (t.gain**2 * t.delay), 0) / totalPower;
    const secondMomentDelay = params.taps.reduce((acc, t) => acc + (t.gain**2 * t.delay**2), 0) / totalPower;
    const rmsDelaySpread = Math.sqrt(Math.max(0, secondMomentDelay - meanDelay**2));

    return {
      txSignal: txSignalScaled,
      rxSignal: rxSignalClean,
      rxSignalClean,
      rxSignalNoisy,
      rxSignalIdealNoisy,
      txAmp,
      channelGain,
      linkBudget: {
        txPower: params.txPowerDbm,
        pathLoss: params.channelType === 'wireless' ? pathLossDb : 0,
        cableLoss: params.channelType === 'wired' ? cableLossDb : 0,
        antennaGains: params.channelType === 'wireless' ? antennaGains : 0,
        rxPower: rxPowerDbm,
        noiseFloor: noiseFloorDbm,
        interferencePower: 10 * Math.log10(interferencePowerWatts + 1e-20) + 30,
        sinr: sinrDb,
        margin: rxPowerDbm - noiseFloorDbm
      },
      ber: qFunction(Math.sqrt(2 * Math.pow(10, sinrDb / 10))),
      measuredBer,
      actualSnrDb: rxPowerDbm - noiseFloorDbm,
      eyeOpening,
      occupiedBandwidth,
      rmsDelaySpread,
      eyeOpeningIdeal: 1.0,
      isiPenaltyDb: 20 * Math.log10(1 / (eyeOpening + 1e-10)),
      worstCaseIsi: h_main === 0 ? 0 : isi_weighted / h_main,
      symbolBoundaries: Array.from({ length: SYMBOL_COUNT }, (_, i) => i * SAMPLES_PER_SYMBOL),
      nyquistWarning: params.channelType === 'wired' 
        ? occupiedBandwidth > (CABLE_TYPES.find(c => c.id === params.cableTypeId)?.maxFrequency || 1000)
        : false,
      bandwidthEfficiency: params.symbolRate / occupiedBandwidth,
      timeArray,
      sampleDuration
    };
  }, [params, symbols]);

  const signalData = useMemo(() => {
    const limit = 20 * SAMPLES_PER_SYMBOL;
    const startIndex = Math.floor(SYMBOL_COUNT / 2) - 10;
    const offset = Math.max(0, startIndex * SAMPLES_PER_SYMBOL);
    
    return Array.from({ length: limit }, (_, i) => ({
      time: results.timeArray[offset + i] * 1e6, // microseconds
      tx: results.txSignal[offset + i] / results.txAmp,
      rx: results.rxSignalNoisy[offset + i] / results.txAmp,
    }));
  }, [results]);

  const impulseData = useMemo(() => {
    return params.taps.map((tap, i) => ({
      tap: `h[${i}]`,
      val: tap.gain,
      delay: tap.delay * 1e6 // microseconds
    }));
  }, [params.taps]);

  const frequencyData = useMemo(() => {
    const occupiedBandwidth = params.pulseShape === 'raisedCosine'
      ? params.symbolRate * (1 + params.rolloffFactor) / 2
      : params.symbolRate;

    if (params.channelType === 'wired') {
      const cable = CABLE_TYPES.find(c => c.id === params.cableTypeId) || CABLE_TYPES[0];
      return calculateWiredFrequencyData(
        cable,
        params.distance,
        params.symbolRate,
        params.pulseShape,
        params.rolloffFactor,
        params.txPowerDbm,
        results.linkBudget.noiseFloor
      );
    } else {
      return calculateWirelessFrequencyData(
        params.taps,
        params.frequencyMHz,
        occupiedBandwidth,
        params.distance,
        params.symbolRate,
        params.pulseShape,
        params.rolloffFactor,
        params.txPowerDbm,
        results.linkBudget.noiseFloor
      );
    }
  }, [params.channelType, params.cableTypeId, params.distance, params.symbolRate, params.pulseShape, params.rolloffFactor, params.taps, params.frequencyMHz, params.txPowerDbm, results.linkBudget.noiseFloor]);

  const financialEstimation = useMemo(() => {
    let total = 0;
    let breakdown: { label: string; value: number }[] = [];
    
    // Helper to calculate antenna cost based on gain
    const calculateAntennaCost = (gain: number) => {
      // Base price for a standard antenna, scaling with gain
      const basePrice = 1000;
      return basePrice * Math.pow(1.15, gain);
    };

    if (params.channelType === 'wired') {
      const cableCost = params.distance * 45;
      const baseCost = 8500;
      total = cableCost + baseCost;
      breakdown = [
        { label: 'Cable/Distance Costs', value: cableCost },
        { label: 'Hardware Base Costs', value: baseCost },
      ];
    } else {
      const baseRadioCost = 15000;
      const txAntennaCost = calculateAntennaCost(params.txAntennaGain);
      const rxAntennaCost = calculateAntennaCost(params.rxAntennaGain);
      
      // PA cost increases with required gain if antenna is small
      const paCost = 5000 * (1 + Math.max(0, (20 - params.txAntennaGain) / 10));
      
      // Tower/Mast cost increases with antenna size/gain
      const towerCost = 10000 * (1 + (params.txAntennaGain + params.rxAntennaGain) / 40);
      
      total = baseRadioCost + txAntennaCost + rxAntennaCost + paCost + towerCost;
      
      breakdown = [
        { label: 'Base Radio Unit', value: baseRadioCost },
        { label: 'TX Antenna', value: txAntennaCost },
        { label: 'RX Antenna', value: rxAntennaCost },
        { label: 'Power Amplifier / RF Front-end', value: paCost },
        { label: 'Tower & Installation', value: towerCost },
      ];
    }

    const annualOperatingCost = total * 0.15; // 15% maintenance/power
    const fiveYearTCO = total + (annualOperatingCost * 5);
    const costPerMeter = total / params.distance;
    
    // Cost efficiency: CAPEX relative to link margin
    const costEfficiency = results.linkBudget.margin > 0 ? total / results.linkBudget.margin : Infinity;

    const recommendations: string[] = [];

    // === MARGIN-BASED RECOMMENDATIONS ===

    if (results.linkBudget.margin < 0) {
      recommendations.push(`⛔ Link has negative margin (${results.linkBudget.margin.toFixed(1)} dB). Communication impossible. Increase TX power by at least ${Math.abs(results.linkBudget.margin).toFixed(0)} dB or reduce distance.`);
    } else if (results.linkBudget.margin < 3) {
      recommendations.push(`🔴 Critical margin (${results.linkBudget.margin.toFixed(1)} dB). Link will fail with any additional loss. Increase TX power by ${(3 - results.linkBudget.margin).toFixed(0)} dB or reduce distance by ${(params.distance * (1 - Math.pow(10, -results.linkBudget.margin / 20))).toFixed(0)}m.`);
    } else if (results.linkBudget.margin < 6) {
      recommendations.push(`🟡 Low margin (${results.linkBudget.margin.toFixed(1)} dB). Consider adding 3 dB for weather/aging: increase TX power or antenna gain.`);
    } else if (results.linkBudget.margin < 10) {
      recommendations.push(`🟢 Adequate margin (${results.linkBudget.margin.toFixed(1)} dB). Sufficient for most conditions.`);
    }

    // === DISTANCE-BASED RECOMMENDATIONS ===

    const maxDistanceForCurrentConfig = params.distance * Math.pow(10, results.linkBudget.margin / 20);
    if (params.channelType === 'wireless' && results.linkBudget.margin > 0) {
      recommendations.push(`📏 Maximum range at current settings: ~${maxDistanceForCurrentConfig.toFixed(0)}m (before margin reaches 0 dB).`);
    }

    // === TX POWER RECOMMENDATIONS ===

    if (params.txPowerDbm > 27 && params.channelType === 'wireless') {
      recommendations.push(`⚠️ TX power (${params.txPowerDbm} dBm) exceeds 27 dBm. Most regulatory domains limit to 30 dBm. Verify compliance.`);
    }

    if (params.txPowerDbm < 0 && results.linkBudget.margin < 10) {
      recommendations.push(`💡 Low TX power (${params.txPowerDbm} dBm). Consider increasing to improve margin. Each 3 dB doubles effective distance.`);
    }

    // === ANTENNA RECOMMENDATIONS ===

    if (params.channelType === 'wireless' && params.txAntennaGain === 0 && params.rxAntennaGain === 0 && params.distance > 200) {
      recommendations.push(`📡 No antenna gain configured. Adding directional antennas at both ends could add up to 20+ dB of link budget.`);
    }

    if (params.txAntennaGain > 15 && params.txPowerDbm > 20) {
      recommendations.push(`⚡ High antenna gain (${params.txAntennaGain} dBi) with TX power (${params.txPowerDbm} dBm). Check EIRP limits for your region.`);
    }

    // === CABLE RECOMMENDATIONS ===

    if (params.channelType === 'wired') {
      const currentCable = CABLE_TYPES.find(c => c.id === params.cableTypeId);
      const betterCables = CABLE_TYPES.filter(c =>
        c.type === currentCable?.type &&
        c.maxFrequency >= (currentCable?.maxFrequency || 0) &&
        c.attenuationCoeff(params.frequencyMHz) < (currentCable?.attenuationCoeff(params.frequencyMHz) || Infinity) &&
        c.id !== currentCable?.id
      );

      if (betterCables.length > 0) {
        const best = betterCables[0];
        const savingsDb = ((currentCable?.attenuationCoeff(params.frequencyMHz) || 0) - best.attenuationCoeff(params.frequencyMHz)) * params.distance;
        recommendations.push(`🔌 Upgrade to ${best.name}: saves ${savingsDb.toFixed(1)} dB at current distance (${best.description.toLowerCase()}).`);
      }
    }

    // === COST OPTIMIZATION ===

    if (params.channelType === 'wireless' && params.distance < 300) {
      const wiredCost = params.distance * 45 + 8500;
      if (wiredCost < total) {
        recommendations.push(`💰 At ${params.distance}m, wired installation (~ETB ${wiredCost.toLocaleString()}) is cheaper than wireless (~ETB ${total.toLocaleString()}). Consider wired options.`);
      }
    }

    if (params.channelType === 'wired' && params.distance > 1000) {
      recommendations.push(`💰 At ${params.distance}m, wireless may be more cost-effective than wired. Cable costs scale linearly with distance.`);
    }

    // === SYMBOL RATE / BANDWIDTH ===

    if (results.nyquistWarning) {
      recommendations.push(`⚠️ Signal bandwidth (${results.occupiedBandwidth.toFixed(1)} MHz) exceeds cable capability. Reduce symbol rate below ${((CABLE_TYPES.find(c => c.id === params.cableTypeId)?.maxFrequency || 1000) / (1 + (params.pulseShape === 'raisedCosine' ? params.rolloffFactor : 0))).toFixed(1)} MBaud or upgrade cable.`);
    }

    // === ISI WARNING ===

    if (results.eyeOpening < 0.3) {
      recommendations.push(`👁 Eye opening critically low (${(results.eyeOpening * 100).toFixed(0)}%). Reduce symbol rate, use raised cosine with higher rolloff, or add equalization.`);
    } else if (results.eyeOpening < 0.6 && params.pulseShape === 'rectangular') {
      recommendations.push(`👁 Eye opening degraded (${(results.eyeOpening * 100).toFixed(0)}%). Switching to raised cosine pulse shaping may improve ISI tolerance.`);
    }

    // === NOISE OPTIMIZATION ===

    if (params.noiseFigure > 8) {
      recommendations.push(`📡 High receiver noise figure (${params.noiseFigure} dB). Consider LNA with NF < 2 dB to improve sensitivity by ${(params.noiseFigure - 2).toFixed(0)} dB.`);
    }

    if (params.temperature > 350) {
      recommendations.push(`🌡 High operating temperature (${params.temperature}K). Noise floor is ${((params.temperature - 290) / 290 * 100).toFixed(0)}% higher than room temperature.`);
    }

    return { 
      total, 
      breakdown, 
      annualOperatingCost, 
      fiveYearTCO, 
      costPerMeter,
      costEfficiency,
      recommendations
    };
  }, [
    params, 
    results.linkBudget.margin, 
    results.linkBudget.sinr,
    results.linkBudget.rxPower, 
    results.linkBudget.noiseFloor,
    params.frequencyMHz, 
    params.distance,
    params.channelType,
    params.cableTypeId
  ]);

  const previousFinancials = useRef({
    total: financialEstimation.total,
    costPerMeter: financialEstimation.costPerMeter,
    fiveYearTCO: financialEstimation.fiveYearTCO,
    breakdown: financialEstimation.breakdown,
  });

  useEffect(() => {
    previousFinancials.current = {
      total: financialEstimation.total,
      costPerMeter: financialEstimation.costPerMeter,
      fiveYearTCO: financialEstimation.fiveYearTCO,
      breakdown: financialEstimation.breakdown,
    };
  }, [financialEstimation]);

  const simulationWarnings = useMemo(() => {
    const warnings = [];
    
    // Distance warnings
    if (params.channelType === 'wireless' && params.distance > 500) {
      warnings.push('⚠️ Distance > 500m may require repeaters or high-gain antennas');
    }
    
    if (params.channelType === 'wireless' && params.distance > 1000) {
      warnings.push('⚠️ Distance > 1km is impractical for most unlicensed bands');
    }
    
    // Power warnings
    if (params.txPowerDbm > 30) {
      warnings.push('⚠️ TX power exceeds regulatory limits in most bands (max 30 dBm)');
    }
    
    if (params.txPowerDbm < -20 && params.distance > 100) {
      warnings.push('⚠️ Low TX power with long distance may result in link failure');
    }
    
    // SNR and ISI warnings
    if (results.actualSnrDb < 10 && results.eyeOpening < 0.3) {
      warnings.push('⚠️ Low SNR with significant ISI will cause unreliable communication');
    }
    
    // Symbol rate warnings
    const maxTapDelay = params.taps.length > 1
      ? Math.max(...params.taps.slice(1).map(t => t.delay))
      : 0;
    if (params.symbolRate > 2 && maxTapDelay > 0.5e-6) {
      warnings.push('⚠️ High symbol rate with long multipath delay causes severe ISI');
    }
    
    return warnings;
  }, [params, results]);

  const tabs = [
    { id: 'Signal Origin', icon: Zap },
    { id: 'Channel & Transmission', icon: Radio },
    { id: 'Received Signal', icon: Eye },
    { id: 'Frequency Domain', icon: Activity },
    { id: 'Link Analysis', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-alabaster text-prussian-blue font-sans selection:bg-khaki/30">
      {/* --- GLOBAL HEADER --- */}
      <header className="sticky top-0 z-50 bg-prussian-blue text-alabaster px-8 py-4 shadow-md">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="bg-khaki p-2 rounded-lg">
              <Signal className="w-6 h-6 text-prussian-blue" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-xl font-display font-bold tracking-tight uppercase">ISI Simulator</h1>
                <div className={cn(
                  "px-2 py-0.5 rounded-full text-[8px] font-bold uppercase border",
                  results.linkBudget.margin > 10 ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" :
                  results.linkBudget.margin > 3 ? "bg-amber-500/20 text-amber-400 border-amber-500/30" :
                  "bg-rose-500/20 text-rose-400 border-rose-500/30"
                )}>
                  {results.linkBudget.margin > 10 ? "✓ Healthy" : 
                   results.linkBudget.margin > 3 ? "⚠ Marginal" : "✗ Failing"}
                </div>
              </div>
              <p className="text-[10px] text-alabaster/60 uppercase tracking-widest font-bold">Communications Link Analysis</p>
            </div>
          </div>
          
          <div className="flex items-center gap-12">
            <HeaderMetric label="RX Power" value={results.linkBudget.rxPower.toFixed(1)} unit="dBm" />
            <HeaderMetric label="SINR" value={results.linkBudget.sinr.toFixed(1)} unit="dB" color="text-emerald-400" />
            <HeaderMetric label="Eye Opening" value={(results.eyeOpening * 100).toFixed(0)} unit="%" color={results.eyeOpening > 0.5 ? "text-emerald-400" : "text-amber-400"} />
            <HeaderMetric 
              label="Meas BER" 
              value={results.measuredBer < 1e-10 ? "< 1e-10" : results.measuredBer.toExponential(1)} 
              color={results.measuredBer < 1e-4 ? "text-emerald-400" : "text-rose-400"} 
            />
          </div>
        </div>
      </header>

      {/* --- NAVIGATION --- */}
      <nav className="bg-white border-b border-coffee/20 px-8">
        <div className="max-w-screen-2xl mx-auto">
          {simulationWarnings.length > 0 && (
            <div className="py-3 flex flex-wrap gap-3 border-b border-coffee/5">
              {simulationWarnings.map((warning, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-1 bg-rose-50 text-rose-600 rounded-full border border-rose-100 animate-in fade-in slide-in-from-top-1">
                  <AlertTriangle className="w-3 h-3" />
                  <span className="text-[9px] font-bold uppercase tracking-tight">{warning}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-1">
            {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "group relative py-5 px-6 flex items-center gap-3 text-[11px] uppercase tracking-widest font-bold transition-all",
                activeTab === tab.id ? "text-prussian-blue" : "text-coffee/60 hover:text-prussian-blue"
              )}
            >
              <tab.icon className={cn("w-4 h-4", activeTab === tab.id ? "text-khaki" : "text-coffee/40 group-hover:text-coffee/60")} />
              {tab.id}
              {activeTab === tab.id && (
                <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-1 bg-khaki" />
              )}
            </button>
          ))}
          </div>
        </div>
      </nav>

      <main className="max-w-screen-2xl mx-auto p-8">
        {/* Main Content Area */}
        <div className="w-full">
          <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'Signal Origin' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-12">
                  <SystemBlockDiagram params={params} results={results} />
                </div>
                
                <div className="lg:col-span-4 space-y-8">
                  <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm space-y-8">
                    <SectionHeader number="01" title="Signal Source" subtitle="Configure the digital bitstream and pulse shaping." />
                    
                    <div className="space-y-6">
                      <div className="space-y-4">
                        <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold flex items-center gap-2">
                          Source Pattern
                          <Info className="w-3 h-3 text-coffee/40" />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { value: 'random', label: 'Random Data', icon: <Shuffle className="w-3 h-3" />, desc: "Simulates real-world data" },
                            { value: 'alternating', label: '1010 Pattern', icon: <Activity className="w-3 h-3" />, desc: "Worst-case transition density" },
                            { value: 'allOnes', label: 'All 1s', icon: <CheckCircle2 className="w-3 h-3" />, desc: "DC balance & baseline wander test" },
                            { value: 'impulse', label: 'Impulse', icon: <Zap className="w-3 h-3" />, desc: "Channel impulse response test" }
                          ].map(({ value, label, icon, desc }) => (
                            <button
                              key={value}
                              title={desc}
                              onClick={() => setParams(p => ({ ...p, sourceType: value as any }))}
                              className={cn(
                                "flex flex-col items-center gap-1 py-3 rounded-lg text-[9px] uppercase font-bold border transition-all",
                                params.sourceType === value 
                                  ? "bg-khaki border-khaki text-prussian-blue shadow-sm" 
                                  : "bg-alabaster/50 border-coffee/10 text-coffee/60 hover:border-coffee/30"
                              )}
                            >
                              {icon}
                              {label}
                            </button>
                          ))}
                        </div>
                        
                        {params.sourceType === 'random' && (
                          <button
                            onClick={() => setSymbols(Array.from({length: SYMBOL_COUNT}, () => Math.random() < 0.5 ? 1 : -1))}
                            className="w-full py-3 bg-prussian-blue text-alabaster rounded-lg text-[10px] uppercase font-bold hover:bg-prussian-blue/90 transition-all flex items-center justify-center gap-2"
                          >
                            <RefreshCw className="w-3 h-3" /> Regenerate Data
                          </button>
                        )}
                      </div>

                      <div className="space-y-4 pt-4 border-t border-coffee/5">
                        <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Pulse Shaping</label>
                        <div className="flex gap-2">
                          {['rectangular', 'raisedCosine'].map(shape => (
                            <button
                              key={shape}
                              onClick={() => {
                                setParams(p => ({ ...p, pulseShape: shape as any }));
                              }}
                              className={cn(
                                "flex-1 py-3 rounded-lg text-[10px] uppercase font-bold border transition-all",
                                params.pulseShape === shape 
                                  ? "bg-khaki border-khaki text-prussian-blue shadow-sm" 
                                  : "bg-alabaster/50 border-coffee/10 text-coffee/60 hover:border-coffee/30"
                              )}
                            >
                              {shape === 'raisedCosine' ? 'Raised Cosine' : shape}
                            </button>
                          ))}
                        </div>
                        
                        {params.pulseShape === 'raisedCosine' && (
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-[9px] text-coffee/60">Rolloff Factor (α)</span>
                              <span className="text-[9px] font-mono">{params.rolloffFactor}</span>
                            </div>
                            <input 
                              type="range" min="0" max="1" step="0.05"
                              value={params.rolloffFactor}
                              onChange={e => {
                                setParams(p => ({ ...p, rolloffFactor: parseFloat(e.target.value) }));
                              }}
                              className="w-full"
                            />
                          </div>
                        )}
                      </div>

                      <div className="pt-4 border-t border-coffee/5 flex justify-between items-center">
                        <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Symbol Rate</label>
                        <div className="flex items-center gap-1.5">
                          <input 
                            type="number" 
                            min="0.1"
                            max="500"
                            step="0.1"
                            value={params.symbolRate || ''}
                            onChange={e => {
                              if (e.target.value === '') {
                                setParams(p => ({ ...p, symbolRate: 0 }));
                                return;
                              }
                              const val = parseFloat(e.target.value);
                              if (!isNaN(val)) {
                                const clamped = val > 500 ? 500 : val;
                                setParams(p => ({ ...p, symbolRate: clamped }));
                              }
                            }}
                            onBlur={() => {
                              if (params.symbolRate < 0.1) {
                                setParams(p => ({ ...p, symbolRate: 0.1 }));
                              }
                            }}
                            className="w-20 px-2 py-1 text-xs text-right border border-coffee/20 rounded font-mono font-bold text-prussian-blue bg-white focus:outline-none focus:ring-1 focus:ring-prussian-blue [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <span className="text-xs font-mono text-prussian-blue font-bold">MBaud</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-alabaster/50 p-6 rounded-xl border border-coffee/10 space-y-4">
                    <h4 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold flex items-center gap-2">
                      <Sliders className="w-3 h-3" /> Derived Signal Metrics
                    </h4>
                    <div className="space-y-2">
                      {[
                        { label: 'Symbol Duration', value: (1 / params.symbolRate).toFixed(2), unit: 'μs' },
                        { label: 'Sample Rate', value: (params.symbolRate * SAMPLES_PER_SYMBOL).toFixed(1), unit: 'MS/s' },
                        { label: 'Symbol Length', value: SAMPLES_PER_SYMBOL, unit: 'Samples' },
                        { label: 'Total Duration', value: (SYMBOL_COUNT / params.symbolRate).toFixed(1), unit: 'μs' },
                        { label: 'Sequence Length', value: SYMBOL_COUNT, unit: 'Symbols', tooltip: "Provides 4 complete symbol periods for eye analysis" }
                      ].map((metric, i) => (
                        <div key={i} className="flex justify-between items-center text-[10px] py-1 border-b border-coffee/5 last:border-0" title={metric.tooltip}>
                          <span className="text-coffee/60 font-medium">{metric.label}</span>
                          <span className="font-mono font-bold">{metric.value} <span className="text-[8px] opacity-40">{metric.unit}</span></span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-8">
                  <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                    <div className="flex justify-between items-start mb-6">
                      <h3 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Transmitted Waveform (Zoom: 20 Symbols)</h3>
                      <div className="px-2 py-1 bg-prussian-blue/5 rounded text-[8px] font-mono text-prussian-blue/60 uppercase">
                        Vertical Scale: Normalized V
                      </div>
                    </div>
                    <div className="h-[300px] w-full bg-slate-50/50 rounded-lg border border-coffee/10 p-4 relative group overflow-hidden">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={signalData.slice(0, 20 * SAMPLES_PER_SYMBOL)}>
                          <defs>
                            <linearGradient id="colorTx" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15}/>
                              <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#5E503F" strokeOpacity={0.06} vertical={false} />
                          <XAxis 
                            dataKey="time" 
                            label={{ value: 'Time (μs)', position: 'insideBottomRight', offset: -5, fontSize: 9, fontWeight: 'bold', fill: '#5E503F' }}
                            tick={{ fontSize: 9, fill: '#5E503F' }}
                            interval={SAMPLES_PER_SYMBOL * 2 - 1}
                            tickFormatter={(val) => Number(val).toFixed(1)}
                          />
                          <YAxis 
                            domain={[-2, 2]} 
                            tick={{ fontSize: 9, fill: '#5E503F' }} 
                            strokeOpacity={0.3} 
                            label={{ 
                              value: 'Amplitude (norm.)', 
                              angle: -90, 
                              position: 'insideLeft', 
                              offset: 15, 
                              fontSize: 9, 
                              fontWeight: 'bold', 
                              fill: '#5E503F' 
                            }}
                          />
                          <Tooltip 
                            labelFormatter={(val) => `t: ${Number(val).toFixed(3)} μs`}
                            contentStyle={{ backgroundColor: '#1e1b4b', border: 'none', color: '#fff', fontSize: '9px', borderRadius: '6px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.3)' }}
                            itemStyle={{ color: '#60a5fa', fontWeight: 'bold', padding: '2px 0' }}
                            formatter={(val: number) => [`${val.toFixed(3)} V/Vp`, 'TX Amplitude']}
                          />
                          <Area 
                            type="monotone" 
                            dataKey="tx" 
                            name="TX Signal" 
                            stroke="#2563eb" 
                            strokeWidth={2} 
                            fillOpacity={1} 
                            fill="url(#colorTx)" 
                            isAnimationActive={true}
                            animationDuration={400}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    {params.sourceType === 'impulse' && (
                      <div className="mt-4 p-4 bg-prussian-blue/5 border border-prussian-blue/10 rounded-lg">
                        <p className="text-[10px] text-prussian-blue/70 leading-relaxed">
                          <span className="font-bold">Engineering Note:</span> The Impulse pattern characterizes the <span className="italic">Impulse Response</span> of the channel & filter combination. 
                          <span className="text-blue-700 font-medium"> Rectangular</span> shaping shows a discrete pulse, while 
                          <span className="text-indigo-700 font-medium"> Raised Cosine</span> reveals the sinc-like ringing (Gibbs phenomenon) required to limit spectral efficiency.
                        </p>
                      </div>
                    )}

                    <div className="mt-10 space-y-4">
                      <div className="flex justify-between items-center">
                        <h4 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Transmitted Symbol Sequence (64 Bits)</h4>
                        <div className="flex gap-4 text-[9px] font-bold uppercase tracking-tighter">
                          <div className="flex items-center gap-1.5"><div className="w-2 h-2 bg-emerald-500 rounded-full" /> 1s: {symbols.filter(s => s === 1).length}</div>
                          <div className="flex items-center gap-1.5"><div className="w-2 h-2 bg-rose-500 rounded-full" /> 0s: {symbols.filter(s => s === -1).length}</div>
                        </div>
                      </div>
                      
                      <div className="bg-alabaster/30 p-6 rounded-xl border border-coffee/5 shadow-inner overflow-x-auto scrollbar-hide">
                        <div className="flex gap-[2px] min-w-max pb-4">
                          {symbols.map((s, i) => (
                            <div key={i} className="flex flex-col items-center w-2 relative">
                              <div 
                                className={cn(
                                  "w-2 h-2 rounded-full shadow-sm shrink-0",
                                  s === 1 ? "bg-emerald-500" : "bg-rose-500"
                                )}
                              />
                              {(i % 8 === 0) && (
                                <span className="text-[7px] font-mono mt-1.5 text-coffee/40 absolute top-full left-0">
                                  {i}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'Channel & Transmission' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-4 bg-white p-8 rounded-xl border border-coffee/20 shadow-sm space-y-8">
                  <SectionHeader number="02" title="Transmission & Channel" subtitle="RF parameters and medium modeling." />
                  
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <h4 className="text-[10px] uppercase tracking-widest text-coffee/40 font-bold">RF Transmission Parameters</h4>
                      
                      {params.channelType === 'wireless' && (
                        <div className="space-y-3">
                          <div className="flex justify-between">
                            <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">
                              Carrier Frequency
                            </label>
                            <div className="flex gap-2">
                               <span className="text-[9px] text-coffee/40 font-mono">λ ≈ {(300 / params.frequencyMHz).toFixed(1)} cm</span>
                               <span className="text-xs font-mono font-bold text-prussian-blue">
                                  {params.frequencyMHz} MHz
                               </span>
                            </div>
                          </div>
                          <input 
                            type="range" 
                            min="400" 
                            max="6000" 
                            step="100"
                            value={params.frequencyMHz}
                            onChange={e => setParams(p => ({ 
                              ...p, 
                              frequencyMHz: parseInt(e.target.value)
                            }))}
                            className="w-full"
                          />
                        </div>
                      )}

                      {params.channelType === 'wired' && (
                        <div className="space-y-3">
                          <div className="flex justify-between">
                            <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">
                              Signal Bandwidth 
                            </label>
                            <span className="text-xs font-mono font-bold text-prussian-blue">
                              {results.occupiedBandwidth.toFixed(2)} MHz
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Transmit Power</label>
                          <span className="text-xs font-mono text-prussian-blue font-bold">{params.txPowerDbm} dBm</span>
                        </div>
                        <div className="relative pt-4">
                          <div className="absolute top-0 left-[40%] transform -translate-x-1/2">
                            <span className="text-[7px] text-khaki font-bold uppercase tracking-tighter">0 dBm (Std)</span>
                          </div>
                          <input 
                            type="range" min="-20" max="30" step="1"
                            value={params.txPowerDbm}
                            onChange={e => setParams(p => ({ ...p, txPowerDbm: parseInt(e.target.value) }))}
                            className="w-full"
                          />
                        </div>
                      </div>



                      {results.nyquistWarning && (
                        <div className="p-4 bg-rose-50 border border-rose-100 rounded-lg flex items-start gap-3 animate-pulse">
                          <AlertTriangle className="w-4 h-4 text-[#e11d48] mt-0.5 shrink-0" />
                          <div className="space-y-1">
                            <p className="text-[10px] text-[#e11d48] font-bold leading-tight uppercase tracking-tight">
                              Bandwidth Warning
                            </p>
                            <p className="text-[9px] text-rose-600 leading-tight">
                              Signal content ({(params.pulseShape === 'raisedCosine' 
                                ? (params.symbolRate * (1 + params.rolloffFactor) / 2)
                                : params.symbolRate).toFixed(1)} MHz) exceeds cable capability ({(CABLE_TYPES.find(c => c.id === params.cableTypeId)?.maxFrequency || 0).toFixed(0)} MHz).
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="my-8 border-t border-coffee/10" />

                    <div className="space-y-4">
                      <h4 className="text-[10px] uppercase tracking-widest text-coffee/40 font-bold">Channel Environment</h4>
                      
                      <div className="space-y-4">
                        <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Medium Selection</label>
                        <div className="flex gap-2">
                          {['wired', 'wireless'].map(type => (
                            <button
                              key={type}
                              onClick={() => setParams(p => ({ ...p, channelType: type as any }))}
                              className={cn(
                                "flex-1 py-3 rounded-lg text-[10px] uppercase font-bold border transition-all",
                                params.channelType === type 
                                  ? "bg-khaki border-khaki text-prussian-blue shadow-sm" 
                                  : "bg-alabaster/50 border-coffee/10 text-coffee/60 hover:border-coffee/30"
                              )}
                            >
                              {type}
                            </button>
                          ))}
                        </div>
                      </div>

                      {params.channelType === 'wireless' && (
                        <div className="space-y-2">
                          <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Path Loss Model</label>
                          <select 
                            value={params.pathLossModel}
                            onChange={e => setParams(p => ({ ...p, pathLossModel: e.target.value as any }))}
                            className="w-full bg-alabaster border border-coffee/10 rounded-lg p-2 text-[10px] font-bold uppercase"
                          >
                            <option value="free-space">Free Space</option>
                            <option value="log-distance">Log-Distance</option>
                          </select>
                        </div>
                      )}

                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <label className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">Link Distance</label>
                          <span className="text-xs font-mono text-prussian-blue font-bold">{params.distance} m</span>
                        </div>
                        <input 
                          type="range" min="1" max={params.channelType === 'wired' ? 2000 : 5000} step="10"
                          value={params.distance}
                          onChange={e => setParams(p => ({ ...p, distance: parseInt(e.target.value) }))}
                          className="w-full"
                        />
                      </div>

                      {params.channelType === 'wired' ? (
                        <div className="space-y-6">
                          <CableExplorer 
                            selectedId={params.cableTypeId} 
                            onSelect={(id) => setParams(p => ({ ...p, cableTypeId: id }))} 
                          />
                          <WiredAttenuationDisplay 
                            cable={CABLE_TYPES.find(c => c.id === params.cableTypeId) || CABLE_TYPES[0]}
                            distance={params.distance}
                            frequency={params.frequencyMHz}
                            symbolRate={params.symbolRate}
                            pulseShape={params.pulseShape}
                            rolloffFactor={params.rolloffFactor}
                            showAttenuationAsVoltage={params.showAttenuationAsVoltage}
                            onToggle={() => setParams(p => ({ ...p, showAttenuationAsVoltage: !params.showAttenuationAsVoltage }))}
                          />
                        </div>
                      ) : (
                        <div className="space-y-6 pt-4 border-t border-coffee/10">
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-[9px] text-coffee/60 uppercase font-bold">TX Antenna Gain</span>
                              <span className="text-[9px] font-mono font-bold text-prussian-blue">{params.txAntennaGain} dBi</span>
                            </div>
                            <input 
                              type="range" min="0" max="30" step="1"
                              value={params.txAntennaGain}
                              onChange={e => setParams(p => ({ ...p, txAntennaGain: parseInt(e.target.value) }))}
                              className="w-full"
                            />
                          </div>
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-[9px] text-coffee/60 uppercase font-bold">RX Antenna Gain</span>
                              <span className="text-[9px] font-mono font-bold text-prussian-blue">{params.rxAntennaGain} dBi</span>
                            </div>
                            <input 
                              type="range" min="0" max="30" step="1"
                              value={params.rxAntennaGain}
                              onChange={e => setParams(p => ({ ...p, rxAntennaGain: parseInt(e.target.value) }))}
                              className="w-full"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="my-8 border-t border-coffee/10" />

                    <div className="space-y-4">
                      <h4 className="text-[10px] uppercase tracking-widest text-coffee/40 font-bold">Environment & Noise</h4>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-[9px] text-coffee/60 uppercase font-bold">Temperature (K)</span>
                            <span className="text-[9px] font-mono font-bold">{params.temperature} K</span>
                          </div>
                          <div className="relative pt-4">
                            <div className="absolute top-0 left-[47.5%] transform -translate-x-1/2">
                              <span className="text-[7px] text-khaki font-bold uppercase tracking-tighter">290K (Std)</span>
                            </div>
                            <input 
                              type="range" min="100" max="500" step="10"
                              value={params.temperature}
                              onChange={e => setParams(p => ({ ...p, temperature: parseInt(e.target.value) }))}
                              className="w-full"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-[9px] text-coffee/60 uppercase font-bold">RX Noise Figure (dB)</span>
                            <span className="text-[9px] font-mono font-bold">{params.noiseFigure} dB</span>
                          </div>
                          <input 
                            type="range" min="0" max="20" step="0.5"
                            value={params.noiseFigure}
                            onChange={e => setParams(p => ({ ...p, noiseFigure: parseFloat(e.target.value) }))}
                            className="w-full"
                          />
                        </div>
                        <div className="p-3 bg-alabaster/30 rounded-lg border border-coffee/10 grid grid-cols-2 gap-2 text-[9px]">
                           <div className="flex flex-col">
                             <span className="text-coffee/40 font-bold uppercase tracking-widest">Noise Floor</span>
                             <span className="font-mono font-bold text-prussian-blue">{results.linkBudget.noiseFloor.toFixed(1)} dBm</span>
                           </div>
                           <div className="flex flex-col">
                             <span className="text-coffee/40 font-bold uppercase tracking-widest">N₀ Density</span>
                             <span className="font-mono font-bold text-prussian-blue">{(results.linkBudget.noiseFloor - 10 * Math.log10(params.symbolRate * 1e6)).toFixed(1)} dBm/Hz</span>
                           </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-8">
                  {params.channelType === 'wired' ? (
                    <div className="grid grid-cols-1 gap-8">
                      <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                        <SectionHeader number="02A" title="Cable Attenuation" subtitle="Frequency-dependent loss characteristics." />
                        <div className="h-[300px] w-full mt-8">
                          <CableAttenuationGraph cable={CABLE_TYPES.find(c => c.id === params.cableTypeId) || CABLE_TYPES[0]} occupiedBandwidth={results.occupiedBandwidth} />
                        </div>
                      </div>
                      <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                        <SectionHeader number="02B" title="Attenuation Curve" subtitle="Loss vs. Distance at operating frequency." />
                        <div className="h-[300px] w-full mt-8">
                          <AttenuationCurve 
                            cable={CABLE_TYPES.find(c => c.id === params.cableTypeId) || CABLE_TYPES[0]} 
                            frequency={results.occupiedBandwidth}
                            maxDistance={2000}
                            showAttenuationAsVoltage={params.showAttenuationAsVoltage}
                            currentDistance={params.distance}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-8">
                      <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                        <SectionHeader number="02A" title="Multipath Tap Manager" subtitle="Define discrete reflections and their properties." />
                        <div className="mt-8">
                          <TapManager taps={params.taps} onChange={(taps) => setParams(p => ({ ...p, taps }))} />
                        </div>
                      </div>
                      <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                        <SectionHeader number="02B" title="Channel Response" subtitle="Time-domain impulse characteristics." />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
                          <div className="h-48 w-full border border-coffee/5 p-4 rounded-lg bg-slate-50/30">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-coffee/40 mb-4">Impulse Response Bar Chart</p>
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={impulseData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.1} />
                                <XAxis dataKey="tap" tick={{fontSize: 9}} />
                                <YAxis domain={[0, 1]} tick={{fontSize: 9}} />
                                <Tooltip 
                                  contentStyle={{ backgroundColor: '#1e1b4b', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '10px' }}
                                />
                                <Bar dataKey="val" name="Tap Gain">
                                  {impulseData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={index === 0 ? '#2563eb' : '#a855f7'} />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="h-48 w-full border border-coffee/5 p-4 rounded-lg bg-slate-50/30">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-coffee/40 mb-4">Multipath Timeline (μs)</p>
                            <MultipathTimeline taps={params.taps} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'Received Signal' && (
              <div className="space-y-8">
                {/* Received Signal Analysis: Eye Diagram & Signal Reconstruction */}
                <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                  <SectionHeader number="03" title="Received Signal Analysis" subtitle="Eye diagram and waveform reconstruction." />
                  <div className="h-[650px] mt-8">
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex items-center gap-2">
                        <Eye className="w-4 h-4 text-khaki" />
                        <h4 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold">
                          Persistence Eye Diagram
                        </h4>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[9px] text-coffee/40 uppercase font-bold">Highlight:</span>
                        <input 
                          type="text" 
                          maxLength={8}
                          placeholder="e.g., 101"
                          value={params.highlightPattern}
                          onChange={e => {
                            const val = e.target.value.replace(/[^01]/g, '');
                            setParams(p => ({ ...p, highlightPattern: val }));
                          }}
                          className="w-20 bg-alabaster border border-coffee/10 rounded px-2 py-1 text-[10px] font-mono focus:ring-1 focus:ring-khaki focus:outline-none"
                        />
                      </div>

                      <div className="flex gap-2">
                        {[
                          { id: 'showIdealComparison', label: 'Ideal vs Actual', icon: <Split size={12} /> },
                          { id: 'showIsiOverlay', label: 'ISI Overlay', icon: <Activity size={12} /> },
                          { id: 'showErrorOverlay', label: 'Error Highlighting', icon: <AlertTriangle size={12} /> },
                          { id: 'showPatternColors', label: 'Transition Colors', icon: <Waves size={12} /> },
                          { id: 'showCleanEye', label: 'Noiseless RX', icon: <CheckCircle2 size={12} /> },
                        ].map(toggle => (
                          <button
                            key={toggle.id}
                            onClick={() => setParams(p => ({ ...p, [toggle.id]: !p[toggle.id as keyof typeof params] }))}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[9px] uppercase font-bold transition-all flex items-center gap-2 border",
                              params[toggle.id as keyof typeof params] 
                                ? "bg-prussian-blue border-prussian-blue text-white shadow-sm" 
                                : "bg-alabaster border-coffee/10 text-coffee/60 hover:border-coffee/30"
                            )}
                          >
                            {toggle.icon} {toggle.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {params.showCleanEye && (
                      <div className="mb-4 p-3 bg-blue-50 border border-blue-100 rounded-lg flex items-center gap-2">
                        <Info className="w-3 h-3 text-blue-500" />
                        <p className="text-[9px] text-blue-700">
                          Showing clean received signal (ISI effects only, no noise). 
                          Error highlighting disabled.
                        </p>
                      </div>
                    )}

                    <div className="h-[450px]">
                      <EyeDiagram 
                        signal={params.showCleanEye ? results.rxSignalClean : results.rxSignalNoisy} 
                        rxSignalClean={results.rxSignalClean}
                        signalIdeal={results.rxSignalIdealNoisy}
                        samplesPerSymbol={SAMPLES_PER_SYMBOL} 
                        symbolRate={params.symbolRate} 
                        eyeOpening={results.eyeOpening}
                        eyeOpeningIdeal={results.eyeOpeningIdeal}
                        taps={params.taps}
                        showIsiOverlay={params.showIsiOverlay}
                        symbols={symbols}
                        txAmp={results.txAmp}
                        channelGain={results.channelGain}
                        txSignal={results.txSignal}
                        showErrorOverlay={params.showCleanEye ? false : params.showErrorOverlay}
                        showPatternColors={params.showPatternColors}
                        highlightPattern={params.highlightPattern}
                        showIdealComparison={params.showIdealComparison}
                      />
                    </div>

                    <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="bg-alabaster/30 p-4 rounded-lg border border-coffee/10 text-center">
                        <p className="text-[9px] text-coffee/40 uppercase font-bold mb-1">RX Power</p>
                        <p className="text-sm font-mono font-bold text-prussian-blue">
                          {results.linkBudget.rxPower.toFixed(1)} dBm
                        </p>
                      </div>
                      <div className="bg-alabaster/30 p-4 rounded-lg border border-coffee/10 text-center">
                        <p className="text-[9px] text-coffee/40 uppercase font-bold mb-1">SINR</p>
                        <p className="text-sm font-mono font-bold text-emerald-600">
                          {results.linkBudget.sinr.toFixed(1)} dB
                        </p>
                      </div>
                      <div className="bg-alabaster/30 p-4 rounded-lg border border-coffee/10 text-center">
                        <p className="text-[9px] text-coffee/40 uppercase font-bold mb-1">Eye Opening</p>
                        <p className={cn("text-sm font-mono font-bold",
                          results.eyeOpening > 0.5 ? "text-emerald-600" : "text-rose-600"
                        )}>
                          {(results.eyeOpening * 100).toFixed(0)}%
                        </p>
                      </div>
                      <div className="bg-alabaster/30 p-4 rounded-lg border border-coffee/10 text-center">
                        <p className="text-[9px] text-coffee/40 uppercase font-bold mb-1">ISI Penalty</p>
                        <p className="text-sm font-mono font-bold text-amber-600">
                          {results.isiPenaltyDb.toFixed(1)} dB
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'Frequency Domain' && (
              <div className="space-y-8">
                {/* Spectral Analysis */}
                <div className="bg-white p-8 rounded-xl border border-coffee/20 shadow-sm">
                  <SectionHeader number="04" title="Spectral Analysis" subtitle="Frequency domain representation of the link." />
                  <div className="h-[500px] mt-8">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={frequencyData}>
                        <defs>
                          <linearGradient id="colorTxSpec" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorRxSpec" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0d9488" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#0d9488" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#5E503F" strokeOpacity={0.1} vertical={false} fill="#f8fafc" />
                        <XAxis 
                          dataKey="freq" 
                          label={{ value: 'Frequency (MHz)', position: 'insideBottomRight', offset: -5, fontSize: 8 }} 
                          tick={{ fontSize: 8 }} 
                          type="number"
                          domain={['dataMin', 'dataMax']}
                          tickCount={6}
                          tickFormatter={(val) => params.channelType === 'wireless' ? val.toFixed(1) : val.toFixed(0)}
                        />
                        <YAxis 
                          domain={[Math.floor(results.linkBudget.noiseFloor / 10) * 10 - 20, Math.ceil(params.txPowerDbm / 10) * 10 + 10]} 
                          label={{ value: 'Power (dBm)', angle: -90, position: 'insideLeft', fontSize: 10 }} 
                          tick={{ fontSize: 8 }} 
                        />
                        <Tooltip 
                          formatter={(value: number) => [`${value.toFixed(2)} dBm`, '']}
                          labelFormatter={(label) => `Frequency: ${label.toFixed(2)} MHz`}
                        />
                        <Area type="monotone" dataKey="tx" name="TX Spectrum" stroke="#2563eb" fill="url(#colorTxSpec)" strokeWidth={2} isAnimationActive={false} />
                        <Area type="monotone" dataKey="rx" name="RX Spectrum" stroke="#0d9488" fill="url(#colorRxSpec)" strokeWidth={2} isAnimationActive={false} />
                        <Line 
                          type="monotone" 
                          dataKey="channel" 
                          name={params.channelType === 'wired' ? "Cable Loss H(f)" : "Channel H(f)"} 
                          stroke="#ea580c" 
                          strokeWidth={1} 
                          strokeDasharray="5 5" 
                          dot={false} 
                          isAnimationActive={false} 
                        />
                        <ReferenceLine 
                          y={results.linkBudget.noiseFloor} 
                          stroke="#ef4444" 
                          strokeDasharray="3 3" 
                          label={{ value: 'Noise Floor', position: 'insideLeft', fill: '#ef4444', fontSize: 9, fontWeight: 'bold' }} 
                        />
                        <Legend verticalAlign="top" height={36}/>
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Spectral Info Panel */}
                  <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
                    {params.channelType === 'wired' ? (
                      <>
                        <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10">
                          <p className="text-[10px] uppercase font-bold text-coffee/40 mb-1">Cable Type</p>
                          <p className="text-sm font-display font-bold text-prussian-blue">
                            {CABLE_TYPES.find(c => c.id === params.cableTypeId)?.name}
                          </p>
                        </div>
                        <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10">
                          <p className="text-[10px] uppercase font-bold text-coffee/40 mb-1">Loss at BW Limit</p>
                          <p className="text-sm font-display font-bold text-prussian-blue">
                            {(CABLE_TYPES.find(c => c.id === params.cableTypeId)?.attenuationCoeff(Math.min(results.occupiedBandwidth, CABLE_TYPES.find(c => c.id === params.cableTypeId)?.maxFrequency || 1000)) || 0).toFixed(4)} dB/m
                          </p>
                        </div>
                        <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10">
                          <p className="text-[10px] uppercase font-bold text-coffee/40 mb-1">Total Attenuation</p>
                          <p className="text-sm font-display font-bold text-rose-600">
                            -{( (CABLE_TYPES.find(c => c.id === params.cableTypeId)?.attenuationCoeff(Math.min(results.occupiedBandwidth, CABLE_TYPES.find(c => c.id === params.cableTypeId)?.maxFrequency || 1000)) || 0) * params.distance ).toFixed(2)} dB
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10">
                          <p className="text-[10px] uppercase font-bold text-coffee/40 mb-1">Carrier Frequency</p>
                          <p className="text-sm font-display font-bold text-prussian-blue">{params.frequencyMHz.toFixed(2)} MHz</p>
                        </div>
                        <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10">
                          <p className="text-[10px] uppercase font-bold text-coffee/40 mb-1">Path Loss (FSPL)</p>
                          <p className="text-sm font-display font-bold text-rose-600">
                            {(20 * Math.log10(params.distance) + 20 * Math.log10(params.frequencyMHz * 1e6) + 20 * Math.log10(4 * Math.PI / 3e8)).toFixed(2)} dB
                          </p>
                        </div>
                        <div className="p-4 bg-alabaster/30 rounded-lg border border-coffee/10">
                          <p className="text-[10px] uppercase font-bold text-coffee/40 mb-1">Coherence Bandwidth</p>
                          <p className="text-sm font-display font-bold text-emerald-600">
                            {results.rmsDelaySpread > 0 ? (1 / (5 * results.rmsDelaySpread * 1e6)).toFixed(2) : '∞'} MHz
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'Link Analysis' && (
              <div className="bg-white rounded-xl border border-coffee/20 shadow-sm overflow-hidden">
                
                {/* SECTION 1: Link Health Dashboard */}
                <div className="p-8 border-b border-coffee/10">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold flex items-center gap-2">
                      <Activity className="w-3 h-3 text-khaki" /> Link Health
                    </h3>
                    <div className={cn(
                      "px-3 py-1 rounded-full text-[9px] font-bold uppercase border",
                      results.linkBudget.margin > 10 ? "bg-emerald-50 text-emerald-600 border-emerald-200" :
                      results.linkBudget.margin > 3 ? "bg-amber-50 text-amber-600 border-amber-200" :
                      "bg-rose-50 text-rose-600 border-rose-200"
                    )}>
                      {results.linkBudget.margin > 10 ? "✓ Link Healthy" : 
                       results.linkBudget.margin > 3 ? "⚠ Marginal" : "✗ Link Failing"}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-8">
                    {/* Signal Strength */}
                    <div className="space-y-3">
                      <div className="flex justify-between text-[9px]">
                        <span className="text-coffee/60 uppercase font-bold">Signal Level</span>
                        <span className="font-mono">{results.linkBudget.rxPower.toFixed(1)} dBm</span>
                      </div>
                      <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div 
                          className={cn("h-full rounded-full",
                            results.linkBudget.rxPower > results.linkBudget.noiseFloor + 20 ? "bg-emerald-500" :
                            results.linkBudget.rxPower > results.linkBudget.noiseFloor + 10 ? "bg-amber-500" : "bg-rose-500"
                          )}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, Math.max(0, ((results.linkBudget.rxPower - results.linkBudget.noiseFloor + 20) / 40) * 100))}%` }}
                          transition={{ duration: 0.5 }}
                        />
                      </div>
                      <div className="flex justify-between text-[7px] text-coffee/40">
                        <span>Noise: {results.linkBudget.noiseFloor.toFixed(0)} dBm</span>
                        <span>TX: {results.linkBudget.txPower} dBm</span>
                      </div>
                    </div>

                    {/* Margin */}
                    <div className="space-y-3">
                      <div className="flex justify-between text-[9px]">
                        <span className="text-coffee/60 uppercase font-bold">Link Margin</span>
                        <span className={cn("font-mono font-bold",
                          results.linkBudget.margin > 10 ? "text-emerald-600" : 
                          results.linkBudget.margin > 3 ? "text-amber-600" : "text-rose-600"
                        )}>{results.linkBudget.margin.toFixed(1)} dB</span>
                      </div>
                      <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div 
                          className={cn("h-full rounded-full",
                            results.linkBudget.margin > 20 ? "bg-emerald-500" :
                            results.linkBudget.margin > 10 ? "bg-emerald-400" :
                            results.linkBudget.margin > 3 ? "bg-amber-500" : "bg-rose-500"
                          )}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, Math.max(0, (results.linkBudget.margin / 30) * 100))}%` }}
                          transition={{ duration: 0.5 }}
                        />
                      </div>
                      <div className="flex justify-between text-[7px] text-coffee/40">
                        <span>0 dB</span>
                        <span>10 dB</span>
                        <span>20 dB</span>
                        <span>30 dB</span>
                      </div>
                    </div>

                    {/* BER */}
                    <div className="space-y-3">
                      <div className="flex justify-between text-[9px]">
                        <span className="text-coffee/60 uppercase font-bold">Bit Error Rate</span>
                        <span className={cn("font-mono font-bold",
                          results.ber < 1e-6 ? "text-emerald-600" : results.ber < 1e-3 ? "text-amber-600" : "text-rose-600"
                        )}>{results.ber < 1e-15 ? "< 10⁻¹⁵" : results.ber.toExponential(1)}</span>
                      </div>
                      <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div 
                          className={cn("h-full rounded-full",
                            results.ber < 1e-6 ? "bg-emerald-500" : results.ber < 1e-3 ? "bg-amber-500" : "bg-rose-500"
                          )}
                          initial={{ width: 0 }}
                          animate={{ width: `${results.ber < 1e-15 ? 100 : Math.max(5, -Math.log10(results.ber) / 15 * 100)}%` }}
                          transition={{ duration: 0.5 }}
                        />
                      </div>
                      <div className="flex justify-between text-[7px] text-coffee/40">
                        <span>10⁻¹⁵</span>
                        <span>10⁻⁶</span>
                        <span>10⁻³</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: Link Budget Waterfall (full width) */}
                <div className="p-8 border-b border-coffee/10">
                  <SectionHeader number="05" title="Link Budget" subtitle="Power level transitions from transmitter to receiver." />
                  <div className="h-[350px] mt-4">
                    <LinkBudgetWaterfall budget={results.linkBudget} />
                  </div>
                </div>

                {/* SECTION 3: Cost Analysis */}
                <div className="p-8 border-b border-coffee/10">
                  <h3 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold mb-6 flex items-center gap-2">
                    <Database className="w-3 h-3 text-khaki" /> Cost Analysis
                  </h3>
                  
                  {/* Top-level metrics */}
                  <div className="grid grid-cols-3 gap-6 mb-8">
                    <div className="text-center p-5 bg-emerald-50 rounded-xl border border-emerald-100">
                      <p className="text-[9px] uppercase tracking-widest text-emerald-700 font-bold mb-2">Total CAPEX</p>
                      <p className="text-2xl font-mono font-bold text-prussian-blue">
                        <AnimatedValue value={financialEstimation.total} prefix="ETB " decimals={0} />
                      </p>
                      <ChangeIndicator current={financialEstimation.total} previous={previousFinancials.current.total} />
                    </div>
                    <div className="text-center p-5 bg-blue-50 rounded-xl border border-blue-100">
                      <p className="text-[9px] uppercase tracking-widest text-blue-700 font-bold mb-2">Cost per Meter</p>
                      <p className="text-2xl font-mono font-bold text-prussian-blue">
                        <AnimatedValue value={financialEstimation.costPerMeter} prefix="ETB " decimals={2} />
                      </p>
                      <ChangeIndicator current={financialEstimation.costPerMeter} previous={previousFinancials.current.costPerMeter} />
                    </div>
                    <div className="text-center p-5 bg-amber-50 rounded-xl border border-amber-100">
                      <p className="text-[9px] uppercase tracking-widest text-amber-700 font-bold mb-2">5-Year TCO</p>
                      <p className="text-2xl font-mono font-bold text-prussian-blue">
                        <AnimatedValue value={financialEstimation.fiveYearTCO} prefix="ETB " decimals={0} />
                      </p>
                      <ChangeIndicator current={financialEstimation.fiveYearTCO} previous={previousFinancials.current.fiveYearTCO} />
                    </div>
                  </div>

                  {/* Cost breakdown */}
                  <div className="space-y-3">
                    <h4 className="text-[9px] uppercase tracking-widest text-coffee/40 font-bold mb-3">Cost Breakdown</h4>
                    {financialEstimation.breakdown.map((item, i) => {
                      const pct = financialEstimation.total > 0 ? (item.value / financialEstimation.total) * 100 : 0;
                      const prevItem = previousFinancials.current.breakdown[i];
                      const changed = prevItem && Math.abs(item.value - prevItem.value) > 0.01;
                      
                      return (
                        <div key={i} className={cn(
                          "flex items-center gap-4 p-2.5 rounded-lg transition-colors duration-1000",
                          changed && "bg-amber-50 border border-amber-100"
                        )}>
                          <span className="text-[10px] uppercase font-bold text-coffee/60 w-40">{item.label}</span>
                          <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <motion.div 
                              className="h-full bg-prussian-blue rounded-full"
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.8, ease: "easeOut" }}
                            />
                          </div>
                          <span className="text-[10px] font-mono font-bold w-24 text-right text-prussian-blue">
                            <AnimatedValue value={item.value} prefix="ETB " decimals={0} />
                          </span>
                          <span className="text-[9px] font-mono text-coffee/40 w-12 text-right">{pct.toFixed(0)}%</span>
                          {changed && (
                            <motion.span 
                              initial={{ opacity: 0, x: -5 }}
                              animate={{ opacity: 1, x: 0 }}
                              className={cn("text-[9px] font-bold w-20 text-right",
                                item.value > prevItem.value ? "text-rose-500" : "text-emerald-500"
                              )}
                            >
                              {item.value > prevItem.value ? '↑' : '↓'} {Math.abs(item.value - prevItem.value).toFixed(0)}
                            </motion.span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION 4: Recommendations */}
                <div className="p-8 bg-alabaster/30">
                  <h3 className="text-[10px] uppercase tracking-widest text-coffee/60 font-bold mb-6 flex items-center gap-2">
                    💡 Recommendations
                  </h3>
                  
                  {financialEstimation.recommendations.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {financialEstimation.recommendations.map((rec, i) => (
                        <div key={i} className="p-4 bg-white rounded-lg border border-coffee/10 text-[10px] text-coffee/70 flex items-start gap-3 leading-relaxed">
                          <span className="text-khaki mt-0.5 shrink-0 font-bold">→</span>
                          <span>{rec}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-coffee/50 italic p-4 bg-white rounded-lg border border-coffee/10">
                      All parameters are optimal for the current configuration.
                    </p>
                  )}
                </div>

              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>

      <footer className="max-w-screen-2xl mx-auto p-12 border-t border-coffee/10 text-center space-y-4">
        <div className="flex justify-center gap-6">
          <Database className="w-5 h-5 text-coffee/20" />
          <Signal className="w-5 h-5 text-coffee/20" />
          <Network className="w-5 h-5 text-coffee/20" />
        </div>
        <p className="text-[10px] uppercase tracking-[0.3em] font-bold text-coffee/30">
          Advanced Digital Communications Simulator &copy; 2026
        </p>
      </footer>
    </div>
  );
}
