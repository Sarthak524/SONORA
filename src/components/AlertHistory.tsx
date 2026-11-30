import { Bell, Mic } from 'lucide-react';
import {
  formatAlertStatusLabel,
  formatSpeechStatusLabel,
} from '../services/alertService';
import { AlertRecord, SoundEvent } from '../types/sonora';
import { formatEventTime } from '../utils/soundHelpers';
import { EmptyState } from './EmptyState';
import { PriorityIndicator, SoundCategoryIcon } from './SoundIcon';

interface AlertHistoryProps {
  alerts: AlertRecord[];
  eventsById: Map<string, SoundEvent>;
  onInspectEvent: (event: SoundEvent) => void;
}

export function AlertHistory({
  alerts,
  eventsById,
  onInspectEvent,
}: AlertHistoryProps) {
  if (alerts.length === 0) {
    return (
      <EmptyState
        icon={<Mic className="w-5 h-5" aria-hidden="true" />}
        title="No confirmed real microphone alerts yet"
        description="Confirmed Stage 3 detections from live microphone listening will appear here with their speech and notification delivery status."
      />
    );
  }

  return (
    <div
      className="sonora-surface rounded-lg border divide-y max-h-[340px] overflow-y-auto"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {alerts.slice(0, 12).map((alert) => {
        const linkedEvent = eventsById.get(alert.eventId);
        const speechText = formatSpeechStatusLabel(alert.speechStatus);
        const overallStatus = formatAlertStatusLabel(alert.alertStatus);
        const timeStr = formatEventTime(alert.timestamp);

        const statusColor =
          alert.speechStatus === 'spoken'
            ? 'var(--accent-primary)'
            : alert.speechStatus === 'speech_failed' ||
              alert.speechStatus === 'speech_unavailable' ||
              alert.notificationStatus === 'permission_denied'
            ? 'var(--priority-medium)'
            : 'var(--text-secondary)';

        const content = (
          <div className="flex items-start justify-between gap-3 w-full text-left">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-8 h-8 rounded-md border flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                }}
              >
                <SoundCategoryIcon
                  category={alert.soundType}
                  className="w-4 h-4"
                />
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="text-sm font-semibold truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {alert.soundType}
                  </span>
                  <span
                    className="text-[11px] font-mono-tabular font-semibold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    LIVE MIC
                  </span>
                </div>

                <div
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tabular"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{timeStr}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Score{' '}
                    {typeof alert.rawModelScore === 'number'
                      ? `${(alert.rawModelScore * 100).toFixed(1)}%`
                      : `${alert.confidence}%`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: statusColor }}>
                    Speech: {speechText}
                  </span>
                  {alert.notificationStatus === 'sent' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Browser Notif: Sent</span>
                    </>
                  )}
                  {alert.notificationStatus === 'permission_denied' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: 'var(--priority-medium)' }}>
                        Browser Notif: Permission Denied
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <PriorityIndicator priority={alert.priority} />
              <span
                className="inline-flex items-center gap-1 text-[11px] font-mono-tabular"
                style={{ color: statusColor }}
              >
                <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{overallStatus}</span>
              </span>
            </div>
          </div>
        );

        if (linkedEvent) {
          return (
            <button
              key={alert.eventId}
              type="button"
              onClick={() => onInspectEvent(linkedEvent)}
              aria-label={`Inspect ${alert.soundType} alert from ${timeStr}, speech status ${speechText}`}
              className="w-full px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer block"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {content}
            </button>
          );
        }

        return (
          <div
            key={alert.eventId}
            className="w-full px-4 py-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}
