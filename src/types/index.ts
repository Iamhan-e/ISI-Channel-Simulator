export interface MultipathTap {
  id: string;
  delay: number; // seconds
  gain: number; // 0.0 to 1.0 (linear)
  phase?: number; // degrees
}

export interface CableSpecification {
  id: string;
  name: string;
  type: 'coax' | 'twisted-pair' | 'fiber';
  attenuationCoeff: (frequencyMHz: number) => number; // Returns dB/m
  maxFrequency: number; // MHz
  description: string;
}

export interface SimulationParams {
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

export interface SimulationResult {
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

export interface FrequencyDataPoint {
  freq: number;           // Actual frequency in MHz
  freqDisplay: string;    // Formatted for X-axis label
  tx: number;             // TX spectrum in dBm/Hz or dB
  channel: number;        // Channel response H(f) in dB
  rx: number;             // RX spectrum in dBm/Hz or dB
  noiseFloor?: number;    // Optional: show noise floor
}