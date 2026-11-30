import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Database,
  Globe,
  History,
  MessageSquareText,
  Mic,
  MicOff,
  PauseCircle,
  Play,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { EventCard } from '../components/EventCard';
import { Modal } from '../components/Modal';
import { AcousticWaveformBar } from '../components/SoundRadar';
import {
  AssistantActionResult,
  executeAssistantInput,
} from '../services/assistantResponseService';
import {
  checkLanguageSpeechSupport,
  getLocalizedStrings,
} from '../services/languageService';
import { isWebSpeechSupported, speechService } from '../services/speechService';
import {
  isVoiceRecognitionSupported,
  VoiceQuerySession,
} from '../services/voiceQueryService';
import {
  AlertRecord,
  AppSettings,
  AssistantTtsState,
  MicrophoneStatus,
  MonitoringPausedReason,
  QueryHistoryItem,
  SoundEvent,
  VoiceRecognitionState,
} from '../types/sonora';
import { primeAudioOnUserGesture } from '../utils/demoAudio';
import { formatEventTime } from '../utils/soundHelpers';

interface AskSonoraProps {
  events: SoundEvent[];
  settings: AppSettings;
  queryHistory: QueryHistoryItem[];
  isSpeaking: boolean;
  micStatus: MicrophoneStatus;
  monitoringPausedReason: MonitoringPausedReason;
  latestAlert: AlertRecord | null;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onRecordQuery: (item: QueryHistoryItem) => void;
  onClearQueryHistory: () => void;
  onRepeatLastAlert: () => boolean;
  onStartMonitoring: () => Promise<AssistantActionResult>;
  onStopMonitoring: () => Promise<void>;
  onPauseMonitoring: () => Promise<void>;
  onResumeMonitoring: () => Promise<AssistantActionResult>;
  onBeginVoiceCoordination: () => Promise<{ pausedMonitoring: boolean }>;
  onFinishVoiceCoordination: (opts: {
    preventsMonitoringAutoResume: boolean;
  }) => Promise<{
    attemptedResume: boolean;
    resumedOk: boolean;
    errorMessage?: string;
  }>;
  onInspectEvent: (event: SoundEvent) => void;
}

