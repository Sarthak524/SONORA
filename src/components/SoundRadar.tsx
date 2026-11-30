import { AudioLines, Mic, Pause } from 'lucide-react';

interface SoundRadarProps {
  variant: 'overview' | 'radar' | 'voice';
  state?: 'inactive' | 'running' | 'paused';
  size?: 'sm' | 'md' | 'lg';
}

const WAVE_BAR_HEIGHTS = [24, 42, 68, 48, 86, 62, 92, 54, 78, 44, 66, 36, 52, 28];

export function AcousticWaveformBar({
  active = false,
  paused = false,
}: {
  active?: boolean;
  paused?: boolean;
}) {
  return (
    <div
      className="flex items-center gap-1.5 h-10 px-3 rounded-lg border w-fit"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
      }}
      aria-hidden="true"
    >
      {WAVE_BAR_HEIGHTS.map((heightPct, idx) => (
        <span
          key={idx}
          className={`w-1 rounded-full origin-center transition-opacity ${
            active ? 'sonora-bar-active' : ''
          }`}
          style={{
            height: active ? `${Math.max(28, heightPct)}%` : '22%',
            backgroundColor: active
              ? 'var(--accent-primary)'
              : paused
              ? 'var(--priority-medium)'
              : 'var(--border-strong)',
            opacity: active ? 0.9 : 0.65,
            animationDelay: active ? `${(idx % 5) * 0.18}s` : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function SoundRadar({
  variant,
  state = 'inactive',
  size = 'md',
}: SoundRadarProps) {
  const isRunning = state === 'running';
  const isPaused = state === 'paused';

  const dimensions =
    size === 'sm'
      ? 'w-32 h-32'
      : size === 'lg'
      ? 'w-56 h-56 sm:w-64 sm:h-64'
      : 'w-44 h-44 sm:w-48 sm:h-48';

  const ringStroke = isRunning
    ? 'var(--accent-primary)'
    : isPaused
    ? 'var(--priority-medium)'
    : 'var(--border-strong)';

  const subtleRingStroke = isRunning
    ? 'var(--accent-secondary)'
    : 'var(--border-subtle)';

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none ${dimensions}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 240"
        className="w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer acoustic ring */}
        <circle
          cx="120"
          cy="120"
          r="110"
          stroke={subtleRingStroke}
          strokeWidth="1"
          strokeDasharray="3 5"
          opacity={isRunning ? 0.65 : 0.55}
        />

        {/* Mid acoustic ring */}
        <circle
          cx="120"
          cy="120"
          r="82"
          stroke={ringStroke}
          strokeWidth="1.25"
          opacity={isRunning ? 0.6 : 0.45}
          className={isRunning ? 'sonora-wave-subtle origin-center' : undefined}
        />

        {/* Inner acoustic ring */}
        <circle
          cx="120"
          cy="120"
          r="54"
          stroke={ringStroke}
          strokeWidth="1.5"
          opacity={isRunning ? 0.85 : 0.55}
        />

        {/* Cardinal reference ticks for radar monitoring */}
        <g stroke={subtleRingStroke} strokeWidth="1" opacity="0.6">
          <line x1="120" y1="6" x2="120" y2="18" />
          <line x1="120" y1="222" x2="120" y2="234" />
          <line x1="6" y1="120" x2="18" y2="120" />
          <line x1="222" y1="120" x2="234" y2="120" />
        </g>

        {/* Subtle sweeping acoustic arc when demo is running */}
        {variant === 'radar' && isRunning && (
          <g className="sonora-radar-sweep origin-center">
            <path
              d="M 120 120 L 120 10 A 110 110 0 0 1 198 42 Z"
              fill="var(--accent-primary)"
              opacity="0.09"
            />
            <line
              x1="120"
              y1="120"
              x2="120"
              y2="12"
              stroke="var(--accent-primary)"
              strokeWidth="1.5"
              opacity="0.7"
            />
          </g>
        )}
      </svg>

      {/* Center acoustic core */}
      <div
        className="absolute w-18 h-18 sm:w-20 sm:h-20 rounded-full border flex items-center justify-center transition-colors"
        style={{
          backgroundColor: isRunning
            ? 'var(--accent-primary-soft)'
            : isPaused
            ? 'var(--priority-medium-soft)'
            : 'var(--bg-elevated)',
          borderColor: ringStroke,
          color: isRunning
            ? 'var(--accent-primary)'
            : isPaused
            ? 'var(--priority-medium)'
            : 'var(--text-secondary)',
        }}
      >
        {isPaused ? (
          <Pause className="w-7 h-7" strokeWidth={1.75} />
        ) : variant === 'voice' ? (
          <Mic className="w-7 h-7" strokeWidth={1.75} />
        ) : (
          <AudioLines className="w-7 h-7" strokeWidth={1.75} />
        )}
      </div>
    </div>
  );
}
