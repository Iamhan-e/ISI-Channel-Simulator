import { CableSpecification, MultipathTap, FrequencyDataPoint } from '../types';

export const calculateWiredFrequencyData = (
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

export const calculateWirelessFrequencyData = (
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