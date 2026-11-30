import { DEFAULT_CATEGORY_PRIORITY_MAP } from '../config/soundRecognitionConfig';
import {
  AlertDeliveryStatus,
  AppSettings,
  BrowserNotificationDeliveryStatus,
  LanguageOption,
  PriorityLevel,
  SoundCategory,
  SoundEvent,
  SpeechDeliveryStatus,
} from '../types/sonora';

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  tag: string;
}

/**
 * Resolves effective product notification priority using configurable defaults.
 * Note: These are assistive notification priorities, not medically or scientifically
 * validated emergency/danger classifications.
 */
export function resolveAlertPriority(
  event: Pick<SoundEvent, 'soundType' | 'priority'>,
  priorityMap: Record<SoundCategory, PriorityLevel> = DEFAULT_CATEGORY_PRIORITY_MAP
): PriorityLevel {
  return priorityMap[event.soundType] ?? event.priority ?? 'low';
}

/**
 * Generates clear, concise spoken alert copy tailored for screen-free listening.
 * Never claims emergency certainty or promotes broad/uncertain predictions into false alarms.
 */
export function buildSpokenAlertMessage(
  event: Pick<SoundEvent, 'soundType' | 'originalModelLabel' | 'source'>,
  language: LanguageOption = 'English'
): string {
  if (language === 'Hindi') {
    const demoPrefix = event.source === 'demo' ? 'डेमो अलर्ट। ' : '';
    switch (event.soundType) {
      case 'Dog Bark':
        return `${demoPrefix}सोनोरा अलर्ट। कुत्ते के भौंकने की आवाज़ पहचानी गई है।`;
      case 'Vehicle Horn':
        return `${demoPrefix}सोनोरा अलर्ट। वाहन का हॉर्न पहचाना गया है।`;
      case 'Doorbell':
        return `${demoPrefix}सोनोरा अलर्ट। डोरबेल की आवाज़ पहचानी गई है।`;
      case 'Knocking':
      case 'Knock':
        return `${demoPrefix}सोनोरा अलर्ट। दरवाज़े पर दस्तक पहचानी गई है।`;
      case 'Glass Breaking':
        return `${demoPrefix}ध्यान दें। काँच टूटने की आवाज़ पहचानी गई है।`;
      case 'Emergency Siren':
      case 'Siren':
        return `${demoPrefix}ध्यान दें। सायरन की आवाज़ पहचानी गई है।`;
      case 'Alarm':
        return `${demoPrefix}ध्यान दें। अलार्म की आवाज़ पहचानी गई है।`;
      case 'Public Announcement':
        return `${demoPrefix}सोनोरा अलर्ट। सार्वजनिक घोषणा पहचानी गई है।`;
      case 'Other Recognised Sound':
      default:
        return `${demoPrefix}सोनोरा ने एक पर्यावरणीय ध्वनि पहचानी है।`;
    }
  }

  if (language === 'Kannada') {
    const demoPrefix = event.source === 'demo' ? 'ಡೆಮೊ ಎಚ್ಚರಿಕೆ. ' : '';
    switch (event.soundType) {
      case 'Dog Bark':
        return `${demoPrefix}ಸೋನೋರಾ ಎಚ್ಚರಿಕೆ. ನಾಯಿ ಬೊಗಳುವ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Vehicle Horn':
        return `${demoPrefix}ಸೋನೋರಾ ಎಚ್ಚರಿಕೆ. ವಾಹನದ ಹಾರ್ನ್ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Doorbell':
        return `${demoPrefix}ಸೋನೋರಾ ಎಚ್ಚರಿಕೆ. ಡೋರ್‌ಬೆಲ್ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Knocking':
      case 'Knock':
        return `${demoPrefix}ಸೋನೋರಾ ಎಚ್ಚರಿಕೆ. ಬಾಗಿಲು ಬಡಿಯುವ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Glass Breaking':
        return `${demoPrefix}ಗಮನಿಸಿ. ಗಾಜು ಒಡೆಯುವ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Emergency Siren':
      case 'Siren':
        return `${demoPrefix}ಗಮನಿಸಿ. ಸೈರನ್ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Alarm':
        return `${demoPrefix}ಗಮನಿಸಿ. ಅಲಾರಾಂ ಶಬ್ದ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Public Announcement':
        return `${demoPrefix}ಸೋನೋರಾ ಎಚ್ಚರಿಕೆ. ಸಾರ್ವಜನಿಕ ಪ್ರಕಟಣೆ ಗುರುತಿಸಲಾಗಿದೆ.`;
      case 'Other Recognised Sound':
      default:
        return `${demoPrefix}ಸೋನೋರಾ ಒಂದು ಪರಿಸರ ಶಬ್ದವನ್ನು ಗುರುತಿಸಿದೆ.`;
    }
  }

  const demoPrefix = event.source === 'demo' ? 'Demo alert. ' : '';
  const rawLabel = (event.originalModelLabel ?? '').toLowerCase();

  switch (event.soundType) {
    case 'Dog Bark':
      return `${demoPrefix}SONORA alert. Dog barking detected.`;
    case 'Vehicle Horn':
      return `${demoPrefix}SONORA alert. Vehicle horn detected.`;
    case 'Doorbell':
      return `${demoPrefix}SONORA alert. Doorbell detected.`;
    case 'Knocking':
    case 'Knock':
      return `${demoPrefix}SONORA alert. Knocking detected.`;
    case 'Glass Breaking':
      return `${demoPrefix}Attention. Glass breaking sound detected.`;
    case 'Emergency Siren':
    case 'Siren':
      return `${demoPrefix}Attention. A siren sound has been detected.`;
    case 'Alarm':
      if (rawLabel.includes('smoke')) {
        return `${demoPrefix}Attention. A smoke alarm sound has been detected.`;
      }
      if (rawLabel.includes('fire')) {
        return `${demoPrefix}Attention. A fire alarm sound has been detected.`;
      }
      return `${demoPrefix}Attention. An alarm sound has been detected.`;
    case 'Public Announcement':
      return `${demoPrefix}SONORA alert. Public announcement detected.`;
    case 'Other Recognised Sound':
      if (event.originalModelLabel) {
        return `${demoPrefix}SONORA alert. ${event.originalModelLabel} detected.`;
      }
      return `${demoPrefix}SONORA detected a possible environmental sound. Identification is uncertain.`;
    default:
      return `${demoPrefix}SONORA detected a possible environmental sound. Identification is uncertain.`;
  }
}

export function isPriorityAlertEnabled(
  priority: PriorityLevel,
  settings: Pick<AppSettings, 'alerts'>
): boolean {
  switch (priority) {
    case 'high':
      return settings.alerts.highPriority;
    case 'medium':
      return settings.alerts.mediumPriority;
    case 'low':
      return settings.alerts.lowPriority;
  }
}

export function buildBrowserNotificationPayload(
  event: Pick<SoundEvent, 'id' | 'soundType' | 'priority' | 'description' | 'source'>
): BrowserNotificationPayload {
  const priorityLabel =
    event.priority === 'high'
      ? 'High'
      : event.priority === 'medium'
      ? 'Medium'
      : 'Low';

  const title =
    event.source === 'demo'
      ? `SONORA (Demo) — ${event.soundType} Detected`
      : `SONORA — ${event.soundType} Detected`;

  const body =
    event.source === 'demo'
      ? `Simulated demo: ${event.description} Priority: ${priorityLabel}.`
      : `A ${event.soundType.toLowerCase()} sound was detected. Priority: ${priorityLabel}.`;

  return {
    title,
    body,
    tag: `sonora-${event.source}-${event.id}`,
  };
}

export function deriveOverallAlertStatus(
  speechStatus: SpeechDeliveryStatus,
  notificationStatus: BrowserNotificationDeliveryStatus
): AlertDeliveryStatus {
  if (speechStatus === 'spoken') return 'spoken';
  if (speechStatus === 'speech_unavailable') return 'speech_unavailable';
  if (speechStatus === 'speech_failed') return 'speech_failed';
  if (notificationStatus === 'permission_denied') {
    return 'notification_permission_denied';
  }
  if (speechStatus === 'muted' || speechStatus === 'cancelled') {
    return 'muted';
  }
  return 'detected';
}

export function formatSpeechStatusLabel(
  status?: SpeechDeliveryStatus
): string {
  switch (status) {
    case 'spoken':
      return 'Spoken';
    case 'muted':
      return 'Muted';
    case 'speech_unavailable':
      return 'Speech unavailable';
    case 'speech_failed':
      return 'Speech failed';
    case 'cancelled':
      return 'Cancelled';
    case 'pending':
      return 'Queued';
    default:
      return 'Detected';
  }
}

export function formatAlertStatusLabel(status?: AlertDeliveryStatus): string {
  switch (status) {
    case 'spoken':
      return 'Spoken';
    case 'muted':
      return 'Muted';
    case 'speech_unavailable':
      return 'Speech unavailable';
    case 'speech_failed':
      return 'Speech failed';
    case 'notification_permission_denied':
      return 'Notification permission denied';
    case 'detected':
    default:
      return 'Detected';
  }
}

export function isConfirmedStage3Event(event: SoundEvent): boolean {
  return (
    event.source === 'microphone' &&
    (event.confirmationStatus === 'confirmed' ||
      event.detectionStatus === 'confirmed')
  );
}
