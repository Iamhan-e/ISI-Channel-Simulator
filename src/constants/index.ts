import { CableSpecification } from '../types';

export const SAMPLES_PER_SYMBOL = 32;
export const SYMBOL_COUNT = 64;
export const TOTAL_SAMPLES = SYMBOL_COUNT * SAMPLES_PER_SYMBOL;

export const CABLE_TYPES: CableSpecification[] = [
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