# Digital Communications: ISI & Channel Simulator

A React-based simulator for digital communications engineering, focusing on Intersymbol Interference (ISI), channel modeling, and link budget analysis.

## Quick Start
1.  **Signal Origin**: Define the source signal and symbol rate.
2.  **Channel & ISI**: Configure the physical medium (Wired/Wireless) and multipath taps.
3.  **Received Signal**: Visualize the Eye Diagram and waveform distortion.
4.  **Frequency Domain**: Analyze the spectral impact of the channel.
5.  **Link Analysis**: Review the link budget and distance-based power loss.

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

## Project Overview
This application is a high-fidelity simulator designed for digital communications engineering. It focuses on **Intersymbol Interference (ISI)**, channel modeling, and link budget analysis. The tool allows engineers and students to visualize how digital signals degrade as they pass through various physical mediums (wired and wireless) and how multipath interference affects signal integrity.

---

## User Interface & Controls

The simulator is organized into several functional modules accessible via the top navigation tabs. Each module provides specific controls and visualizations.

### 1. Header Metrics (Real-time Status)
Located at the top of the application, these metrics provide a continuous summary of the link state:
- **TX Power**: The configured output power of the transmitter (dBm).
- **RX Power**: The calculated power reaching the receiver after path loss and antenna gains (dBm).
- **SNR**: The Signal-to-Noise Ratio at the receiver input (dB).
- **BER**: The estimated Bit Error Rate based on the current eye opening and SNR.

---

### 2. Tab: Signal Origin
This tab defines the characteristics of the information source before it enters the channel.

#### Controls:
- **Signal Type Buttons**:
    - `random`: Generates a pseudo-random bitstream (NRZ format).
    - `sinusoid`: Generates a continuous sine wave for testing frequency response.
    - `square`: Generates a periodic square wave.
- **Recalculate Random Sequence Button**: (Visible only in `random` mode) Triggers the generation of a new set of random symbols.
- **Symbol Rate Slider**:
    - **Range**: 0.1 to 5.0 MBaud.
    - **Function**: Controls the speed of transmission. Higher rates are more susceptible to ISI if the channel delay is significant.
- **Transmit Power Slider**:
    - **Range**: -30 to +30 dBm.
    - **Function**: Adjusts the amplitude of the transmitted signal.

#### Visualization:
- **Transmitted Waveform**: A time-domain plot showing the signal as it leaves the transmitter.

---

### 3. Tab: Channel & ISI
This tab is the core of the simulator, where the physical medium and interference parameters are configured.

#### Medium Controls:
- **Channel Type Buttons**:
    - `wired`: Uses a linear attenuation model ($8.686 \cdot \alpha \cdot d$).
    - `wireless`: Uses the Free Space Path Loss (FSPL) model.
- **Distance Slider**:
    - **Range**: 1 to 1000 meters.
    - **Function**: Increases path loss and, in wireless mode, slightly scales the ISI severity to simulate increased multipath dispersion over distance.
- **SNR (Eb/N0) Slider**:
    - **Range**: 0 to 40 dB.
    - **Function**: Controls the amount of Additive White Gaussian Noise (AWGN) added to the received signal.

#### Antenna & Link Budget:
- **TX/RX Antenna Gain Sliders**:
    - **Range**: 0 to 20 dBi.
    - **Function**: Adds gain to the link budget, compensating for path loss.
- **Link Budget Summary**: A real-time table showing the mathematical breakdown of the signal path (Path Loss, Noise Floor, Link Margin).

#### Multipath & ISI Controls:
- **Multipath Delay Slider**:
    - **Range**: 0.1 to 1.5 (fraction of symbol period $T$).
    - **Function**: Sets the temporal spacing between the main signal ($h[0]$) and the delayed multipath components.
- **h[0], h[1], h[2] Sliders**:
    - **Range**: 0.0 to 1.0.
    - **Function**: Adjusts the amplitude of the three discrete filter taps. $h[0]$ is the direct path; $h[1]$ and $h[2]$ are the interfering multipath components.

#### Visualization:
- **Channel Impulse Response**: A stem plot visualizing the discrete-time filter taps and their relative delays.

