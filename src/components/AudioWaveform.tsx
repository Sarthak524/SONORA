import { useEffect, useRef } from 'react';

interface AudioWaveformProps {
  analyser: AnalyserNode | null;
  isListening: boolean;
  themeKey: string;
}

export function AudioWaveform({
  analyser,
  isListening,
  themeKey,
}: AudioWaveformProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 600,
    height: 160,
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(240, Math.floor(rect.width));
      const height = 160;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height };
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        updateSize();
      });
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getVar = (name: string, fallback: string) => {
      const val = getComputedStyle(document.documentElement)
        .getPropertyValue(name)
        .trim();
      return val || fallback;
    };

    const drawBaseline = () => {
      const { width, height } = sizeRef.current;
      const dpr = canvas.width / Math.max(1, width);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.clearRect(0, 0, width, height);

      const centerY = height / 2;
      const subtleGrid = getVar('--border-subtle', '#26364B');
      const baselineColor = getVar('--border-strong', '#374B66');

      // Subtle reference horizontal guides
      ctx.strokeStyle = subtleGrid;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(0, height * 0.25);
      ctx.lineTo(width, height * 0.25);
      ctx.moveTo(0, height * 0.75);
      ctx.lineTo(width, height * 0.75);
      ctx.stroke();

      // Flat inactive signal baseline
      ctx.setLineDash([]);
      ctx.strokeStyle = baselineColor;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      ctx.restore();
    };

    if (!isListening || !analyser) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      drawBaseline();
      return;
    }

    const bufferLength = analyser.fftSize;
    const dataArray = new Uint8Array(new ArrayBuffer(bufferLength));

    const renderFrame = () => {
      const { width, height } = sizeRef.current;
      const dpr = canvas.width / Math.max(1, width);

      analyser.getByteTimeDomainData(dataArray);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const subtleGrid = getVar('--border-subtle', '#26364B');
      const waveColor = getVar('--accent-primary', '#36D6C0');
      const centerLine = getVar('--border-subtle', '#26364B');
      const centerY = height / 2;

      // Reference center and quarter lines
      ctx.strokeStyle = subtleGrid;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(0, height * 0.25);
      ctx.lineTo(width, height * 0.25);
      ctx.moveTo(0, height * 0.75);
      ctx.lineTo(width, height * 0.75);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = centerLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      // Real time-domain microphone waveform
      ctx.strokeStyle = waveColor;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();

      // Downsample cleanly across canvas width for crisp rendering
      const step = Math.max(1, Math.floor(bufferLength / Math.max(160, width)));
      const pointCount = Math.floor(bufferLength / step);
      const sliceWidth = width / Math.max(1, pointCount - 1);

      let x = 0;
      for (let i = 0; i < pointCount; i++) {
        const sample = dataArray[i * step];
        // Map [0..255] centered at 128 to [-1..1]
        const normalized = (sample - 128) / 128;
        // Scale gently while clamping within canvas padding
        const y = Math.max(
          8,
          Math.min(height - 8, centerY + normalized * (height * 0.44))
        );

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }

      ctx.stroke();
      ctx.restore();

      rafRef.current = window.requestAnimationFrame(renderFrame);
    };

    rafRef.current = window.requestAnimationFrame(renderFrame);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [analyser, isListening, themeKey]);

  return (
    <div
      ref={containerRef}
      className="w-full rounded-lg border overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor: isListening
          ? 'var(--accent-primary)'
          : 'var(--border-subtle)',
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={
          isListening
            ? 'Live audio waveform driven by real-time microphone input'
            : 'Inactive flat audio waveform baseline'
        }
        className="block w-full h-[160px]"
      />
    </div>
  );
}
