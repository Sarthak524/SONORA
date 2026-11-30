import {
  AssistantTtsState,
  LanguageOption,
  PriorityLevel,
  SpeechActivationState,
  SpeechDeliveryStatus,
  SpeechSource,
} from '../types/sonora';
import { getLocaleForLanguage, getLanguagePrefix } from './languageService';

export interface SpeechQueueEntry {
  queueId: string;
  eventId: string;
  category: string;
  text: string;
  priority: PriorityLevel;
  source: SpeechSource;
  language: LanguageOption;
  rate: number;
  volume: number;
  isRepeat: boolean;
  isConfirmation: boolean;
  createdAtMs: number;
  expiresAtMs: number;
  onStart?: () => void;
  onStatusChange?: (status: SpeechDeliveryStatus, errorReason?: string) => void;
  onTtsStateChange?: (state: AssistantTtsState, errorReason?: string) => void;
}

export interface EnqueueSpeechInput {
  eventId: string;
  category: string;
  text: string;
  priority: PriorityLevel;
  source: SpeechSource;
  language: LanguageOption;
  rate: number;
  volume: number;
  isRepeat?: boolean;
  isConfirmation?: boolean;
  ttlMs?: number;
  onStart?: () => void;
  onStatusChange?: (status: SpeechDeliveryStatus, errorReason?: string) => void;
  onTtsStateChange?: (state: AssistantTtsState, errorReason?: string) => void;
}

export interface SpeechEngineSnapshot {
  supported: boolean;
  activationState: SpeechActivationState;
  voicesLoaded: boolean;
  voiceCount: number;
  selectedVoiceName: string | null;
  selectedVoiceLang: string | null;
  languageVoiceAvailable: boolean;
  languageNotice: string | null;
  isSpeaking: boolean;
  queueLength: number;
  lastError: string | null;
}

/**
 * Enforces Stage 6 §7.2 priority order:
 * 1. Urgent confirmed environmental alerts (microphone high: 40)
 * 2. Other confirmed environmental alerts (microphone medium/low & demo: 26..34)
 * 3. Conversational assistant responses (20)
 * 4. Non-essential confirmations (10)
 */
export function computeSpeechQueueRank(
  entry: Pick<SpeechQueueEntry, 'source' | 'priority' | 'isConfirmation'>
): number {
  if (entry.source === 'microphone') {
    if (entry.priority === 'high') return 40;
    if (entry.priority === 'medium') return 32;
    return 28;
  }
  if (entry.source === 'demo') {
    if (entry.priority === 'high') return 34;
    if (entry.priority === 'medium') return 30;
    return 26;
  }
  // assistant
  return entry.isConfirmation ? 10 : 20;
}

const DEFAULT_QUEUE_TTL_MS = 14000;
const DUPLICATE_CATEGORY_WINDOW_MS = 1500;
const MAX_PENDING_QUEUE = 6;
const UTTERANCE_WATCHDOG_MS = 18000;

export function isWebSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.0;
  return Math.min(1.6, Math.max(0.6, rate));
}

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0.95;
  return Math.min(1.0, Math.max(0.0, volume));
}

