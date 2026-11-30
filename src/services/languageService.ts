import {
  AssistantTtsState,
  LanguageOption,
  LocaleCode,
  PageId,
  PriorityLevel,
  SoundCategory,
  VoiceRecognitionState,
} from '../types/sonora';

export function getLocaleForLanguage(language: LanguageOption): LocaleCode {
  switch (language) {
    case 'Hindi':
      return 'hi-IN';
    case 'Kannada':
      return 'kn-IN';
    case 'English':
    default:
      return 'en-IN';
  }
}

export function getLanguagePrefix(language: LanguageOption): 'en' | 'hi' | 'kn' {
  switch (language) {
    case 'Hindi':
      return 'hi';
    case 'Kannada':
      return 'kn';
    case 'English':
    default:
      return 'en';
  }
}

export function getLanguageDisplayName(language: LanguageOption): string {
  switch (language) {
    case 'Hindi':
      return 'Hindi (हिन्दी)';
    case 'Kannada':
      return 'Kannada (ಕನ್ನಡ)';
    case 'English':
    default:
      return 'English (India)';
  }
}

export interface LanguageSpeechSupportReport {
  language: LanguageOption;
  locale: LocaleCode;
  speechRecognitionApiAvailable: boolean;
  ttsApiAvailable: boolean;
  ttsVoiceAvailable: boolean;
  matchingVoiceCount: number;
  matchedVoiceName: string | null;
  matchedVoiceLang: string | null;
  recognitionNotice: string;
  ttsNotice: string | null;
}

export function checkLanguageSpeechSupport(
  language: LanguageOption,
  voices: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>[],
  speechRecognitionApiAvailable: boolean,
  ttsApiAvailable: boolean
): LanguageSpeechSupportReport {
  const locale = getLocaleForLanguage(language);
  const prefix = getLanguagePrefix(language);

  const matchingVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(prefix)
  );
  const exactLocaleVoice =
    matchingVoices.find(
      (v) => v.lang.toLowerCase() === locale.toLowerCase() && v.localService
    ) ||
    matchingVoices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
    matchingVoices.find((v) => v.localService) ||
    matchingVoices[0] ||
    null;

  const ttsVoiceAvailable = ttsApiAvailable && exactLocaleVoice !== null;

  let recognitionNotice: string;
  if (!speechRecognitionApiAvailable) {
    if (language === 'Hindi') {
      recognitionNotice =
        'इस ब्राउज़र में वॉइस स्पीच रिकग्निशन (SpeechRecognition) उपलब्ध नहीं है। आप नीचे हिंदी या अंग्रेज़ी में टाइप कर सकते हैं।';
    } else if (language === 'Kannada') {
      recognitionNotice =
        'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ (SpeechRecognition) ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ಕೆಳಗೆ ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ ಕೇಳಬಹುದು.';
    } else {
      recognitionNotice =
        'Browser speech recognition is unavailable here. Typed commands and questions work anytime.';
    }
  } else if (language === 'Hindi') {
    recognitionNotice =
      'वॉइस इनपुट हिंदी (hi-IN) पर सेट है। यदि आपका ब्राउज़र हिंदी स्पीच रिकग्निशन का समर्थन नहीं करता है, तो टाइप किया गया इनपुट हमेशा काम करता है।';
  } else if (language === 'Kannada') {
    recognitionNotice =
      'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಕನ್ನಡ (kn-IN) ಗೆ ಹೊಂದಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಬ್ರೌಸರ್ ಕನ್ನಡ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯನ್ನು ಬೆಂಬಲಿಸದಿದ್ದರೆ, ಟೈಪ್ ಮಾಡಿದ ಪ್ರಶ್ನೆಗಳು ಯಾವಾಗಲೂ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ.';
  } else {
    recognitionNotice =
      'Voice recognition is set to English (en-IN). Typed commands and questions use the exact same assistant engine.';
  }

  let ttsNotice: string | null = null;
  if (!ttsApiAvailable) {
    if (language === 'Hindi') {
      ttsNotice =
        'इस ब्राउज़र में स्पीच सिंथेसिस उपलब्ध नहीं है। उत्तर स्क्रीन पर दिखाए जाएंगे।';
    } else if (language === 'Kannada') {
      ttsNotice =
        'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಉತ್ಪಾದನೆ (SpeechSynthesis) ಲಭ್ಯವಿಲ್ಲ. ಉತ್ತರಗಳು ಪರದೆಯ ಮೇಲೆ ಕಾಣಿಸುತ್ತವೆ.';
    } else {
      ttsNotice =
        'Speech synthesis is unavailable in this browser. Answers remain visible on screen.';
    }
  } else if (!ttsVoiceAvailable) {
    if (language === 'Hindi') {
      ttsNotice =
        voices.length === 0
          ? 'ब्राउज़र ने अभी कोई हिंदी (hi-IN) आवाज़ लोड नहीं की है। यदि आवाज़ उपलब्ध न हो तो उत्तर केवल स्क्रीन पर दिखाया जाएगा।'
          : 'इस डिवाइस/ब्राउज़र में हिंदी (hi-IN) स्पीच आवाज़ उपलब्ध नहीं है। गलत भाषा में पढ़ने के बजाय उत्तर स्क्रीन पर दिखाया जाएगा।';
    } else if (language === 'Kannada') {
      ttsNotice =
        voices.length === 0
          ? 'ಬ್ರೌಸರ್ ಇನ್ನೂ ಯಾವುದೇ ಕನ್ನಡ (kn-IN) ಧ್ವನಿಯನ್ನು ಲೋಡ್ ಮಾಡಿಲ್ಲ. ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲದಿದ್ದರೆ ಉತ್ತರವನ್ನು ಪರದೆಯ ಮೇಲೆ ಮಾತ್ರ ತೋರಿಸಲಾಗುತ್ತದೆ.'
          : 'ಈ ಸಾಧನ/ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕನ್ನಡ (kn-IN) ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ತಪ್ಪು ಭಾಷೆಯಲ್ಲಿ ಓದುವ ಬದಲು ಉತ್ತರವನ್ನು ಪರದೆಯ ಮೇಲೆ ತೋರಿಸಲಾಗುತ್ತದೆ.';
    } else {
      ttsNotice =
        voices.length === 0
          ? 'No speech voices are loaded yet by this browser.'
          : 'No English browser voice was found; default system voice may be used.';
    }
  }

  return {
    language,
    locale,
    speechRecognitionApiAvailable,
    ttsApiAvailable,
    ttsVoiceAvailable,
    matchingVoiceCount: matchingVoices.length,
    matchedVoiceName: exactLocaleVoice?.name ?? null,
    matchedVoiceLang: exactLocaleVoice?.lang ?? null,
    recognitionNotice,
    ttsNotice,
  };
}

