import { useCallback, useEffect, useRef, useState } from 'react';
import { Accessibility, Trash2 } from 'lucide-react';
import { AlertNotification } from './components/AlertNotification';
import { DemoAlertBanner } from './components/DemoAlertBanner';
import { Modal } from './components/Modal';
import { Sidebar } from './components/Sidebar';
import { PriorityIndicator, SoundCategoryIcon } from './components/SoundIcon';
import { ToastContainer } from './components/ToastContainer';
import { Topbar } from './components/Topbar';
import {
  createInitialDemoEvents,
  isValidSoundEventArray,
} from './data/demoEvents';
import {
  deduplicateEvents,
  upsertConfirmedMemoryEvent,
} from './services/environmentalMemoryService';
import { useAlertEngine } from './hooks/useAlertEngine';
import { useAudioCapture } from './hooks/useAudioCapture';
import { useDemoEngine } from './hooks/useDemoEngine';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useSoundClassification } from './hooks/useSoundClassification';
import { AskSonora } from './pages/AskSonora';
import { LiveRadar } from './pages/LiveRadar';
import { Overview } from './pages/Overview';
import { Settings } from './pages/Settings';
import { SoundTimeline } from './pages/SoundTimeline';
import {
  AssistantActionResult,
} from './services/assistantResponseService';
import { MicrophoneCoordinator } from './services/microphoneCoordinationService';
import { getLocaleForLanguage } from './services/languageService';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  LiveRadarMode,
  MonitoringPausedReason,
  PageId,
  QueryHistoryItem,
  SoundEvent,
  ToastItem,
} from './types/sonora';
import { formatEventDate, formatEventTime } from './utils/soundHelpers';
import {
  formatAlertStatusLabel,
  formatSpeechStatusLabel,
} from './services/alertService';

function isValidSettings(data: unknown): data is AppSettings {
  if (typeof data !== 'object' || data === null) return false;
  const s = data as Partial<AppSettings>;
  return (
    typeof s.accessibilityMode === 'boolean' &&
    typeof s.largeText === 'boolean' &&
    typeof s.highContrast === 'boolean' &&
    typeof s.reducedMotion === 'boolean' &&
    typeof s.language === 'string' &&
    ['English', 'Hindi', 'Kannada'].includes(s.language) &&
    typeof s.theme === 'string' &&
    ['dark', 'light'].includes(s.theme) &&
    typeof s.alerts === 'object' &&
    s.alerts !== null
  );
}

