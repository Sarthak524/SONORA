import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BellRing,
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  Mic,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AlertDiagnosticsPanel } from '../components/AlertDiagnosticsPanel';
import { AlertHistory } from '../components/AlertHistory';
import { AudioLevelMeter } from '../components/AudioLevelMeter';
import { AudioWaveform } from '../components/AudioWaveform';
import { EmptyState } from '../components/EmptyState';
import { EventCard } from '../components/EventCard';
import { FilterBar, PriorityFilter } from '../components/FilterBar';
import { MicrophoneStatus as MicrophoneStatusBanner } from '../components/MicrophoneStatus';
import { PriorityIndicator, SoundCategoryIcon } from '../components/SoundIcon';
import { SoundRadar } from '../components/SoundRadar';
import { StatusIndicator } from '../components/StatusIndicator';
import { SOUND_RECOGNITION_CONFIG } from '../config/soundRecognitionConfig';
import { SCRIPTED_DEMO_SEQUENCE } from '../data/demoEvents';
import { UseAlertEngineResult } from '../hooks/useAlertEngine';
import { UseAudioCaptureResult } from '../hooks/useAudioCapture';
import { UseSoundClassificationResult } from '../hooks/useSoundClassification';
import { formatSpeechStatusLabel } from '../services/alertService';
import {
  AppSettings,
  DemoEngineStatus,
  LiveRadarMode,
  MonitoringPausedReason,
  SOUND_CATEGORIES,
  SoundCategory,
  SoundEvent,
  TARGET_RECOGNITION_CATEGORIES,
} from '../types/sonora';
import { formatEventTime, sortEventsNewestFirst } from '../utils/soundHelpers';