export function localizeSoundCategory(
  category: SoundCategory,
  language: LanguageOption
): string {
  if (language === 'Hindi') {
    switch (category) {
      case 'Doorbell':
        return 'डोरबेल';
      case 'Dog Bark':
        return 'कुत्ते का भौंकना';
      case 'Vehicle Horn':
        return 'वाहन का हॉर्न';
      case 'Emergency Siren':
      case 'Siren':
        return 'आपातकालीन सायरन';
      case 'Alarm':
        return 'अलार्म';
      case 'Knocking':
      case 'Knock':
        return 'दरवाज़े पर दस्तक';
      case 'Glass Breaking':
        return 'काँच टूटने की आवाज़';
      case 'Public Announcement':
        return 'सार्वजनिक घोषणा';
      case 'Other Recognised Sound':
      default:
        return 'अन्य पहचानी गई ध्वनि';
    }
  }

  if (language === 'Kannada') {
    switch (category) {
      case 'Doorbell':
        return 'ಡೋರ್‌ಬೆಲ್';
      case 'Dog Bark':
        return 'ನಾಯಿ ಬೊಗಳುವುದು';
      case 'Vehicle Horn':
        return 'ವಾಹನದ ಹಾರ್ನ್';
      case 'Emergency Siren':
      case 'Siren':
        return 'ತುರ್ತು ಸೈರನ್';
      case 'Alarm':
        return 'ಅಲಾರಾಂ';
      case 'Knocking':
      case 'Knock':
        return 'ಬಾಗಿಲು ಬಡಿಯುವುದು';
      case 'Glass Breaking':
        return 'ಗಾಜು ಒಡೆಯುವ ಶಬ್ದ';
      case 'Public Announcement':
        return 'ಸಾರ್ವಜನಿಕ ಪ್ರಕಟಣೆ';
      case 'Other Recognised Sound':
      default:
        return 'ಇತರ ಗುರುತಿಸಲಾದ ಶಬ್ದ';
    }
  }

  return category;
}