export function selectVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  language: LanguageOption
): {
  voice: SpeechSynthesisVoice | null;
  languageVoiceAvailable: boolean;
  notice: string | null;
} {
  const targetLocale = getLocaleForLanguage(language).toLowerCase();
  const targetPrefix = getLanguagePrefix(language);

  if (!voices || voices.length === 0) {
    return {
      voice: null,
      languageVoiceAvailable: false,
      notice:
        language === 'Hindi'
          ? 'इस ब्राउज़र में अभी कोई स्पीच आवाज़ लोड नहीं हुई है। दृश्य सूचनाएँ सक्रिय हैं।'
          : language === 'Kannada'
          ? 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ಧ್ವನಿ ಲೋಡ್ ಆಗಿಲ್ಲ. ದೃಶ್ಯ ಸೂಚನೆಗಳು ಸಕ್ರಿಯವಾಗಿವೆ.'
          : 'No speech synthesis voices are currently exposed by this browser. Visual alerts remain active.',
    };
  }

  if (language === 'Hindi' || language === 'Kannada') {
    const exactVoice =
      voices.find(
        (v) => v.lang.toLowerCase() === targetLocale && v.localService
      ) || voices.find((v) => v.lang.toLowerCase() === targetLocale);
    const prefixVoice =
      exactVoice ||
      voices.find(
        (v) => v.lang.toLowerCase().startsWith(targetPrefix) && v.localService
      ) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));

    if (prefixVoice) {
      return {
        voice: prefixVoice,
        languageVoiceAvailable: true,
        notice: null,
      };
    }

    // Do NOT silently substitute an English voice for Hindi or Kannada
    return {
      voice: null,
      languageVoiceAvailable: false,
      notice:
        language === 'Hindi'
          ? 'इस ब्राउज़र/डिवाइस में हिंदी (hi-IN) स्पीच आवाज़ उपलब्ध नहीं है। गलत भाषा में बोलने के बजाय उत्तर स्क्रीन पर दिखाया जाएगा।'
          : 'ಈ ಬ್ರೌಸರ್/ಸಾಧನದಲ್ಲಿ ಕನ್ನಡ (kn-IN) ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ತಪ್ಪು ಭಾಷೆಯಲ್ಲಿ ಓದುವ ಬದಲು ಉತ್ತರವನ್ನು ಪರದೆಯ ಮೇಲೆ ತೋರಿಸಲಾಗುತ್ತದೆ.',
    };
  }

  // English preferred (en-IN first, then local en, then any en)
  const englishVoice =
    voices.find((v) => v.lang.toLowerCase() === 'en-in' && v.localService) ||
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en') && v.localService) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    voices[0];

  const isEnglish = englishVoice.lang.toLowerCase().startsWith('en');
  return {
    voice: englishVoice,
    languageVoiceAvailable: isEnglish,
    notice: isEnglish
      ? null
      : `No English voice found; using "${englishVoice.name}" (${englishVoice.lang}).`,
  };
}

/**
 * Central Web Speech API priority queue service shared across Live Radar, Ask SONORA, and Demo Mode.
 * Enforces Stage 6 priority precedence, strict language voice honesty, and accurate TTS lifecycle states.
 */
class SpeechService {
  private queue: SpeechQueueEntry[] = [];
  private currentEntry: SpeechQueueEntry | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeWarmupUtterance: SpeechSynthesisUtterance | null = null;
  private lastWarmupAtMs = 0;
  private isSpeaking = false;
  private cancellingCurrent = false;
  private watchdogTimer: number | null = null;
  private recentSpokenByCategory = new Map<string, number>();
  private listeners = new Set<(snap: SpeechEngineSnapshot) => void>();
  private voices: SpeechSynthesisVoice[] = [];
  private activeLanguage: LanguageOption = 'English';
  private activationState: SpeechActivationState = isWebSpeechSupported()
    ? 'uninitialized'
    : 'unavailable';
  private lastError: string | null = null;
  private voicesListenerAttached = false;

  constructor() {
    this.attachVoicesListener();
    this.refreshVoices();
  }

