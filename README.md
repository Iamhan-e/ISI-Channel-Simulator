# Digital Communications: ISI & Channel Simulator

A React-based simulator for digital communications engineering, focusing on Intersymbol Interference (ISI), channel modeling, and link budget analysis.

## Quick Start
1.  **Signal Origin**: Define the source signal and symbol rate.
2.  **Channel & ISI**: Configure the physical medium (Wired/Wireless) and multipath taps.
3.  **Received Signal**: Visualize the Eye Diagram and waveform distortion.
4.  **Frequency Domain**: Analyze the spectral impact of the channel.
5.  **Link Analysis**: Review the link budget and distance-based power loss.

## Documentation
For a detailed technical breakdown of the simulator, mathematical models, and implementation details, please refer to the [DOCUMENTATION.md](./DOCUMENTATION.md) file.

## Features
- **Real-time Simulation**: Parameters update the plots and metrics instantly.
- **Eye Diagram**: High-persistence visualization of signal integrity.
- **Link Budget**: Quantitative analysis of SNR, Path Loss, and BER.
- **Multipath Modeling**: 3-tap discrete-time filter with adjustable delay.
- **Wired/Wireless Modes**: Different path loss models for different mediums.

## Tech Stack
- React 18+
- TypeScript
- Tailwind CSS
- Recharts
- Framer Motion
- Lucide React
