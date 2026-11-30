export type PageId =
  | 'overview'
  | 'live-radar'
  | 'sound-timeline'
  | 'ask-sonora'
  | 'settings';

export type PriorityLevel = 'high' | 'medium' | 'low';

export type SoundCategory =
  | 'Vehicle Horn'
  | 'Emergency Siren'
  | 'Siren'
  | 'Alarm'
  | 'Doorbell'
  | 'Knocking'
  | 'Knock'
  | 'Dog Bark'
  | 'Glass Breaking'
  | 'Public Announcement'
  | 'Other Recognised Sound';

export type EventSource = 'demo' | 'microphone';

export type SpeechSource = EventSource | 'assistant';

export type SpeechActivationState =
  | 'uninitialized'
  | 'ready'
  | 'gesture_required'
  | 'unavailable'
  | 'error';

export interface SupportingModelLabel {
  label: string;
  score: number;
}

export type SpeechDeliveryStatus =
  | 'pending'
  | 'spoken'
  | 'muted'
  | 'speech_unavailable'
  | 'speech_failed'
  | 'cancelled';

export type BrowserNotificationDeliveryStatus =
  | 'not_requested'
  | 'disabled'
  | 'sent'
  | 'permission_denied'
  | 'unsupported'
  | 'failed';

export type AlertDeliveryStatus =
  | 'detected'
  | 'spoken'
  | 'muted'
  | 'speech_unavailable'
  | 'speech_failed'
  | 'notification_permission_denied';

export interface SoundEvent {
  id: string;
  soundType: SoundCategory;
  timestamp: string; // ISO 8601 string
  confidence: number; // 0-100 integer display percentage (derived from rawModelScore for mic events)
  priority: PriorityLevel;
  description: string;
  source: EventSource;
  originalModelLabel?: string; // Exact YAMNet label used for the event's raw score
  rawModelScore?: number; // Exact raw 0-1 score from YAMNet (never overwritten or averaged)
  modelScore?: number; // Backward-compatible alias kept equal to rawModelScore
  confirmationStatus?: 'confirmed';
  detectionStatus?: 'confirmed';
  confirmationScore?: number; // Separate multi-window average 0-1 score, set only when >1 window contributed
  confirmationWindowCount?: number;
  scoreCalculationMethod?: string;
  supportingLabels?: SupportingModelLabel[];
  // Stage 4 Alert Engine delivery metadata
  spokenMessage?: string;
  speechStatus?: SpeechDeliveryStatus;
  notificationStatus?: BrowserNotificationDeliveryStatus;
  alertStatus?: AlertDeliveryStatus;
  // Stage 5 Environmental Memory optional user label/note
  userNote?: string;
}

export interface AlertRecord {
  eventId: string;
  soundType: SoundCategory;
  timestamp: string;
  confidence: number;
  rawModelScore?: number;
  originalModelLabel?: string;
  priority: PriorityLevel;
  description: string;
  source: EventSource;
  spokenMessage: string;
  speechStatus: SpeechDeliveryStatus;
  speechError?: string;
  notificationStatus: BrowserNotificationDeliveryStatus;
  alertStatus: AlertDeliveryStatus;
}

export type EventDispatchStatus = 'not_triggered' | 'sent' | 'failed';

export interface LastSpokenAlertInfo {
  message: string;
  timestampIso: string;
}

export type DiagnosticStage =
  | 'microphone'
  | 'classifier'
  | 'confirmation'
  | 'dispatch'
  | 'alert_engine'
  | 'speech_queue'
  | 'speech_synthesis';