export function localizePriority(
  priority: PriorityLevel,
  language: LanguageOption
): string {
  if (language === 'Hindi') {
    return priority === 'high' ? 'उच्च' : priority === 'medium' ? 'मध्यम' : 'निम्न';
  }
  if (language === 'Kannada') {
    return priority === 'high'
      ? 'ಹೆಚ್ಚಿನ'
      : priority === 'medium'
      ? 'ಮಧ್ಯಮ'
      : 'ಕಡಿಮೆ';
  }
  return priority === 'high' ? 'high' : priority === 'medium' ? 'medium' : 'low';
}

export interface LocalizedUiStrings {
  nav: Record<PageId, string>;
  brandSubtitle: string;
  topbar: {
    micActive: string;
    micPaused: string;
    micConnecting: string;
    demoRunning: string;
    demoPaused: string;
    notListening: string;
    stopListening: string;
    accessibility: string;
    light: string;
    dark: string;
  };
  ask: {
    heading: string;
    subtitle: string;
    speakAnswersLabel: string;
    on: string;
    off: string;
    voiceReadyHeading: string;
    voiceListeningHeading: string;
    voiceProcessingHeading: string;
    descriptionText: string;
    startVoiceButton: string;
    stopVoiceButton: string;
    cancelVoiceButton: string;
    stopSpeakingButton: string;
    repeatResponseButton: string;
    repeatLastAlertButton: string;
    recognizedLabel: string;
    interimLabel: string;
    typedLabel: string;
    typedPlaceholder: string;
    sendButton: string;
    emptyInputError: string;
    suggestedHeading: string;
    suggestedPrompts: string[];
    responseBannerLabel: string;
    matchedRecordsLabel: string;
    historyHeading: string;
    clearHistoryButton: string;
    clearHistoryTitle: string;
    clearHistoryDesc: string;
    clearHistoryConfirm: string;
    cancel: string;
    emptyHistoryText: string;
    monitoringActiveNotice: string;
    monitoringPausedForVoiceNotice: string;
    monitoringPausedByUserNotice: string;
    resumeMonitoringQuick: string;
    stopMonitoringQuick: string;
    recognitionStateLabels: Record<VoiceRecognitionState, string>;
    ttsStateLabels: Record<AssistantTtsState, string>;
  };
  settingsLanguage: {
    heading: string;
    activeLocaleLabel: string;
    recognitionStatusLabel: string;
    ttsStatusLabel: string;
    supported: string;
    unsupported: string;
    available: string;
    unavailable: string;
    englishNote: string;
    hindiNote: string;
    kannadaNote: string;
  };
}

