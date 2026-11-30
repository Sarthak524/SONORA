import { ChevronRight } from 'lucide-react';
import { formatSpeechStatusLabel } from '../services/alertService';
import { SoundEvent } from '../types/sonora';
import { formatEventDate, formatEventTime } from '../utils/soundHelpers';
import { PriorityIndicator, SoundCategoryIcon } from './SoundIcon';

interface EventCardProps {
  event: SoundEvent;
  onSelect?: (event: SoundEvent) => void;
  compact?: boolean;
  showDate?: boolean;
  variant?: 'card' | 'row';
}

export function EventCard({
  event,
  onSelect,
  compact = false,
  showDate = true,
  variant = 'card',
}: EventCardProps) {
  const timeStr = formatEventTime(event.timestamp);
  const dateStr = formatEventDate(event.timestamp);
  const isRealMic = event.source === 'microphone';
  const sourceLabel = isRealMic ? 'LIVE MIC' : 'DEMO';
  const rawScore = event.rawModelScore ?? event.modelScore;
  const scoreLabel =
    isRealMic && typeof rawScore === 'number'
      ? `Raw Score ${(rawScore * 100).toFixed(1)}%`
      : `Confidence ${event.confidence}%`;
  const confirmationLabel =
    isRealMic && typeof event.confirmationScore === 'number'
      ? `Confirm Avg ${(event.confirmationScore * 100).toFixed(1)}%`
      : null;

  const inner = (
    <div className="flex items-start gap-3.5 w-full text-left">
      <div
        className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--accent-primary)',
        }}
      >
        <SoundCategoryIcon category={event.soundType} className="w-4 h-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex items-center gap-2 min-w-0">
            <h3
              className="text-sm sm:text-base font-semibold leading-snug truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {event.soundType}
            </h3>
            <span
              className="text-[11px] font-mono-tabular font-semibold tracking-wide shrink-0"
              style={{
                color: isRealMic
                  ? 'var(--accent-primary)'
                  : 'var(--accent-secondary)',
              }}
            >
              {sourceLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PriorityIndicator priority={event.priority} />
            {onSelect && (
              <ChevronRight
                className="w-4 h-4"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <div
          className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tabular"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>{timeStr}</span>
          {showDate && (
            <>
              <span aria-hidden="true">·</span>
              <span>{dateStr}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{scoreLabel}</span>
          {isRealMic && event.originalModelLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>Label: {event.originalModelLabel}</span>
            </>
          )}
          {confirmationLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{confirmationLabel}</span>
            </>
          )}
          {isRealMic && event.speechStatus && (
            <>
              <span aria-hidden="true">·</span>
              <span>Speech: {formatSpeechStatusLabel(event.speechStatus)}</span>
            </>
          )}
        </div>

        {!compact && (
          <p
            className="mt-1.5 text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {event.description}
          </p>
        )}
        {!compact && event.userNote && (
          <p
            className="mt-1 text-xs font-medium"
            style={{ color: 'var(--accent-primary)' }}
          >
            Note: {event.userNote}
          </p>
        )}
      </div>
    </div>
  );

  const ariaLabel = `Inspect ${event.soundType} ${
    isRealMic ? 'live microphone detection' : 'demo event'
  } from ${timeStr}, ${event.priority} priority`;

  if (variant === 'row') {
    if (onSelect) {
      return (
        <button
          type="button"
          onClick={() => onSelect(event)}
          aria-label={ariaLabel}
          className="w-full px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer block"
        >
          {inner}
        </button>
      );
    }

    return <div className="w-full px-4 py-3.5 sm:px-5 sm:py-4">{inner}</div>;
  }

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={() => onSelect(event)}
        aria-label={ariaLabel}
        className="w-full sonora-surface rounded-lg border p-4 transition-colors hover:border-[var(--accent-primary)] cursor-pointer text-left block"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {inner}
      </button>
    );
  }

  return (
    <article
      className="w-full sonora-surface rounded-lg border p-4"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {inner}
    </article>
  );
}
