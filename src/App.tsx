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

import { cn } from './utils/cn';
import { qFunction } from './utils/math';
import { formatETB } from './utils/formatters';
import { calculateWiredFrequencyData, calculateWirelessFrequencyData } from './utils/simulation';
import { SimulationParams, SimulationResult, CableSpecification, MultipathTap, FrequencyDataPoint } from './types';
import { SAMPLES_PER_SYMBOL, SYMBOL_COUNT, TOTAL_SAMPLES, CABLE_TYPES } from './constants';
import { AnimatedValue } from './components/AnimatedValue';
import { ChangeIndicator } from './components/ChangeIndicator';
import { CableAttenuationGraph } from './components/CableAttenuationGraph';
import { AttenuationCurve } from './components/AttenuationCurve';
import { SectionHeader } from './components/SectionHeader';
import { HeaderMetric } from './components/HeaderMetric';
import { SystemBlockDiagram } from './components/SystemBlockDiagram';
import { WiredAttenuationDisplay } from './components/WiredAttenuationDisplay';
import { LinkBudgetWaterfall } from './components/LinkBudgetWaterfall';
import { MultipathTimeline } from './components/MultipathTimeline';
import { CableExplorer } from './components/CableExplorer';
import { TapManager } from './components/TapManager';
import { EyeDiagram } from './components/EyeDiagram';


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
