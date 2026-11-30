import { useCallback, useEffect, useRef, useState } from 'react';
import { SCRIPTED_DEMO_SEQUENCE } from '../data/demoEvents';
import { AppSettings, DemoEngineStatus, SoundEvent } from '../types/sonora';
import { buildSpokenAlertMessage } from '../services/alertService';
import {
  cancelSpokenAlerts,
  enqueueSpokenAlert,
  isSpeechSupported,
  playNotificationTone,
  primeAudioOnUserGesture,
  triggerBrowserNotification,
} from '../utils/demoAudio';

export interface ActiveDemoAlert {
  alertKey: string;
  event: SoundEvent;
  spokenMessage: string;
}

interface UseDemoEngineOptions {
  events: SoundEvent[];
  settings: AppSettings;
  onAddEvent: (event: SoundEvent) => void;
  onRemoveEventsByIds: (ids: string[]) => void;
}

export function useDemoEngine({
  events,
  settings,
  onAddEvent,
  onRemoveEventsByIds,
}: UseDemoEngineOptions) {
  const [status, setStatus] = useState<DemoEngineStatus>('idle');
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [secondsUntilNext, setSecondsUntilNext] = useState<number | null>(null);
  const [activeAlert, setActiveAlert] = useState<ActiveDemoAlert | null>(null);
  const [lastAlert, setLastAlert] = useState<ActiveDemoAlert | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(
    isSpeechSupported()
      ? null
      : 'Speech synthesis is not supported in this browser. Visual alerts remain active.'
  );

  // Refs for timer & state safety across closures
  const timerRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const stepDeadlineRef = useRef<number>(0);
  const remainingMsRef = useRef<number>(0);
  const stepIndexRef = useRef<number>(0);
  const runIdRef = useRef<number>(0);
  const sessionEventIdsRef = useRef<string[]>([]);

  // Latest settings/callbacks refs so timers always read up-to-date preferences
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const onAddEventRef = useRef(onAddEvent);
  onAddEventRef.current = onAddEvent;

  const clearScheduledTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const clearBannerTimer = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const showAlertBanner = useCallback(
    (alertPayload: ActiveDemoAlert) => {
      clearBannerTimer();
      setActiveAlert(alertPayload);
      bannerTimerRef.current = window.setTimeout(() => {
        setActiveAlert(null);
      }, 6000);
    },
    [clearBannerTimer]
  );

  const dismissActiveAlert = useCallback(() => {
    clearBannerTimer();
    setActiveAlert(null);
  }, [clearBannerTimer]);

  const deliverAudioAndNotification = useCallback(
    (event: SoundEvent, spokenMessage: string) => {
      const currentSettings = settingsRef.current;

      if (currentSettings.soundNotificationTone) {
        void playNotificationTone(event.priority);
      }

      if (
        currentSettings.spokenAlertsEnabled &&
        !currentSettings.muteVoiceAlerts
      ) {
        enqueueSpokenAlert(spokenMessage, {
          muted: false,
          eventId: event.id,
          category: event.soundType,
          priority: event.priority,
          language: currentSettings.language,
          rate: currentSettings.speechRate,
          volume: currentSettings.speechVolume,
          onFallback: (reason) => setSpeechNotice(reason),
        });
      }

      triggerBrowserNotification(event, currentSettings.browserNotifications);
    },
    []
  );

  const scheduleStep = useCallback(
    (index: number, delayMs: number, activeRunId: number) => {
      clearScheduledTimers();

      if (index >= SCRIPTED_DEMO_SEQUENCE.length) {
        setStatus('completed');
        setSecondsUntilNext(null);
        return;
      }

      stepIndexRef.current = index;
      setCurrentStepIndex(index);
      remainingMsRef.current = delayMs;
      stepDeadlineRef.current = Date.now() + delayMs;
      setSecondsUntilNext(Math.max(1, Math.ceil(delayMs / 1000)));

      countdownRef.current = window.setInterval(() => {
        const left = Math.max(0, stepDeadlineRef.current - Date.now());
        setSecondsUntilNext(left > 0 ? Math.ceil(left / 1000) : 0);
      }, 250);

      timerRef.current = window.setTimeout(() => {
        if (runIdRef.current !== activeRunId) return;

        const step = SCRIPTED_DEMO_SEQUENCE[index];
        const eventId = `demo-run-${activeRunId}-step-${index}`;

        // Prevent duplicate generation for the same run + step
        if (!sessionEventIdsRef.current.includes(eventId)) {
          const newEvent: SoundEvent = {
            id: eventId,
            soundType: step.soundType,
            timestamp: new Date().toISOString(),
            confidence: step.confidence,
            priority: step.priority,
            description: step.description,
            source: 'demo',
          };

          sessionEventIdsRef.current.push(eventId);
          onAddEventRef.current(newEvent);

          const payload: ActiveDemoAlert = {
            alertKey: `${eventId}-${Date.now()}`,
            event: newEvent,
            spokenMessage: step.spokenMessage,
          };

          setLastAlert(payload);
          showAlertBanner(payload);
          deliverAudioAndNotification(newEvent, step.spokenMessage);
        }

        const nextIndex = index + 1;
        if (nextIndex < SCRIPTED_DEMO_SEQUENCE.length) {
          scheduleStep(
            nextIndex,
            SCRIPTED_DEMO_SEQUENCE[nextIndex].delayMs,
            activeRunId
          );
        } else {
          clearScheduledTimers();
          stepIndexRef.current = SCRIPTED_DEMO_SEQUENCE.length;
          setCurrentStepIndex(SCRIPTED_DEMO_SEQUENCE.length);
          setSecondsUntilNext(null);
          setStatus('completed');
        }
      }, delayMs);
    },
    [clearScheduledTimers, deliverAudioAndNotification, showAlertBanner]
  );

  const startDemo = useCallback(() => {
    primeAudioOnUserGesture();
    cancelSpokenAlerts('demo');
    clearScheduledTimers();

    const newRunId = Date.now();
    runIdRef.current = newRunId;
    sessionEventIdsRef.current = [];
    setStatus('running');
    scheduleStep(0, SCRIPTED_DEMO_SEQUENCE[0].delayMs, newRunId);
  }, [clearScheduledTimers, scheduleStep]);

  const pauseDemo = useCallback(() => {
    if (status !== 'running') return;
    const remaining = Math.max(500, stepDeadlineRef.current - Date.now());
    remainingMsRef.current = remaining;
    clearScheduledTimers();
    setStatus('paused');
  }, [clearScheduledTimers, status]);

  const resumeDemo = useCallback(() => {
    if (status !== 'paused') return;
    primeAudioOnUserGesture();
    setStatus('running');
    const delay =
      remainingMsRef.current > 0
        ? remainingMsRef.current
        : SCRIPTED_DEMO_SEQUENCE[stepIndexRef.current]?.delayMs ?? 3000;
    scheduleStep(stepIndexRef.current, delay, runIdRef.current);
  }, [scheduleStep, status]);

  const stopDemo = useCallback(() => {
    clearScheduledTimers();
    cancelSpokenAlerts('demo');
    runIdRef.current += 1;
    setSecondsUntilNext(null);
    setStatus('idle');
    setCurrentStepIndex(0);
    stepIndexRef.current = 0;
  }, [clearScheduledTimers]);

  const replayDemo = useCallback(
    (keepPreviousInHistory = false) => {
      primeAudioOnUserGesture();
      cancelSpokenAlerts('demo');
      clearScheduledTimers();

      if (!keepPreviousInHistory && sessionEventIdsRef.current.length > 0) {
        onRemoveEventsByIds(sessionEventIdsRef.current);
      }

      const newRunId = Date.now();
      runIdRef.current = newRunId;
      sessionEventIdsRef.current = [];
      setStatus('running');
      scheduleStep(0, SCRIPTED_DEMO_SEQUENCE[0].delayMs, newRunId);
    },
    [clearScheduledTimers, onRemoveEventsByIds, scheduleStep]
  );

  const repeatLastAlert = useCallback(() => {
    primeAudioOnUserGesture();

    let target = lastAlert;
    if (!target) {
      const demoOnly = events.filter((e) => e.source === 'demo');
      if (demoOnly.length > 0) {
        const sorted = [...demoOnly].sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        const newest = sorted[0];
        target = {
          alertKey: `repeat-${newest.id}-${Date.now()}`,
          event: newest,
          spokenMessage: buildSpokenAlertMessage(
            newest,
            settingsRef.current.language
          ),
        };
      }
    }

    if (!target) {
      return false;
    }

    const localizedSpokenMessage = buildSpokenAlertMessage(
      target.event,
      settingsRef.current.language
    );

    const repeatPayload: ActiveDemoAlert = {
      ...target,
      spokenMessage: localizedSpokenMessage,
      alertKey: `repeat-${target.event.id}-${Date.now()}`,
    };
    setLastAlert(repeatPayload);
    showAlertBanner(repeatPayload);

    if (settingsRef.current.soundNotificationTone) {
      void playNotificationTone(target.event.priority);
    }

    if (
      settingsRef.current.spokenAlertsEnabled &&
      !settingsRef.current.muteVoiceAlerts
    ) {
      enqueueSpokenAlert(localizedSpokenMessage, {
        muted: false,
        eventId: target.event.id,
        category: target.event.soundType,
        priority: target.event.priority,
        language: settingsRef.current.language,
        rate: settingsRef.current.speechRate,
        volume: settingsRef.current.speechVolume,
        isRepeat: true,
        onFallback: (reason) => setSpeechNotice(reason),
      });
    }

    return true;
  }, [events, lastAlert, showAlertBanner]);

  // Cancel pending speech immediately if user mutes or disables spoken alerts
  useEffect(() => {
    if (!settings.spokenAlertsEnabled || settings.muteVoiceAlerts) {
      cancelSpokenAlerts('demo');
    }
  }, [settings.muteVoiceAlerts, settings.spokenAlertsEnabled]);

  // Clean up timers & demo speech on unmount
  useEffect(() => {
    return () => {
      clearScheduledTimers();
      clearBannerTimer();
      cancelSpokenAlerts('demo');
    };
  }, [clearBannerTimer, clearScheduledTimers]);

  return {
    status,
    currentStepIndex,
    totalSteps: SCRIPTED_DEMO_SEQUENCE.length,
    secondsUntilNext,
    activeAlert,
    lastAlert,
    speechNotice,
    startDemo,
    pauseDemo,
    resumeDemo,
    stopDemo,
    replayDemo,
    repeatLastAlert,
    dismissActiveAlert,
  };
}
