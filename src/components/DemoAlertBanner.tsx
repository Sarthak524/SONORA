import { Volume2, X } from 'lucide-react';
import { ActiveDemoAlert } from '../hooks/useDemoEngine';
import { PriorityIndicator, SoundCategoryIcon } from './SoundIcon';

interface DemoAlertBannerProps {
  alert: ActiveDemoAlert | null;
  muted: boolean;
  onRepeat: () => void;
  onDismiss: () => void;
}

export function DemoAlertBanner({
  alert,
  muted,
  onRepeat,
  onDismiss,
}: DemoAlertBannerProps) {
  if (!alert) return null;

  const { event, spokenMessage } = alert;
  const borderColor =
    event.priority === 'high'
      ? 'var(--priority-high)'
      : event.priority === 'medium'
      ? 'var(--priority-medium)'
      : 'var(--accent-primary)';

  return (
    <div
      role="alert"
      aria-live={event.priority === 'high' ? 'assertive' : 'polite'}
      className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-md sonora-surface rounded-lg border shadow-xl p-4"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor,
        color: 'var(--text-primary)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
              color: borderColor,
            }}
          >
            <SoundCategoryIcon category={event.soundType} className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--accent-secondary)' }}
              >
                SONORA Alert · Demo
              </span>
              <PriorityIndicator priority={event.priority} />
            </div>

            <p
              className="mt-1 text-base font-semibold leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {event.soundType} Detected
            </p>

            <p
              className="mt-1 text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              “{spokenMessage}” — Simulated event in the demonstration ({event.confidence}% confidence).
              {muted ? ' Voice alerts are muted.' : ''}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRepeat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Repeat Alert</span>
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss demo alert notification"
          className="p-1.5 rounded-md shrink-0 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
