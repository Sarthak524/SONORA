import { LanguageOption, VoiceRecognitionState } from '../types/sonora';
import { getLocaleForLanguage } from './languageService';

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onstart: (() => void) | null;
  onspeechend?: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isVoiceRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export interface VoiceCaptureCallbacks {
  language?: LanguageOption;
  recognitionCtorOverride?: SpeechRecognitionConstructor | null;
  onStateChange?: (state: VoiceRecognitionState, detailMessage?: string) => void;
  onStart?: () => void;
  onInterimTranscript?: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onError: (message: string, state: VoiceRecognitionState) => void;
  onEnd?: (finalState: VoiceRecognitionState) => void;
}

function localizedRecognitionMessage(
  code:
    | 'unsupported'
    | 'permission_denied'
    | 'no_speech'
    | 'network_error'
    | 'language_unsupported'
    | 'cancelled'
    | 'generic_error',
  language: LanguageOption,
  rawError?: string
): string {
  if (language === 'Hindi') {
    switch (code) {
      case 'unsupported':
        return 'इस ब्राउज़र में वॉइस स्पीच रिकग्निशन उपलब्ध नहीं है। आप नीचे कमांड या प्रश्न टाइप कर सकते हैं।';
      case 'permission_denied':
        return 'माइक्रोफ़ोन अनुमति अस्वीकृत कर दी गई है। वॉइस उपयोग के लिए अनुमति दें या नीचे टाइप करें।';
      case 'no_speech':
        return 'कोई आवाज़ नहीं सुनाई दी। दोबारा प्रयास करने के लिए बटन दबाएं या नीचे टाइप करें।';
      case 'network_error':
        return 'वॉइस रिकग्निशन में नेटवर्क त्रुटि हुई। कनेक्शन जांचें या नीचे टाइप करें।';
      case 'language_unsupported':
        return 'यह ब्राउज़र हिंदी (hi-IN) स्पीच रिकग्निशन का समर्थन नहीं करता। आप नीचे हिंदी या अंग्रेज़ी में टाइप कर सकते हैं।';
      case 'cancelled':
        return 'वॉइस इनपुट रद्द कर दिया गया।';
      case 'generic_error':
      default:
        return `वॉइस रिकग्निशन विफल रहा (${rawError ?? 'unknown'})। आप नीचे टाइप कर सकते हैं।`;
    }
  }

  if (language === 'Kannada') {
    switch (code) {
      case 'unsupported':
        return 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗಿನ ಬಾಕ್ಸ್‌ನಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ ಕೇಳಬಹುದು.';
      case 'permission_denied':
        return 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.';
      case 'no_speech':
        return 'ಯಾವುದೇ ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಬಟನ್ ಒತ್ತಿರಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.';
      case 'network_error':
        return 'ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯಲ್ಲಿ ನೆಟ್‌ವರ್ಕ್ ದೋಷ ಉಂಟಾಗಿದೆ. ದಯವಿಟ್ಟು ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.';
      case 'language_unsupported':
        return 'ಈ ಬ್ರೌಸರ್ ಕನ್ನಡ (kn-IN) ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆಯನ್ನು ಬೆಂಬಲಿಸುವುದಿಲ್ಲ. ಕೆಳಗೆ ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಟೈಪ್ ಮಾಡಬಹುದು.';
      case 'cancelled':
        return 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.';
      case 'generic_error':
      default:
        return `ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ವಿಫಲವಾಗಿದೆ (${rawError ?? 'unknown'}). ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.`;
    }
  }

  switch (code) {
    case 'unsupported':
      return 'Speech recognition is not supported in this browser. Type your command or question below.';
    case 'permission_denied':
      return 'Microphone permission for voice input was denied. Allow access in browser settings or type below.';
    case 'no_speech':
      return 'No speech was detected. Press Ask SONORA by Voice to try again, or type below.';
    case 'network_error':
      return 'Speech recognition failed due to a network error. Check connectivity or type your command below.';
    case 'language_unsupported':
      return 'This browser does not support speech recognition for the selected language. Typed input works anytime.';
    case 'cancelled':
      return 'Voice input was cancelled.';
    case 'generic_error':
    default:
      return `Voice recognition failed (${rawError ?? 'unknown'}). Type your command or question below.`;
  }
}

const STARTUP_WATCHDOG_MS = 6000;

export class VoiceQuerySession {
  private recognition: SpeechRecognitionLike | null = null;
  private state: VoiceRecognitionState = 'idle';
  private userCancelled = false;
  private activeLanguage: LanguageOption = 'English';
  private startupTimer: number | null = null;
  private callbacksRef: VoiceCaptureCallbacks | null = null;

  public getState(): VoiceRecognitionState {
    return this.state;
  }

  public isActive(): boolean {
    return (
      this.state === 'starting' ||
      this.state === 'listening' ||
      this.state === 'processing'
    );
  }