const ENGLISH_STRINGS: LocalizedUiStrings = {
  nav: {
    overview: 'Overview',
    'live-radar': 'Live Radar',
    'sound-timeline': 'Environmental Memory',
    'ask-sonora': 'Ask SONORA',
    settings: 'Settings',
  },
  brandSubtitle: 'Environmental Intelligence',
  topbar: {
    micActive: 'Microphone Active',
    micPaused: 'Monitoring Paused',
    micConnecting: 'Connecting Microphone',
    demoRunning: 'Demo Running',
    demoPaused: 'Demo Paused',
    notListening: 'Not Listening',
    stopListening: 'Stop Listening',
    accessibility: 'Accessibility',
    light: 'Light',
    dark: 'Dark',
  },
  ask: {
    heading: 'Ask SONORA',
    subtitle:
      'Control monitoring, manage alerts, or ask questions about Environmental Memory by voice or text.',
    speakAnswersLabel: 'Speak Assistant Replies',
    on: 'On',
    off: 'Off',
    voiceReadyHeading: 'Press to speak a command or question.',
    voiceListeningHeading: 'Listening for your voice command or question...',
    voiceProcessingHeading: 'Processing what you said...',
    descriptionText:
      'Press the microphone button when you want to speak. SONORA does not use an always-listening wake word. Monitoring and memory replies are grounded strictly in real app state and recorded events.',
    startVoiceButton: 'Ask SONORA by Voice',
    stopVoiceButton: 'Finish Speaking',
    cancelVoiceButton: 'Cancel Voice Input',
    stopSpeakingButton: 'Stop Speaking',
    repeatResponseButton: 'Repeat Response',
    repeatLastAlertButton: 'Repeat Last Alert',
    recognizedLabel: 'Recognised speech',
    interimLabel: 'Hearing',
    typedLabel: 'Or type a command or question',
    typedPlaceholder:
      'e.g., Did my doorbell ring today? or Start listening or Pause monitoring',
    sendButton: 'Send',
    emptyInputError: 'Please speak or type a command or question first.',
    suggestedHeading: 'Suggested Commands & Questions',
    suggestedPrompts: [
      'Did my doorbell ring today?',
      'Were there any alarms today?',
      'What happened in the last hour?',
      'What was the last sound detected?',
      'How many dog barks happened today?',
      'Are you listening?',
      'Pause monitoring.',
      'Repeat the last alert.',
    ],
    responseBannerLabel: 'SONORA ASSISTANT RESPONSE',
    matchedRecordsLabel: 'Retrieved Environmental Memory records',
    historyHeading: 'Conversation History',
    clearHistoryButton: 'Clear Conversation History',
    clearHistoryTitle: 'Clear Conversation History',
    clearHistoryDesc:
      'Remove your Ask SONORA conversation turns from local browser storage.',
    clearHistoryConfirm: 'Clear History',
    cancel: 'Cancel',
    emptyHistoryText:
      'No voice or typed conversation turns yet. Press Ask SONORA by Voice, type a command, or choose a suggested prompt above.',
    monitoringActiveNotice:
      'Live environmental monitoring is currently active in this tab.',
    monitoringPausedForVoiceNotice:
      'Environmental monitoring temporarily paused during voice input and will resume afterward unless you stop or pause it.',
    monitoringPausedByUserNotice:
      'Environmental monitoring is currently paused. Say "Resume monitoring" or click Resume.',
    resumeMonitoringQuick: 'Resume Monitoring',
    stopMonitoringQuick: 'Stop Listening',
    recognitionStateLabels: {
      idle: 'Ready',
      starting: 'Starting Voice Input...',
      listening: 'Listening',
      processing: 'Processing Speech...',
      success: 'Recognised',
      no_speech: 'No Speech Detected',
      permission_denied: 'Permission Denied',
      unsupported: 'Speech Recognition Unsupported',
      network_error: 'Speech Network Error',
      error: 'Recognition Error',
      cancelled: 'Voice Input Cancelled',
    },
    ttsStateLabels: {
      idle: 'Speech Idle',
      queued: 'Queued to Speak',
      speaking: 'Speaking',
      completed: 'Spoken',
      cancelled: 'Speech Stopped',
      failed: 'Speech Playback Failed',
      voice_unavailable: 'Voice Unavailable',
    },
  },
  settingsLanguage: {
    heading: 'Language & Voice Accessibility',
    activeLocaleLabel: 'Active Locale',
    recognitionStatusLabel: 'Voice Recognition',
    ttsStatusLabel: 'Spoken Output Voice',
    supported: 'API Available',
    unsupported: 'Not Supported',
    available: 'Available',
    unavailable: 'Voice Unavailable',
    englishNote: 'Full UI, commands, memory answers, and en-IN speech locale.',
    hindiNote: 'Hindi UI labels, voice/text commands, memory answers, and hi-IN speech locale.',
    kannadaNote: 'Kannada UI labels, voice/text commands, memory answers, and kn-IN speech locale.',
  },
};

