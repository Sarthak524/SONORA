import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildBrowserNotificationPayload,
  buildSpokenAlertMessage,
  deriveOverallAlertStatus,
  isConfirmedStage3Event,
  isPriorityAlertEnabled,
  resolveAlertPriority,
} from '../services/alertService';
import {
  SpeechEngineSnapshot,
  isWebSpeechSupported,
  speechService,
} from '../services/speechService';
import {
  AlertRecord,
  AppSettings,
  BrowserNotificationDeliveryStatus,
  DiagnosticLogEntry,
  DiagnosticStage,
  EventDispatchStatus,
  LastSpokenAlertInfo,
  MicrophoneStatus,
  PageId,
  SoundEvent,
  SpeechDeliveryStatus,
} from '../types/sonora';
import {
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  playNotificationTone,
  primeAudioOnUserGesture,
  primeWebAudioOnly,
  requestBrowserNotificationPermission,
} from '../utils/demoAudio';
import { sortEventsNewestFirst } from '../utils/soundHelpers';

export interface AlertDiagnosticsState {
  eventDispatchStatus: EventDispatchStatus;
  eventDispatchDetail: string | null;
  lastSpokenAlert: LastSpokenAlertInfo | null;
  logEntries: DiagnosticLogEntry[];
}

interface UseAlertEngineOptions {
  events: SoundEvent[];
  settings: AppSettings;
  micStatus: MicrophoneStatus;
  activePage: PageId;
  onUpdateEventDelivery: (
    eventId: string,
    patch: Partial<
      Pick<
        SoundEvent,
        'spokenMessage' | 'speechStatus' | 'notificationStatus' | 'alertStatus'
      >
    >
  ) => void;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onNotifyToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

export interface UseAlertEngineResult {
  isEngineActive: boolean;
  speechSnapshot: SpeechEngineSnapshot;
  notificationPermission: NotificationPermission | 'unsupported';
  activeNotification: AlertRecord | null;
  latestAlert: AlertRecord | null;
  alertHistory: AlertRecord[];
  lastAlertNotice: string | null;
  diagnostics: AlertDiagnosticsState;
  appendDiagnosticLog: (
    stage: DiagnosticStage,
    message: string,
    tone?: DiagnosticLogEntry['tone']
  ) => void;
  clearDiagnostics: () => void;
  initializeSpeechForListening: () => void;
  activateSpokenAlerts: () => void;
  processConfirmedEvent: (confirmedEvent: SoundEvent) => SoundEvent | null;
  repeatLastAlert: () => boolean;
  stopCurrentSpeech: () => void;
  dismissActiveNotification: () => void;
  requestEnableBrowserNotifications: () => Promise<void>;
}

export function useAlertEngine({
  events,
  settings,
  micStatus,
  activePage,
  onUpdateEventDelivery,
  onUpdateSettings,
  onNotifyToast,
}: UseAlertEngineOptions): UseAlertEngineResult {
  const [speechSnapshot, setSpeechSnapshot] = useState<SpeechEngineSnapshot>(() =>
    speechService.getSnapshot(settings.language)
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotificationPermission());
  const [activeNotification, setActiveNotification] =
    useState<AlertRecord | null>(null);
  const [lastAlertNotice, setLastAlertNotice] = useState<string | null>(null);
  const [transientSpeechErrors, setTransientSpeechErrors] = useState<
    Record<string, string>
  >({});
  const [eventDispatchStatus, setEventDispatchStatus] =
    useState<EventDispatchStatus>('not_triggered');
  const [eventDispatchDetail, setEventDispatchDetail] = useState<string | null>(
    null
  );
  const [lastSpokenAlert, setLastSpokenAlert] =
    useState<LastSpokenAlertInfo | null>(null);
  const [logEntries, setLogEntries] = useState<DiagnosticLogEntry[]>([]);

  const processedEventIdsRef = useRef<Set<string>>(new Set());
  const bannerTimerRef = useRef<number | null>(null);
  const prevMicLogStatusRef = useRef<MicrophoneStatus>(micStatus);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const onUpdateEventDeliveryRef = useRef(onUpdateEventDelivery);
  onUpdateEventDeliveryRef.current = onUpdateEventDelivery;

  const onNotifyToastRef = useRef(onNotifyToast);
  onNotifyToastRef.current = onNotifyToast;

  const appendDiagnosticLog = useCallback(
    (
      stage: DiagnosticStage,
      message: string,
      tone: DiagnosticLogEntry['tone'] = 'info'
    ) => {
      const entry: DiagnosticLogEntry = {
        id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestampIso: new Date().toISOString(),
        stage,
        message,
        tone,
      };
      setLogEntries((prev) => [...prev.slice(-59), entry]);
    },
    []
  );

  const clearDiagnostics = useCallback(() => {
    setLogEntries([]);
    setEventDispatchStatus('not_triggered');
    setEventDispatchDetail(null);
    setLastSpokenAlert(null);
  }, []);

  // Keep speech service synced with selected language
  useEffect(() => {
    speechService.setLanguage(settings.language);
  }, [settings.language]);

  // Subscribe to speech engine status snapshots
  useEffect(() => {
    return speechService.subscribe((snap) => {
      setSpeechSnapshot(snap);
    });
  }, []);

  // Refresh browser notification permission on focus
  useEffect(() => {
    const syncPermission = () => {
      setNotificationPermission(getBrowserNotificationPermission());
    };
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, []);

  // Stop pending/active real-microphone speech when listening stops
  useEffect(() => {
    const micLive = micStatus === 'active' || micStatus === 'requesting';
    if (!micLive) {
      speechService.stopAll('microphone');
    }
  }, [micStatus]);

  // Log real microphone lifecycle transitions for Live Alert Diagnostics
  useEffect(() => {
    const prev = prevMicLogStatusRef.current;
    prevMicLogStatusRef.current = micStatus;
    if (prev === micStatus) return;

    if (micStatus === 'active') {
      appendDiagnosticLog(
        'microphone',
        'Microphone audio received (live stream active).',
        'success'
      );
    } else if (prev === 'active' && (micStatus === 'idle' || micStatus === 'stopping')) {
      appendDiagnosticLog('microphone', 'Microphone listening stopped.', 'info');
    } else if (micStatus === 'denied') {
      appendDiagnosticLog(
        'microphone',
        'Microphone permission denied by browser.',
        'error'
      );
    } else if (micStatus === 'unavailable' || micStatus === 'error') {
      appendDiagnosticLog(
        'microphone',
        `Microphone input error (${micStatus}).`,
        'error'
      );
    }
  }, [appendDiagnosticLog, micStatus]);

  // Immediately stop speech if user mutes or disables spoken alerts
  useEffect(() => {
    if (!settings.spokenAlertsEnabled || settings.muteVoiceAlerts) {
      speechService.stopAll();
    }
  }, [settings.muteVoiceAlerts, settings.spokenAlertsEnabled]);

  // Clean up banner timer on unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      speechService.stopAll('microphone');
    };
  }, []);

  const clearBannerTimer = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const showNotificationBanner = useCallback(
    (record: AlertRecord) => {
      clearBannerTimer();
      setActiveNotification(record);
      bannerTimerRef.current = window.setTimeout(() => {
        setActiveNotification(null);
      }, 7500);
    },
    [clearBannerTimer]
  );

  const dismissActiveNotification = useCallback(() => {
    clearBannerTimer();
    setActiveNotification(null);
  }, [clearBannerTimer]);

  const initializeSpeechForListening = useCallback(() => {
    primeWebAudioOnly();
    const res = speechService.unlockOnUserGesture();
    const currentSettings = settingsRef.current;

    if (!res.supported) {
      setLastAlertNotice(
        'Web Speech API is unavailable in this browser. Visual alerts and Environmental Memory remain active.'
      );
      appendDiagnosticLog(
        'speech_synthesis',
        'Speech synthesis unavailable in this browser.',
        'warning'
      );
      return;
    }

    if (res.activationState === 'gesture_required') {
      setLastAlertNotice(
        'Browser blocked automatic speech activation. Click Activate Spoken Alerts to unlock voice playback.'
      );
      appendDiagnosticLog(
        'speech_synthesis',
        'Speech activation blocked by browser policy (gesture_required).',
        'warning'
      );
      return;
    }

    if (!currentSettings.spokenAlertsEnabled || currentSettings.muteVoiceAlerts) {
      setLastAlertNotice(
        'Spoken alerts are currently muted or disabled. Visual alerts and Environmental Memory remain active.'
      );
      appendDiagnosticLog(
        'speech_synthesis',
        'Speech initialized, but spoken alerts are muted or disabled.',
        'warning'
      );
      return;
    }

    setLastAlertNotice(null);
    appendDiagnosticLog(
      'speech_synthesis',
      `Speech synthesis initialized on Start Listening (${res.voiceCount} voice${
        res.voiceCount === 1 ? '' : 's'
      } loaded).`,
      'info'
    );
  }, [appendDiagnosticLog]);

  const activateSpokenAlerts = useCallback(() => {
    primeWebAudioOnly();
    const res = speechService.unlockOnUserGesture();
    if (!res.supported) {
      onNotifyToastRef.current(
        'Speech synthesis is not supported in this browser. Visual alerts remain active.',
        'warning'
      );
      appendDiagnosticLog(
        'speech_synthesis',
        'Manual speech activation failed: Web Speech unsupported.',
        'error'
      );
      return;
    }
    if (res.activationState === 'gesture_required') {
      onNotifyToastRef.current(
        'Speech synthesis was blocked by browser policy. Check browser sound/autoplay settings.',
        'warning'
      );
      appendDiagnosticLog(
        'speech_synthesis',
        'Manual speech activation blocked by browser policy.',
        'error'
      );
      return;
    }
    setLastAlertNotice(null);
    appendDiagnosticLog(
      'speech_synthesis',
      'Spoken alerts activated via user gesture.',
      'success'
    );
    onNotifyToastRef.current(
      'Automatic spoken alerts activated for confirmed detections.',
      'success'
    );
  }, [appendDiagnosticLog]);

  // Shared Alert History strictly synchronized with `events` (real microphone detections)
  const alertHistory = useMemo<AlertRecord[]>(() => {
    const realEvents = sortEventsNewestFirst(
      events.filter((evt) => evt.source === 'microphone')
    );

    return realEvents.map((evt) => {
      const spokenMessage = evt.spokenMessage ?? buildSpokenAlertMessage(evt);
      const speechStatus: SpeechDeliveryStatus = evt.speechStatus ?? 'pending';
      const notificationStatus: BrowserNotificationDeliveryStatus =
        evt.notificationStatus ?? 'disabled';
      const alertStatus =
        evt.alertStatus ??
        deriveOverallAlertStatus(speechStatus, notificationStatus);

      return {
        eventId: evt.id,
        soundType: evt.soundType,
        timestamp: evt.timestamp,
        confidence: evt.confidence,
        rawModelScore: evt.rawModelScore ?? evt.modelScore,
        originalModelLabel: evt.originalModelLabel,
        priority: evt.priority,
        description: evt.description,
        source: evt.source,
        spokenMessage,
        speechStatus,
        speechError: transientSpeechErrors[evt.id],
        notificationStatus,
        alertStatus,
      };
    });
  }, [events, transientSpeechErrors]);

  const latestAlert = alertHistory[0] ?? null;

  const dispatchBrowserNotification = useCallback(
    (event: SoundEvent, currentSettings: AppSettings): BrowserNotificationDeliveryStatus => {
      if (!currentSettings.browserNotifications) {
        return 'disabled';
      }
      if (!isBrowserNotificationSupported()) {
        return 'unsupported';
      }
      const perm = getBrowserNotificationPermission();
      setNotificationPermission(perm);

      if (perm === 'denied') {
        return 'permission_denied';
      }
      if (perm !== 'granted') {
        return 'not_requested';
      }

      try {
        const payload = buildBrowserNotificationPayload(event);
        new window.Notification(payload.title, {
          body: payload.body,
          tag: payload.tag,
        });
        return 'sent';
      } catch {
        return 'failed';
      }
    },
    []
  );

  const processConfirmedEvent = useCallback(
    (confirmedEvent: SoundEvent): SoundEvent | null => {
      // Security & pipeline gate: accept ONLY confirmed Stage 3 microphone events
      if (!isConfirmedStage3Event(confirmedEvent)) {
        const reason = `Rejected unconfirmed or non-microphone event (${confirmedEvent.source}).`;
        setEventDispatchStatus('failed');
        setEventDispatchDetail(reason);
        appendDiagnosticLog('dispatch', `Event dispatch failed: ${reason}`, 'error');
        return null;
      }

      // Deduplicate by event ID so repeated UI actions never create duplicate alert runs
      if (!confirmedEvent.id || processedEventIdsRef.current.has(confirmedEvent.id)) {
        const reason = `Duplicate or missing event ID (${confirmedEvent.id || 'empty'}).`;
        setEventDispatchStatus('failed');
        setEventDispatchDetail(reason);
        appendDiagnosticLog('dispatch', `Event dispatch skipped: ${reason}`, 'warning');
        return null;
      }
      processedEventIdsRef.current.add(confirmedEvent.id);

      const rawScoreVal = confirmedEvent.rawModelScore ?? confirmedEvent.modelScore;
      const pctText =
        typeof rawScoreVal === 'number'
          ? `${(rawScoreVal * 100).toFixed(1)}%`
          : `${confirmedEvent.confidence}%`;

      appendDiagnosticLog(
        'confirmation',
        `${confirmedEvent.soundType} event confirmed (${
          confirmedEvent.originalModelLabel ?? confirmedEvent.soundType
        }, ${pctText}).`,
        'success'
      );
      setEventDispatchStatus('sent');
      setEventDispatchDetail(`${confirmedEvent.soundType} dispatched at ${pctText}`);
      appendDiagnosticLog('dispatch', 'Event sent to alert engine.', 'info');

      const currentSettings = settingsRef.current;
      const effectivePriority = resolveAlertPriority(confirmedEvent);
      const eventWithPriority: SoundEvent = {
        ...confirmedEvent,
        priority: effectivePriority,
      };

      const priorityEnabled = isPriorityAlertEnabled(
        effectivePriority,
        currentSettings
      );
      const spokenMessage = buildSpokenAlertMessage(
        eventWithPriority,
        currentSettings.language
      );

      // Browser Notification delivery (respects user settings & permission; never auto-requests)
      const notificationStatus: BrowserNotificationDeliveryStatus = priorityEnabled
        ? dispatchBrowserNotification(eventWithPriority, currentSettings)
        : 'disabled';

      // Speech delivery
      const speechAllowed =
        currentSettings.spokenAlertsEnabled &&
        !currentSettings.muteVoiceAlerts &&
        priorityEnabled;

      let initialSpeechStatus: SpeechDeliveryStatus = 'muted';
      if (speechAllowed) {
        if (!isWebSpeechSupported()) {
          initialSpeechStatus = 'speech_unavailable';
          const unavailMsg =
            'Web Speech API is unavailable in this browser. Visual alerts remain active.';
          setLastAlertNotice(unavailMsg);
          appendDiagnosticLog(
            'speech_synthesis',
            'Speech unavailable: browser does not support Web Speech API.',
            'error'
          );
        } else {
          initialSpeechStatus = 'pending';
        }
      } else {
        const skipReason = !currentSettings.spokenAlertsEnabled
          ? 'Spoken alerts are disabled in settings.'
          : currentSettings.muteVoiceAlerts
          ? 'Spoken alerts are muted.'
          : `${effectivePriority} priority alerts are disabled in settings.`;
        appendDiagnosticLog('speech_queue', `Speech skipped: ${skipReason}`, 'warning');
      }

      const initialAlertStatus = deriveOverallAlertStatus(
        initialSpeechStatus,
        notificationStatus
      );

      const enrichedEvent: SoundEvent = {
        ...eventWithPriority,
        spokenMessage,
        speechStatus: initialSpeechStatus,
        notificationStatus,
        alertStatus: initialAlertStatus,
      };

      const record: AlertRecord = {
        eventId: enrichedEvent.id,
        soundType: enrichedEvent.soundType,
        timestamp: enrichedEvent.timestamp,
        confidence: enrichedEvent.confidence,
        rawModelScore: enrichedEvent.rawModelScore ?? enrichedEvent.modelScore,
        originalModelLabel: enrichedEvent.originalModelLabel,
        priority: enrichedEvent.priority,
        description: enrichedEvent.description,
        source: enrichedEvent.source,
        spokenMessage,
        speechStatus: initialSpeechStatus,
        notificationStatus,
        alertStatus: initialAlertStatus,
      };

      if (priorityEnabled) {
        const rawScore =
          enrichedEvent.rawModelScore ?? enrichedEvent.modelScore;
        const scoreText =
          typeof rawScore === 'number'
            ? `${Math.round(rawScore * 100)}% raw score`
            : `${enrichedEvent.confidence}%`;

        onNotifyToastRef.current(
          `Detected ${enrichedEvent.soundType} (${scoreText})`,
          enrichedEvent.priority === 'high' ? 'warning' : 'success'
        );

        if (currentSettings.soundNotificationTone) {
          void playNotificationTone(enrichedEvent.priority);
        }

        if (
          currentSettings.alerts.vibration &&
          typeof navigator !== 'undefined' &&
          typeof navigator.vibrate === 'function'
        ) {
          navigator.vibrate(
            enrichedEvent.priority === 'high' ? [160, 80, 160] : [120]
          );
        }
      }

      let queuedResult: 'queued' | 'duplicate_skipped' | 'unavailable' | null = null;
      let enqueueReturned = false;
      let syncSpeechStatus: SpeechDeliveryStatus | null = null;
      let syncErrorReason: string | undefined;

      if (speechAllowed && isWebSpeechSupported()) {
        queuedResult = speechService.enqueue({
          eventId: enrichedEvent.id,
          category: enrichedEvent.soundType,
          text: spokenMessage,
          priority: enrichedEvent.priority,
          source: 'microphone',
          language: currentSettings.language,
          rate: currentSettings.speechRate,
          volume: currentSettings.speechVolume,
          onStart: () => {
            appendDiagnosticLog(
              'speech_synthesis',
              'Speech synthesis started.',
              'info'
            );
          },
          onStatusChange: (nextSpeechStatus, errorReason) => {
            if (nextSpeechStatus === 'spoken') {
              setLastSpokenAlert({
                message: spokenMessage,
                timestampIso: new Date().toISOString(),
              });
              appendDiagnosticLog(
                'speech_synthesis',
                'Speech completed.',
                'success'
              );
            } else if (nextSpeechStatus === 'cancelled') {
              appendDiagnosticLog(
                'speech_synthesis',
                errorReason ?? 'Speech cancelled.',
                'warning'
              );
            } else if (
              nextSpeechStatus === 'speech_failed' ||
              nextSpeechStatus === 'speech_unavailable'
            ) {
              appendDiagnosticLog(
                'speech_synthesis',
                errorReason ?? `Speech delivery failed (${nextSpeechStatus}).`,
                'error'
              );
            }

            if (errorReason) {
              setLastAlertNotice(errorReason);
              setTransientSpeechErrors((prev) => ({
                ...prev,
                [enrichedEvent.id]: errorReason,
              }));
            }

            if (!enqueueReturned) {
              syncSpeechStatus = nextSpeechStatus;
              syncErrorReason = errorReason;
              return;
            }

            const nextAlertStatus = deriveOverallAlertStatus(
              nextSpeechStatus,
              notificationStatus
            );
            onUpdateEventDeliveryRef.current(enrichedEvent.id, {
              speechStatus: nextSpeechStatus,
              alertStatus: nextAlertStatus,
            });
            setActiveNotification((prev) =>
              prev && prev.eventId === enrichedEvent.id
                ? {
                    ...prev,
                    speechStatus: nextSpeechStatus,
                    alertStatus: nextAlertStatus,
                    speechError: errorReason,
                  }
                : prev
            );
          },
        });
        enqueueReturned = true;

        if (syncSpeechStatus !== null || queuedResult === 'unavailable') {
          const finalSyncStatus: SpeechDeliveryStatus =
            syncSpeechStatus ?? 'speech_unavailable';
          enrichedEvent.speechStatus = finalSyncStatus;
          enrichedEvent.alertStatus = deriveOverallAlertStatus(
            finalSyncStatus,
            notificationStatus
          );
          record.speechStatus = finalSyncStatus;
          record.alertStatus = enrichedEvent.alertStatus;
          if (syncErrorReason) {
            record.speechError = syncErrorReason;
          }
        } else if (queuedResult === 'queued') {
          appendDiagnosticLog(
            'speech_queue',
            `Message added to speech queue: "${spokenMessage}".`,
            'info'
          );
        } else if (queuedResult === 'duplicate_skipped') {
          enrichedEvent.speechStatus = 'cancelled';
          enrichedEvent.alertStatus = deriveOverallAlertStatus(
            'cancelled',
            notificationStatus
          );
          record.speechStatus = 'cancelled';
          record.alertStatus = enrichedEvent.alertStatus;
          appendDiagnosticLog(
            'speech_queue',
            'Speech skipped: duplicate alert suppressed in speech queue.',
            'warning'
          );
        }
      }

      // Always keep visual notification active even when speech is muted or unavailable
      showNotificationBanner(record);

      return enrichedEvent;
    },
    [appendDiagnosticLog, dispatchBrowserNotification, showNotificationBanner]
  );

  const repeatLastAlert = useCallback((): boolean => {
    primeAudioOnUserGesture();
    const currentSettings = settingsRef.current;
    const target = latestAlert;

    if (!target) {
      return false;
    }

    const messageToSpeak = buildSpokenAlertMessage(
      {
        soundType: target.soundType,
        originalModelLabel: target.originalModelLabel,
        source: target.source,
      },
      currentSettings.language
    );

    // Re-display prominent visual notification without creating any new SoundEvent
    showNotificationBanner({
      ...target,
      spokenMessage: messageToSpeak,
    });

    if (currentSettings.soundNotificationTone) {
      void playNotificationTone(target.priority);
    }

    if (!currentSettings.spokenAlertsEnabled || currentSettings.muteVoiceAlerts) {
      onNotifyToastRef.current(
        'Spoken alerts are muted or disabled. Enable/unmute spoken alerts to hear voice playback.',
        'info'
      );
      return true;
    }

    if (!isWebSpeechSupported()) {
      setLastAlertNotice(
        'Web Speech API is not supported in this browser. Visual notification displayed.'
      );
      onNotifyToastRef.current(
        'Speech synthesis unavailable in this browser.',
        'warning'
      );
      return true;
    }

    speechService.enqueue({
      eventId: target.eventId,
      category: target.soundType,
      text: messageToSpeak,
      priority: target.priority,
      source: target.source,
      language: currentSettings.language,
      rate: currentSettings.speechRate,
      volume: currentSettings.speechVolume,
      isRepeat: true,
      onStart: () => {
        appendDiagnosticLog(
          'speech_synthesis',
          'Repeat alert speech synthesis started.',
          'info'
        );
      },
      onStatusChange: (nextSpeechStatus, errorReason) => {
        if (nextSpeechStatus === 'spoken') {
          setLastSpokenAlert({
            message: messageToSpeak,
            timestampIso: new Date().toISOString(),
          });
          appendDiagnosticLog(
            'speech_synthesis',
            'Repeat alert speech completed.',
            'success'
          );
        } else if (errorReason) {
          appendDiagnosticLog('speech_synthesis', errorReason, 'error');
        }
        if (errorReason) {
          setLastAlertNotice(errorReason);
        }
        const nextAlertStatus = deriveOverallAlertStatus(
          nextSpeechStatus,
          target.notificationStatus
        );
        onUpdateEventDeliveryRef.current(target.eventId, {
          speechStatus: nextSpeechStatus,
          alertStatus: nextAlertStatus,
        });
      },
    });

    return true;
  }, [appendDiagnosticLog, latestAlert, showNotificationBanner]);

  const stopCurrentSpeech = useCallback(() => {
    speechService.stopAll();
    appendDiagnosticLog('speech_synthesis', 'Speech stopped by user.', 'info');
    onNotifyToastRef.current('Spoken alert playback stopped.', 'info');
  }, [appendDiagnosticLog]);

  const requestEnableBrowserNotifications = useCallback(async () => {
    const currentPerm = getBrowserNotificationPermission();
    setNotificationPermission(currentPerm);

    if (currentPerm === 'unsupported') {
      onNotifyToastRef.current(
        'Browser notifications are not supported in this browser. In-app alerts remain active.',
        'warning'
      );
      return;
    }

    if (currentPerm === 'denied') {
      onUpdateSettings((prev) => ({ ...prev, browserNotifications: false }));
      onNotifyToastRef.current(
        'Notification permission is blocked in browser settings. Allow notifications for this site to enable them.',
        'warning'
      );
      return;
    }

    if (currentPerm === 'default') {
      const result = await requestBrowserNotificationPermission();
      setNotificationPermission(result);
      if (result !== 'granted') {
        onUpdateSettings((prev) => ({ ...prev, browserNotifications: false }));
        onNotifyToastRef.current(
          result === 'denied'
            ? 'Notification permission denied. In-app alerts remain active.'
            : 'Notification permission dismissed. In-app alerts remain active.',
          'info'
        );
        return;
      }
    }

    onUpdateSettings((prev) => ({ ...prev, browserNotifications: true }));
    onNotifyToastRef.current('Browser notifications enabled for confirmed alerts.', 'success');
  }, [onUpdateSettings]);

  const isEngineActive =
    micStatus === 'active' || micStatus === 'requesting';

  return {
    isEngineActive,
    speechSnapshot,
    notificationPermission,
    activeNotification,
    latestAlert,
    alertHistory,
    lastAlertNotice,
    diagnostics: {
      eventDispatchStatus,
      eventDispatchDetail,
      lastSpokenAlert,
      logEntries,
    },
    appendDiagnosticLog,
    clearDiagnostics,
    initializeSpeechForListening,
    activateSpokenAlerts,
    processConfirmedEvent,
    repeatLastAlert,
    stopCurrentSpeech,
    dismissActiveNotification,
    requestEnableBrowserNotifications,
  };
}