  private clearStartupTimer(): void {
    if (this.startupTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  }

  private transition(next: VoiceRecognitionState, detail?: string): void {
    this.state = next;
    this.callbacksRef?.onStateChange?.(next, detail);
  }

  public start(callbacks: VoiceCaptureCallbacks): boolean {
    const language = callbacks.language ?? 'English';
    this.activeLanguage = language;

    // Duplicate activation protection: ignore concurrent start requests while already active
    if (this.isActive()) {
      return false;
    }

    const Ctor =
      callbacks.recognitionCtorOverride !== undefined
        ? callbacks.recognitionCtorOverride
        : getSpeechRecognitionConstructor();

    this.callbacksRef = callbacks;

    if (!Ctor) {
      const msg = localizedRecognitionMessage('unsupported', language);
      this.transition('unsupported', msg);
      callbacks.onError(msg, 'unsupported');
      callbacks.onEnd?.('unsupported');
      return false;
    }

    this.userCancelled = false;
    this.transition('starting');

    try {
      const rec = new Ctor();
      rec.lang = getLocaleForLanguage(language);
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      let receivedFinal = false;
      let latestTranscript = '';
      let ended = false;

      const finalizeOnce = (finalState: VoiceRecognitionState) => {
        if (ended) return;
        ended = true;
        this.clearStartupTimer();
        this.recognition = null;
        this.state = finalState;
        callbacks.onEnd?.(finalState);
      };

      if (typeof window !== 'undefined') {
        this.clearStartupTimer();
        this.startupTimer = window.setTimeout(() => {
          if (this.state === 'starting' && this.recognition === rec) {
            const msg = localizedRecognitionMessage(
              'generic_error',
              language,
              'start-timeout'
            );
            try {
              rec.abort();
            } catch {
              // Ignore
            }
            this.transition('error', msg);
            callbacks.onError(msg, 'error');
            finalizeOnce('error');
          }
        }, STARTUP_WATCHDOG_MS);
      }

      rec.onstart = () => {
        this.clearStartupTimer();
        if (this.userCancelled) return;
        this.transition('listening');
        callbacks.onStart?.();
      };

      rec.onspeechend = () => {
        if (!receivedFinal && !this.userCancelled && this.state === 'listening') {
          this.transition('processing');
        }
      };

      rec.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript ?? '';
          if (res?.isFinal) {
            finalText += `${text} `;
          } else {
            interim += `${text} `;
          }
        }
        const cleanedFinal = finalText.trim();
        const cleanedInterim = interim.trim();
        if (cleanedInterim) {
          latestTranscript = cleanedInterim;
          callbacks.onInterimTranscript?.(cleanedInterim);
        }
        if (cleanedFinal) {
          receivedFinal = true;
          latestTranscript = cleanedFinal;
          this.transition('success', cleanedFinal);
          callbacks.onFinalTranscript(cleanedFinal);
        }
      };

      rec.onerror = (event) => {
        this.clearStartupTimer();
        const code = event?.error ?? 'unknown';

        if (this.userCancelled || code === 'aborted') {
          const cancelMsg = localizedRecognitionMessage('cancelled', language);
          this.transition('cancelled', cancelMsg);
          finalizeOnce('cancelled');
          return;
        }

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          const msg = localizedRecognitionMessage('permission_denied', language);
          this.transition('permission_denied', msg);
          callbacks.onError(msg, 'permission_denied');
          finalizeOnce('permission_denied');
          return;
        }

        if (code === 'no-speech') {
          const msg = localizedRecognitionMessage('no_speech', language);
          this.transition('no_speech', msg);
          callbacks.onError(msg, 'no_speech');
          finalizeOnce('no_speech');
          return;
        }

        if (code === 'network') {
          const msg = localizedRecognitionMessage('network_error', language);
          this.transition('network_error', msg);
          callbacks.onError(msg, 'network_error');
          finalizeOnce('network_error');
          return;
        }

        if (code === 'language-not-supported') {
          const msg = localizedRecognitionMessage('language_unsupported', language);
          this.transition('error', msg);
          callbacks.onError(msg, 'error');
          finalizeOnce('error');
          return;
        }

        const msg = localizedRecognitionMessage('generic_error', language, code);
        this.transition('error', msg);
        callbacks.onError(msg, 'error');
        finalizeOnce('error');
      };

      rec.onend = () => {
        this.clearStartupTimer();
        if (ended) return;

        if (this.userCancelled) {
          const cancelMsg = localizedRecognitionMessage('cancelled', language);
          this.transition('cancelled', cancelMsg);
          finalizeOnce('cancelled');
          return;
        }

        if (!receivedFinal && latestTranscript.trim()) {
          receivedFinal = true;
          const fallbackFinal = latestTranscript.trim();
          this.transition('success', fallbackFinal);
          callbacks.onFinalTranscript(fallbackFinal);
          finalizeOnce('success');
          return;
        }

        if (!receivedFinal && this.state === 'listening') {
          const msg = localizedRecognitionMessage('no_speech', language);
          this.transition('no_speech', msg);
          callbacks.onError(msg, 'no_speech');
          finalizeOnce('no_speech');
          return;
        }

        finalizeOnce(this.state === 'success' ? 'success' : this.state);
      };

      this.recognition = rec;
      rec.start();
      return true;
    } catch (err) {
      this.clearStartupTimer();
      this.recognition = null;
      const errDetail = err instanceof Error ? err.message : 'start-failed';
      const msg = localizedRecognitionMessage('generic_error', language, errDetail);
      this.transition('error', msg);
      callbacks.onError(msg, 'error');
      callbacks.onEnd?.('error');
      return false;
    }
  }

  public stop(): void {
    const rec = this.recognition;
    if (!rec) return;
    if (this.state === 'listening') {
      this.transition('processing');
    }
    try {
      rec.stop();
    } catch {
      // Ignore stop errors
    }
  }

  public cancel(): void {
    this.clearStartupTimer();
    this.userCancelled = true;
    const rec = this.recognition;
    this.recognition = null;
    const msg = localizedRecognitionMessage('cancelled', this.activeLanguage);
    this.transition('cancelled', msg);
    if (rec) {
      try {
        rec.abort();
      } catch {
        try {
          rec.stop();
        } catch {
          // Ignore
        }
      }
    }
    this.callbacksRef?.onEnd?.('cancelled');
  }

  public resetToIdle(): void {
    if (!this.isActive()) {
      this.transition('idle');
    }
  }
}