const HINDI_STRINGS: LocalizedUiStrings = {
  nav: {
    overview: 'अवलोकन',
    'live-radar': 'लाइव रडार',
    'sound-timeline': 'पर्यावरणीय स्मृति',
    'ask-sonora': 'सोनोरा से पूछें',
    settings: 'सेटिंग्स',
  },
  brandSubtitle: 'पर्यावरणीय ध्वनि बुद्धिमत्ता',
  topbar: {
    micActive: 'माइक्रोफ़ोन सक्रिय',
    micPaused: 'मॉनिटरिंग रुकी हुई',
    micConnecting: 'माइक्रोफ़ोन जुड़ रहा है',
    demoRunning: 'डेमो चल रहा है',
    demoPaused: 'डेमो रुका हुआ है',
    notListening: 'सुन नहीं रहा',
    stopListening: 'सुनना बंद करें',
    accessibility: 'सुलभता',
    light: 'लाइट',
    dark: 'डार्क',
  },
  ask: {
    heading: 'सोनोरा से पूछें',
    subtitle:
      'आवाज़ या टेक्स्ट से मॉनिटरिंग नियंत्रित करें, अलर्ट प्रबंधित करें, या पर्यावरणीय स्मृति से प्रश्न पूछें।',
    speakAnswersLabel: 'सहायक उत्तर बोलकर सुनाएं',
    on: 'चालू',
    off: 'बंद',
    voiceReadyHeading: 'कमांड या प्रश्न बोलने के लिए बटन दबाएं।',
    voiceListeningHeading: 'आपका वॉइस कमांड या प्रश्न सुना जा रहा है...',
    voiceProcessingHeading: 'आपके कहे गए शब्दों को समझा जा रहा है...',
    descriptionText:
      'जब आप बोलना चाहें तो माइक्रोफ़ोन बटन दबाएं। सोनोरा हमेशा सुनने वाले वेक-वर्ड का उपयोग नहीं करता। उत्तर केवल वास्तविक ऐप स्थिति और दर्ज घटनाओं पर आधारित होते हैं।',
    startVoiceButton: 'आवाज़ से सोनोरा से पूछें',
    stopVoiceButton: 'बोलना समाप्त करें',
    cancelVoiceButton: 'वॉइस इनपुट रद्द करें',
    stopSpeakingButton: 'बोलना बंद करें',
    repeatResponseButton: 'उत्तर दोहराएं',
    repeatLastAlertButton: 'अंतिम अलर्ट दोहराएं',
    recognizedLabel: 'पहचाना गया वाक्य',
    interimLabel: 'सुना जा रहा है',
    typedLabel: 'या कमांड / प्रश्न टाइप करें',
    typedPlaceholder:
      'जैसे: क्या आज डोरबेल बजी? या सुनना शुरू करो या मॉनिटरिंग रोकें',
    sendButton: 'भेजें',
    emptyInputError: 'कृपया पहले कोई कमांड या प्रश्न बोलें या टाइप करें।',
    suggestedHeading: 'सुझाए गए कमांड और प्रश्न',
    suggestedPrompts: [
      'क्या आज मेरी डोरबेल बजी?',
      'क्या आज कोई अलार्म बजा था?',
      'पिछले एक घंटे में क्या हुआ?',
      'आखिरी कौन सी आवाज़ पहचानी गई?',
      'आज कुत्ता कितनी बार भौंका?',
      'क्या आप सुन रहे हैं?',
      'मॉनिटरिंग रोकें।',
      'अंतिम अलर्ट दोहराएं।',
    ],
    responseBannerLabel: 'सोनोरा सहायक उत्तर',
    matchedRecordsLabel: 'पर्यावरणीय स्मृति से मिले रिकॉर्ड',
    historyHeading: 'बातचीत का इतिहास',
    clearHistoryButton: 'बातचीत का इतिहास साफ़ करें',
    clearHistoryTitle: 'बातचीत का इतिहास साफ़ करें',
    clearHistoryDesc:
      'स्थानीय ब्राउज़र स्टोरेज से अपने सोनोरा संवाद हटाएं। पर्यावरणीय स्मृति के रिकॉर्ड सुरक्षित रहेंगे।',
    clearHistoryConfirm: 'इतिहास साफ़ करें',
    cancel: 'रद्द करें',
    emptyHistoryText:
      'अभी तक कोई बातचीत नहीं हुई है। ऊपर वॉइस बटन दबाएं, कमांड टाइप करें, या कोई सुझाया गया प्रश्न चुनें।',
    monitoringActiveNotice:
      'इस टैब में लाइव पर्यावरणीय मॉनिटरिंग सक्रिय है।',
    monitoringPausedForVoiceNotice:
      'वॉइस इनपुट के दौरान पर्यावरणीय मॉनिटरिंग अस्थायी रूप से रोकी गई है और बाद में अपने आप फिर से शुरू होगी।',
    monitoringPausedByUserNotice:
      'पर्यावरणीय मॉनिटरिंग रुकी हुई है। "मॉनिटरिंग फिर शुरू करें" बोलें या बटन दबाएं।',
    resumeMonitoringQuick: 'मॉनिटरिंग शुरू करें',
    stopMonitoringQuick: 'सुनना बंद करें',
    recognitionStateLabels: {
      idle: 'तैयार',
      starting: 'वॉइस इनपुट शुरू हो रहा है...',
      listening: 'सुन रहा है',
      processing: 'प्रोसेसिंग...',
      success: 'पहचाना गया',
      no_speech: 'कोई आवाज़ नहीं मिली',
      permission_denied: 'अनुमति अस्वीकृत',
      unsupported: 'वॉइस रिकग्निशन असमर्थित',
      network_error: 'नेटवर्क त्रुटि',
      error: 'पहचान त्रुटि',
      cancelled: 'वॉइस इनपुट रद्द',
    },
    ttsStateLabels: {
      idle: 'बोलने के लिए तैयार',
      queued: 'बोलने की कतार में',
      speaking: 'बोल रहा है',
      completed: 'बोला गया',
      cancelled: 'बोलना रोका गया',
      failed: 'बोलने में त्रुटि',
      voice_unavailable: 'हिंदी आवाज़ उपलब्ध नहीं',
    },
  },
  settingsLanguage: {
    heading: 'भाषा और वॉइस सुलभता',
    activeLocaleLabel: 'सक्रिय लोकेल',
    recognitionStatusLabel: 'वॉइस पहचान',
    ttsStatusLabel: 'स्पीच आउटपुट आवाज़',
    supported: 'API उपलब्ध',
    unsupported: 'उपलब्ध नहीं',
    available: 'उपलब्ध',
    unavailable: 'आवाज़ उपलब्ध नहीं',
    englishNote: 'अंग्रेज़ी UI, कमांड, स्मृति उत्तर और en-IN स्पीच लोकेल।',
    hindiNote: 'हिंदी UI लेबल, वॉइस/टेक्स्ट कमांड, स्मृति उत्तर और hi-IN स्पीच लोकेल।',
    kannadaNote: 'कन्नड़ UI लेबल, वॉइस/टेक्स्ट कमांड, स्मृति उत्तर और kn-IN स्पीच लोकेल।',
  },
};