  private attachVoicesListener(): void {
    if (this.voicesListenerAttached || !isWebSpeechSupported()) return;
    this.voicesListenerAttached = true;
    try {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.refreshVoices();
      });
    } catch {
      // Non-fatal on browsers without EventTarget speechSynthesis
    }
  }

  public refreshVoices(): void {
    if (!isWebSpeechSupported()) {
      this.voices = [];
      this.activationState = 'unavailable';
      this.emit();
      return;
    }
    try {
      this.voices = window.speechSynthesis.getVoices() ?? [];
    } catch {
      this.voices = [];
    }
    if (this.activationState === 'unavailable') {
      this.activationState = 'uninitialized';
    }
    this.emit();
  }

  public setLanguage(language: LanguageOption): void {
    if (this.activeLanguage !== language) {
      this.activeLanguage = language;
      this.emit();
    }
  }

  public getVoices(): SpeechSynthesisVoice[] {
    return this.voices;
  }

  public unlockOnUserGesture(): {
    supported: boolean;
    activationState: SpeechActivationState;
    voiceCount: number;
  } {
    if (!isWebSpeechSupported()) {
      this.activationState = 'unavailable';
      this.lastError =
        'Web Speech synthesis is not supported in this browser. Visual alerts remain active.';
      this.emit();
      return {
        supported: false,
        activationState: 'unavailable',
        voiceCount: 0,
      };
    }

    this.attachVoicesListener();
    this.refreshVoices();

    try {
      if (typeof window.speechSynthesis.resume === 'function') {
        window.speechSynthesis.resume();
      }
    } catch {
      // Non-fatal
    }

    if (
      this.activationState === 'uninitialized' ||
      this.activationState === 'gesture_required' ||
      this.activationState === 'error'
    ) {
      this.activationState = 'ready';
      this.lastError = null;
    }

    const nowMs = Date.now();
    if (
      !this.isSpeaking &&
      !window.speechSynthesis.speaking &&
      !this.activeWarmupUtterance &&
      nowMs - this.lastWarmupAtMs > 250
    ) {
      this.lastWarmupAtMs = nowMs;
      try {
        const warmup = new SpeechSynthesisUtterance(' ');
        warmup.volume = 0;
        warmup.rate = 2;
        const pick = selectVoiceForLanguage(this.voices, this.activeLanguage);
        if (pick.voice) {
          warmup.voice = pick.voice;
          warmup.lang = pick.voice.lang;
        } else {
          warmup.lang = getLocaleForLanguage(this.activeLanguage);
        }
        this.activeWarmupUtterance = warmup;
        const clearWarmupRef = () => {
          if (this.activeWarmupUtterance === warmup) {
            this.activeWarmupUtterance = null;
          }
        };
        warmup.onend = () => {
          clearWarmupRef();
          if (
            this.activationState !== 'gesture_required' &&
            this.activationState !== 'unavailable'
          ) {
            this.activationState = 'ready';
            this.lastError = null;
            this.emit();
          }
        };
        warmup.onerror = (evt) => {
          clearWarmupRef();
          const code = typeof evt?.error === 'string' ? evt.error : '';
          if (code === 'not-allowed') {
            this.activationState = 'gesture_required';
            this.lastError =
              'Browser blocked automatic speech activation. Click Activate Spoken Alerts to enable voice output.';
            this.emit();
          } else if (code === 'synthesis-unavailable') {
            this.activationState = 'unavailable';
            this.lastError =
              'No speech synthesis engine is available on this device.';
            this.emit();
          }
        };
        window.speechSynthesis.speak(warmup);
        if (typeof window.setTimeout === 'function') {
          window.setTimeout(clearWarmupRef, 800);
        }
      } catch {
        this.activeWarmupUtterance = null;
      }
    }

    this.emit();

    return {
      supported: true,
      activationState: this.activationState,
      voiceCount: this.voices.length,
    };
  }

  public prime(): void {
    this.unlockOnUserGesture();
  }

  public getSnapshot(language: LanguageOption = this.activeLanguage): SpeechEngineSnapshot {
    const supported = isWebSpeechSupported();
    const resolved = selectVoiceForLanguage(this.voices, language);
    return {
      supported,
      activationState: supported ? this.activationState : 'unavailable',
      voicesLoaded: this.voices.length > 0,
      voiceCount: this.voices.length,
      selectedVoiceName: resolved.voice?.name ?? null,
      selectedVoiceLang: resolved.voice?.lang ?? null,
      languageVoiceAvailable: supported && resolved.languageVoiceAvailable,
      languageNotice: supported
        ? resolved.notice
        : 'Web Speech API is not supported in this browser. Visual alerts remain active.',
      isSpeaking: this.isSpeaking,
      queueLength: this.queue.length,
      lastError: this.lastError,
    };
  }

  public subscribe(listener: (snap: SpeechEngineSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snap));
  }

  /**
   * Exposed primarily for testing queue prioritization & preemption behavior cleanly.
   */
  public getQueueSnapshotForTest(): Array<{
    eventId: string;
    source: SpeechSource;
    priority: PriorityLevel;
    rank: number;
  }> {
    return this.queue.map((item) => ({
      eventId: item.eventId,
      source: item.source,
      priority: item.priority,
      rank: computeSpeechQueueRank(item),
    }));
  }

  public enqueue(input: EnqueueSpeechInput): 'queued' | 'duplicate_skipped' | 'unavailable' {
    this.activeLanguage = input.language;
    this.pruneExpiredQueue();

    if (!isWebSpeechSupported()) {
      const msg =
        'Speech synthesis is not supported in this browser. Visual alerts remain active.';
      this.lastError = msg;
      input.onStatusChange?.('speech_unavailable', msg);
      input.onTtsStateChange?.('voice_unavailable', msg);
      this.emit();
      return 'unavailable';
    }

    // Refresh voices synchronously so language availability checks are accurate
    try {
      const freshVoices = window.speechSynthesis.getVoices();
      if (freshVoices && freshVoices.length > 0) {
        this.voices = freshVoices;
      }
    } catch {
      // Non-fatal
    }

    // Strict multilingual honesty: if Hindi or Kannada is selected and voices are loaded
    // without any matching hi*/kn* voice, do NOT silently read in an English voice.
    if (
      (input.language === 'Hindi' || input.language === 'Kannada') &&
      this.voices.length > 0
    ) {
      const voicePick = selectVoiceForLanguage(this.voices, input.language);
      if (!voicePick.languageVoiceAvailable) {
        const msg =
          voicePick.notice ??
          `No ${input.language} speech voice is available in this browser.`;
        this.lastError = msg;
        input.onStatusChange?.('speech_unavailable', msg);
        input.onTtsStateChange?.('voice_unavailable', msg);
        this.emit();
        return 'unavailable';
      }
    }

    const now = Date.now();
    const isRepeat = Boolean(input.isRepeat);

    if (!isRepeat) {
      if (
        this.currentEntry?.eventId === input.eventId ||
        this.queue.some((q) => q.eventId === input.eventId)
      ) {
        return 'duplicate_skipped';
      }

      const hasPendingSameCategory = this.queue.some(
        (q) => q.category === input.category && q.source === input.source
      );
      const lastSpokenAt =
        this.recentSpokenByCategory.get(`${input.source}:${input.category}`) ?? 0;
      if (
        hasPendingSameCategory ||
        now - lastSpokenAt < DUPLICATE_CATEGORY_WINDOW_MS
      ) {
        return 'duplicate_skipped';
      }
    }

    const entry: SpeechQueueEntry = {
      queueId: `sp-${now}-${Math.random().toString(36).slice(2, 7)}`,
      eventId: input.eventId,
      category: input.category,
      text: input.text,
      priority: input.priority,
      source: input.source,
      language: input.language,
      rate: clampRate(input.rate),
      volume: clampVolume(input.volume),
      isRepeat,
      isConfirmation: Boolean(input.isConfirmation),
      createdAtMs: now,
      expiresAtMs: now + (input.ttlMs ?? DEFAULT_QUEUE_TTL_MS),
      onStart: input.onStart,
      onStatusChange: input.onStatusChange,
      onTtsStateChange: input.onTtsStateChange,
    };

    if (this.queue.length >= MAX_PENDING_QUEUE) {
      let dropIndex = 0;
      for (let i = 1; i < this.queue.length; i++) {
        if (
          computeSpeechQueueRank(this.queue[i]) <
          computeSpeechQueueRank(this.queue[dropIndex])
        ) {
          dropIndex = i;
        }
      }
      const [dropped] = this.queue.splice(dropIndex, 1);
      dropped?.onStatusChange?.('cancelled', 'Superseded in speech queue.');
      dropped?.onTtsStateChange?.('cancelled', 'Superseded in speech queue.');
    }

    // Insert strictly by Stage 6 queue rank (Urgent Alert > Standard Alert > Assistant Response > Confirmation)
    const entryRank = computeSpeechQueueRank(entry);
    const insertIdx = this.queue.findIndex(
      (existing) => computeSpeechQueueRank(existing) < entryRank
    );
    if (insertIdx === -1) {
      this.queue.push(entry);
    } else {
      this.queue.splice(insertIdx, 0, entry);
    }

    entry.onTtsStateChange?.('queued');
    this.lastError = null;

    // Urgent environmental alerts preempt active conversational assistant speech immediately
    if (
      entry.source === 'microphone' &&
      entry.priority === 'high' &&
      this.isSpeaking &&
      this.currentEntry?.source === 'assistant'
    ) {
      this.stopCurrentForPreemption();
    }

    this.emit();
    this.processNext();
    return 'queued';
  }

  private stopCurrentForPreemption(): void {
    this.clearWatchdog();
    if (this.currentEntry) {
      this.cancellingCurrent = true;
      this.currentEntry.onStatusChange?.(
        'cancelled',
        'Interrupted by urgent environmental alert.'
      );
      this.currentEntry.onTtsStateChange?.(
        'cancelled',
        'Interrupted by urgent environmental alert.'
      );
      this.currentEntry = null;
    }
    this.activeUtterance = null;
    this.isSpeaking = false;
    if (isWebSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public stopAll(sourceFilter?: SpeechSource): void {
    if (sourceFilter) {
      const remaining: SpeechQueueEntry[] = [];
      for (const item of this.queue) {
        if (item.source === sourceFilter) {
          item.onStatusChange?.('cancelled', 'Stopped by user or session change.');
          item.onTtsStateChange?.('cancelled', 'Stopped by user or session change.');
        } else {
          remaining.push(item);
        }
      }
      this.queue = remaining;

      // Never cancel another source (e.g., conversational stop must never kill environmental alerts)
      if (!this.currentEntry || this.currentEntry.source !== sourceFilter) {
        this.emit();
        return;
      }
    } else {
      for (const item of this.queue) {
        item.onStatusChange?.('cancelled', 'Speech stopped.');
        item.onTtsStateChange?.('cancelled', 'Speech stopped.');
      }
      this.queue = [];
    }

    this.clearWatchdog();
    if (this.currentEntry) {
      this.cancellingCurrent = true;
      this.currentEntry.onStatusChange?.('cancelled', 'Speech stopped.');
      this.currentEntry.onTtsStateChange?.('cancelled', 'Speech stopped.');
      this.currentEntry = null;
    }
    this.activeUtterance = null;
    this.isSpeaking = false;

    if (isWebSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel errors
      }
    }

    this.emit();
  }

  private pruneExpiredQueue(): void {
    const now = Date.now();
    if (this.queue.length === 0) return;
    const kept: SpeechQueueEntry[] = [];
    for (const item of this.queue) {
      if (now > item.expiresAtMs) {
        item.onStatusChange?.('cancelled', 'Queued alert expired before playback.');
        item.onTtsStateChange?.('cancelled', 'Queued alert expired before playback.');
      } else {
        kept.push(item);
      }
    }
    this.queue = kept;
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private processNext(): void {
    this.pruneExpiredQueue();

    if (this.isSpeaking || this.queue.length === 0) {
      this.emit();
      return;
    }

    if (!isWebSpeechSupported()) {
      const msg = 'Speech synthesis is unavailable in this browser.';
      this.lastError = msg;
      while (this.queue.length > 0) {
        const item = this.queue.shift();
        item?.onStatusChange?.('speech_unavailable', msg);
        item?.onTtsStateChange?.('voice_unavailable', msg);
      }
      this.emit();
      return;
    }

    const next = this.queue.shift();
    if (!next) return;

    try {
      const freshVoices = window.speechSynthesis.getVoices();
      if (freshVoices && freshVoices.length > 0) {
        this.voices = freshVoices;
      }
    } catch {
      // Non-fatal
    }

    const voicePick = selectVoiceForLanguage(this.voices, next.language);
    if (
      (next.language === 'Hindi' || next.language === 'Kannada') &&
      this.voices.length > 0 &&
      !voicePick.languageVoiceAvailable
    ) {
      const msg =
        voicePick.notice ??
        `No ${next.language} speech voice is available in this browser.`;
      this.lastError = msg;
      next.onStatusChange?.('speech_unavailable', msg);
      next.onTtsStateChange?.('voice_unavailable', msg);
      this.emit();
      this.processNext();
      return;
    }

    this.currentEntry = next;
    this.isSpeaking = true;
    this.cancellingCurrent = false;
    this.emit();

    try {
      const utterance = new SpeechSynthesisUtterance(next.text);
      this.activeUtterance = utterance;

      if (voicePick.voice) {
        utterance.voice = voicePick.voice;
        utterance.lang = voicePick.voice.lang;
      } else {
        utterance.lang = getLocaleForLanguage(next.language);
      }

      utterance.rate = next.rate;
      utterance.pitch = 1.0;
      utterance.volume = next.volume;

      let settled = false;
      const finishCurrent = (
        status: SpeechDeliveryStatus,
        errorReason?: string
      ) => {
        if (settled) return;
        settled = true;
        // Ignore stale callbacks from an utterance that was already cancelled/preempted
        if (this.activeUtterance !== utterance) {
          return;
        }
        this.clearWatchdog();

        const finishedEntry = this.currentEntry;
        this.currentEntry = null;
        this.activeUtterance = null;
        this.isSpeaking = false;

        if (!this.cancellingCurrent && finishedEntry?.queueId === next.queueId) {
          if (status === 'spoken') {
            this.recentSpokenByCategory.set(
              `${next.source}:${next.category}`,
              Date.now()
            );
            this.lastError = null;
            next.onTtsStateChange?.('completed');
          } else if (status === 'cancelled') {
            next.onTtsStateChange?.('cancelled', errorReason);
          } else if (status === 'speech_unavailable') {
            if (errorReason) this.lastError = errorReason;
            next.onTtsStateChange?.('voice_unavailable', errorReason);
          } else {
            if (errorReason) this.lastError = errorReason;
            next.onTtsStateChange?.('failed', errorReason);
          }
          next.onStatusChange?.(status, errorReason);
        }

        this.cancellingCurrent = false;
        this.emit();
        this.processNext();
      };

      // Strictly transition to 'speaking' ONLY when browser fires utterance.onstart
      utterance.onstart = () => {
        if (
          settled ||
          this.cancellingCurrent ||
          this.activeUtterance !== utterance
        ) {
          return;
        }
        this.activationState = 'ready';
        this.lastError = null;
        next.onTtsStateChange?.('speaking');
        next.onStart?.();
        this.emit();
      };

      utterance.onend = () => {
        this.activationState = 'ready';
        finishCurrent('spoken');
      };

      utterance.onerror = (evt) => {
        if (this.cancellingCurrent) {
          finishCurrent('cancelled');
          return;
        }
        const errCode =
          typeof evt?.error === 'string' && evt.error.length > 0
            ? evt.error
            : 'playback-error';
        if (errCode === 'canceled' || errCode === 'interrupted') {
          finishCurrent('cancelled', 'Speech playback was interrupted.');
          return;
        }
        if (errCode === 'not-allowed') {
          this.activationState = 'gesture_required';
          finishCurrent(
            'speech_failed',
            'Browser blocked automatic speech playback. Click Activate Spoken Alerts or Repeat Last Alert to unlock audio.'
          );
          return;
        }
        if (errCode === 'synthesis-unavailable' || errCode === 'language-unavailable') {
          this.activationState = 'unavailable';
          finishCurrent(
            'speech_unavailable',
            `Speech synthesis is unavailable for ${next.language} in this browser. Visual alerts remain active.`
          );
          return;
        }
        this.activationState = 'error';
        finishCurrent(
          this.voices.length === 0 ? 'speech_unavailable' : 'speech_failed',
          `Speech synthesis failed (${errCode}). Visual alerts remain active.`
        );
      };

      if (typeof window !== 'undefined') {
        this.clearWatchdog();
        this.watchdogTimer = window.setTimeout(() => {
          finishCurrent(
            this.voices.length === 0 ? 'speech_unavailable' : 'speech_failed',
            this.voices.length === 0
              ? 'No browser speech voice responded. Visual alerts remain active.'
              : 'Speech synthesis timed out without completing playback.'
          );
        }, UTTERANCE_WATCHDOG_MS);
      }

      if (typeof window.speechSynthesis.resume === 'function') {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Non-fatal
        }
      }
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      this.clearWatchdog();
      this.currentEntry = null;
      this.activeUtterance = null;
      this.isSpeaking = false;
      const message =
        err instanceof Error && err.message
          ? `Speech synthesis error: ${err.message}`
          : 'Speech synthesis failed unexpectedly.';
      this.lastError = message;
      next.onStatusChange?.('speech_failed', message);
      next.onTtsStateChange?.('failed', message);
      this.emit();
      this.processNext();
    }
  }
}

export const speechService = new SpeechService();
