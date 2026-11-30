import {
  AlertRecord,
  AppSettings,
  LanguageOption,
  MicrophoneStatus,
  MonitoringPausedReason,
  SoundEvent,
  VoiceCommandIntent,
} from '../types/sonora';
import { formatEventTime } from '../utils/soundHelpers';
import { localizePriority, localizeSoundCategory } from './languageService';
import { answerMemoryQuestion } from './memoryQueryService';
import { parseVoiceCommand } from './voiceCommandProcessor';

export interface AssistantActionResult {
  ok: boolean;
  errorMessage?: string;
}

export interface MonitoringRuntimeSnapshot {
  micStatus: MicrophoneStatus;
  pausedReason: MonitoringPausedReason;
  wasActiveBeforeVoice: boolean;
  alertsMuted: boolean;
  spokenAlertsEnabled: boolean;
  latestAlert: AlertRecord | null;
  lastAssistantResponse: string | null;
}

export interface AssistantExecutionContext {
  events: SoundEvent[];
  settings: AppSettings;
  nowMs?: number;
  getMonitoringSnapshot: () => MonitoringRuntimeSnapshot;
  startMonitoring: () => Promise<AssistantActionResult>;
  stopMonitoring: () => Promise<void>;
  pauseMonitoring: () => Promise<void>;
  resumeMonitoring: () => Promise<AssistantActionResult>;
  setAlertsMuted: (muted: boolean) => void;
  repeatLastAlert: () => boolean;
  repeatLastResponse: () => boolean;
  stopSpeaking: () => void;
}

export interface AssistantExecutionOutput {
  intent: VoiceCommandIntent;
  answer: string;
  matchedEvents: SoundEvent[];
  needsClarification: boolean;
  shouldSpeak: boolean;
  isConfirmation: boolean;
  triggersRepeatLastAlert: boolean;
  triggersRepeatResponse: boolean;
  preventsMonitoringAutoResume: boolean;
}

function buildStatusReply(
  snap: MonitoringRuntimeSnapshot,
  language: LanguageOption
): string {
  const effectiveMonitoringActive =
    snap.micStatus === 'active' ||
    (snap.pausedReason === 'voice_input' && snap.wasActiveBeforeVoice);
  const alertsMuted = snap.alertsMuted || !snap.spokenAlertsEnabled;

  if (language === 'Hindi') {
    const micPart =
      snap.pausedReason === 'user_paused'
        ? 'पर्यावरणीय मॉनिटरिंग अभी रुकी हुई (Paused) है।'
        : effectiveMonitoringActive
        ? 'हां, लाइव पर्यावरणीय मॉनिटरिंग सक्रिय है और ध्वनियाँ सुन रही है।'
        : snap.micStatus === 'requesting'
        ? 'माइक्रोफ़ोन अनुमति की प्रतीक्षा है; लाइव मॉनिटरिंग शुरू हो रही है।'
        : snap.micStatus === 'denied'
        ? 'माइक्रोफ़ोन अनुमति अस्वीकृत होने के कारण मॉनिटरिंग बंद है।'
        : 'पर्यावरणीय मॉनिटरिंग अभी बंद है।';
    const alertPart = alertsMuted
      ? 'बोलकर सुनाए जाने वाले अलर्ट म्यूट हैं।'
      : 'बोलकर सुनाए जाने वाले अलर्ट सक्रिय हैं।';
    return `${micPart} ${alertPart}`;
  }

  if (language === 'Kannada') {
    const micPart =
      snap.pausedReason === 'user_paused'
        ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಪ್ರಸ್ತುತ ವಿರಾಮದಲ್ಲಿದೆ.'
        : effectiveMonitoringActive
        ? 'ಹೌದು, ನೇರ ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಸಕ್ರಿಯವಾಗಿದೆ ಮತ್ತು ಶಬ್ದಗಳನ್ನು ಕೇಳುತ್ತಿದೆ.'
        : snap.micStatus === 'requesting'
        ? 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ; ಮೇಲ್ವಿಚಾರಣೆ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ.'
        : snap.micStatus === 'denied'
        ? 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಿರುವುದರಿಂದ ಮೇಲ್ವಿಚಾರಣೆ ನಿಂತಿದೆ.'
        : 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಪ್ರಸ್ತುತ ನಿಂತಿದೆ.';
    const alertPart = alertsMuted
      ? 'ಧ್ವನಿ ಎಚ್ಚರಿಕೆಗಳು ಮ್ಯೂಟ್ ಆಗಿವೆ.'
      : 'ಧ್ವನಿ ಎಚ್ಚರಿಕೆಗಳು ಸಕ್ರಿಯವಾಗಿವೆ.';
    return `${micPart} ${alertPart}`;
  }

  const micPart =
    snap.pausedReason === 'user_paused'
      ? 'Environmental monitoring is currently paused.'
      : effectiveMonitoringActive
      ? 'Yes, environmental monitoring is active and listening.'
      : snap.micStatus === 'requesting'
      ? 'Environmental monitoring is waiting for microphone permission.'
      : snap.micStatus === 'denied'
      ? 'Environmental monitoring is off because microphone permission is denied.'
      : 'Environmental monitoring is currently stopped.';
  const alertPart = alertsMuted
    ? 'Spoken alerts are muted.'
    : 'Spoken alerts are enabled.';
  return `${micPart} ${alertPart}`;
}