function isValidQueryHistory(data: unknown): data is QueryHistoryItem[] {
  if (!Array.isArray(data)) return false;
  return data.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as QueryHistoryItem).id === 'string' &&
      typeof (item as QueryHistoryItem).question === 'string'
  );
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [liveRadarMode, setLiveRadarMode] = useState<LiveRadarMode>('microphone');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [events, setEvents, eventsStorageError] = useLocalStorage<SoundEvent[]>(
    'sonora_demo_events_v1',
    () => createInitialDemoEvents(),
    isValidSoundEventArray
  );

  const [rawSettings, setRawSettings, settingsStorageError] =
    useLocalStorage<AppSettings>(
      'sonora_settings_v1',
      DEFAULT_SETTINGS,
      isValidSettings
    );

  // Merge with DEFAULT_SETTINGS so newly added preference keys always have safe defaults
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    spokenAlertsEnabled:
      typeof rawSettings.spokenAlertsEnabled === 'boolean'
        ? rawSettings.spokenAlertsEnabled
        : DEFAULT_SETTINGS.spokenAlertsEnabled,
    speakQueryAnswers:
      typeof rawSettings.speakQueryAnswers === 'boolean'
        ? rawSettings.speakQueryAnswers
        : DEFAULT_SETTINGS.speakQueryAnswers,
    speechRate:
      typeof rawSettings.speechRate === 'number' &&
      Number.isFinite(rawSettings.speechRate)
        ? Math.min(1.6, Math.max(0.6, rawSettings.speechRate))
        : DEFAULT_SETTINGS.speechRate,
    speechVolume:
      typeof rawSettings.speechVolume === 'number' &&
      Number.isFinite(rawSettings.speechVolume)
        ? Math.min(1.0, Math.max(0.0, rawSettings.speechVolume))
        : DEFAULT_SETTINGS.speechVolume,
    audioInput: {
      ...DEFAULT_SETTINGS.audioInput,
      ...(rawSettings.audioInput ?? {}),
    },
    alerts: {
      ...DEFAULT_SETTINGS.alerts,
      ...(rawSettings.alerts ?? {}),
    },
  };

  const setSettings = useCallback(
    (updater: AppSettings | ((prev: AppSettings) => AppSettings)) => {
      setRawSettings((prev) => {
        const normalizedPrev: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...prev,
          speakQueryAnswers:
            typeof prev.speakQueryAnswers === 'boolean'
              ? prev.speakQueryAnswers
              : DEFAULT_SETTINGS.speakQueryAnswers,
          audioInput: {
            ...DEFAULT_SETTINGS.audioInput,
            ...(prev.audioInput ?? {}),
          },
          alerts: { ...DEFAULT_SETTINGS.alerts, ...(prev.alerts ?? {}) },
        };
        return typeof updater === 'function'
          ? updater(normalizedPrev)
          : updater;
      });
    },
    [setRawSettings]
  );

  const [queryHistory, setQueryHistory] = useLocalStorage<QueryHistoryItem[]>(
    'sonora_query_history_v1',
    [],
    isValidQueryHistory
  );

  // Modals
  const [inspectedEvent, setInspectedEvent] = useState<SoundEvent | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState(false);
  const [accessibilityModalOpen, setAccessibilityModalOpen] = useState(false);

  const openInspectEvent = useCallback((evt: SoundEvent) => {
    setConfirmDeleteEvent(false);
    setInspectedEvent(evt);
    setNoteDraft(evt.userNote ?? '');
  }, []);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Shared event mutations for Demo Engine
  const handleAddDemoEvent = useCallback(
    (newEvent: SoundEvent) => {
      setEvents((prev) => deduplicateEvents([newEvent, ...prev]));
    },
    [setEvents]
  );

  const handleRemoveEventsByIds = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      setEvents((prev) => prev.filter((e) => !idSet.has(e.id)));
    },
    [setEvents]
  );

  // Stage 1 Scripted Demo Engine
  const demoEngine = useDemoEngine({
    events,
    settings,
    onAddEvent: handleAddDemoEvent,
    onRemoveEventsByIds: handleRemoveEventsByIds,
  });

  // Stage 2 Real Microphone Capture Engine
  const audioCapture = useAudioCapture(settings.audioInput);
  const { status: micStatus, stopListening: stopMicListening } = audioCapture;
  const audioErrorRef = useRef<string | null>(audioCapture.errorMessage);
  audioErrorRef.current = audioCapture.errorMessage;
  const micStatusRef = useRef(micStatus);
  micStatusRef.current = micStatus;

  // Stage 6 Monitoring Pause & Voice Input Coordination
  const coordinatorRef = useRef<MicrophoneCoordinator | null>(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = new MicrophoneCoordinator();
  }
  const [monitoringPausedReason, setMonitoringPausedReason] =
    useState<MonitoringPausedReason>(null);

  // Screen-reader announcements
  const [confirmedAnnouncement, setConfirmedAnnouncement] = useState('');
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const prevMicStatusRef = useRef(micStatus);
  const prevSpeechMutedRef = useRef(
    !settings.spokenAlertsEnabled || settings.muteVoiceAlerts
  );
  const prevSystemErrorRef = useRef<string | null>(null);
  const lastUncertainAnnouncedAtRef = useRef<number>(0);
  const lastDiagPredictionRef = useRef<{
    label: string;
    state: string;
    atMs: number;
  }>({
    label: '',
    state: '',
    atMs: 0,
  });

  const handleUpdateEventDelivery = useCallback(
    (
      eventId: string,
      patch: Partial<
        Pick<
          SoundEvent,
          'spokenMessage' | 'speechStatus' | 'notificationStatus' | 'alertStatus'
        >
      >
    ) => {
      setEvents((prev) =>
        prev.map((evt) => (evt.id === eventId ? { ...evt, ...patch } : evt))
      );
    },
    [setEvents]
  );

  // Stage 4 Central Accessibility Alert Engine
  const alertEngine = useAlertEngine({
    events,
    settings,
    micStatus,
    activePage,
    onUpdateEventDelivery: handleUpdateEventDelivery,
    onUpdateSettings: setSettings,
    onNotifyToast: addToast,
  });

  const alertEngineRef = useRef(alertEngine);
  alertEngineRef.current = alertEngine;

  const handleConfirmedMicDetection = useCallback(
    (confirmedEvent: SoundEvent) => {
      const processed =
        alertEngineRef.current.processConfirmedEvent(confirmedEvent);
      if (!processed) return;

      setEvents((prev) => upsertConfirmedMemoryEvent(prev, processed));

      // Guard against competing screen-reader speech when Web Speech is already speaking/queued
      if (
        processed.speechStatus !== 'pending' &&
        processed.speechStatus !== 'spoken'
      ) {
        const rawScore = processed.rawModelScore ?? processed.modelScore;
        const scorePct =
          typeof rawScore === 'number'
            ? Math.round(rawScore * 100)
            : processed.confidence;

        setConfirmedAnnouncement(
          `Confirmed environmental sound detected: ${processed.soundType}, ${processed.priority} priority, raw model score ${scorePct} percent.`
        );
      }
    },
    [setEvents]
  );

  // Stage 3 Real-Time ML Sound Recognition Engine
  const soundClassification = useSoundClassification({
    shouldPreloadModel:
      activePage === 'live-radar' && liveRadarMode === 'microphone',
    audioCapture,
    onConfirmedDetection: handleConfirmedMicDetection,
  });

  // Accessible status announcements for listening lifecycle, speech state, and errors
  useEffect(() => {
    const prev = prevMicStatusRef.current;
    prevMicStatusRef.current = micStatus;
    if (prev === micStatus) return;

    if (micStatus === 'active') {
      const speechDisabled =
        !settings.spokenAlertsEnabled || settings.muteVoiceAlerts;
      const activation = alertEngine.speechSnapshot.activationState;
      const speechSuffix = speechDisabled
        ? 'Spoken alerts are muted.'
        : activation === 'unavailable'
        ? 'Speech synthesis is unavailable in this browser; visual alerts remain active.'
        : activation === 'gesture_required'
        ? 'Browser blocked automatic speech activation. Click Activate Spoken Alerts to enable voice playback.'
        : 'Spoken alerts are ready.';
      setStatusAnnouncement(`Microphone listening started. ${speechSuffix}`);
    } else if (prev === 'active' && (micStatus === 'idle' || micStatus === 'stopping')) {
      setStatusAnnouncement('Microphone listening stopped.');
    } else if (micStatus === 'denied') {
      setStatusAnnouncement(
        'Microphone permission denied. Live monitoring cannot start until microphone access is allowed.'
      );
    } else if (micStatus === 'unavailable' || micStatus === 'error') {
      setStatusAnnouncement(
        audioCapture.errorMessage ?? 'Microphone input encountered an error.'
      );
    }
  }, [
    alertEngine.speechSnapshot.activationState,
    audioCapture.errorMessage,
    micStatus,
    settings.muteVoiceAlerts,
    settings.spokenAlertsEnabled,
  ]);

  useEffect(() => {
    const isMuted = !settings.spokenAlertsEnabled || settings.muteVoiceAlerts;
    if (prevSpeechMutedRef.current === isMuted) return;
    prevSpeechMutedRef.current = isMuted;
    setStatusAnnouncement(
      isMuted ? 'Spoken alerts muted.' : 'Spoken alerts resumed.'
    );
    alertEngineRef.current.appendDiagnosticLog(
      'alert_engine',
      isMuted ? 'Spoken alerts muted by user.' : 'Spoken alerts enabled/resumed.',
      isMuted ? 'warning' : 'info'
    );
  }, [settings.muteVoiceAlerts, settings.spokenAlertsEnabled]);

  useEffect(() => {
    const err =
      soundClassification.modelError ||
      soundClassification.classificationError ||
      null;
    if (err && err !== prevSystemErrorRef.current) {
      setStatusAnnouncement(`System error: ${err}`);
      alertEngineRef.current.appendDiagnosticLog(
        'classifier',
        `System error: ${err}`,
        'error'
      );
    }
    prevSystemErrorRef.current = err;
  }, [soundClassification.classificationError, soundClassification.modelError]);

  useEffect(() => {
    const snap = soundClassification.latestSnapshot;
    if (!snap || micStatus !== 'active') return;
    if (snap.evidenceState === 'IGNORED') return;

    const label = snap.matchedModelLabel ?? snap.rawTopLabel ?? 'Unknown';
    const score = snap.matchedModelScore ?? snap.rawTopScore;
    const pct = (score * 100).toFixed(1);
    const now = Date.now();
    const prev = lastDiagPredictionRef.current;

    if (
      label !== prev.label ||
      snap.evidenceState !== prev.state ||
      now - prev.atMs >= 1500
    ) {
      lastDiagPredictionRef.current = {
        label,
        state: snap.evidenceState,
        atMs: now,
      };
      alertEngineRef.current.appendDiagnosticLog(
        'classifier',
        `Model prediction: ${label}, confidence ${pct}%.`,
        'info'
      );

      if (snap.evidenceState === 'UNCERTAIN DETECTION') {
        alertEngineRef.current.appendDiagnosticLog(
          'confirmation',
          `Detection rejected (uncertain): ${
            snap.uncertainReason ?? 'low confidence or ambiguous label'
          }`,
          'warning'
        );
      }
    }
  }, [micStatus, soundClassification.latestSnapshot]);

  useEffect(() => {
    if (
      micStatus === 'active' &&
      soundClassification.latestSnapshot?.evidenceState === 'UNCERTAIN DETECTION' &&
      !alertEngine.speechSnapshot.isSpeaking
    ) {
      const now = Date.now();
      if (now - lastUncertainAnnouncedAtRef.current >= 8000) {
        lastUncertainAnnouncedAtRef.current = now;
        setStatusAnnouncement(
          'SONORA detected a possible environmental sound. Identification is uncertain.'
        );
      }
    }
  }, [
    alertEngine.speechSnapshot.isSpeaking,
    micStatus,
    soundClassification.latestSnapshot,
  ]);

  // Keep live environmental monitoring available across in-app navigation (e.g., Live Radar <-> Ask SONORA),
  // while releasing mic cleanly on unmount/tab close inside useAudioCapture.
  useEffect(() => {
    if (micStatus === 'active' && monitoringPausedReason !== null) {
      setMonitoringPausedReason(null);
    }
  }, [micStatus, monitoringPausedReason]);

  // Apply theme, language & accessibility classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.lang = getLocaleForLanguage(settings.language);
    root.classList.toggle('dark', settings.theme === 'dark');
    root.classList.toggle('high-contrast', settings.highContrast);
    root.classList.toggle('large-text', settings.largeText);
    root.classList.toggle('reduced-motion', settings.reducedMotion);
    root.classList.toggle('accessibility-mode', settings.accessibilityMode);
  }, [settings]);

  const handleToggleTheme = () => {
    setSettings((prev) => {
      const nextTheme = prev.theme === 'dark' ? 'light' : 'dark';
      addToast(
        `Switched to ${nextTheme === 'dark' ? 'Dark' : 'Light'} Theme.`,
        'success'
      );
      return { ...prev, theme: nextTheme };
    });
  };

  // Switch cleanly between Real Microphone Mode and Demo Mode (mutually exclusive)
  const handleSwitchLiveRadarMode = async (nextMode: LiveRadarMode) => {
    if (nextMode === liveRadarMode) return;

    if (nextMode === 'demo') {
      if (
        audioCapture.status === 'active' ||
        audioCapture.status === 'requesting'
      ) {
        await stopMicListening();
        addToast('Real microphone stopped before switching to Demo Mode.', 'info');
      }
      coordinatorRef.current?.markUserStopped();
      setMonitoringPausedReason(null);
      setLiveRadarMode('demo');
      return;
    }

    if (demoEngine.status === 'running' || demoEngine.status === 'paused') {
      demoEngine.stopDemo();
      addToast('Demo Mode stopped before switching to Real Microphone.', 'info');
    }
    setLiveRadarMode('microphone');
  };

  const handleStartMonitoring = useCallback(async (): Promise<AssistantActionResult> => {
    if (demoEngine.status === 'running' || demoEngine.status === 'paused') {
      demoEngine.stopDemo();
    }
    coordinatorRef.current?.setUserPaused(false);
    setMonitoringPausedReason(null);
    alertEngineRef.current.initializeSpeechForListening();
    setLiveRadarMode('microphone');
    const ok = await audioCapture.startListening();
    if (!ok) {
      return {
        ok: false,
        errorMessage:
          audioErrorRef.current ??
          'Could not start environmental monitoring. Please allow microphone access and check your audio device.',
      };
    }
    return { ok: true };
  }, [audioCapture, demoEngine]);

  const handleStopMonitoring = useCallback(async () => {
    coordinatorRef.current?.markUserStopped();
    setMonitoringPausedReason(null);
    await stopMicListening();
  }, [stopMicListening]);

  const handlePauseMonitoring = useCallback(async () => {
    coordinatorRef.current?.setUserPaused(true);
    setMonitoringPausedReason('user_paused');
    await stopMicListening();
    addToast('Environmental monitoring paused.', 'info');
  }, [addToast, stopMicListening]);

  const handleResumeMonitoring = useCallback(async (): Promise<AssistantActionResult> => {
    coordinatorRef.current?.setUserPaused(false);
    setMonitoringPausedReason(null);
    alertEngineRef.current.initializeSpeechForListening();
    setLiveRadarMode('microphone');
    const ok = await audioCapture.startListening();
    if (!ok) {
      return {
        ok: false,
        errorMessage:
          audioErrorRef.current ??
          'Could not resume environmental monitoring. Please check microphone permissions.',
      };
    }
    addToast('Environmental monitoring resumed.', 'success');
    return { ok: true };
  }, [addToast, audioCapture]);

  const handleBeginVoiceCoordination = useCallback(async () => {
    const coord = coordinatorRef.current;
    if (!coord) return { pausedMonitoring: false };
    const result = await coord.beginVoiceInput({
      isMonitoringCurrentlyActive: () => micStatusRef.current === 'active',
      pauseCaptureForVoice: async () => {
        setMonitoringPausedReason('voice_input');
        await stopMicListening();
      },
    });
    if (result.pausedMonitoring) {
      setStatusAnnouncement(
        'Environmental monitoring temporarily paused during voice input.'
      );
    }
    return result;
  }, [stopMicListening]);

  const handleFinishVoiceCoordination = useCallback(
    async (opts: { preventsMonitoringAutoResume: boolean }) => {
      const coord = coordinatorRef.current;
      if (!coord) {
        return { attemptedResume: false, resumedOk: false };
      }
      const res = await coord.finishVoiceInput(opts, {
        resumeCaptureAfterVoice: async () => {
          const ok = await audioCapture.startListening();
          return ok
            ? { ok: true }
            : {
                ok: false,
                errorMessage:
                  audioErrorRef.current ??
                  'Could not resume environmental monitoring after voice input.',
              };
        },
      });
      setMonitoringPausedReason(coord.getState().pausedReason);
      if (res.attemptedResume && res.resumedOk) {
        setStatusAnnouncement('Environmental monitoring resumed.');
      }
      return res;
    },
    [audioCapture]
  );

  // Overview "Start Listening" -> unlocks speech synchronously inside user gesture, navigates to Live Radar, and starts mic
  const handleStartRealListeningFromOverview = () => {
    setActivePage('live-radar');
    void handleStartMonitoring();
  };

  // Overview / Timeline "Start Demo" -> stops mic if active, switches to Demo Mode, starts scripted sequence
  const handleStartDemoAndOpenRadar = async () => {
    if (
      audioCapture.status === 'active' ||
      audioCapture.status === 'requesting'
    ) {
      await handleStopMonitoring();
    }
    setLiveRadarMode('demo');
    setActivePage('live-radar');
    if (demoEngine.status === 'idle' || demoEngine.status === 'completed') {
      demoEngine.startDemo();
      addToast('Demo Mode started. Simulated alerts will begin shortly.', 'info');
    }
  };

  const handleRepeatLastAlert = (): boolean => {
    if (liveRadarMode === 'microphone' && alertEngine.latestAlert) {
      if (alertEngine.repeatLastAlert()) {
        return true;
      }
    }
    if (demoEngine.repeatLastAlert()) {
      return true;
    }
    if (alertEngine.latestAlert && alertEngine.repeatLastAlert()) {
      return true;
    }
    addToast('No alert events available to repeat yet.', 'warning');
    return false;
  };

  const handleSaveEventNote = () => {
    if (!inspectedEvent) return;
    const trimmed = noteDraft.trim();
    const nextNote = trimmed.length > 0 ? trimmed : undefined;
    setEvents((prev) =>
      prev.map((e) =>
        e.id === inspectedEvent.id ? { ...e, userNote: nextNote } : e
      )
    );
    setInspectedEvent((prev) =>
      prev ? { ...prev, userNote: nextNote } : null
    );
    addToast(
      nextNote
        ? 'Event note saved to Environmental Memory.'
        : 'Event note cleared.',
      'success'
    );
  };

  const handleDeleteSingleEvent = (eventId: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
    if (alertEngine.activeNotification?.eventId === eventId) {
      alertEngine.dismissActiveNotification();
    }
    if (demoEngine.activeAlert?.event.id === eventId) {
      demoEngine.dismissActiveAlert();
    }
    setConfirmDeleteEvent(false);
    setInspectedEvent(null);
    addToast('Event deleted from Environmental Memory.', 'success');
  };

  const handleClearAllEvents = () => {
    setEvents([]);
    alertEngine.dismissActiveNotification();
    demoEngine.dismissActiveAlert();
    addToast('Environmental Memory cleared.', 'success');
  };

  const handleClearAllDemoData = () => {
    demoEngine.stopDemo();
    alertEngine.dismissActiveNotification();
    demoEngine.dismissActiveAlert();
    setEvents([]);
    setQueryHistory([]);
    addToast('All local demo events and query history cleared.', 'success');
  };

  const handleRestoreDemoData = () => {
    setEvents(createInitialDemoEvents());
    addToast('Default sample event dataset restored.', 'success');
  };

  const handleRecordQuery = (item: QueryHistoryItem) => {
    setQueryHistory((prev) =>
      [item, ...prev.filter((q) => q.question !== item.question)].slice(0, 8)
    );
  };

  const handleClearQueryHistory = () => {
    setQueryHistory([]);
    addToast('Recent demo questions cleared.', 'success');
  };

  const hasAnyEventToRepeat = demoEngine.lastAlert !== null || events.length > 0;

  return (
    <div
      className="min-h-screen flex"
      style={{
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Skip to main content link */}
      <a
        href="#sonora-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm focus:font-semibold"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-primary-fg)',
        }}
      >
        Skip to main content
      </a>

      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        language={settings.language}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          activePage={activePage}
          settings={settings}
          demoStatus={demoEngine.status}
          micStatus={audioCapture.status}
          monitoringPausedReason={monitoringPausedReason}
          onStopMonitoringQuick={() => void handleStopMonitoring()}
          onToggleTheme={handleToggleTheme}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenAccessibilityShortcut={() => setAccessibilityModalOpen(true)}
        />

        {(eventsStorageError || settingsStorageError) && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 lg:mx-8 mt-4 px-4 py-3 rounded-lg border text-xs font-medium"
            style={{
              backgroundColor: 'var(--priority-medium-soft)',
              borderColor: 'var(--priority-medium)',
              color: 'var(--text-primary)',
            }}
          >
            Browser localStorage is restricted or unavailable. Changes will remain active for this session only.
          </div>
        )}

        <main
          id="sonora-main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 outline-none"
        >
          {activePage === 'overview' && (
            <Overview
              events={events}
              micStatus={audioCapture.status}
              modelState={soundClassification.modelState}
              demoStatus={demoEngine.status}
              demoStepIndex={demoEngine.currentStepIndex}
              demoTotalSteps={demoEngine.totalSteps}
              hasLastAlert={hasAnyEventToRepeat}
              onStartListeningClick={handleStartRealListeningFromOverview}
              onStartDemoAndOpenRadar={() => void handleStartDemoAndOpenRadar()}
              onRepeatLastAlert={handleRepeatLastAlert}
              onNavigate={setActivePage}
              onInspectEvent={openInspectEvent}
            />
          )}

          {activePage === 'live-radar' && (
            <LiveRadar
              mode={liveRadarMode}
              onSwitchMode={(m) => void handleSwitchLiveRadarMode(m)}
              audioCapture={audioCapture}
              soundClassification={soundClassification}
              alertEngine={alertEngine}
              monitoringPausedReason={monitoringPausedReason}
              onStartMonitoring={() => void handleStartMonitoring()}
              onPauseMonitoring={() => void handlePauseMonitoring()}
              onResumeMonitoring={() => void handleResumeMonitoring()}
              onStopMonitoring={() => void handleStopMonitoring()}
              events={events}
              settings={settings}
              onUpdateSettings={setSettings}
              demoStatus={demoEngine.status}
              currentStepIndex={demoEngine.currentStepIndex}
              totalSteps={demoEngine.totalSteps}
              secondsUntilNext={demoEngine.secondsUntilNext}
              speechNotice={demoEngine.speechNotice}
              hasLastAlert={hasAnyEventToRepeat}
              onStartDemo={() => {
                demoEngine.startDemo();
                addToast(
                  'Demo Mode started — listening for scripted sample events.',
                  'info'
                );
              }}
              onPauseDemo={() => {
                demoEngine.pauseDemo();
                addToast('Demo sequence paused.', 'info');
              }}
              onResumeDemo={() => {
                demoEngine.resumeDemo();
                addToast('Demo sequence resumed.', 'info');
              }}
              onStopDemo={() => {
                demoEngine.stopDemo();
                addToast('Demo stopped. Generated events kept in timeline.', 'info');
              }}
              onReplayDemo={(keepPrevious) => {
                demoEngine.replayDemo(keepPrevious);
                addToast('Replaying scripted demo sequence from start.', 'info');
              }}
              onRepeatAlert={handleRepeatLastAlert}
              onToggleMuteVoice={() =>
                setSettings((prev) => {
                  const nextMuted = !prev.muteVoiceAlerts;
                  addToast(
                    nextMuted
                      ? 'Spoken voice alerts muted.'
                      : 'Spoken voice alerts enabled.',
                    'info'
                  );
                  return { ...prev, muteVoiceAlerts: nextMuted };
                })
              }
              onToggleNotificationTone={() =>
                setSettings((prev) => ({
                  ...prev,
                  soundNotificationTone: !prev.soundNotificationTone,
                }))
              }
              onInspectEvent={openInspectEvent}
            />
          )}

          {activePage === 'sound-timeline' && (
            <SoundTimeline
              events={events}
              onInspectEvent={openInspectEvent}
              onClearAllEvents={handleClearAllEvents}
              onExploreDemo={() => void handleStartDemoAndOpenRadar()}
              onRestoreDemoEvents={handleRestoreDemoData}
            />
          )}

          {activePage === 'ask-sonora' && (
            <AskSonora
              events={events}
              settings={settings}
              queryHistory={queryHistory}
              isSpeaking={alertEngine.speechSnapshot.isSpeaking}
              micStatus={audioCapture.status}
              monitoringPausedReason={monitoringPausedReason}
              latestAlert={alertEngine.latestAlert}
              onUpdateSettings={setSettings}
              onRecordQuery={handleRecordQuery}
              onClearQueryHistory={handleClearQueryHistory}
              onRepeatLastAlert={handleRepeatLastAlert}
              onStartMonitoring={handleStartMonitoring}
              onStopMonitoring={handleStopMonitoring}
              onPauseMonitoring={handlePauseMonitoring}
              onResumeMonitoring={handleResumeMonitoring}
              onBeginVoiceCoordination={handleBeginVoiceCoordination}
              onFinishVoiceCoordination={handleFinishVoiceCoordination}
              onInspectEvent={openInspectEvent}
            />
          )}

          {activePage === 'settings' && (
            <Settings
              settings={settings}
              speechSnapshot={alertEngine.speechSnapshot}
              onUpdateSettings={setSettings}
              onClearAllDemoData={handleClearAllDemoData}
              onRestoreDemoData={handleRestoreDemoData}
              eventCount={events.length}
              onNotifyToast={addToast}
            />
          )}
        </main>
      </div>

      {/* Live Confirmed Real Microphone In-App Alert Notification */}
      <AlertNotification
        alert={alertEngine.activeNotification}
        muted={settings.muteVoiceAlerts}
        spokenEnabled={settings.spokenAlertsEnabled}
        isSpeaking={alertEngine.speechSnapshot.isSpeaking}
        onRepeat={() => {
          void alertEngine.repeatLastAlert();
        }}
        onStopSpeech={alertEngine.stopCurrentSpeech}
        onDismiss={alertEngine.dismissActiveNotification}
      />

      {/* Live Scripted Demo In-App Alert Notification Banner */}
      <DemoAlertBanner
        alert={alertEngine.activeNotification ? null : demoEngine.activeAlert}
        muted={settings.muteVoiceAlerts || !settings.spokenAlertsEnabled}
        onRepeat={handleRepeatLastAlert}
        onDismiss={demoEngine.dismissActiveAlert}
      />

      {/* Event Detail Modal (with Delete + Confirmation) */}
      <Modal
        isOpen={inspectedEvent !== null}
        onClose={() => {
          setConfirmDeleteEvent(false);
          setInspectedEvent(null);
        }}
        title={inspectedEvent ? inspectedEvent.soundType : 'Event Details'}
        description={
          inspectedEvent?.source === 'microphone'
            ? 'Confirmed live microphone environmental sound detection'
            : 'Simulated environmental event record'
        }
        footer={
          inspectedEvent && !confirmDeleteEvent ? (
            <>
              <button
                type="button"
                onClick={() => setConfirmDeleteEvent(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--priority-high)',
                }}
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Delete Event</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectedEvent(null)}
                className="px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-fg)',
                }}
              >
                Close
              </button>
            </>
          ) : inspectedEvent && confirmDeleteEvent ? (
            <>
              <button
                type="button"
                onClick={() => setConfirmDeleteEvent(false)}
                className="px-4 py-2 rounded-lg border text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSingleEvent(inspectedEvent.id)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: '#DC2626' }}
              >
                Confirm Delete
              </button>
            </>
          ) : null
        }
      >
        {inspectedEvent && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-lg border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <SoundCategoryIcon
                    category={inspectedEvent.soundType}
                    className="w-5 h-5"
                  />
                </div>
                <div>
                  <p
                    className="text-xs font-semibold tracking-wide"
                    style={{
                      color:
                        inspectedEvent.source === 'microphone'
                          ? 'var(--accent-primary)'
                          : 'var(--accent-secondary)',
                    }}
                  >
                    {inspectedEvent.source === 'microphone'
                      ? 'LIVE MICROPHONE · CONFIRMED'
                      : 'DEMO'}
                  </p>
                  <p
                    className="text-sm font-mono-tabular"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    ID: {inspectedEvent.id}
                  </p>
                </div>
              </div>
              <PriorityIndicator priority={inspectedEvent.priority} />
            </div>

            <dl
              className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t text-sm"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <dt
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Time Detected
                </dt>
                <dd
                  className="mt-1 font-mono-tabular font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatEventTime(inspectedEvent.timestamp)}
                </dd>
              </div>
              <div>
                <dt
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Date
                </dt>
                <dd
                  className="mt-1 font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatEventDate(inspectedEvent.timestamp)}
                </dd>
              </div>
              <div>
                <dt
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {inspectedEvent.source === 'microphone'
                    ? 'Raw Model Score'
                    : 'Sample Confidence'}
                </dt>
                <dd
                  className="mt-1 font-mono-tabular font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {inspectedEvent.source === 'microphone' &&
                  typeof (inspectedEvent.rawModelScore ??
                    inspectedEvent.modelScore) === 'number'
                    ? `${(
                        (inspectedEvent.rawModelScore ??
                          inspectedEvent.modelScore)! * 100
                      ).toFixed(1)}% (raw ${(
                        inspectedEvent.rawModelScore ??
                        inspectedEvent.modelScore
                      )!.toFixed(3)})`
                    : `${inspectedEvent.confidence}%`}
                </dd>
              </div>
              <div>
                <dt
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Record Source
                </dt>
                <dd
                  className="mt-1 font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {inspectedEvent.source === 'microphone'
                    ? 'Live Microphone (YAMNet On-Device)'
                    : 'Simulated Demo Dataset'}
                </dd>
              </div>
              {inspectedEvent.source === 'microphone' &&
                inspectedEvent.originalModelLabel && (
                  <div>
                    <dt
                      className="text-xs font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Original Model Label
                    </dt>
                    <dd
                      className="mt-1 font-mono-tabular font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {inspectedEvent.originalModelLabel}
                    </dd>
                  </div>
                )}
              {inspectedEvent.source === 'microphone' &&
                typeof inspectedEvent.confirmationScore === 'number' && (
                  <div>
                    <dt
                      className="text-xs font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Confirmation Avg ({inspectedEvent.confirmationWindowCount ?? 2} windows)
                    </dt>
                    <dd
                      className="mt-1 font-mono-tabular font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {(inspectedEvent.confirmationScore * 100).toFixed(1)}% (
                      {inspectedEvent.confirmationScore.toFixed(3)})
                    </dd>
                  </div>
                )}
              {inspectedEvent.source === 'microphone' &&
                inspectedEvent.supportingLabels &&
                inspectedEvent.supportingLabels.length > 0 && (
                  <div className="sm:col-span-2">
                    <dt
                      className="text-xs font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Supporting Model Labels
                    </dt>
                    <dd
                      className="mt-1 font-mono-tabular text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {inspectedEvent.supportingLabels
                        .map((s) => `${s.label} (${(s.score * 100).toFixed(1)}%)`)
                        .join(' · ')}
                    </dd>
                  </div>
                )}
              {inspectedEvent.source === 'microphone' &&
                inspectedEvent.scoreCalculationMethod && (
                  <div className="sm:col-span-2">
                    <dt
                      className="text-xs font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Score Provenance
                    </dt>
                    <dd
                      className="mt-1 text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {inspectedEvent.scoreCalculationMethod}
                    </dd>
                  </div>
                )}
              {inspectedEvent.source === 'microphone' &&
                (inspectedEvent.speechStatus ||
                  inspectedEvent.notificationStatus ||
                  inspectedEvent.alertStatus) && (
                  <>
                    <div>
                      <dt
                        className="text-xs font-medium"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Alert Delivery
                      </dt>
                      <dd
                        className="mt-1 text-xs font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {inspectedEvent.alertStatus
                          ? formatAlertStatusLabel(inspectedEvent.alertStatus)
                          : 'Recorded'}
                      </dd>
                    </div>
                    <div>
                      <dt
                        className="text-xs font-medium"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Speech Status
                      </dt>
                      <dd
                        className="mt-1 text-xs font-medium"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {inspectedEvent.speechStatus
                          ? formatSpeechStatusLabel(inspectedEvent.speechStatus)
                          : 'Not queued'}
                      </dd>
                    </div>
                  </>
                )}
            </dl>

            <div
              className="pt-4 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <p
                className="text-xs font-medium mb-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Description
              </p>
              <p
                className="text-sm leading-relaxed"
                style={{ color: 'var(--text-primary)' }}
              >
                {inspectedEvent.description}
              </p>
            </div>

            <div
              className="pt-4 border-t space-y-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <label
                htmlFor="event-user-note-input"
                className="block text-xs font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                Optional User Note / Label
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="event-user-note-input"
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  maxLength={140}
                  placeholder="Add context (e.g., Front gate delivery, Kitchen timer)"
                  className="flex-1 px-3 py-2 rounded-lg border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveEventNote}
                  className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Save Note
                </button>
              </div>
            </div>

            {confirmDeleteEvent && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border text-sm"
                style={{
                  backgroundColor: 'var(--priority-high-soft)',
                  borderColor: 'var(--priority-high)',
                  color: 'var(--text-primary)',
                }}
              >
                Confirm deletion? This removes the event from Overview, Environmental Memory, Live Radar, and Ask SONORA.
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Quick Accessibility Shortcut Modal */}
      <Modal
        isOpen={accessibilityModalOpen}
        onClose={() => setAccessibilityModalOpen(false)}
        title="Quick Accessibility Controls"
        description="Adjust display, motion, and voice alert preferences from any screen."
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setAccessibilityModalOpen(false);
                setActivePage('settings');
              }}
              className="px-4 py-2 rounded-lg border text-sm font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Open Full Settings
            </button>
            <button
              type="button"
              onClick={() => setAccessibilityModalOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              Done
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {(
            [
              {
                key: 'accessibilityMode',
                label: 'Accessibility Mode',
                desc: 'Enhanced focus indicators and clarity',
              },
              {
                key: 'largeText',
                label: 'Large Text',
                desc: 'Scale interface text size upward',
              },
              {
                key: 'highContrast',
                label: 'High Contrast',
                desc: 'Maximum text and border contrast',
              },
              {
                key: 'reducedMotion',
                label: 'Reduced Motion',
                desc: 'Disable subtle UI animations',
              },
              {
                key: 'muteVoiceAlerts',
                label: 'Mute Voice Alerts',
                desc: 'Silence spoken live and demo voice announcements',
              },
            ] as const
          ).map((item) => {
            const active = settings[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={active}
                onClick={() =>
                  setSettings((prev) => ({
                    ...prev,
                    [item.key]: !prev[item.key],
                  }))
                }
                className="w-full p-3.5 rounded-lg border flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? 'var(--accent-primary-soft)'
                    : 'var(--bg-card)',
                  borderColor: active
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Accessibility
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: active
                        ? 'var(--accent-primary)'
                        : 'var(--text-secondary)',
                    }}
                    aria-hidden="true"
                  />
                  <div>
                    <p
                      className="text-sm font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.label}
                    </p>
                    <p
                      className="text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {item.desc}
                    </p>
                  </div>
                </div>
                <span
                  className="text-xs font-semibold shrink-0"
                  style={{
                    color: active
                      ? 'var(--accent-primary)'
                      : 'var(--text-muted)',
                  }}
                >
                  {active ? 'On' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>

      {/* Screen-reader live announcements strictly for confirmed detections (when Web Speech isn't speaking) and system status */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {confirmedAnnouncement}
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
