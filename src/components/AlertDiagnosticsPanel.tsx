import { Activity, Trash2 } from 'lucide-react';
import { AlertDiagnosticsState } from '../hooks/useAlertEngine';
import { SpeechEngineSnapshot } from '../services/speechService';
import {
  ClassificationStatus,
  LatestClassificationSnapshot,
  MicrophoneStatus,
} from '../types/sonora';

interface AlertDiagnosticsPanelProps {
  micStatus: MicrophoneStatus;
  isListening: boolean;
  classificationStatus: ClassificationStatus;
  latestSnapshot: LatestClassificationSnapshot | null;
  isAlertEngineActive: boolean;
  speechSnapshot: SpeechEngineSnapshot;
  diagnostics: AlertDiagnosticsState;
  onClearDiagnostics: () => void;
}

function formatDiagTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'None yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'None yet';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AlertDiagnosticsPanel({
  micStatus,
  isListening,
  classificationStatus,
  latestSnapshot,
  isAlertEngineActive,
  speechSnapshot,
  diagnostics,
  onClearDiagnostics,
}: AlertDiagnosticsPanelProps) {
  // 1. Microphone input: Active / Inactive
  const micValue = isListening
    ? 'Active'
    : micStatus === 'requesting'
    ? 'Inactive (Requesting)'
    : micStatus === 'denied'
    ? 'Inactive (Permission Denied)'
    : micStatus === 'error' || micStatus === 'unavailable'
    ? `Inactive (${micStatus})`
    : 'Inactive';

  // 2. Sound classification: Running / Stopped
  const classificationValue =
    classificationStatus === 'classifying'
      ? 'Running'
      : classificationStatus === 'waiting_for_model'
      ? 'Stopped (Waiting for Model)'
      : classificationStatus === 'error' ||
        classificationStatus === 'worklet_unavailable'
      ? `Stopped (${classificationStatus})`
      : 'Stopped';

  // 3. Latest model prediction: Actual model label
  const predictionLabel =
    latestSnapshot?.matchedModelLabel ??
    latestSnapshot?.rawTopLabel ??
    'None yet';

  // 4. Prediction confidence: Actual model score
  const rawScore =
    latestSnapshot?.matchedModelScore ?? latestSnapshot?.rawTopScore ?? null;
  const predictionConfidence =
    latestSnapshot && typeof rawScore === 'number'
      ? `${(rawScore * 100).toFixed(1)}% (raw ${rawScore.toFixed(3)})`
      : 'N/A';

  // 5. Confirmation status: Pending / Confirmed / Rejected
  let confirmationLabel = 'Idle';
  let confirmationColor = 'var(--text-secondary)';
  if (latestSnapshot) {
    if (latestSnapshot.evidenceState === 'CONFIRMED DETECTION') {
      confirmationLabel = 'Confirmed';
      confirmationColor = 'var(--accent-primary)';
    } else if (latestSnapshot.evidenceState === 'CANDIDATE DETECTION') {
      confirmationLabel = `Pending (${latestSnapshot.supportingWindowCount} window${
        latestSnapshot.supportingWindowCount === 1 ? '' : 's'
      })`;
      confirmationColor = 'var(--accent-secondary)';
    } else if (latestSnapshot.evidenceState === 'UNCERTAIN DETECTION') {
      confirmationLabel = 'Rejected (Uncertain)';
      confirmationColor = 'var(--priority-medium)';
    } else {
      confirmationLabel = 'Rejected (Background / Ignored)';
      confirmationColor = 'var(--text-muted)';
    }
  }

  // 6. Event dispatch: Sent / Failed / Not triggered
  const dispatchLabel =
    diagnostics.eventDispatchStatus === 'sent'
      ? 'Sent'
      : diagnostics.eventDispatchStatus === 'failed'
      ? `Failed${
          diagnostics.eventDispatchDetail
            ? ` (${diagnostics.eventDispatchDetail})`
            : ''
        }`
      : 'Not triggered';
  const dispatchColor =
    diagnostics.eventDispatchStatus === 'sent'
      ? 'var(--accent-primary)'
      : diagnostics.eventDispatchStatus === 'failed'
      ? 'var(--priority-high)'
      : 'var(--text-secondary)';

  // 7. Alert engine: Active / Inactive
  const alertEngineLabel = isAlertEngineActive ? 'Active' : 'Inactive';

  // 8. Speech queue: Waiting / Processing / Empty
  const speechQueueLabel = speechSnapshot.isSpeaking
    ? speechSnapshot.queueLength > 0
      ? `Processing (${speechSnapshot.queueLength} waiting)`
      : 'Processing'
    : speechSnapshot.queueLength > 0
    ? `Waiting (${speechSnapshot.queueLength})`
    : 'Empty';

  // 9. Speech synthesis: Ready / Speaking / Unavailable / Error
  let speechSynthLabel = 'Uninitialized';
  let speechSynthColor = 'var(--text-secondary)';
  if (!speechSnapshot.supported || speechSnapshot.activationState === 'unavailable') {
    speechSynthLabel = 'Unavailable';
    speechSynthColor = 'var(--priority-medium)';
  } else if (
    speechSnapshot.activationState === 'error' ||
    speechSnapshot.activationState === 'gesture_required' ||
    speechSnapshot.lastError
  ) {
    speechSynthLabel = `Error${
      speechSnapshot.lastError ? ` (${speechSnapshot.lastError})` : ''
    }`;
    speechSynthColor = 'var(--priority-high)';
  } else if (speechSnapshot.isSpeaking) {
    speechSynthLabel = 'Speaking';
    speechSynthColor = 'var(--accent-primary)';
  } else if (speechSnapshot.activationState === 'ready') {
    speechSynthLabel = 'Ready';
    speechSynthColor = 'var(--accent-primary)';
  }

  // 10. Last spoken alert: Actual message and timestamp
  const lastSpokenText = diagnostics.lastSpokenAlert
    ? `"${diagnostics.lastSpokenAlert.message}" at ${formatDiagTimestamp(
        diagnostics.lastSpokenAlert.timestampIso
      )}`
    : 'None spoken yet';

  return (
    <section
      aria-labelledby="live-alert-diagnostics-heading"
      className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5">
          <Activity
            className="w-5 h-5 shrink-0"
            style={{ color: 'var(--accent-secondary)' }}
            aria-hidden="true"
          />
          <div>
            <h2
              id="live-alert-diagnostics-heading"
              className="text-base sm:text-lg font-bold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              LIVE ALERT DIAGNOSTICS
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Real-time execution trace from microphone capture through YAMNet confirmation, alert dispatch, and speech playback.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClearDiagnostics}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer self-start sm:self-auto shrink-0"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear Diagnostics</span>
        </button>
      </div>

      {/* 10 Pipeline Stage Indicators */}
      <dl
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-lg border p-4 text-xs"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div>
          <dt style={{ color: 'var(--text-muted)' }}>1. Microphone Input</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{
              color: isListening ? 'var(--accent-primary)' : 'var(--text-primary)',
            }}
          >
            {micValue}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>2. Sound Classification</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{
              color:
                classificationStatus === 'classifying'
                  ? 'var(--accent-primary)'
                  : 'var(--text-primary)',
            }}
          >
            {classificationValue}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>3. Latest Model Prediction</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular truncate"
            style={{ color: 'var(--text-primary)' }}
            title={predictionLabel}
          >
            {predictionLabel}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>4. Prediction Confidence</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{ color: 'var(--text-primary)' }}
          >
            {predictionConfidence}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>5. Confirmation Status</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{ color: confirmationColor }}
          >
            {confirmationLabel}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>6. Event Dispatch</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{ color: dispatchColor }}
          >
            {dispatchLabel}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>7. Alert Engine</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{
              color: isAlertEngineActive
                ? 'var(--accent-primary)'
                : 'var(--text-primary)',
            }}
          >
            {alertEngineLabel}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>8. Speech Queue</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{ color: 'var(--text-primary)' }}
          >
            {speechQueueLabel}
          </dd>
        </div>

        <div>
          <dt style={{ color: 'var(--text-muted)' }}>9. Speech Synthesis</dt>
          <dd
            className="mt-1 font-semibold font-mono-tabular"
            style={{ color: speechSynthColor }}
          >
            {speechSynthLabel}
          </dd>
        </div>

        <div className="sm:col-span-2 lg:col-span-1">
          <dt style={{ color: 'var(--text-muted)' }}>10. Last Spoken Alert</dt>
          <dd
            className="mt-1 font-medium text-xs break-words"
            style={{ color: 'var(--text-primary)' }}
          >
            {lastSpokenText}
          </dd>
        </div>
      </dl>

      {/* Chronological Diagnostic Log */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3
            className="text-xs font-bold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Chronological Diagnostic Log
          </h3>
          <span
            className="text-xs font-mono-tabular"
            style={{ color: 'var(--text-muted)' }}
          >
            {diagnostics.logEntries.length} EVENTS
          </span>
        </div>

        <div
          className="rounded-lg border p-3.5 max-h-56 overflow-y-auto font-mono-tabular text-xs space-y-1.5"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
          }}
          role="log"
          aria-live="off"
        >
          {diagnostics.logEntries.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>
              No diagnostic events recorded yet. Click Start Listening to trace live pipeline activity.
            </p>
          ) : (
            diagnostics.logEntries.map((entry) => {
              const toneColor =
                entry.tone === 'error'
                  ? 'var(--priority-high)'
                  : entry.tone === 'warning'
                  ? 'var(--priority-medium)'
                  : entry.tone === 'success'
                  ? 'var(--accent-primary)'
                  : 'var(--text-primary)';

              return (
                <div key={entry.id} className="leading-relaxed">
                  <span style={{ color: 'var(--text-muted)' }}>
                    {formatDiagTimestamp(entry.timestampIso)} —{' '}
                  </span>
                  <span style={{ color: toneColor }}>{entry.message}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