/**
 * Executes voice commands and typed queries through the exact same deterministic pipeline.
 * Verifies real application state and async microphone outcomes before confirming any action.
 */
export async function executeAssistantInput(
  rawText: string,
  ctx: AssistantExecutionContext
): Promise<AssistantExecutionOutput> {
  const language = ctx.settings.language;
  const parsed = parseVoiceCommand(rawText);
  const snap = ctx.getMonitoringSnapshot();
  const nowMs = ctx.nowMs ?? Date.now();

  switch (parsed.intent) {
    case 'ambiguous_stop':
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'क्या आप पर्यावरणीय मॉनिटरिंग बंद करना चाहते हैं या बोलना बंद करना चाहते हैं?'
            : language === 'Kannada'
            ? 'ನಾನು ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆಯನ್ನು ನಿಲ್ಲಿಸಬೇಕೆ ಅಥವಾ ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಬೇಕೆ?'
            : 'Do you want me to stop environmental monitoring or stop speaking?',
        matchedEvents: [],
        needsClarification: true,
        shouldSpeak: true,
        isConfirmation: false,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'ambiguous_start':
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'क्या आप पर्यावरणीय मॉनिटरिंग शुरू करना चाहते हैं?'
            : language === 'Kannada'
            ? 'ನಾನು ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆಯನ್ನು ಪ್ರಾರಂಭಿಸಬೇಕೆ?'
            : 'Do you want me to start environmental monitoring?',
        matchedEvents: [],
        needsClarification: true,
        shouldSpeak: true,
        isConfirmation: false,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'ambiguous_mute':
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'क्या आप अलर्ट म्यूट करना चाहते हैं या अभी बोलना बंद करना चाहते हैं?'
            : language === 'Kannada'
            ? 'ನಾನು ಎಚ್ಚರಿಕೆಗಳನ್ನು ಮ್ಯೂಟ್ ಮಾಡಬೇಕೆ ಅಥವಾ ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಬೇಕೆ?'
            : 'Do you want me to mute spoken alerts or stop speaking?',
        matchedEvents: [],
        needsClarification: true,
        shouldSpeak: true,
        isConfirmation: false,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'start_monitoring': {
      if (snap.micStatus === 'requesting') {
        return {
          intent: parsed.intent,
          answer:
            language === 'Hindi'
              ? 'माइक्रोफ़ोन अभी शुरू हो रहा है। कृपया अनुमति की पुष्टि करें।'
              : language === 'Kannada'
              ? 'ಮೈಕ್ರೋಫೋನ್ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ. ದಯವಿಟ್ಟು ಅನುಮತಿಯನ್ನು ದೃಢೀಕರಿಸಿ.'
              : 'Microphone access is already starting. Please confirm browser permission if prompted.',
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: true,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: false,
        };
      }

      const alreadyActive =
        snap.micStatus === 'active' ||
        (snap.pausedReason === 'voice_input' && snap.wasActiveBeforeVoice);
      if (alreadyActive) {
        return {
          intent: parsed.intent,
          answer:
            language === 'Hindi'
              ? 'पर्यावरणीय मॉनिटरिंग पहले से सक्रिय है।'
              : language === 'Kannada'
              ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಈಗಾಗಲೇ ಸಕ್ರಿಯವಾಗಿದೆ.'
              : 'Environmental monitoring is already active.',
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: true,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: false,
        };
      }

      const res = await ctx.startMonitoring();
      if (!res.ok) {
        const errDetail =
          res.errorMessage ??
          (language === 'Hindi'
            ? 'माइक्रोफ़ोन शुरू नहीं हो सका।'
            : language === 'Kannada'
            ? 'ಮೈಕ್ರೋಫೋನ್ ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
            : 'Could not start environmental monitoring because microphone access failed.');
        return {
          intent: parsed.intent,
          answer: errDetail,
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: false,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: true,
        };
      }

      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'पर्यावरणीय मॉनिटरिंग अब सक्रिय है।'
            : language === 'Kannada'
            ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಈಗ ಸಕ್ರಿಯವಾಗಿದೆ.'
            : 'Environmental monitoring is now active.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };
    }

    case 'stop_monitoring': {
      await ctx.stopMonitoring();
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'पर्यावरणीय मॉनिटरिंग बंद कर दी गई है।'
            : language === 'Kannada'
            ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆಯನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ.'
            : 'Environmental monitoring has been stopped.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: true,
      };
    }

    case 'pause_monitoring': {
      const hasActive =
        snap.micStatus === 'active' ||
        (snap.pausedReason === 'voice_input' && snap.wasActiveBeforeVoice);
      if (!hasActive && snap.pausedReason !== 'user_paused') {
        return {
          intent: parsed.intent,
          answer:
            language === 'Hindi'
              ? 'पर्यावरणीय मॉनिटरिंग अभी चालू नहीं है, इसलिए रोका नहीं जा सकता।'
              : language === 'Kannada'
              ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಸದ್ಯ ಚಾಲನೆಯಲ್ಲಿಲ್ಲ.'
              : 'Environmental monitoring is not currently running.',
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: true,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: true,
        };
      }
      await ctx.pauseMonitoring();
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'पर्यावरणीय मॉनिटरिंग रोक दी गई है। फिर शुरू करने के लिए "मॉनिटरिंग फिर शुरू करें" कहें।'
            : language === 'Kannada'
            ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆಯನ್ನು ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ. ಮುಂದುವರಿಸಲು "ಮೇಲ್ವಿಚಾರಣೆ ಮುಂದುವರಿಸಿ" ಎಂದು ಹೇಳಿ.'
            : 'Environmental monitoring has been paused. Say "Resume monitoring" when you want to continue.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: true,
      };
    }

    case 'resume_monitoring': {
      const res = await ctx.resumeMonitoring();
      if (!res.ok) {
        return {
          intent: parsed.intent,
          answer:
            res.errorMessage ??
            (language === 'Hindi'
              ? 'मॉनिटरिंग फिर से शुरू नहीं हो सकी। कृपया माइक्रोफ़ोन अनुमति जांचें।'
              : language === 'Kannada'
              ? 'ಮೇಲ್ವಿಚಾರಣೆಯನ್ನು ಪುನರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ಪರಿಶೀಲಿಸಿ.'
              : 'Could not resume environmental monitoring. Check microphone access and try again.'),
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: false,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: true,
        };
      }
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'पर्यावरणीय मॉनिटरिंग फिर से सक्रिय है।'
            : language === 'Kannada'
            ? 'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಮತ್ತೆ ಸಕ್ರಿಯವಾಗಿದೆ.'
            : 'Environmental monitoring has resumed.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };
    }

    case 'status_check':
      return {
        intent: parsed.intent,
        answer: buildStatusReply(snap, language),
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: false,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'mute_alerts':
      ctx.setAlertsMuted(true);
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'बोलकर सुनाए जाने वाले अलर्ट म्यूट कर दिए गए हैं। दृश्य सूचनाएँ जारी रहेंगी।'
            : language === 'Kannada'
            ? 'ಧ್ವನಿ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಮ್ಯೂಟ್ ಮಾಡಲಾಗಿದೆ. ದೃಶ್ಯ ಸೂಚನೆಗಳು ಮುಂದುವರಿಯುತ್ತವೆ.'
            : 'Spoken alerts have been muted. Visual notifications and Environmental Memory remain active.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: false, // Respect immediate mute without speaking over mute!
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'unmute_alerts':
      ctx.setAlertsMuted(false);
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'बोलकर सुनाए जाने वाले अलर्ट फिर से सक्रिय कर दिए गए हैं।'
            : language === 'Kannada'
            ? 'ಧ್ವನಿ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಮತ್ತೆ ಸಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ.'
            : 'Spoken alerts are now enabled.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'stop_speaking':
      ctx.stopSpeaking();
      return {
        intent: parsed.intent,
        answer:
          language === 'Hindi'
            ? 'बोलना रोक दिया गया है। पर्यावरणीय मॉनिटरिंग प्रभावित नहीं हुई है।'
            : language === 'Kannada'
            ? 'ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ. ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆಗೆ ತೊಂದರೆಯಾಗಿಲ್ಲ.'
            : 'Speech stopped. Environmental monitoring was not changed.',
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: false,
        isConfirmation: true,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };

    case 'repeat_last_alert': {
      const hasAlert = ctx.repeatLastAlert();
      if (!hasAlert) {
        return {
          intent: parsed.intent,
          answer:
            language === 'Hindi'
              ? 'दोहराने के लिए अभी कोई दर्ज अलर्ट उपलब्ध नहीं है।'
              : language === 'Kannada'
              ? 'ಪುನರಾವರ್ತಿಸಲು ಯಾವುದೇ ದಾಖಲಾದ ಎಚ್ಚರಿಕೆ ಲಭ್ಯವಿಲ್ಲ.'
              : "I don't have any recorded environmental alert to repeat yet.",
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: false,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: false,
        };
      }
      const alertInfo = snap.latestAlert;
      const answer = alertInfo
        ? language === 'Hindi'
          ? `अंतिम अलर्ट दोहराया जा रहा है: ${localizeSoundCategory(alertInfo.soundType, language)} (${formatEventTime(alertInfo.timestamp)})।`
          : language === 'Kannada'
          ? `ಕೊನೆಯ ಎಚ್ಚರಿಕೆಯನ್ನು ಪುನರಾವರ್ತಿಸಲಾಗುತ್ತಿದೆ: ${localizeSoundCategory(alertInfo.soundType, language)} (${formatEventTime(alertInfo.timestamp)}).`
          : `Repeating the last alert: ${alertInfo.spokenMessage} (${formatEventTime(alertInfo.timestamp)}).`
        : language === 'Hindi'
        ? 'अंतिम अलर्ट दोहराया जा रहा है।'
        : language === 'Kannada'
        ? 'ಕೊನೆಯ ಎಚ್ಚರಿಕೆಯನ್ನು ಪುನರಾವರ್ತಿಸಲಾಗುತ್ತಿದೆ.'
        : 'Repeating the last recorded alert.';
      return {
        intent: parsed.intent,
        answer,
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: false, // repeatLastAlert() already enqueues the actual alert speech
        isConfirmation: false,
        triggersRepeatLastAlert: true,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };
    }

    case 'repeat_last_response': {
      if (!snap.lastAssistantResponse) {
        return {
          intent: parsed.intent,
          answer:
            language === 'Hindi'
              ? 'दोहराने के लिए अभी कोई पिछला उत्तर नहीं है।'
              : language === 'Kannada'
              ? 'ಪುನರಾವರ್ತಿಸಲು ಯಾವುದೇ ಹಿಂದಿನ ಉತ್ತರ ಇಲ್ಲ.'
              : 'There is no previous assistant response to repeat yet.',
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: false,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: false,
        };
      }
      ctx.repeatLastResponse();
      return {
        intent: parsed.intent,
        answer: snap.lastAssistantResponse,
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: false, // repeatLastResponse() handles speaking the stored reply
        isConfirmation: false,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: true,
        preventsMonitoringAutoResume: false,
      };
    }

    case 'last_alert_info': {
      const latest = snap.latestAlert;
      if (!latest) {
        return {
          intent: parsed.intent,
          answer:
            language === 'Hindi'
              ? 'अभी तक कोई वास्तविक माइक्रोफ़ोन अलर्ट दर्ज नहीं हुआ है।'
              : language === 'Kannada'
              ? 'ಇದುವರೆಗೆ ಯಾವುದೇ ನೈಜ ಮೈಕ್ರೋಫೋನ್ ಎಚ್ಚರಿಕೆ ದಾಖಲಾಗಿಲ್ಲ.'
              : 'No environmental alerts have been recorded yet.',
          matchedEvents: [],
          needsClarification: false,
          shouldSpeak: true,
          isConfirmation: false,
          triggersRepeatLastAlert: false,
          triggersRepeatResponse: false,
          preventsMonitoringAutoResume: false,
        };
      }
      const cat = localizeSoundCategory(latest.soundType, language);
      const prio = localizePriority(latest.priority, language);
      const time = formatEventTime(latest.timestamp);
      const answer =
        language === 'Hindi'
          ? `अंतिम अलर्ट ${cat} (${prio} प्राथमिकता) था, जो ${time} पर पहचाना गया।`
          : language === 'Kannada'
          ? `ಕೊನೆಯ ಎಚ್ಚರಿಕೆ ${cat} (${prio} ಆದ್ಯತೆ), ಇದು ${time} ಕ್ಕೆ ಗುರುತಿಸಲ್ಪಟ್ಟಿದೆ.`
          : `The last alert was ${latest.soundType} (${latest.priority} priority), detected at ${time}.`;
      return {
        intent: parsed.intent,
        answer,
        matchedEvents: [],
        needsClarification: false,
        shouldSpeak: true,
        isConfirmation: false,
        triggersRepeatLastAlert: false,
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };
    }

    case 'memory_query':
    default: {
      const memResult = answerMemoryQuestion(rawText, ctx.events, nowMs, language);
      if (memResult.triggersRepeatLastAlert) {
        ctx.repeatLastAlert();
      }
      return {
        intent: 'memory_query',
        answer: memResult.answer,
        matchedEvents: memResult.matchedEvents,
        needsClarification: Boolean(memResult.needsClarification),
        shouldSpeak: !memResult.triggersRepeatLastAlert,
        isConfirmation: false,
        triggersRepeatLastAlert: Boolean(memResult.triggersRepeatLastAlert),
        triggersRepeatResponse: false,
        preventsMonitoringAutoResume: false,
      };
    }
  }
}