const KANNADA_STRINGS: LocalizedUiStrings = {
  nav: {
    overview: 'ಅವಲೋಕನ',
    'live-radar': 'ಲೈವ್ ರೇಡಾರ್',
    'sound-timeline': 'ಪರಿಸರ ಸ್ಮೃತಿ',
    'ask-sonora': 'ಸೋನೋರಾ ಕೇಳಿ',
    settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
  },
  brandSubtitle: 'ಪರಿಸರ ಶಬ್ದ ಬುದ್ಧಿಮತ್ತೆ',
  topbar: {
    micActive: 'ಮೈಕ್ರೋಫೋನ್ ಸಕ್ರಿಯ',
    micPaused: 'ಮೇಲ್ವಿಚಾರಣೆ ವಿರಾಮದಲ್ಲಿದೆ',
    micConnecting: 'ಮೈಕ್ರೋಫೋನ್ ಸಂಪರ್ಕಗೊಳ್ಳುತ್ತಿದೆ',
    demoRunning: 'ಡೆಮೊ ಚಾಲನೆಯಲ್ಲಿದೆ',
    demoPaused: 'ಡೆಮೊ ವಿರಾಮದಲ್ಲಿದೆ',
    notListening: 'ಕೇಳುತ್ತಿಲ್ಲ',
    stopListening: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
    accessibility: 'ಪ್ರವೇಶಸಾಧ್ಯತೆ',
    light: 'ಲೈಟ್',
    dark: 'ಡಾರ್ಕ್',
  },
  ask: {
    heading: 'ಸೋನೋರಾ ಕೇಳಿ',
    subtitle:
      'ಧ್ವನಿ ಅಥವಾ ಪಠ್ಯದ ಮೂಲಕ ಮೇಲ್ವಿಚಾರಣೆ ನಿಯಂತ್ರಿಸಿ, ಎಚ್ಚರಿಕೆಗಳನ್ನು ನಿರ್ವಹಿಸಿ ಅಥವಾ ಪರಿಸರ ಸ್ಮೃತಿಯನ್ನು ಪ್ರಶ್ನಿಸಿ.',
    speakAnswersLabel: 'ಉತ್ತರಗಳನ್ನು ಓದಿ ಹೇಳಿ',
    on: 'ಚಾಲೂ',
    off: 'ಬಂದ್',
    voiceReadyHeading: 'ಆಜ್ಞೆ ಅಥವಾ ಪ್ರಶ್ನೆ ಹೇಳಲು ಬಟನ್ ಒತ್ತಿರಿ.',
    voiceListeningHeading: 'ನಿಮ್ಮ ಧ್ವನಿ ಆಜ್ಞೆ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಲಾಗುತ್ತಿದೆ...',
    voiceProcessingHeading: 'ನೀವು ಹೇಳಿದ್ದನ್ನು ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲಾಗುತ್ತಿದೆ...',
    descriptionText:
      'ನೀವು ಮಾತನಾಡಲು ಬಯಸಿದಾಗ ಮೈಕ್ರೋಫೋನ್ ಬಟನ್ ಒತ್ತಿರಿ. ಸೋನೋರಾ ಯಾವಾಗಲೂ ಕೇಳುವ ವೇಕ್-ವರ್ಡ್ ಬಳಸುವುದಿಲ್ಲ. ಉತ್ತರಗಳು ನಿಜವಾದ ಅಪ್ಲಿಕೇಶನ್ ಸ್ಥಿತಿ ಮತ್ತು ದಾಖಲಾದ ಘಟನೆಗಳನ್ನು ಆಧರಿಸಿವೆ.',
    startVoiceButton: 'ಧ್ವನಿಯ ಮೂಲಕ ಸೋನೋರಾ ಕೇಳಿ',
    stopVoiceButton: 'ಮಾತನಾಡುವುದನ್ನು ಮುಗಿಸಿ',
    cancelVoiceButton: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ರದ್ದುಮಾಡಿ',
    stopSpeakingButton: 'ಮಾತನಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
    repeatResponseButton: 'ಉತ್ತರವನ್ನು ಪುನರಾವರ್ತಿಸಿ',
    repeatLastAlertButton: 'ಕೊನೆಯ ಎಚ್ಚರಿಕೆ ಪುನರಾವರ್ತಿಸಿ',
    recognizedLabel: 'ಗುರುತಿಸಲಾದ ಮಾತು',
    interimLabel: 'ಕೇಳಿಸುತ್ತಿದೆ',
    typedLabel: 'ಅಥವಾ ಆಜ್ಞೆ / ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ',
    typedPlaceholder:
      'ಉದಾ: ಇಂದು ಡೋರ್‌ಬೆಲ್ ಬಾರಿಸಿತೇ? ಅಥವಾ ಕೇಳಲು ಪ್ರಾರಂಭಿಸಿ',
    sendButton: 'ಕಳುಹಿಸಿ',
    emptyInputError: 'ದಯವಿಟ್ಟು ಮೊದಲು ಆಜ್ಞೆ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    suggestedHeading: 'ಸೂಚಿಸಲಾದ ಆಜ್ಞೆಗಳು ಮತ್ತು ಪ್ರಶ್ನೆಗಳು',
    suggestedPrompts: [
      'ಇಂದು ನನ್ನ ಡೋರ್‌ಬೆಲ್ ಬಾರಿಸಿತೇ?',
      'ಇಂದು ಯಾವುದೇ ಅಲಾರಾಂ ಶಬ್ದ ದಾಖಲಾಗಿದೆಯೇ?',
      'ಕಳೆದ ಒಂದು ಗಂಟೆಯಲ್ಲಿ ಏನಾಯಿತು?',
      'ಕೊನೆಯದಾಗಿ ಗುರುತಿಸಿದ ಶಬ್ದ ಯಾವುದು?',
      'ಇಂದು ನಾಯಿ ಎಷ್ಟು ಬಾರಿ ಬೊಗಳಿದೆ?',
      'ನೀವು ಕೇಳುತ್ತಿದ್ದೀರಾ?',
      'ಮೇಲ್ವಿಚಾರಣೆ ವಿರಾಮಗೊಳಿಸಿ.',
      'ಕೊನೆಯ ಎಚ್ಚರಿಕೆಯನ್ನು ಪುನರಾವರ್ತಿಸಿ.',
    ],
    responseBannerLabel: 'ಸೋನೋರಾ ಸಹಾಯಕ ಉತ್ತರ',
    matchedRecordsLabel: 'ಪರಿಸರ ಸ್ಮೃತಿಯಿಂದ ದೊರೆತ ದಾಖಲೆಗಳು',
    historyHeading: 'ಸಂಭಾಷಣೆ ಇತಿಹಾಸ',
    clearHistoryButton: 'ಸಂಭಾಷಣೆ ಇತಿಹಾಸ ತೆರವುಗೊಳಿಸಿ',
    clearHistoryTitle: 'ಸಂಭಾಷಣೆ ಇತಿಹಾಸ ತೆರವುಗೊಳಿಸಿ',
    clearHistoryDesc:
      'ಸ್ಥಳೀಯ ಬ್ರೌಸರ್ ಸಂಗ್ರಹಣೆಯಿಂದ ಸೋನೋರಾ ಸಂಭಾಷಣೆಗಳನ್ನು ತೆಗೆದುಹಾಕಿ. ಪರಿಸರ ಸ್ಮೃತಿ ದಾಖಲೆಗಳು ಸುರಕ್ಷಿತವಾಗಿರುತ್ತವೆ.',
    clearHistoryConfirm: 'ಇತಿಹಾಸ ತೆರವುಗೊಳಿಸಿ',
    cancel: 'ರದ್ದುಮಾಡಿ',
    emptyHistoryText:
      'ಇನ್ನೂ ಯಾವುದೇ ಸಂಭಾಷಣೆ ಇಲ್ಲ. ಮೇಲಿನ ಧ್ವನಿ ಬಟನ್ ಒತ್ತಿರಿ, ಆಜ್ಞೆ ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಸೂಚಿಸಿದ ಪ್ರಶ್ನೆ ಆಯ್ಕೆಮಾಡಿ.',
    monitoringActiveNotice:
      'ಈ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ನೇರ ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ಸಕ್ರಿಯವಾಗಿದೆ.',
    monitoringPausedForVoiceNotice:
      'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಸಮಯದಲ್ಲಿ ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆಯನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ ಮತ್ತು ನಂತರ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಪುನರಾರಂಭವಾಗುತ್ತದೆ.',
    monitoringPausedByUserNotice:
      'ಪರಿಸರ ಮೇಲ್ವಿಚಾರಣೆ ವಿರಾಮದಲ್ಲಿದೆ. "ಮೇಲ್ವಿಚಾರಣೆ ಮುಂದುವರಿಸಿ" ಎಂದು ಹೇಳಿ ಅಥವಾ ಬಟನ್ ಒತ್ತಿರಿ.',
    resumeMonitoringQuick: 'ಮೇಲ್ವಿಚಾರಣೆ ಮುಂದುವರಿಸಿ',
    stopMonitoringQuick: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
    recognitionStateLabels: {
      idle: 'ಸಿದ್ಧ',
      starting: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ...',
      listening: 'ಕೇಳುತ್ತಿದೆ',
      processing: 'ಪ್ರಕ್ರಿಯೆಗೊಳಿಸುತ್ತಿದೆ...',
      success: 'ಗುರುತಿಸಲಾಗಿದೆ',
      no_speech: 'ಯಾವುದೇ ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ',
      permission_denied: 'ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ',
      unsupported: 'ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ',
      network_error: 'ನೆಟ್‌ವರ್ಕ್ ದೋಷ',
      error: 'ಗುರುತಿಸುವಿಕೆ ದೋಷ',
      cancelled: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ರದ್ದಾಗಿದೆ',
    },
    ttsStateLabels: {
      idle: 'ಮಾತನಾಡಲು ಸಿದ್ಧ',
      queued: 'ಸರದಿಯಲ್ಲಿದೆ',
      speaking: 'ಮಾತನಾಡುತ್ತಿದೆ',
      completed: 'ಹೇಳಲಾಗಿದೆ',
      cancelled: 'ಮಾತು ನಿಲ್ಲಿಸಲಾಗಿದೆ',
      failed: 'ಧ್ವನಿ ಪ್ಲೇಬ್ಯಾಕ್ ವಿಫಲವಾಗಿದೆ',
      voice_unavailable: 'ಕನ್ನಡ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ',
    },
  },
  settingsLanguage: {
    heading: 'ಭಾಷೆ ಮತ್ತು ಧ್ವನಿ ಪ್ರವೇಶಸಾಧ್ಯತೆ',
    activeLocaleLabel: 'ಸಕ್ರಿಯ ಲೋಕೇಲ್',
    recognitionStatusLabel: 'ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ',
    ttsStatusLabel: 'ಮಾತಿನ ಧ್ವನಿ ಔಟ್‌ಪುಟ್',
    supported: 'API ಲಭ್ಯವಿದೆ',
    unsupported: 'ಬೆಂಬಲಿತವಾಗಿಲ್ಲ',
    available: 'ಲಭ್ಯವಿದೆ',
    unavailable: 'ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ',
    englishNote: 'ಇಂಗ್ಲಿಷ್ UI, ಆಜ್ಞೆಗಳು, ಸ್ಮೃತಿ ಉತ್ತರಗಳು ಮತ್ತು en-IN ಭಾಷಾ ಲೋಕೇಲ್.',
    hindiNote: 'ಹಿಂದಿ UI ಲೇಬಲ್‌ಗಳು, ಧ್ವನಿ/ಪಠ್ಯ ಆಜ್ಞೆಗಳು, ಸ್ಮೃತಿ ಉತ್ತರಗಳು ಮತ್ತು hi-IN ಲೋಕೇಲ್.',
    kannadaNote: 'ಕನ್ನಡ UI ಲೇಬಲ್‌ಗಳು, ಧ್ವನಿ/ಪಠ್ಯ ಆಜ್ಞೆಗಳು, ಸ್ಮೃತಿ ಉತ್ತರಗಳು ಮತ್ತು kn-IN ಲೋಕೇಲ್.',
  },
};

export function getLocalizedStrings(language: LanguageOption): LocalizedUiStrings {
  switch (language) {
    case 'Hindi':
      return HINDI_STRINGS;
    case 'Kannada':
      return KANNADA_STRINGS;
    case 'English':
    default:
      return ENGLISH_STRINGS;
  }
}