export function AskSonora({
  events,
  settings,
  queryHistory,
  isSpeaking,
  micStatus,
  monitoringPausedReason,
  latestAlert,
  onUpdateSettings,
  onRecordQuery,
  onClearQueryHistory,
  onRepeatLastAlert,
  onStartMonitoring,
  onStopMonitoring,
  onPauseMonitoring,
  onResumeMonitoring,
  onBeginVoiceCoordination,
  onFinishVoiceCoordination,
  onInspectEvent,
}: AskSonoraProps) {
  const strings = getLocalizedStrings(settings.language);
  const voiceSupported = isVoiceRecognitionSupported();
  const speechOutputSupported = isWebSpeechSupported();

  const [customInput, setCustomInput] = useState('');
  const [inputError, setInputError] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const [recognitionState, setRecognitionState] =
    useState<VoiceRecognitionState>(voiceSupported ? 'idle' : 'unsupported');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastRecognizedText, setLastRecognizedText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [coordinationNotice, setCoordinationNotice] = useState<string | null>(
    null
  );
  const [ttsState, setTtsState] = useState<AssistantTtsState>('idle');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [voiceTriggerCount, setVoiceTriggerCount] = useState(0);

  const [activeTurn, setActiveTurn] = useState<{
    question: string;
    answer: string;
    matchedEventIds: string[];
  } | null>(() =>
    queryHistory[0]
      ? {
          question: queryHistory[0].question,
          answer: queryHistory[0].answer,
          matchedEventIds: queryHistory[0].matchedEventIds ?? [],
        }
      : null
  );

  const resolvedMatchedEvents = useMemo(() => {
    if (!activeTurn || activeTurn.matchedEventIds.length === 0) {
      return [];
    }
    const byId = new Map(events.map((e) => [e.id, e]));
    return activeTurn.matchedEventIds
      .map((id) => byId.get(id))
      .filter((e): e is SoundEvent => Boolean(e));
  }, [activeTurn, events]);

  const voiceSessionRef = useRef<VoiceQuerySession | null>(null);
  if (!voiceSessionRef.current) {
    voiceSessionRef.current = new VoiceQuerySession();
  }

  const executedThisSessionRef = useRef(false);
  const lastAssistantResponseRef = useRef<string | null>(
    queryHistory[0]?.answer ?? null
  );
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const micStatusRef = useRef(micStatus);
  micStatusRef.current = micStatus;
  const pausedReasonRef = useRef(monitoringPausedReason);
  pausedReasonRef.current = monitoringPausedReason;
  const latestAlertRef = useRef(latestAlert);
  latestAlertRef.current = latestAlert;

  // Keep local recognition state synced when browser lacks API
  useEffect(() => {
    if (!voiceSupported) {
      setRecognitionState('unsupported');
    } else if (recognitionState === 'unsupported') {
      setRecognitionState('idle');
    }
  }, [recognitionState, voiceSupported]);

  // Clean up on unmount: cancel active voice recognition & stop assistant speech (never stops monitoring!)
  useEffect(() => {
    const session = voiceSessionRef.current;
    return () => {
      if (session?.isActive()) {
        session.cancel();
      }
      speechService.stopAll('assistant');
    };
  }, []);

  const langSupport = useMemo(
    () =>
      checkLanguageSpeechSupport(
        settings.language,
        speechService.getVoices(),
        voiceSupported,
        speechOutputSupported
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.language, voiceSupported, speechOutputSupported, voiceTriggerCount]
  );

  const speakAssistantReply = (
    text: string,
    turnId: string,
    isConfirmation = false,
    forceSpeak = false
  ) => {
    const current = settingsRef.current;
    if (
      !forceSpeak &&
      (!current.speakQueryAnswers ||
        !current.spokenAlertsEnabled ||
        current.muteVoiceAlerts)
    ) {
      return;
    }
    if (forceSpeak && current.muteVoiceAlerts) {
      setSpeechNotice(
        current.language === 'Hindi'
          ? 'स्पोकन अलर्ट म्यूट हैं। बोलकर सुनने के लिए अनम्यूट करें।'
          : current.language === 'Kannada'
          ? 'ಧ್ವನಿ ಎಚ್ಚರಿಕೆಗಳು ಮ್ಯೂಟ್ ಆಗಿವೆ. ಕೇಳಲು ಅನ್‌ಮ್ಯೂಟ್ ಮಾಡಿ.'
          : 'Spoken audio is currently muted. Unmute spoken alerts to hear playback.'
      );
      return;
    }
    if (!speechOutputSupported) {
      setTtsState('voice_unavailable');
      setSpeechNotice(langSupport.ttsNotice);
      return;
    }

    setSpeechNotice(null);
    const result = speechService.enqueue({
      eventId: turnId,
      category: isConfirmation ? 'AssistantConfirm' : 'AssistantAnswer',
      text,
      priority: isConfirmation ? 'low' : 'medium',
      source: 'assistant',
      language: current.language,
      rate: current.speechRate,
      volume: current.speechVolume,
      isRepeat: true,
      isConfirmation,
      onTtsStateChange: (nextState, reason) => {
        setTtsState(nextState);
        if (reason && (nextState === 'voice_unavailable' || nextState === 'failed')) {
          setSpeechNotice(reason);
        }
      },
    });

    if (result === 'unavailable') {
      setTtsState('voice_unavailable');
    }
  };

  const runAssistantInput = async (
    rawText: string,
    inputMethod: 'voice' | 'text' | 'suggestion',
    isVoiceCoordinated = false
  ): Promise<boolean> => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setInputError(strings.ask.emptyInputError);
      return false;
    }

    setInputError('');
    setVoiceError(null);
    primeAudioOnUserGesture();

    const result = await executeAssistantInput(trimmed, {
      events: eventsRef.current,
      settings: settingsRef.current,
      getMonitoringSnapshot: () => ({
        micStatus: micStatusRef.current,
        pausedReason: pausedReasonRef.current,
        wasActiveBeforeVoice: isVoiceCoordinated,
        alertsMuted: settingsRef.current.muteVoiceAlerts,
        spokenAlertsEnabled: settingsRef.current.spokenAlertsEnabled,
        latestAlert: latestAlertRef.current,
        lastAssistantResponse: lastAssistantResponseRef.current,
      }),
      startMonitoring: onStartMonitoring,
      stopMonitoring: onStopMonitoring,
      pauseMonitoring: onPauseMonitoring,
      resumeMonitoring: onResumeMonitoring,
      setAlertsMuted: (muted) => {
        onUpdateSettings((prev) => ({
          ...prev,
          muteVoiceAlerts: muted,
          spokenAlertsEnabled: muted ? prev.spokenAlertsEnabled : true,
        }));
      },
      repeatLastAlert: onRepeatLastAlert,
      repeatLastResponse: () => {
        const prev = lastAssistantResponseRef.current;
        if (!prev) return false;
        speakAssistantReply(prev, `repeat-resp-${Date.now()}`, false, true);
        return true;
      },
      stopSpeaking: () => {
        speechService.stopAll();
        setTtsState('cancelled');
      },
    });

    lastAssistantResponseRef.current = result.answer;
    setActiveTurn({
      question: trimmed,
      answer: result.answer,
      matchedEventIds: result.matchedEvents.map((e) => e.id),
    });

    const queryId = `query-${Date.now()}`;
    onRecordQuery({
      id: queryId,
      question: trimmed,
      answer: result.answer,
      matchedEventIds: result.matchedEvents.map((e) => e.id),
      timestamp: new Date().toISOString(),
      intent: result.intent,
      language: settingsRef.current.language,
      inputMethod,
    });

    if (result.shouldSpeak) {
      speakAssistantReply(result.answer, queryId, result.isConfirmation, false);
    }

    return result.preventsMonitoringAutoResume;
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const submitted = customInput;
    if (submitted.trim()) {
      setCustomInput('');
    }
    await runAssistantInput(submitted, 'text', false);
  };

  const handleStartOrStopVoice = async () => {
    const session = voiceSessionRef.current;
    if (!session) return;

    if (session.isActive()) {
      session.stop();
      return;
    }

    if (!voiceSupported) {
      setRecognitionState('unsupported');
      setVoiceError(langSupport.recognitionNotice);
      return;
    }

    primeAudioOnUserGesture();
    speechService.stopAll('assistant');
    setVoiceError(null);
    setInterimTranscript('');
    setCoordinationNotice(null);
    executedThisSessionRef.current = false;

    const coord = await onBeginVoiceCoordination();
    if (coord.pausedMonitoring) {
      setCoordinationNotice(strings.ask.monitoringPausedForVoiceNotice);
    }

    setVoiceTriggerCount((c) => c + 1);

    session.start({
      language: settingsRef.current.language,
      onStateChange: (nextState, detail) => {
        setRecognitionState(nextState);
        if (
          detail &&
          (nextState === 'no_speech' ||
            nextState === 'permission_denied' ||
            nextState === 'unsupported' ||
            nextState === 'network_error' ||
            nextState === 'error')
        ) {
          setVoiceError(detail);
        }
      },
      onInterimTranscript: (text) => {
        setInterimTranscript(text);
      },
      onFinalTranscript: (text) => {
        executedThisSessionRef.current = true;
        setInterimTranscript('');
        setLastRecognizedText(text);
        setCustomInput(text);
        void runAssistantInput(text, 'voice', coord.pausedMonitoring).then(
          async (preventsResume) => {
            const finish = await onFinishVoiceCoordination({
              preventsMonitoringAutoResume: preventsResume,
            });
            if (finish.attemptedResume) {
              setCoordinationNotice(
                finish.resumedOk
                  ? null
                  : finish.errorMessage ??
                      'Could not automatically resume environmental monitoring.'
              );
            } else if (preventsResume) {
              setCoordinationNotice(null);
            }
          }
        );
      },
      onError: (message, errState) => {
        setInterimTranscript('');
        setRecognitionState(errState);
        setVoiceError(message);
      },
      onEnd: () => {
        if (!executedThisSessionRef.current) {
          void onFinishVoiceCoordination({
            preventsMonitoringAutoResume: false,
          }).then((finish) => {
            if (finish.attemptedResume) {
              setCoordinationNotice(
                finish.resumedOk
                  ? null
                  : finish.errorMessage ??
                      'Could not automatically resume environmental monitoring.'
              );
            }
          });
        }
      },
    });
  };

  const handleCancelVoice = () => {
    const session = voiceSessionRef.current;
    if (!session) return;
    session.cancel();
    setInterimTranscript('');
  };

  const handleRepeatResponse = () => {
    if (!activeTurn) return;
    primeAudioOnUserGesture();
    speakAssistantReply(
      activeTurn.answer,
      `repeat-${Date.now()}`,
      false,
      true
    );
  };

  const handleStopSpeaking = () => {
    speechService.stopAll();
    setTtsState('cancelled');
  };

  const isListeningNow =
    recognitionState === 'starting' || recognitionState === 'listening';
  const isProcessingNow = recognitionState === 'processing';

  const statusToneColor =
    isListeningNow || recognitionState === 'success'
      ? 'var(--accent-primary)'
      : isProcessingNow
      ? 'var(--accent-secondary)'
      : recognitionState === 'permission_denied' ||
        recognitionState === 'network_error' ||
        recognitionState === 'error'
      ? 'var(--priority-high)'
      : recognitionState === 'no_speech' || recognitionState === 'unsupported'
      ? 'var(--priority-medium)'
      : 'var(--text-muted)';

  return (
    <div className="space-y-8">
      {/* Header */}
      <header
        className="border-b pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <h1
            className="text-2xl sm:text-[28px] font-bold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {strings.ask.heading}
          </h1>
          <p
            className="mt-1 text-sm sm:text-base"
            style={{ color: 'var(--text-secondary)' }}
          >
            {strings.ask.subtitle}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.speakQueryAnswers}
          onClick={() =>
            onUpdateSettings((prev) => ({
              ...prev,
              speakQueryAnswers: !prev.speakQueryAnswers,
            }))
          }
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer self-start sm:self-auto"
          style={{
            backgroundColor: settings.speakQueryAnswers
              ? 'var(--accent-primary-soft)'
              : 'var(--bg-card)',
            borderColor: settings.speakQueryAnswers
              ? 'var(--accent-primary)'
              : 'var(--border-subtle)',
            color: settings.speakQueryAnswers
              ? 'var(--accent-primary)'
              : 'var(--text-secondary)',
          }}
        >
          <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {strings.ask.speakAnswersLabel}:{' '}
            {settings.speakQueryAnswers ? strings.ask.on : strings.ask.off}
          </span>
        </button>
      </header>

      {/* Environmental Monitoring Coordination Status Banner */}
      {(micStatus === 'active' ||
        monitoringPausedReason === 'voice_input' ||
        monitoringPausedReason === 'user_paused' ||
        coordinationNotice) && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor:
              monitoringPausedReason === 'voice_input' ||
              monitoringPausedReason === 'user_paused'
                ? 'var(--priority-medium-soft)'
                : 'var(--accent-primary-soft)',
            borderColor:
              monitoringPausedReason === 'voice_input' ||
              monitoringPausedReason === 'user_paused'
                ? 'var(--priority-medium)'
                : 'var(--accent-primary)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {monitoringPausedReason ? (
              <PauseCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium">
              {coordinationNotice
                ? coordinationNotice
                : monitoringPausedReason === 'voice_input'
                ? strings.ask.monitoringPausedForVoiceNotice
                : monitoringPausedReason === 'user_paused'
                ? strings.ask.monitoringPausedByUserNotice
                : strings.ask.monitoringActiveNotice}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {monitoringPausedReason === 'user_paused' && (
              <button
                type="button"
                onClick={() => void onResumeMonitoring()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Play className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{strings.ask.resumeMonitoringQuick}</span>
              </button>
            )}
            {micStatus === 'active' && (
              <button
                type="button"
                onClick={() => void onStopMonitoring()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--priority-high)',
                  color: 'var(--priority-high)',
                }}
              >
                <Square className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{strings.ask.stopMonitoringQuick}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Voice-First Assistant Panel */}
      <section
        aria-labelledby="voice-interface-heading"
        className="sonora-surface rounded-lg border p-6 sm:p-8"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: isListeningNow
            ? 'var(--accent-primary)'
            : 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => void handleStartOrStopVoice()}
              disabled={!voiceSupported}
              aria-pressed={isListeningNow}
              aria-label={
                isListeningNow
                  ? strings.ask.stopVoiceButton
                  : strings.ask.startVoiceButton
              }
              className="w-16 h-16 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              style={{
                backgroundColor: isListeningNow
                  ? 'var(--accent-primary)'
                  : 'var(--bg-elevated)',
                borderColor: isListeningNow
                  ? 'var(--accent-primary)'
                  : 'var(--border-strong)',
                color: isListeningNow
                  ? 'var(--accent-primary-fg)'
                  : 'var(--accent-primary)',
              }}
            >
              {voiceSupported ? (
                <Mic className="w-7 h-7" aria-hidden="true" />
              ) : (
                <MicOff className="w-7 h-7" aria-hidden="true" />
              )}
            </button>

            <div className="space-y-2.5 min-w-0 flex-1">
              {/* Explicit Recognition & TTS State Badges */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className="font-semibold px-2.5 py-0.5 rounded border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: statusToneColor,
                    color: statusToneColor,
                  }}
                >
                  {strings.ask.recognitionStateLabels[recognitionState]}
                </span>

                <span
                  className="font-medium px-2.5 py-0.5 rounded border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color:
                      ttsState === 'speaking'
                        ? 'var(--accent-primary)'
                        : ttsState === 'voice_unavailable' || ttsState === 'failed'
                        ? 'var(--priority-medium)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {strings.ask.ttsStateLabels[ttsState]}
                </span>

                <span
                  className="inline-flex items-center gap-1 font-mono-tabular px-2 py-0.5 rounded border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{langSupport.locale}</span>
                </span>
              </div>

              <h2
                id="voice-interface-heading"
                className="text-lg font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {isListeningNow
                  ? strings.ask.voiceListeningHeading
                  : isProcessingNow
                  ? strings.ask.voiceProcessingHeading
                  : strings.ask.voiceReadyHeading}
              </h2>

              <p
                className="text-sm leading-relaxed max-w-2xl"
                style={{ color: 'var(--text-secondary)' }}
              >
                {strings.ask.descriptionText}
              </p>

              {/* Honest Language & Speech Support Notice */}
              {(settings.language !== 'English' ||
                !voiceSupported ||
                !langSupport.ttsVoiceAvailable) && (
                <div
                  className="text-xs leading-relaxed px-3 py-2 rounded-md border flex items-start gap-2"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <AlertCircle
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: 'var(--priority-medium)' }}
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <p>{langSupport.recognitionNotice}</p>
                    {langSupport.ttsNotice && <p>{langSupport.ttsNotice}</p>}
                  </div>
                </div>
              )}

              {/* Live Interim or Final Recognized Transcript */}
              {(interimTranscript || lastRecognizedText) && (
                <div
                  role="status"
                  aria-live="polite"
                  className="text-xs px-3 py-2 rounded-md border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: interimTranscript
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="font-semibold"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {interimTranscript
                      ? `${strings.ask.interimLabel}: `
                      : `${strings.ask.recognizedLabel}: `}
                  </span>
                  <span>“{interimTranscript || lastRecognizedText}”</span>
                </div>
              )}

              <div className="pt-1">
                <AcousticWaveformBar active={isListeningNow} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleStartOrStopVoice()}
              disabled={!voiceSupported}
              aria-disabled={!voiceSupported}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border text-sm font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              style={{
                backgroundColor: isListeningNow
                  ? 'var(--priority-high)'
                  : 'var(--accent-primary)',
                borderColor: isListeningNow
                  ? 'var(--priority-high)'
                  : 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              {isListeningNow ? (
                <>
                  <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{strings.ask.stopVoiceButton}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{strings.ask.startVoiceButton}</span>
                </>
              )}
            </button>

            {isListeningNow && (
              <button
                type="button"
                onClick={handleCancelVoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-lg border text-sm font-medium whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{strings.ask.cancelVoiceButton}</span>
              </button>
            )}

            {(isSpeaking || ttsState === 'speaking' || ttsState === 'queued') && (
              <button
                type="button"
                onClick={handleStopSpeaking}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border text-sm font-semibold whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--priority-high)',
                  color: 'var(--priority-high)',
                }}
              >
                <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{strings.ask.stopSpeakingButton}</span>
              </button>
            )}
          </div>
        </div>

        {voiceError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--priority-medium-soft)',
              borderColor: 'var(--priority-medium)',
              color: 'var(--text-primary)',
            }}
          >
            {voiceError}
          </div>
        )}

        {speechNotice && (
          <div
            role="status"
            className="mt-4 rounded-lg border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {speechNotice}
          </div>
        )}

        {/* Typed Text Fallback / Direct Command & Query Form */}
        <form
          onSubmit={(e) => void handleFormSubmit(e)}
          className="mt-6 pt-6 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
          noValidate
        >
          <label
            htmlFor="sonora-demo-query-input"
            className="block text-xs font-medium mb-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            {strings.ask.typedLabel}
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="sonora-demo-query-input"
              type="text"
              value={customInput}
              onChange={(e) => {
                setCustomInput(e.target.value);
                if (inputError) setInputError('');
              }}
              placeholder={strings.ask.typedPlaceholder}
              aria-invalid={Boolean(inputError)}
              aria-describedby={inputError ? 'sonora-query-error' : undefined}
              className="flex-1 px-3.5 py-2.5 rounded-lg border text-sm"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: inputError
                  ? 'var(--priority-high)'
                  : 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{strings.ask.sendButton}</span>
            </button>
          </div>
          {inputError && (
            <p
              id="sonora-query-error"
              role="alert"
              className="mt-1.5 text-xs font-medium"
              style={{ color: 'var(--priority-high)' }}
            >
              {inputError}
            </p>
          )}
        </form>
      </section>

      {/* Suggested Commands & Questions */}
      <section aria-labelledby="suggested-questions-heading" className="space-y-3">
        <h2
          id="suggested-questions-heading"
          className="text-sm font-semibold"
          style={{ color: 'var(--text-primary)' }}
        >
          {strings.ask.suggestedHeading}
        </h2>
        <div className="flex flex-wrap gap-2">
          {strings.ask.suggestedPrompts.map((question) => {
            const isActive = activeTurn?.question === question;
            return (
              <button
                key={question}
                type="button"
                onClick={() => void runAssistantInput(question, 'suggestion', false)}
                className="px-4 py-2.5 rounded-lg border text-sm font-medium text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: isActive
                    ? 'var(--accent-primary-soft)'
                    : 'var(--bg-card)',
                  borderColor: isActive
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                  color: isActive
                    ? 'var(--accent-primary)'
                    : 'var(--text-primary)',
                }}
              >
                {question}
              </button>
            );
          })}
        </div>
      </section>

      {/* Assistant Response Area */}
      {activeTurn && (
        <section
          aria-labelledby="demo-response-heading"
          aria-live="polite"
          className="sonora-surface rounded-lg border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div
            className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div
              className="flex items-center gap-2 text-xs font-semibold"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{strings.ask.responseBannerLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRepeatResponse}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{strings.ask.repeatResponseButton}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  primeAudioOnUserGesture();
                  onRepeatLastAlert();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{strings.ask.repeatLastAlertButton}</span>
              </button>

              {(isSpeaking || ttsState === 'speaking' || ttsState === 'queued') && (
                <button
                  type="button"
                  onClick={handleStopSpeaking}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--priority-high)',
                    color: 'var(--priority-high)',
                  }}
                >
                  <Square className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{strings.ask.stopSpeakingButton}</span>
                </button>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <MessageSquareText
                className="w-5 h-5 mt-0.5 shrink-0"
                style={{ color: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <h2
                  id="demo-response-heading"
                  className="text-base font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  “{activeTurn.question}”
                </h2>
                <p
                  className="text-sm sm:text-base leading-relaxed"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeTurn.answer}
                </p>
              </div>
            </div>

            {resolvedMatchedEvents.length > 0 && (
              <div
                className="pt-4 border-t space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <p
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {strings.ask.matchedRecordsLabel} ({resolvedMatchedEvents.length})
                </p>
                <div
                  className="rounded-lg border divide-y overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {resolvedMatchedEvents.map((evt) => (
                    <div
                      key={evt.id}
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <EventCard
                        event={evt}
                        onSelect={onInspectEvent}
                        compact
                        variant="row"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Conversation History (Strictly Separate from Environmental Memory) */}
      <section aria-labelledby="recent-questions-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <History
              className="w-4 h-4"
              style={{ color: 'var(--text-secondary)' }}
              aria-hidden="true"
            />
            <h2
              id="recent-questions-heading"
              className="text-sm font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {strings.ask.historyHeading}
            </h2>
          </div>

          {queryHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              style={{ color: 'var(--priority-high)' }}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{strings.ask.clearHistoryButton}</span>
            </button>
          )}
        </div>

        {queryHistory.length === 0 ? (
          <div
            className="sonora-surface rounded-lg border p-5 text-sm"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {strings.ask.emptyHistoryText}
          </div>
        ) : (
          <div
            className="sonora-surface rounded-lg border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {queryHistory.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  lastAssistantResponseRef.current = item.answer;
                  setActiveTurn({
                    question: item.question,
                    answer: item.answer,
                    matchedEventIds: item.matchedEventIds ?? [],
                  });
                  if (
                    settings.speakQueryAnswers &&
                    settings.spokenAlertsEnabled &&
                    !settings.muteVoiceAlerts
                  ) {
                    speakAssistantReply(
                      item.answer,
                      `history-${item.id}-${Date.now()}`,
                      false,
                      false
                    );
                  }
                }}
                className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0">
                  <p
                    className="text-sm font-medium truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {item.question}
                  </p>
                  <p
                    className="text-xs truncate mt-0.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {item.answer}
                  </p>
                </div>
                <span
                  className="text-xs font-mono-tabular shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {formatEventTime(item.timestamp)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Clear Conversation History Modal */}
      <Modal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title={strings.ask.clearHistoryTitle}
        description={strings.ask.clearHistoryDesc}
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="px-4 py-2 rounded-lg border text-sm font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {strings.ask.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                onClearQueryHistory();
                setActiveTurn(null);
                lastAssistantResponseRef.current = null;
                setConfirmClearOpen(false);
              }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: '#DC2626' }}
            >
              {strings.ask.clearHistoryConfirm}
            </button>
          </>
        }
      >
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {strings.ask.clearHistoryDesc}
        </p>
      </Modal>
    </div>
  );
}
