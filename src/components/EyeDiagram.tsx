import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MultipathTap } from '../types';

export const EyeDiagram = ({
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