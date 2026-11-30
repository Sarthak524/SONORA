import { Square, Volume2, X } from 'lucide-react';
import { formatSpeechStatusLabel } from '../services/alertService';
import { AlertRecord } from '../types/sonora';
import { formatEventTime } from '../utils/soundHelpers';
import { PriorityIndicator, SoundCategoryIcon } from './SoundIcon';

interface AlertNotificationProps {
  alert: AlertRecord | null;
  muted: boolean;
  spokenEnabled: boolean;
  isSpeaking: boolean;
  onRepeat: () => void;
  onStopSpeech: () => void;
  onDismiss: () => void;
}

export function AlertNotification({
  alert,
  muted,
  spokenEnabled,
  isSpeaking,
  onRepeat,
  onStopSpeech,
  onDismiss,
}: AlertNotificationProps) {
  if (!alert) return null;

  const borderColor =
    alert.priority === 'high'
      ? 'var(--priority-high)'
      : alert.priority === 'medium'
      ? 'var(--priority-medium)'
      : 'var(--accent-primary)';

  const scorePct =
    typeof alert.rawModelScore === 'number'
      ? `${(alert.rawModelScore * 100).toFixed(1)}%`
      : `${alert.confidence}%`;

  return (
    <div
      role="alert"
      aria-live={alert.priority === 'high' ? 'assertive' : 'polite'}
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
            <SoundCategoryIcon category={alert.soundType} className="w-5 h-5" />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--accent-primary)' }}
              >
                LIVE MIC ALERT
              </span>
              <PriorityIndicator priority={alert.priority} />
            </div>

            <p
              className="text-base font-semibold leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {alert.soundType} Detected
            </p>

            <p
              className="text-xs font-mono-tabular"
              style={{ color: 'var(--text-secondary)' }}
            >
              Score {scorePct} · {formatEventTime(alert.timestamp)} · Speech:{' '}
              {!spokenEnabled || muted
                ? 'Muted'
                : formatSpeechStatusLabel(alert.speechStatus)}
            </p>

            <p
              className="text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {alert.description}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-2">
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

              {isSpeaking && (
                <button
                  type="button"
                  onClick={onStopSpeech}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--priority-high)',
                    color: 'var(--priority-high)',
                  }}
                >
                  <Square className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Stop Speech</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss live sound alert notification"
          className="p-1.5 rounded-md shrink-0 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