export interface DiagnosticLogEntry {
  id: string;
  timestampIso: string;
  stage: DiagnosticStage;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface ScriptedDemoStep {
  stepKey: string;
  soundType: SoundCategory;
  priority: PriorityLevel;
  confidence: number;
  spokenMessage: string;
  description: string;
  delayMs: number;
}

export type DemoEngineStatus = 'idle' | 'running' | 'paused' | 'completed';

export type MicrophoneStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'stopping'
  | 'denied'
  | 'unavailable'
  | 'unsupported'
  | 'error';

export type LiveRadarMode = 'microphone' | 'demo';

export type ModelLoaderState =
  | 'NOT_INITIALISED'
  | 'LOADING'
  | 'READY'
  | 'FAILED'
  | 'DISPOSING'
  | 'DISPOSED';

export type ClassificationStatus =
  | 'idle'
  | 'waiting_for_model'
  | 'classifying'
  | 'worklet_unavailable'
  | 'error';

export type DetectionEvidenceState =
  | 'MODEL PREDICTION'
  | 'CANDIDATE DETECTION'
  | 'CONFIRMED DETECTION'
  | 'UNCERTAIN DETECTION';

export type MappedDisplayCategory =
  | SoundCategory
  | 'Uncertain animal sound'
  | 'Uncertain sound'
  | 'Background / Ignored';

export interface RawModelCategoryPrediction {
  label: string;
  displayName: string;
  score: number;
  index: number;
}

export interface LatestClassificationSnapshot {
  timestampIso: string;
  rawTopLabel: string | null;
  rawTopScore: number;
  matchedModelLabel: string | null;
  matchedModelScore: number | null;
  topPredictions: RawModelCategoryPrediction[];
  mappedCategory: MappedDisplayCategory | null;
  evidenceState: DetectionEvidenceState | 'IGNORED';
  uncertainReason: string | null;
  confirmationScore: number | null;
  supportingWindowCount: number;
  lastConfirmedEventTimestampIso: string | null;
  sampleRate: number;
  windowDurationMs: number;
  rmsEnergy: number;
}

export interface AudioConstraintsConfig {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

export interface AudioCaptureDeviceInfo {
  inputAvailable: boolean;
  deviceLabel: string | null;
  sampleRate: number | null;
  channelCount: number | null;
  trackState: string | null;
  constraintsApplied: AudioConstraintsConfig;
}

export type ThemeMode = 'dark' | 'light';

export type LanguageOption = 'English' | 'Hindi' | 'Kannada';

export type LocaleCode = 'en-IN' | 'hi-IN' | 'kn-IN';

export type VoiceRecognitionState =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'processing'
  | 'success'
  | 'no_speech'
  | 'permission_denied'
  | 'unsupported'
  | 'network_error'
  | 'error'
  | 'cancelled';

export type AssistantTtsState =
  | 'idle'
  | 'queued'
  | 'speaking'
  | 'completed'
  | 'cancelled'
  | 'failed'
  | 'voice_unavailable';

export type MonitoringPausedReason = null | 'user_paused' | 'voice_input';

export type VoiceCommandIntent =
  | 'start_monitoring'
  | 'stop_monitoring'
  | 'pause_monitoring'
  | 'resume_monitoring'
  | 'status_check'
  | 'mute_alerts'
  | 'unmute_alerts'
  | 'repeat_last_alert'
  | 'repeat_last_response'
  | 'stop_speaking'
  | 'last_alert_info'
  | 'ambiguous_stop'
  | 'ambiguous_start'
  | 'ambiguous_mute'
  | 'memory_query';

export interface AppSettings {
  accessibilityMode: boolean;
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  language: LanguageOption;
  spokenAlertsEnabled: boolean;
  speakQueryAnswers: boolean;
  muteVoiceAlerts: boolean;
  speechRate: number;
  speechVolume: number;
  soundNotificationTone: boolean;
  browserNotifications: boolean;
  audioInput: AudioConstraintsConfig;
  alerts: {
    highPriority: boolean;
    mediumPriority: boolean;
    lowPriority: boolean;
    vibration: boolean;
  };
  theme: ThemeMode;
}

export interface QueryHistoryItem {
  id: string;
  question: string;
  answer: string;
  matchedEventIds: string[];
  timestamp: string;
  intent?: VoiceCommandIntent;
  language?: LanguageOption;
  inputMethod?: 'voice' | 'text' | 'suggestion';
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning';
}

export const SOUND_CATEGORIES: SoundCategory[] = [
  'Vehicle Horn',
  'Emergency Siren',
  'Siren',
  'Alarm',
  'Doorbell',
  'Knocking',
  'Knock',
  'Dog Bark',
  'Glass Breaking',
  'Public Announcement',
  'Other Recognised Sound',
];

export const TARGET_RECOGNITION_CATEGORIES: SoundCategory[] = [
  'Vehicle Horn',
  'Emergency Siren',
  'Doorbell',
  'Dog Bark',
  'Alarm',
  'Knocking',
  'Glass Breaking',
  'Other Recognised Sound',
];

export const DEFAULT_SETTINGS: AppSettings = {
  accessibilityMode: false,
  largeText: false,
  highContrast: false,
  reducedMotion: false,
  language: 'English',
  spokenAlertsEnabled: true,
  speakQueryAnswers: true,
  muteVoiceAlerts: false,
  speechRate: 1.0,
  speechVolume: 0.95,
  soundNotificationTone: true,
  browserNotifications: false,
  audioInput: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
  alerts: {
    highPriority: true,
    mediumPriority: true,
    lowPriority: true,
    vibration: true,
  },
  theme: 'dark',
};