interface LiveRadarProps {
  mode: LiveRadarMode;
  onSwitchMode: (mode: LiveRadarMode) => void;
  audioCapture: UseAudioCaptureResult;
  soundClassification: UseSoundClassificationResult;
  alertEngine: UseAlertEngineResult;
  monitoringPausedReason?: MonitoringPausedReason;
  onStartMonitoring?: () => void;
  onPauseMonitoring?: () => void;
  onResumeMonitoring?: () => void;
  onStopMonitoring?: () => void;
  events: SoundEvent[];
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  demoStatus: DemoEngineStatus;
  currentStepIndex: number;
  totalSteps: number;
  secondsUntilNext: number | null;
  speechNotice: string | null;
  hasLastAlert: boolean;
  onStartDemo: () => void;
  onPauseDemo: () => void;
  onResumeDemo: () => void;
  onStopDemo: () => void;
  onReplayDemo: (keepPrevious: boolean) => void;
  onRepeatAlert: () => void;
  onToggleMuteVoice: () => void;
  onToggleNotificationTone: () => void;
  onInspectEvent: (event: SoundEvent) => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDiagnosticTime(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function LiveRadar({
  mode,
  onSwitchMode,
  audioCapture,
  soundClassification,
  alertEngine,
  monitoringPausedReason = null,
  onStartMonitoring,
  onPauseMonitoring,
  onResumeMonitoring,
  onStopMonitoring,
  events,
  settings,
  onUpdateSettings,
  demoStatus,
  currentStepIndex,
  totalSteps,
  secondsUntilNext,
  speechNotice,
  hasLastAlert,
  onStartDemo,
  onPauseDemo,
  onResumeDemo,
  onStopDemo,
  onReplayDemo,
  onRepeatAlert,
  onToggleMuteVoice,
  onToggleNotificationTone,
  onInspectEvent,
}: LiveRadarProps) {
  const [selectedCategory, setSelectedCategory] = useState<SoundCategory | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [keepPreviousReplay, setKeepPreviousReplay] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);

  const eventsById = useMemo(() => {
    const map = new Map<string, SoundEvent>();
    for (const evt of events) {
      map.set(evt.id, evt);
    }
    return map;
  }, [events]);

  const demoFeedEvents = useMemo(() => {
    const sorted = sortEventsNewestFirst(
      events.filter((evt) => evt.source === 'demo')
    );
    return sorted.filter((evt) => {
      if (selectedCategory !== 'all' && evt.soundType !== selectedCategory) {
        return false;
      }
      if (priorityFilter !== 'all' && evt.priority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [events, selectedCategory, priorityFilter]);

  const recentMicDetections = useMemo(() => {
    return sortEventsNewestFirst(
      events.filter((evt) => evt.source === 'microphone')
    ).slice(0, SOUND_RECOGNITION_CONFIG.liveRadarRecentLimit);
  }, [events]);

  const latestConfirmedMicEvent = recentMicDetections[0] ?? null;

  const isDemoRunning = demoStatus === 'running';
  const isDemoPaused = demoStatus === 'paused';
  const isDemoCompleted = demoStatus === 'completed';
  const isDemoActive = isDemoRunning || isDemoPaused || isDemoCompleted;

  const radarVisualState: 'inactive' | 'running' | 'paused' = isDemoRunning
    ? 'running'
    : isDemoPaused
    ? 'paused'
    : 'inactive';

  const demoStatusLabel = isDemoRunning
    ? 'Demo Running'
    : isDemoPaused
    ? 'Demo Paused'
    : isDemoCompleted
    ? 'Demo Sequence Complete'
    : 'Not Listening';

  const nextStep =
    currentStepIndex < totalSteps
      ? SCRIPTED_DEMO_SEQUENCE[currentStepIndex]
      : null;

  const micStatusLabelMap: Record<typeof audioCapture.status, string> = {
    idle: 'Not Listening',
    requesting: 'Connecting Microphone',
    active: 'Microphone Active',
    stopping: 'Stopping',
    denied: 'Microphone Error · Permission Denied',
    unavailable: 'Microphone Error · Unavailable',
    unsupported: 'Microphone Not Supported',
    error: 'Microphone Error',
  };

  const modelStatusLabelMap: Record<
    typeof soundClassification.modelState,
    { label: string; color: string }
  > = {
    NOT_INITIALISED: { label: 'Not Initialised', color: 'var(--text-secondary)' },
    LOADING: { label: 'Loading YAMNet Model...', color: 'var(--accent-secondary)' },
    READY: { label: 'Ready (YAMNet On-Device)', color: 'var(--accent-primary)' },
    FAILED: { label: 'Model Load Failed', color: 'var(--priority-high)' },
    DISPOSING: { label: 'Disposing...', color: 'var(--text-muted)' },
    DISPOSED: { label: 'Disposed', color: 'var(--text-muted)' },
  };

  const classificationStatusLabelMap: Record<
    typeof soundClassification.classificationStatus,
    { label: string; color: string }
  > = {
    idle: { label: 'Idle', color: 'var(--text-secondary)' },
    waiting_for_model: {
      label: 'Waiting for Model',
      color: 'var(--priority-medium)',
    },
    classifying: {
      label: 'Classifying Live Audio',
      color: 'var(--accent-primary)',
    },
    worklet_unavailable: {
      label: 'AudioWorklet Unavailable',
      color: 'var(--priority-high)',
    },
    error: { label: 'Classification Error', color: 'var(--priority-high)' },
  };

  const canStartMic =
    audioCapture.status !== 'requesting' &&
    audioCapture.status !== 'active' &&
    audioCapture.status !== 'stopping' &&
    audioCapture.status !== 'unsupported';

  const canStopMic =
    audioCapture.status === 'active' || audioCapture.status === 'requesting';

  const modelBadge = modelStatusLabelMap[soundClassification.modelState];
  const classificationBadge =
    classificationStatusLabelMap[soundClassification.classificationStatus];
  const latestSnap = soundClassification.latestSnapshot;

  return (
    <div className="space-y-7">
      {/* AREA A — MONITORING HEADER & MODE SWITCHER */}
      <header
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1
              className="text-2xl sm:text-[28px] font-bold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              SONORA LIVE RADAR
            </h1>
            {mode === 'microphone' ? (
              <span
                className="text-xs font-semibold px-2.5 py-1 rounded-md border"
                style={{
                  backgroundColor: audioCapture.isListening
                    ? 'var(--accent-primary-soft)'
                    : monitoringPausedReason
                    ? 'var(--priority-medium-soft)'
                    : 'var(--bg-card)',
                  borderColor: audioCapture.isListening
                    ? 'var(--accent-primary)'
                    : monitoringPausedReason
                    ? 'var(--priority-medium)'
                    : 'var(--border-subtle)',
                  color: audioCapture.isListening
                    ? 'var(--accent-primary)'
                    : monitoringPausedReason
                    ? 'var(--priority-medium)'
                    : 'var(--text-secondary)',
                }}
              >
                {monitoringPausedReason === 'user_paused' && !audioCapture.isListening
                  ? 'Monitoring Paused'
                  : monitoringPausedReason === 'voice_input' && !audioCapture.isListening
                  ? 'Paused for Voice Input'
                  : micStatusLabelMap[audioCapture.status]}
              </span>
            ) : (
              <span
                className="text-xs font-semibold px-2.5 py-1 rounded-md border"
                style={{
                  backgroundColor: 'var(--accent-secondary-soft)',
                  borderColor: 'var(--accent-secondary)',
                  color: 'var(--accent-secondary)',
                }}
              >
                DEMO MODE
              </span>
            )}
          </div>

          <p
            className="text-sm sm:text-base"
            style={{ color: 'var(--text-secondary)' }}
          >
            Monitor and classify environmental audio on-device in real time.
          </p>

          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {mode === 'microphone'
              ? 'Uses your browser microphone and local MediaPipe YAMNet inference. Recognises selected target sound categories; does not replace personal safety awareness.'
              : 'Demo Mode runs scripted simulated events with spoken alerts. Switch to Real Microphone Mode for live audio classification.'}
          </p>
        </div>

        {/* Strict Separation Switcher: Real Microphone Mode vs Demo Mode */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg border self-start lg:self-auto shrink-0"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
          }}
          role="tablist"
          aria-label="Live Radar operating mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'microphone'}
            onClick={() => onSwitchMode('microphone')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            style={{
              backgroundColor:
                mode === 'microphone' ? 'var(--accent-primary)' : 'transparent',
              color:
                mode === 'microphone'
                  ? 'var(--accent-primary-fg)'
                  : 'var(--text-secondary)',
            }}
          >
            <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Real Microphone</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'demo'}
            onClick={() => onSwitchMode('demo')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            style={{
              backgroundColor:
                mode === 'demo' ? 'var(--accent-secondary)' : 'transparent',
              color:
                mode === 'demo'
                  ? 'var(--accent-primary-fg)'
                  : 'var(--text-secondary)',
            }}
          >
            <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Demo Mode</span>
          </button>
        </div>
      </header>

      {/* ============================================================
          MODE B — REAL MICROPHONE MODE (STAGE 2 CAPTURE + STAGE 3 ML)
          ============================================================ */}
      {mode === 'microphone' && (
        <div className="space-y-6">
          {/* AREA B — MAIN WAVEFORM PANEL */}
          <section
            aria-labelledby="mic-waveform-heading"
            className="sonora-surface rounded-lg border p-5 sm:p-7 space-y-6"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: audioCapture.isListening
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2
                  id="mic-waveform-heading"
                  className="text-base sm:text-lg font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Live Environmental Audio Monitor
                </h2>
                <p
                  className="text-xs mt-0.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Time-domain waveform and relative audio level from your active microphone
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono-tabular shrink-0">
                <span style={{ color: 'var(--text-secondary)' }}>
                  Listening Duration:
                </span>
                <span
                  className="font-semibold px-2 py-1 rounded border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: audioCapture.isListening
                      ? 'var(--accent-primary)'
                      : 'var(--text-primary)',
                  }}
                >
                  {formatDuration(audioCapture.durationSeconds)}
                </span>
              </div>
            </div>

            <MicrophoneStatusBanner
              status={audioCapture.status}
              errorMessage={audioCapture.errorMessage}
              onRetry={() => {
                if (onStartMonitoring) {
                  onStartMonitoring();
                } else {
                  alertEngine.initializeSpeechForListening();
                  void audioCapture.startListening();
                }
              }}
            />

            <AudioWaveform
              analyser={audioCapture.analyser}
              isListening={audioCapture.isListening}
              themeKey={`${settings.theme}-${settings.highContrast}`}
            />

            <AudioLevelMeter
              level={audioCapture.relativeLevel}
              isListening={audioCapture.isListening}
            />

            {/* Explicit Start / Pause / Resume / Stop Controls */}
            <div
              className="pt-2 border-t flex flex-wrap items-center justify-between gap-4"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-3">
                {monitoringPausedReason === 'user_paused' && !audioCapture.isListening && onResumeMonitoring ? (
                  <button
                    type="button"
                    onClick={onResumeMonitoring}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Resume Monitoring</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onStartMonitoring) {
                        onStartMonitoring();
                      } else {
                        alertEngine.initializeSpeechForListening();
                        void audioCapture.startListening();
                      }
                    }}
                    disabled={!canStartMic}
                    aria-disabled={!canStartMic}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {audioCapture.status === 'requesting'
                        ? 'Connecting Microphone...'
                        : 'Start Listening'}
                    </span>
                  </button>
                )}

                {audioCapture.isListening && onPauseMonitoring && (
                  <button
                    type="button"
                    onClick={onPauseMonitoring}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Pause Monitoring</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (onStopMonitoring) {
                      onStopMonitoring();
                    } else {
                      void audioCapture.stopListening();
                    }
                  }}
                  disabled={!canStopMic && monitoringPausedReason !== 'user_paused'}
                  aria-disabled={!canStopMic && monitoringPausedReason !== 'user_paused'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor:
                      canStopMic || monitoringPausedReason === 'user_paused'
                        ? 'var(--priority-high)'
                        : 'var(--border-subtle)',
                    color:
                      canStopMic || monitoringPausedReason === 'user_paused'
                        ? 'var(--priority-high)'
                        : 'var(--text-secondary)',
                  }}
                >
                  <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Stop Listening</span>
                </button>
              </div>

              <div
                className="inline-flex items-center gap-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  On-device inference in memory only — raw audio is never saved or uploaded.
                </span>
              </div>
            </div>
          </section>

          {/* AREA C & AREA D — SOUND RECOGNITION ENGINE + LATEST DETECTION */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* AREA D — ML SOUND RECOGNITION STATUS & LATEST LIVE OUTPUT */}
            <section
              aria-labelledby="recognition-engine-heading"
              className="lg:col-span-7 sonora-surface rounded-lg border p-5 sm:p-6 space-y-5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor:
                  soundClassification.classificationStatus === 'classifying'
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Cpu
                    className="w-4 h-4"
                    style={{ color: 'var(--accent-primary)' }}
                    aria-hidden="true"
                  />
                  <h2
                    id="recognition-engine-heading"
                    className="text-base font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Environmental Sound Recognition Engine
                  </h2>
                </div>

                {soundClassification.modelState === 'FAILED' && (
                  <button
                    type="button"
                    onClick={() => void soundClassification.retryModelLoad()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor: 'var(--priority-high)',
                      color: 'var(--priority-high)',
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Model Load</span>
                  </button>
                )}

                {soundClassification.modelState === 'NOT_INITIALISED' && (
                  <button
                    type="button"
                    onClick={() => void soundClassification.loadModel()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Load Model</span>
                  </button>
                )}
              </div>

              {/* Explicit Engine Status Strip */}
              <dl
                className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t text-sm"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <dt className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Model Status
                  </dt>
                  <dd className="mt-1 font-semibold text-xs sm:text-sm" style={{ color: modelBadge.color }}>
                    {modelBadge.label}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Microphone Status
                  </dt>
                  <dd className="mt-1 font-semibold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                    {micStatusLabelMap[audioCapture.status]}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Classification Status
                  </dt>
                  <dd
                    className="mt-1 font-semibold text-xs sm:text-sm"
                    style={{ color: classificationBadge.color }}
                  >
                    {classificationBadge.label}
                  </dd>
                </div>
              </dl>

              {/* Model or Worklet Error Alert */}
              {(soundClassification.modelError || soundClassification.classificationError) && (
                <div
                  role="alert"
                  className="rounded-lg border p-3.5 flex items-start gap-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--priority-high-soft)',
                    borderColor: 'var(--priority-high)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--priority-high)' }} aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {soundClassification.modelError
                        ? 'Model Loading Error'
                        : 'Classification Pipeline Notice'}
                    </p>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      {soundClassification.modelError || soundClassification.classificationError}
                    </p>
                  </div>
                </div>
              )}

              {/* Latest Detection / Live Classification State */}
              <div
                className="rounded-lg border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-xs font-bold tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    LATEST DETECTION STATUS
                  </span>
                  {latestSnap && audioCapture.isListening && (
                    <span
                      className="text-[11px] font-mono-tabular font-semibold px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor:
                          latestSnap.evidenceState === 'CONFIRMED DETECTION'
                            ? 'var(--accent-primary)'
                            : latestSnap.evidenceState === 'CANDIDATE DETECTION'
                            ? 'var(--accent-secondary)'
                            : 'var(--border-subtle)',
                        color:
                          latestSnap.evidenceState === 'CONFIRMED DETECTION'
                            ? 'var(--accent-primary)'
                            : latestSnap.evidenceState === 'CANDIDATE DETECTION'
                            ? 'var(--accent-secondary)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {latestSnap.evidenceState === 'IGNORED'
                        ? 'BACKGROUND / IGNORED'
                        : latestSnap.evidenceState}
                    </span>
                  )}
                </div>

                {latestSnap && audioCapture.isListening ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SoundCategoryIcon
                          category={latestSnap.mappedCategory ?? 'Other Recognised Sound'}
                          className="w-5 h-5 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {latestSnap.mappedCategory === 'Background / Ignored'
                              ? 'Listening — background or speech only'
                              : latestSnap.mappedCategory ?? 'Listening...'}
                          </p>
                          <p className="text-xs font-mono-tabular truncate" style={{ color: 'var(--text-secondary)' }}>
                            {latestSnap.matchedModelLabel &&
                            typeof latestSnap.matchedModelScore === 'number' &&
                            latestSnap.matchedModelLabel !== latestSnap.rawTopLabel
                              ? `Matched label: ${latestSnap.matchedModelLabel} (${(
                                  latestSnap.matchedModelScore * 100
                                ).toFixed(1)}% raw) · Top YAMNet: ${
                                  latestSnap.rawTopLabel ?? 'None'
                                } (${(latestSnap.rawTopScore * 100).toFixed(1)}%) · ${formatDiagnosticTime(
                                  latestSnap.timestampIso
                                )}`
                              : `Model top label: ${
                                  latestSnap.rawTopLabel ?? 'None'
                                } (${(latestSnap.rawTopScore * 100).toFixed(
                                  1
                                )}%) · ${formatDiagnosticTime(latestSnap.timestampIso)}`}
                          </p>
                        </div>
                      </div>
                    </div>

                    {latestSnap.uncertainReason && (
                      <p
                        className="text-xs leading-relaxed px-2.5 py-1.5 rounded border"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        Uncertain reason: {latestSnap.uncertainReason}
                      </p>
                    )}

                    {latestConfirmedMicEvent && (
                      <div
                        className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="space-y-0.5">
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Last confirmed event saved:{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              {latestConfirmedMicEvent.soundType}
                            </strong>{' '}
                            (
                            {typeof (
                              latestConfirmedMicEvent.rawModelScore ??
                              latestConfirmedMicEvent.modelScore
                            ) === 'number'
                              ? `${(
                                  (latestConfirmedMicEvent.rawModelScore ??
                                    latestConfirmedMicEvent.modelScore)! * 100
                                ).toFixed(1)}% raw`
                              : `${latestConfirmedMicEvent.confidence}%`}{' '}
                            {latestConfirmedMicEvent.originalModelLabel
                              ? `· label "${latestConfirmedMicEvent.originalModelLabel}"`
                              : ''}{' '}
                            at {formatDiagnosticTime(latestConfirmedMicEvent.timestamp)})
                          </span>
                          {typeof latestConfirmedMicEvent.confirmationScore === 'number' && (
                            <p
                              className="text-[11px] font-mono-tabular"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Confirmation avg:{' '}
                              {(latestConfirmedMicEvent.confirmationScore * 100).toFixed(1)}% across{' '}
                              {latestConfirmedMicEvent.confirmationWindowCount ?? 2} windows
                            </p>
                          )}
                        </div>
                        <PriorityIndicator priority={latestConfirmedMicEvent.priority} />
                      </div>
                    )}
                  </div>
                ) : latestConfirmedMicEvent ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SoundCategoryIcon
                        category={latestConfirmedMicEvent.soundType}
                        className="w-5 h-5 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          Last Confirmed: {latestConfirmedMicEvent.soundType}
                        </p>
                        <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-secondary)' }}>
                          Label: {latestConfirmedMicEvent.originalModelLabel ?? latestConfirmedMicEvent.soundType} · Raw Score{' '}
                          {typeof (
                            latestConfirmedMicEvent.rawModelScore ??
                            latestConfirmedMicEvent.modelScore
                          ) === 'number'
                            ? `${(
                                (latestConfirmedMicEvent.rawModelScore ??
                                  latestConfirmedMicEvent.modelScore)! * 100
                              ).toFixed(1)}%`
                            : `${latestConfirmedMicEvent.confidence}%`}
                          {typeof latestConfirmedMicEvent.confirmationScore === 'number'
                            ? ` · Confirm Avg ${(
                                latestConfirmedMicEvent.confirmationScore * 100
                              ).toFixed(1)}%`
                            : ''}{' '}
                          · {formatDiagnosticTime(latestConfirmedMicEvent.timestamp)}
                        </p>
                      </div>
                    </div>
                    <PriorityIndicator priority={latestConfirmedMicEvent.priority} />
                  </div>
                ) : (
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {audioCapture.isListening
                      ? 'Listening for supported environmental sounds. Everyday room silence and normal speech are filtered out to prevent false alerts.'
                      : 'Click Start Listening above to classify live environmental sounds with YAMNet.'}
                  </p>
                )}
              </div>

              {/* Collapsible Raw Model Output Diagnostics */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen((prev) => !prev)}
                  aria-expanded={diagnosticsOpen}
                  className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {diagnosticsOpen
                      ? 'Hide Live Model Output Diagnostics'
                      : 'Show Live Model Output Diagnostics'}
                  </span>
                  {diagnosticsOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                {diagnosticsOpen && (
                  <div
                    className="mt-3 rounded-lg border p-3.5 text-xs font-mono-tabular space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <p>
                      Model: YAMNet · Window:{' '}
                      {latestSnap ? `${latestSnap.windowDurationMs}ms` : '975ms'} · Sample Rate:{' '}
                      {latestSnap
                        ? `${latestSnap.sampleRate} Hz`
                        : audioCapture.deviceInfo?.sampleRate
                        ? `${audioCapture.deviceInfo.sampleRate} Hz`
                        : 'Pending'}{' '}
                      · RMS: {latestSnap ? latestSnap.rmsEnergy.toFixed(4) : '0.0000'}
                    </p>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div>
                        <dt style={{ color: 'var(--text-muted)' }}>Latest Classification Time</dt>
                        <dd style={{ color: 'var(--text-primary)' }}>
                          {latestSnap ? formatDiagnosticTime(latestSnap.timestampIso) : 'None yet'}
                        </dd>
                      </div>
                      <div>
                        <dt style={{ color: 'var(--text-muted)' }}>Mapped SONORA Category</dt>
                        <dd style={{ color: 'var(--text-primary)' }}>
                          {latestSnap?.mappedCategory ?? 'None'}
                        </dd>
                      </div>
                      <div>
                        <dt style={{ color: 'var(--text-muted)' }}>Confirmation Status</dt>
                        <dd style={{ color: 'var(--text-primary)' }}>
                          {latestSnap
                            ? `${latestSnap.evidenceState}${
                                latestSnap.supportingWindowCount > 0
                                  ? ` (${latestSnap.supportingWindowCount} window${
                                      latestSnap.supportingWindowCount === 1 ? '' : 's'
                                    }${
                                      typeof latestSnap.confirmationScore === 'number'
                                        ? `, avg ${(latestSnap.confirmationScore * 100).toFixed(1)}%`
                                        : ''
                                    })`
                                  : ''
                              }`
                            : 'IDLE'}
                        </dd>
                      </div>
                      <div>
                        <dt style={{ color: 'var(--text-muted)' }}>Matched Raw Evidence</dt>
                        <dd style={{ color: 'var(--text-primary)' }}>
                          {latestSnap?.matchedModelLabel &&
                          typeof latestSnap.matchedModelScore === 'number'
                            ? `${latestSnap.matchedModelLabel} (${(
                                latestSnap.matchedModelScore * 100
                              ).toFixed(1)}%)`
                            : 'None'}
                        </dd>
                      </div>
                      {latestSnap?.uncertainReason && (
                        <div className="sm:col-span-2">
                          <dt style={{ color: 'var(--text-muted)' }}>Uncertain Detection Reason</dt>
                          <dd style={{ color: 'var(--priority-medium)' }}>
                            {latestSnap.uncertainReason}
                          </dd>
                        </div>
                      )}
                    </dl>

                    <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      <p style={{ color: 'var(--text-muted)' }}>
                        Top 5 Original YAMNet Labels & Raw Scores
                      </p>
                      {latestSnap && latestSnap.topPredictions.length > 0 ? (
                        <ul className="space-y-1">
                          {latestSnap.topPredictions.slice(0, 5).map((pred, idx) => (
                            <li key={`${pred.index}-${idx}`} className="flex justify-between gap-2">
                              <span className="truncate">
                                #{idx + 1} {pred.label}
                              </span>
                              <span className="shrink-0">
                                {(pred.score * 100).toFixed(1)}% (raw {pred.score.toFixed(3)})
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p style={{ color: 'var(--text-muted)' }}>
                          No active inference window yet. Start listening to inspect raw model predictions.
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                      <p style={{ color: 'var(--text-muted)' }}>Confirmed Event Provenance</p>
                      {latestConfirmedMicEvent ? (
                        <div className="space-y-0.5" style={{ color: 'var(--text-primary)' }}>
                          <p>
                            Event Created: {formatDiagnosticTime(latestConfirmedMicEvent.timestamp)} · Category:{' '}
                            {latestConfirmedMicEvent.soundType}
                          </p>
                          <p>
                            Original Label & Raw Score:{' '}
                            {latestConfirmedMicEvent.originalModelLabel ?? 'Unknown'} —{' '}
                            {typeof (
                              latestConfirmedMicEvent.rawModelScore ??
                              latestConfirmedMicEvent.modelScore
                            ) === 'number'
                              ? `${(
                                  (latestConfirmedMicEvent.rawModelScore ??
                                    latestConfirmedMicEvent.modelScore)! * 100
                                ).toFixed(1)}% (raw ${(
                                  latestConfirmedMicEvent.rawModelScore ??
                                  latestConfirmedMicEvent.modelScore
                                )!.toFixed(3)})`
                              : `${latestConfirmedMicEvent.confidence}%`}
                          </p>
                          {typeof latestConfirmedMicEvent.confirmationScore === 'number' && (
                            <p style={{ color: 'var(--text-secondary)' }}>
                              Multi-Window Confirmation Avg:{' '}
                              {(latestConfirmedMicEvent.confirmationScore * 100).toFixed(1)}% (
                              {latestConfirmedMicEvent.confirmationWindowCount ?? 2} windows)
                            </p>
                          )}
                          {latestConfirmedMicEvent.scoreCalculationMethod && (
                            <p style={{ color: 'var(--text-muted)' }}>
                              {latestConfirmedMicEvent.scoreCalculationMethod}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p style={{ color: 'var(--text-muted)' }}>
                          No confirmed microphone event saved yet.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t text-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span style={{ color: 'var(--text-muted)' }}>
                  Target categories: {TARGET_RECOGNITION_CATEGORIES.join(' · ')}
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('demo')}
                  className="font-semibold cursor-pointer whitespace-nowrap"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  Switch to Demo Mode →
                </button>
              </div>
            </section>

            {/* AREA C — MICROPHONE INFORMATION + RECENT CONFIRMED DETECTIONS */}
            <div className="lg:col-span-5 space-y-6">
              <section
                aria-labelledby="mic-info-heading"
                className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2">
                  <Radio
                    className="w-4 h-4"
                    style={{ color: 'var(--accent-secondary)' }}
                    aria-hidden="true"
                  />
                  <h2
                    id="mic-info-heading"
                    className="text-base font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Microphone Information
                  </h2>
                </div>

                <dl
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t text-sm"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <dt className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      Input Device
                    </dt>
                    <dd className="mt-1 font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {!audioCapture.capabilitySupported
                        ? 'Unsupported Environment'
                        : audioCapture.deviceInfo?.inputAvailable
                        ? audioCapture.deviceInfo.deviceLabel || 'Microphone Connected'
                        : audioCapture.status === 'unavailable'
                        ? 'Unavailable'
                        : 'Browser Audio API Ready'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      Audio Pipeline
                    </dt>
                    <dd className="mt-1 font-medium" style={{ color: 'var(--text-primary)' }}>
                      {audioCapture.isListening
                        ? `Web Audio + Worklet${
                            audioCapture.deviceInfo?.sampleRate
                              ? ` · ${audioCapture.deviceInfo.sampleRate} Hz`
                              : ''
                          }`
                        : 'Inactive (Stream Closed)'}
                    </dd>
                  </div>
                </dl>

                <p
                  className="text-xs pt-2 border-t"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Constraints:{' '}
                  {settings.audioInput.echoCancellation ? 'Echo Cancel On' : 'Echo Cancel Off'} ·{' '}
                  {settings.audioInput.noiseSuppression ? 'Noise Supp On' : 'Noise Supp Off'} ·{' '}
                  {settings.audioInput.autoGainControl ? 'AGC On' : 'AGC Off'}
                </p>
              </section>

              {/* RECENT CONFIRMED MICROPHONE DETECTIONS */}
              <section
                aria-labelledby="recent-mic-detections-heading"
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="recent-mic-detections-heading"
                    className="text-base font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Recent Confirmed Detections
                  </h2>
                  <span
                    className="text-xs font-mono-tabular"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {recentMicDetections.length} LIVE MIC
                  </span>
                </div>

                {recentMicDetections.length === 0 ? (
                  <EmptyState
                    icon={<Mic className="w-5 h-5" aria-hidden="true" />}
                    title="No supported environmental sound detected yet."
                    description="Confirmed detections from your microphone (such as doorbells, alarms, horns, dog barks, sirens, knocks, or breaking glass) will appear here and persist in Sound Timeline."
                  />
                ) : (
                  <div
                    className="sonora-surface rounded-lg border divide-y max-h-[380px] overflow-y-auto"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {recentMicDetections.map((evt) => (
                      <div key={evt.id} style={{ borderColor: 'var(--border-subtle)' }}>
                        <EventCard
                          event={evt}
                          onSelect={onInspectEvent}
                          showDate={false}
                          variant="row"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* STAGE 4 — ACCESSIBILITY ALERT ENGINE */}
          <section
            aria-labelledby="accessibility-alert-engine-heading"
            className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-6"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: alertEngine.isEngineActive
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2.5">
                <BellRing
                  className="w-5 h-5 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="accessibility-alert-engine-heading"
                    className="text-base sm:text-lg font-bold tracking-tight"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    ACCESSIBILITY ALERT ENGINE
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Processes confirmed Stage 3 microphone detections into spoken alerts, visual notifications, and alert history. Assistive awareness tool only — does not replace personal safety judgement.
                  </p>
                </div>
              </div>

              <span
                className="text-xs font-mono-tabular font-semibold px-2.5 py-1 rounded border self-start sm:self-auto shrink-0"
                style={{
                  backgroundColor: alertEngine.isEngineActive
                    ? 'var(--accent-primary-soft)'
                    : 'var(--bg-secondary)',
                  borderColor: alertEngine.isEngineActive
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                  color: alertEngine.isEngineActive
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                {alertEngine.isEngineActive ? 'ENGINE ACTIVE' : 'ENGINE STANDBY'}
              </span>
            </div>

            {/* A. ALERT STATUS */}
            <div className="space-y-3">
              <h3
                className="text-xs font-bold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                A. Alert Status
              </h3>

              <dl
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 rounded-lg border p-4 text-xs"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <dt style={{ color: 'var(--text-muted)' }}>Alert Engine</dt>
                  <dd
                    className="mt-1 font-semibold text-sm"
                    style={{
                      color: alertEngine.isEngineActive
                        ? 'var(--accent-primary)'
                        : 'var(--text-primary)',
                    }}
                  >
                    {alertEngine.isEngineActive
                      ? 'Active (Listening)'
                      : 'Inactive (Start Listening)'}
                  </dd>
                </div>

                <div>
                  <dt style={{ color: 'var(--text-muted)' }}>Spoken Alerts</dt>
                  <dd
                    className="mt-1 font-semibold text-sm"
                    style={{
                      color:
                        settings.spokenAlertsEnabled && !settings.muteVoiceAlerts
                          ? 'var(--accent-primary)'
                          : 'var(--priority-medium)',
                    }}
                  >
                    {!settings.spokenAlertsEnabled
                      ? 'Disabled'
                      : settings.muteVoiceAlerts
                      ? 'Muted'
                      : alertEngine.speechSnapshot.isSpeaking
                      ? 'Enabled · Speaking'
                      : 'Enabled'}
                  </dd>
                </div>

                <div>
                  <dt style={{ color: 'var(--text-muted)' }}>Speech Availability</dt>
                  <dd
                    className="mt-1 font-semibold text-sm"
                    style={{
                      color:
                        !alertEngine.speechSnapshot.supported ||
                        alertEngine.speechSnapshot.activationState === 'gesture_required'
                          ? 'var(--priority-medium)'
                          : alertEngine.speechSnapshot.activationState === 'ready'
                          ? 'var(--accent-primary)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {!alertEngine.speechSnapshot.supported
                      ? 'Unsupported in Browser'
                      : alertEngine.speechSnapshot.activationState === 'gesture_required'
                      ? 'Activation Required (Click Below)'
                      : alertEngine.speechSnapshot.activationState === 'ready'
                      ? alertEngine.speechSnapshot.voicesLoaded
                        ? `Ready (${alertEngine.speechSnapshot.voiceCount} voices)`
                        : 'Ready (Automatic)'
                      : alertEngine.speechSnapshot.voicesLoaded
                      ? `Initialising on Start (${alertEngine.speechSnapshot.voiceCount} voices)`
                      : 'Initialises on Start Listening'}
                  </dd>
                </div>

                <div>
                  <dt style={{ color: 'var(--text-muted)' }}>Browser Notifications</dt>
                  <dd className="mt-1 font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
                    {alertEngine.notificationPermission === 'unsupported'
                      ? 'Unsupported'
                      : alertEngine.notificationPermission === 'denied'
                      ? 'Permission Denied'
                      : alertEngine.notificationPermission === 'granted'
                      ? settings.browserNotifications
                        ? 'Granted & Enabled'
                        : 'Granted (Off)'
                      : 'Not Requested'}
                  </dd>
                </div>
              </dl>

              {alertEngine.speechSnapshot.activationState === 'gesture_required' && (
                <div
                  role="alert"
                  className="rounded-lg border p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{
                    backgroundColor: 'var(--priority-medium-soft)',
                    borderColor: 'var(--priority-medium)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span>
                    Browser policy blocked automatic speech playback. Click Activate Spoken Alerts once so new detections speak automatically.
                  </span>
                  <button
                    type="button"
                    onClick={alertEngine.activateSpokenAlerts}
                    className="px-3 py-1.5 rounded-md font-semibold cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    Activate Spoken Alerts
                  </button>
                </div>
              )}

              {alertEngine.speechSnapshot.languageNotice && (
                <p
                  role="status"
                  className="text-xs px-3 py-2 rounded-md border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--priority-medium)',
                  }}
                >
                  {alertEngine.speechSnapshot.languageNotice}
                </p>
              )}

              {alertEngine.lastAlertNotice && (
                <p
                  role="status"
                  className="text-xs px-3 py-2 rounded-md border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {alertEngine.lastAlertNotice}
                </p>
              )}

              {alertEngine.notificationPermission === 'denied' && (
                <p
                  className="text-xs px-3 py-2 rounded-md border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--priority-medium)',
                  }}
                >
                  Browser notification permission is denied. To re-enable, open your browser site permissions for this URL, set Notifications to Allow, and click Enable Browser Notifications. In-app notifications remain active.
                </p>
              )}
            </div>

            {/* B. ALERT CONTROLS */}
            <div className="space-y-4">
              <h3
                className="text-xs font-bold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                B. Alert Controls
              </h3>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      spokenAlertsEnabled: !prev.spokenAlertsEnabled,
                    }))
                  }
                  aria-pressed={settings.spokenAlertsEnabled}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: settings.spokenAlertsEnabled
                      ? 'var(--accent-primary-soft)'
                      : 'var(--bg-secondary)',
                    borderColor: settings.spokenAlertsEnabled
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                    color: settings.spokenAlertsEnabled
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                  }}
                >
                  <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {settings.spokenAlertsEnabled
                      ? 'Spoken Alerts: Enabled'
                      : 'Spoken Alerts: Disabled'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleMuteVoice}
                  aria-pressed={settings.muteVoiceAlerts}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: settings.muteVoiceAlerts
                      ? 'var(--bg-elevated)'
                      : 'var(--bg-secondary)',
                    borderColor: settings.muteVoiceAlerts
                      ? 'var(--priority-medium)'
                      : 'var(--border-subtle)',
                    color: settings.muteVoiceAlerts
                      ? 'var(--priority-medium)'
                      : 'var(--text-primary)',
                  }}
                >
                  {settings.muteVoiceAlerts ? (
                    <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {settings.muteVoiceAlerts ? 'Unmute Speech' : 'Mute Speech'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const ok = alertEngine.repeatLastAlert();
                    if (!ok) {
                      onRepeatAlert();
                    }
                  }}
                  disabled={!alertEngine.latestAlert && !hasLastAlert}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Repeat Last Alert</span>
                </button>

                <button
                  type="button"
                  onClick={alertEngine.stopCurrentSpeech}
                  disabled={
                    !alertEngine.speechSnapshot.isSpeaking &&
                    alertEngine.speechSnapshot.queueLength === 0
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor:
                      alertEngine.speechSnapshot.isSpeaking ||
                      alertEngine.speechSnapshot.queueLength > 0
                        ? 'var(--priority-high)'
                        : 'var(--border-subtle)',
                    color:
                      alertEngine.speechSnapshot.isSpeaking ||
                      alertEngine.speechSnapshot.queueLength > 0
                        ? 'var(--priority-high)'
                        : 'var(--text-secondary)',
                  }}
                >
                  <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Stop Current Speech</span>
                </button>

                {alertEngine.notificationPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        settings.browserNotifications &&
                        alertEngine.notificationPermission === 'granted'
                      ) {
                        onUpdateSettings((prev) => ({
                          ...prev,
                          browserNotifications: false,
                        }));
                      } else {
                        void alertEngine.requestEnableBrowserNotifications();
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        settings.browserNotifications &&
                        alertEngine.notificationPermission === 'granted'
                          ? 'var(--accent-primary-soft)'
                          : 'var(--bg-secondary)',
                      borderColor:
                        settings.browserNotifications &&
                        alertEngine.notificationPermission === 'granted'
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                      color:
                        settings.browserNotifications &&
                        alertEngine.notificationPermission === 'granted'
                          ? 'var(--accent-primary)'
                          : 'var(--text-primary)',
                    }}
                  >
                    <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {settings.browserNotifications &&
                      alertEngine.notificationPermission === 'granted'
                        ? 'Browser Notifications: On'
                        : 'Enable Browser Notifications'}
                    </span>
                  </button>
                )}
              </div>

              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border p-4"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="live-radar-speech-rate"
                      className="text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Speech Rate
                    </label>
                    <span
                      className="text-xs font-mono-tabular"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {settings.speechRate.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="live-radar-speech-rate"
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={settings.speechRate}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateSettings((prev) => ({
                        ...prev,
                        speechRate: Number.isFinite(val) ? val : prev.speechRate,
                      }));
                    }}
                    className="w-full cursor-pointer accent-[var(--accent-primary)]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="live-radar-speech-volume"
                      className="text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Speech Volume
                    </label>
                    <span
                      className="text-xs font-mono-tabular"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {Math.round(settings.speechVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="live-radar-speech-volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.speechVolume}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateSettings((prev) => ({
                        ...prev,
                        speechVolume: Number.isFinite(val)
                          ? val
                          : prev.speechVolume,
                      }));
                    }}
                    className="w-full cursor-pointer accent-[var(--accent-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* C. LATEST DETECTION & D. RECENT ALERTS */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3">
                <h3
                  className="text-xs font-bold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  C. Latest Detection
                </h3>

                {alertEngine.latestAlert ? (
                  <div
                    className="rounded-lg border p-4 space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor:
                        alertEngine.latestAlert.priority === 'high'
                          ? 'var(--priority-high)'
                          : alertEngine.latestAlert.priority === 'medium'
                          ? 'var(--priority-medium)'
                          : 'var(--accent-primary)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <SoundCategoryIcon
                          category={alertEngine.latestAlert.soundType}
                          className="w-5 h-5 shrink-0"
                        />
                        <p
                          className="text-sm sm:text-base font-bold uppercase tracking-wide truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {alertEngine.latestAlert.soundType} Detected
                        </p>
                      </div>
                      <PriorityIndicator priority={alertEngine.latestAlert.priority} />
                    </div>

                    <dl className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                      <div>
                        <dt style={{ color: 'var(--text-muted)' }}>Confidence</dt>
                        <dd className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {typeof alertEngine.latestAlert.rawModelScore === 'number'
                            ? `${(alertEngine.latestAlert.rawModelScore * 100).toFixed(1)}%`
                            : `${alertEngine.latestAlert.confidence}%`}
                        </dd>
                      </div>
                      <div>
                        <dt style={{ color: 'var(--text-muted)' }}>Time</dt>
                        <dd className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {formatEventTime(alertEngine.latestAlert.timestamp)}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt style={{ color: 'var(--text-muted)' }}>Speech Status</dt>
                        <dd className="font-semibold" style={{ color: 'var(--accent-primary)' }}>
                          {formatSpeechStatusLabel(alertEngine.latestAlert.speechStatus)}
                        </dd>
                      </div>
                    </dl>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      “{alertEngine.latestAlert.description}”
                    </p>
                  </div>
                ) : (
                  <EmptyState
                    icon={<BellRing className="w-5 h-5" aria-hidden="true" />}
                    title="No confirmed alert yet"
                    description="Start listening to receive confirmed live environmental sound alerts here."
                  />
                )}
              </div>

              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="text-xs font-bold tracking-wider uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    D. Recent Alerts
                  </h3>
                  <span
                    className="text-xs font-mono-tabular"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {alertEngine.alertHistory.length} RECORDED
                  </span>
                </div>

                <AlertHistory
                  alerts={alertEngine.alertHistory}
                  eventsById={eventsById}
                  onInspectEvent={onInspectEvent}
                />
              </div>
            </div>
          </section>

          {/* STAGE 5 — LIVE ALERT DIAGNOSTICS PANEL */}
          <AlertDiagnosticsPanel
            micStatus={audioCapture.status}
            isListening={audioCapture.isListening}
            classificationStatus={soundClassification.classificationStatus}
            latestSnapshot={latestSnap}
            isAlertEngineActive={alertEngine.isEngineActive}
            speechSnapshot={alertEngine.speechSnapshot}
            diagnostics={alertEngine.diagnostics}
            onClearDiagnostics={alertEngine.clearDiagnostics}
          />
        </div>
      )}

      {/* ============================================================
          MODE A — DEMO MODE (STAGE 1 PRESERVED)
          ============================================================ */}
      {mode === 'demo' && (
        <div className="space-y-7">
          {/* Quick Audio Controls for Demo Mode */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FlaskConical
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--accent-secondary)' }}
                aria-hidden="true"
              />
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {isDemoActive
                  ? 'DEMO EXPERIENCE — Simulated events only.'
                  : 'Scripted Demo Mode Ready'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleMuteVoice}
                aria-pressed={settings.muteVoiceAlerts}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: settings.muteVoiceAlerts
                    ? 'var(--bg-elevated)'
                    : 'var(--bg-card)',
                  borderColor: settings.muteVoiceAlerts
                    ? 'var(--priority-medium)'
                    : 'var(--border-subtle)',
                  color: settings.muteVoiceAlerts
                    ? 'var(--priority-medium)'
                    : 'var(--text-primary)',
                }}
              >
                {settings.muteVoiceAlerts ? (
                  <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {settings.muteVoiceAlerts ? 'Voice Alerts Muted' : 'Voice Alerts On'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleNotificationTone}
                aria-pressed={settings.soundNotificationTone}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: settings.soundNotificationTone
                    ? 'var(--text-primary)'
                    : 'var(--text-muted)',
                }}
              >
                <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {settings.soundNotificationTone ? 'Alert Tone On' : 'Alert Tone Off'}
                </span>
              </button>
            </div>
          </div>

          {isDemoActive && (
            <div
              role="status"
              className="sonora-surface rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--accent-secondary-soft)',
                borderColor: 'var(--accent-secondary)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                Simulated sequence active — these events are scripted demonstrations, not real microphone detections.
              </span>
              <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-secondary)' }}>
                {isDemoRunning && nextStep
                  ? `Next: ${nextStep.soundType} in ${secondsUntilNext ?? 1}s (${currentStepIndex + 1}/${totalSteps})`
                  : isDemoPaused && nextStep
                  ? `Paused before ${nextStep.soundType} (${currentStepIndex + 1}/${totalSteps})`
                  : `Completed ${totalSteps}/${totalSteps} scripted events`}
              </span>
            </div>
          )}

          {speechNotice && !settings.muteVoiceAlerts && (
            <div
              role="status"
              className="rounded-lg border px-4 py-2.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {speechNotice}
            </div>
          )}

          {/* 2-Column Demo Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              aria-labelledby="demo-radar-panel-heading"
              className="lg:col-span-7 sonora-surface rounded-lg border p-6 sm:p-8 flex flex-col items-center text-center"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="mb-4">
                <StatusIndicator
                  status={
                    isDemoRunning
                      ? 'demo-active'
                      : isDemoPaused || isDemoCompleted
                      ? 'demo-mode'
                      : 'inactive'
                  }
                  label={demoStatusLabel}
                />
              </div>

              <SoundRadar variant="radar" state={radarVisualState} size="lg" />

              <h2
                id="demo-radar-panel-heading"
                className="mt-5 text-lg font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {isDemoRunning
                  ? 'Simulated Sound Monitoring Active'
                  : isDemoPaused
                  ? 'Demo Sequence Paused'
                  : isDemoCompleted
                  ? 'Demo Sequence Finished'
                  : 'Demo Simulation Inactive'}
              </h2>

              <p
                className="mt-1.5 text-sm max-w-md leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {isDemoRunning
                  ? 'Scripted demo events appear automatically with visual notifications, an alert tone, and spoken alerts.'
                  : isDemoPaused
                  ? 'Future scripted events are paused. Existing events remain saved in your timeline.'
                  : isDemoCompleted
                  ? 'All 4 scripted demo events have been announced and added to your shared Sound Timeline.'
                  : 'Press Start Demo to experience audible spoken alerts and simulated event detection.'}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {demoStatus === 'idle' && (
                  <button
                    type="button"
                    onClick={onStartDemo}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Start Demo</span>
                  </button>
                )}

                {isDemoRunning && (
                  <button
                    type="button"
                    onClick={onPauseDemo}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Pause Demo</span>
                  </button>
                )}

                {isDemoPaused && (
                  <button
                    type="button"
                    onClick={onResumeDemo}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-fg)',
                    }}
                  >
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Resume Demo</span>
                  </button>
                )}

                {(isDemoRunning || isDemoPaused) && (
                  <button
                    type="button"
                    onClick={onStopDemo}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Stop Demo</span>
                  </button>
                )}

                {(isDemoRunning || isDemoPaused || isDemoCompleted) && (
                  <button
                    type="button"
                    onClick={() => onReplayDemo(keepPreviousReplay)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isDemoCompleted
                        ? 'var(--accent-primary)'
                        : 'var(--bg-secondary)',
                      borderColor: isDemoCompleted
                        ? 'var(--accent-primary)'
                        : 'var(--border-strong)',
                      color: isDemoCompleted
                        ? 'var(--accent-primary-fg)'
                        : 'var(--text-primary)',
                    }}
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Replay Demo</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onRepeatAlert}
                  disabled={!hasLastAlert}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Repeat Alert</span>
                </button>
              </div>

              {isDemoActive && (
                <label
                  className="mt-4 inline-flex items-center gap-2 text-xs cursor-pointer select-none"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <input
                    type="checkbox"
                    checked={keepPreviousReplay}
                    onChange={(e) => setKeepPreviousReplay(e.target.checked)}
                    className="rounded border cursor-pointer"
                  />
                  <span>Add replay events to history instead of replacing previous run</span>
                </label>
              )}
            </section>

            {/* Right: Simulated Demo Event Feed */}
            <section
              aria-labelledby="radar-feed-heading"
              className="lg:col-span-5 space-y-4"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="radar-feed-heading"
                    className="text-base sm:text-lg font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Live Demo Feed
                  </h2>
                  <span
                    className="text-xs font-mono-tabular"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {demoFeedEvents.length} DEMO
                  </span>
                </div>

                <FilterBar
                  priority={priorityFilter}
                  onPriorityChange={setPriorityFilter}
                  category={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                />
              </div>

              {demoFeedEvents.length === 0 ? (
                <EmptyState
                  icon={<FlaskConical className="w-6 h-6" aria-hidden="true" />}
                  title="No demo events match your filters"
                  description="Start the demo sequence or reset your category and priority filters."
                  primaryAction={{
                    label: 'Reset Filters',
                    onClick: () => {
                      setSelectedCategory('all');
                      setPriorityFilter('all');
                    },
                  }}
                />
              ) : (
                <div
                  className="sonora-surface rounded-lg border divide-y max-h-[540px] overflow-y-auto"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {demoFeedEvents.slice(0, 12).map((evt) => (
                    <div
                      key={evt.id}
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <EventCard
                        event={evt}
                        onSelect={onInspectEvent}
                        showDate={false}
                        variant="row"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Demo Categories */}
          <section aria-labelledby="radar-categories-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="radar-categories-heading"
                className="text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Sample Event Categories
              </h2>
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className="text-xs font-medium cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Show All Categories
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SOUND_CATEGORIES.map((category) => {
                const isSelected = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() =>
                      setSelectedCategory(isSelected ? 'all' : category)
                    }
                    aria-pressed={isSelected}
                    className="sonora-surface flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--accent-primary-soft)'
                        : 'var(--bg-card)',
                      borderColor: isSelected
                        ? 'var(--accent-primary)'
                        : 'var(--border-subtle)',
                      color: isSelected
                        ? 'var(--accent-primary)'
                        : 'var(--text-primary)',
                    }}
                  >
                    <SoundCategoryIcon
                      category={category}
                      className="w-4 h-4 shrink-0"
                    />
                    <span className="truncate">{category}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
