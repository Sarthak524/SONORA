interface AudioLevelMeterProps {
  level: number;
  isListening: boolean;
}

export function AudioLevelMeter({
  level,
  isListening,
}: AudioLevelMeterProps) {
  const clamped = isListening ? Math.min(100, Math.max(0, level)) : 0;

  const descriptor = !isListening
    ? 'Inactive'
    : clamped < 15
    ? 'Quiet'
    : clamped < 50
    ? 'Moderate'
    : 'Elevated';

  const barColor = !isListening
    ? 'var(--border-strong)'
    : clamped < 50
    ? 'var(--accent-primary)'
    : clamped < 80
    ? 'var(--accent-secondary)'
    : 'var(--priority-medium)';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span
          className="text-xs font-semibold tracking-wider"
          style={{ color: 'var(--text-secondary)' }}
        >
          RELATIVE AUDIO LEVEL
        </span>

        <div className="flex items-center gap-2 text-xs font-mono-tabular">
          <span style={{ color: 'var(--text-secondary)' }}>{descriptor}</span>
          <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
            ·
          </span>
          <span
            className="font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            {clamped} / 100
          </span>
        </div>
      </div>

      <div
        role="meter"
        aria-label="Relative audio level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-valuetext={`${clamped} out of 100, ${descriptor}`}
        className="w-full h-3 rounded-full border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${clamped}%`,
            backgroundColor: barColor,
          }}
        />
      </div>
    </div>
  );
}