---

### 4. Tab: Received Signal
This tab provides the primary diagnostic tools for assessing signal quality.

#### Visualizations:
- **Eye Diagram**:
    - **Function**: Overlays multiple symbol periods to show signal transitions.
    - **Eye Opening Margin**: A percentage display indicating how "open" the eye is. A value near 100% means zero ISI; 0% means the eye is completely closed.
    - **Persistence**: The canvas uses a persistence effect to simulate an analog oscilloscope.
- **Waveform Comparison**:
    - **Function**: Overlays the clean Transmitted signal (dashed blue) with the noisy, ISI-distorted Received signal (solid green).

---

### 5. Tab: Frequency Domain
Visualizes the spectral characteristics of the system.

#### Visualization:
- **Spectral Response Plot**:
    - **TX (Blue)**: The Power Spectral Density of the transmitted signal.
    - **Channel (Amber)**: The magnitude response $|H(f)|$ of the multipath channel, showing frequency-selective fading (notches).
    - **RX (Green)**: The spectrum of the signal as seen by the receiver.

---

### 6. Tab: Link Analysis
Focuses on the long-range performance and comparative analysis of the channel models.

#### Visualization:
- **Distance vs. Power Plot**:
    - **Wired (Blue)**: Shows linear power drop (in dB) over distance.
    - **Wireless (Amber)**: Shows the logarithmic power drop characteristic of free-space propagation.
    - **Noise Floor (Dashed)**: Indicates the minimum detectable signal level.

---

### 7. Tab: Source & Encoding (Coming Soon)
A placeholder for future modules involving Huffman Coding and Entropy analysis. Currently displays a conceptual block diagram of the planned encoding chain.

---

## Technical Implementation

### Tech Stack
- **Framework**: React 18+ with TypeScript.
- **Styling**: Tailwind CSS for a professional "engineering dashboard" aesthetic.
- **Charts**: [Recharts](https://recharts.org/) for line, area, bar, and scatter plots.
- **Animations**: [Framer Motion](https://www.framer.com/motion/) for smooth tab transitions and UI interactions.
- **Icons**: [Lucide React](https://lucide.dev/).

### Mathematical Models

#### Path Loss
- **Wireless (FSPL)**: $L_{path} = 20 \log_{10}(d) + 20 \log_{10}(f) + 20 \log_{10}(\frac{4\pi}{c})$
- **Wired**: $P_{rx} = P_{tx} - 8.686 \cdot \alpha \cdot d$

#### Intersymbol Interference (ISI)
The received signal $y[n]$ is calculated as a convolution of the transmitted signal $x[n]$ with the channel impulse response $h[k]$:
$$y[n] = \sum_{k=0}^{2} h[k] \cdot x[n - k \cdot \text{delay}]$$

#### Bit Error Rate (BER)
BER is estimated using the Q-function based on the effective SNR, which accounts for the eye-opening reduction caused by ISI:
$$\text{BER} \approx Q\left(\sqrt{2 \cdot \text{SNR}_{linear} \cdot \text{EyeOpening}^2}\right)$$

---

## How to Use the Simulator

1.  **Define Source**: Go to the **Signal Origin** tab. Choose your signal type and set the symbol rate.
2.  **Configure Channel**: In the **Channel & ISI** tab, select the medium (Wired/Wireless) and set the distance.
3.  **Introduce ISI**: Adjust the $h[1]$ and $h[2]$ taps to see how multipath interference distorts the signal. Increase the **Multipath Delay** to see the taps separate in time.
4.  **Analyze Results**:
    -   Check the **Received Signal** tab to view the **Eye Diagram**. A closed eye indicates high BER.
    -   Review the **Link Analysis** tab to ensure you have a positive **Link Margin**.
    -   Observe the **Frequency Domain** tab to see how the channel acts as a filter (e.g., creating frequency-selective fading).

---

## Future Roadmap
- **Source & Encoding**: Implementation of Huffman Coding and Shannon Entropy analysis.
- **Equalization**: Adaptive Linear Equalizers (LMS/RLS) to mitigate ISI.
- **Modulation Schemes**: Support for QPSK, 16-QAM, and OFDM.
