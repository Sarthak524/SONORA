import { LanguageOption, VoiceCommandIntent } from '../types/sonora';

export interface ParsedVoiceCommand {
  intent: VoiceCommandIntent;
  rawText: string;
  normalizedText: string;
  detectedLanguageHint: LanguageOption | null;
}

function normalizeTranscript(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^(?:hey|ok|okay|hi|hello|please)\s+sonora[,.\s]*/i, '')
    .replace(/^sonora[,.\s]+/i, '')
    .replace(/[?.!,।]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectScriptLanguage(text: string): LanguageOption | null {
  if (/[\u0900-\u097F]/.test(text)) return 'Hindi';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'Kannada';
  return null;
}

/**
 * Deterministic intent parser shared identically across voice transcripts and typed input.
 * Ambiguous bare commands ("Stop.", "Start.", "Mute.") are never guessed or auto-executed.
 */
export function parseVoiceCommand(rawText: string): ParsedVoiceCommand {
  const normalized = normalizeTranscript(rawText);
  const detectedLanguageHint = detectScriptLanguage(rawText);

  if (!normalized) {
    return {
      intent: 'memory_query',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  // 1. Ambiguous bare commands (check exact normalized match BEFORE partial patterns)
  if (
    normalized === 'stop' ||
    normalized === 'cancel' ||
    normalized === 'रुको' ||
    normalized === 'बंद' ||
    normalized === 'ನಿಲ್ಲಿಸಿ'
  ) {
    return {
      intent: 'ambiguous_stop',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    normalized === 'start' ||
    normalized === 'begin' ||
    normalized === 'listen' ||
    normalized === 'शुरू' ||
    normalized === 'ಪ್ರಾರಂಭಿಸಿ'
  ) {
    return {
      intent: 'ambiguous_start',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    normalized === 'mute' ||
    normalized === 'silence' ||
    normalized === 'म्यूट' ||
    normalized === 'ಮ್ಯೂಟ್'
  ) {
    return {
      intent: 'ambiguous_mute',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  // 2. Alert playback / speech interruption commands
  if (
    /\b(stop speaking|stop talking|stop speech|be quiet|quiet please|silence speech)\b/.test(
      normalized
    ) ||
    normalized.includes('बोलना बंद') ||
    normalized.includes('चुप रहो') ||
    normalized.includes('ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ') ||
    normalized.includes('ಮಾತು ನಿಲ್ಲಿಸಿ')
  ) {
    return {
      intent: 'stop_speaking',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(repeat (?:the )?(?:last|latest) alert|say (?:the )?(?:last|latest) alert again|replay (?:the )?(?:last|latest) alert|repeat alert)\b/.test(
      normalized
    ) ||
    normalized.includes('अंतिम अलर्ट दोहरा') ||
    normalized.includes('पिछला अलर्ट दोहरा') ||
    normalized.includes('ಕೊನೆಯ ಎಚ್ಚರಿಕೆಯನ್ನು ಪುನರಾವರ್ತಿಸಿ') ||
    normalized.includes('ಕೊನೆಯ ಎಚ್ಚರಿಕೆ ಪುನರಾವರ್ತಿಸಿ')
  ) {
    return {
      intent: 'repeat_last_alert',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(repeat that|say that again|repeat response|repeat (?:your )?(?:last )?(?:answer|reply)|what did you say)\b/.test(
      normalized
    ) ||
    normalized.includes('फिर से बोलो') ||
    normalized.includes('दोबारा बोलो') ||
    normalized.includes('उत्तर दोहरा') ||
    normalized.includes('ಅದನ್ನು ಪುನರಾವರ್ತಿಸಿ') ||
    normalized.includes('ಮತ್ತೆ ಹೇಳಿ')
  ) {
    return {
      intent: 'repeat_last_response',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(what was (?:the )?(?:last|latest) alert|tell me (?:the )?(?:last|latest) alert)\b/.test(
      normalized
    ) ||
    normalized.includes('अंतिम अलर्ट क्या था') ||
    normalized.includes('पिछला अलर्ट क्या था') ||
    normalized.includes('ಕೊನೆಯ ಎಚ್ಚರಿಕೆ ಏನಾಗಿತ್ತು')
  ) {
    return {
      intent: 'last_alert_info',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(unmute|enable|turn on|resume)\s+(?:all\s+)?(?:spoken\s+|voice\s+)?alerts?\b/.test(
      normalized
    ) ||
    normalized.includes('अलर्ट अनम्यूट') ||
    normalized.includes('अलर्ट चालू') ||
    normalized.includes('ಅಲರ್ಟ್ ಅನ್‌ಮ್ಯೂಟ್') ||
    normalized.includes('ಎಚ್ಚರಿಕೆಗಳನ್ನು ಚಾಲೂ')
  ) {
    return {
      intent: 'unmute_alerts',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(mute|silence|disable|turn off)\s+(?:all\s+)?(?:spoken\s+|voice\s+)?alerts?\b/.test(
      normalized
    ) ||
    normalized.includes('अलर्ट म्यूट') ||
    normalized.includes('अलर्ट बंद') ||
    normalized.includes('ಅಲರ್ಟ್ ಮ್ಯೂಟ್') ||
    normalized.includes('ಎಚ್ಚರಿಕೆಗಳನ್ನು ಮ್ಯೂಟ್')
  ) {
    return {
      intent: 'mute_alerts',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  // 3. Monitoring control commands
  if (
    /\b(pause|hold)\s+(?:environmental\s+)?(?:monitoring|listening)\b/.test(
      normalized
    ) ||
    normalized.includes('मॉनिटरिंग रोक') ||
    normalized.includes('सुनना रोक') ||
    normalized.includes('ಮೇಲ್ವಿಚಾರಣೆ ವಿರಾಮ') ||
    normalized.includes('ಕೇಳುವುದನ್ನು ವಿರಾಮ')
  ) {
    return {
      intent: 'pause_monitoring',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(resume|continue|unpause)\s+(?:environmental\s+)?(?:monitoring|listening)\b/.test(
      normalized
    ) ||
    normalized.includes('मॉनिटरिंग फिर शुरू') ||
    normalized.includes('मॉनिटरिंग जारी') ||
    normalized.includes('सुनना फिर शुरू') ||
    normalized.includes('ಮೇಲ್ವಿಚಾರಣೆ ಮುಂದುವರಿಸಿ') ||
    normalized.includes('ಕೇಳುವುದನ್ನು ಮುಂದುವರಿಸಿ')
  ) {
    return {
      intent: 'resume_monitoring',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(stop|turn off|disable|end)\s+(?:environmental\s+)?(?:listening|monitoring)\b/.test(
      normalized
    ) ||
    normalized.includes('सुनना बंद') ||
    normalized.includes('मॉनिटरिंग बंद') ||
    normalized.includes('ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ') ||
    normalized.includes('ಮೇಲ್ವಿಚಾರಣೆ ನಿಲ್ಲಿಸಿ')
  ) {
    return {
      intent: 'stop_monitoring',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(start|turn on|begin|enable)\s+(?:environmental\s+)?(?:listening|monitoring)\b/.test(
      normalized
    ) ||
    /\blisten for (?:environmental )?sounds\b/.test(normalized) ||
    normalized.includes('सुनना शुरू') ||
    normalized.includes('मॉनिटरिंग शुरू') ||
    normalized.includes('ಕೇಳಲು ಪ್ರಾರಂಭಿಸಿ') ||
    normalized.includes('ಮೇಲ್ವಿಚಾರಣೆ ಪ್ರಾರಂಭಿಸಿ')
  ) {
    return {
      intent: 'start_monitoring',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  if (
    /\b(are you (?:listening|monitoring)|is (?:sonora|it|the mic|mic|the microphone|microphone) listening|what is (?:your |the )?(?:current )?status|monitoring status|is monitoring (?:active|on|paused)|check status|status)\b/.test(
      normalized
    ) ||
    normalized.includes('क्या आप सुन रहे') ||
    normalized.includes('स्थिति क्या है') ||
    normalized.includes('मौजूदा स्थिति') ||
    normalized.includes('ನೀವು ಕೇಳುತ್ತಿದ್ದೀರಾ') ||
    normalized.includes('ಪ್ರಸ್ತುತ ಸ್ಥಿತಿ') ||
    normalized.includes('ಸ್ಥಿತಿ ಏನು')
  ) {
    return {
      intent: 'status_check',
      rawText,
      normalizedText: normalized,
      detectedLanguageHint,
    };
  }

  // 4. Default: route to Environmental Memory query engine
  return {
    intent: 'memory_query',
    rawText,
    normalizedText: normalized,
    detectedLanguageHint,
  };
}
