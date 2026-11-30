import { speechService, isWebSpeechSupported } from '../services/speechService';
import { LanguageOption, PriorityLevel, SoundEvent } from '../types/sonora';

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {
      // Autoplay policies may block resume outside user gesture
    });
  }
  return sharedAudioContext;
}

/**
 * Unlocks Web Audio API on user gesture without touching SpeechSynthesis.
 */
export function primeWebAudioOnly(): void {
  try {
    getAudioContext();
  } catch {
    // Non-fatal
  }
}

/**
 * Call during a user click handler to unlock Web Audio & SpeechSynthesis on strict browsers.
 */
export function primeAudioOnUserGesture(): void {
  try {
    getAudioContext();
    speechService.prime();
  } catch {
    // Non-fatal
  }
}

/**
 * Plays a short, gentle, non-startling notification tone via Web Audio API.
 */
export async function playNotificationTone(
  priority: PriorityLevel
): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';

    // Subtle frequency pairing by priority — clear, soft, never startling
    const baseFreq = priority === 'high' ? 660 : priority === 'medium' ? 540 : 440;
    const secondFreq = priority === 'high' ? 880 : priority === 'medium' ? 660 : 520;

    osc1.frequency.setValueAtTime(baseFreq, now);
    osc1.frequency.setValueAtTime(secondFreq, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
    gain.gain.setValueAtTime(0.11, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc1.connect(gain);
    osc1.start(now);
    osc1.stop(now + 0.3);

    return true;
  } catch {
    return false;
  }
}

export function isSpeechSupported(): boolean {
  return isWebSpeechSupported();
}

/**
 * Queues a spoken alert through the central priority speechService queue.
 */
export function enqueueSpokenAlert(
  message: string,
  options: {
    muted: boolean;
    eventId?: string;
    category?: string;
    priority?: PriorityLevel;
    language?: LanguageOption;
    rate?: number;
    volume?: number;
    isRepeat?: boolean;
    onFallback?: (reason: string) => void;
  }
): void {
  if (options.muted) {
    return;
  }

  speechService.enqueue({
    eventId: options.eventId ?? `demo-${Date.now()}`,
    category: options.category ?? 'Demo',
    text: message,
    priority: options.priority ?? 'medium',
    source: 'demo',
    language: options.language ?? 'English',
    rate: options.rate ?? 1.0,
    volume: options.volume ?? 0.95,
    isRepeat: options.isRepeat,
    onStatusChange: (status, reason) => {
      if ((status === 'speech_unavailable' || status === 'speech_failed') && reason) {
        options.onFallback?.(reason);
      }
    },
  });
}

/**
 * Cancels pending and active speech synthesis cleanly (optionally scoped to demo only).
 */
export function cancelSpokenAlerts(sourceFilter?: 'demo' | 'microphone'): void {
  speechService.stopAll(sourceFilter);
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function triggerBrowserNotification(
  event: SoundEvent,
  enabled: boolean
): void {
  if (!enabled || !isBrowserNotificationSupported()) return;
  if (window.Notification.permission !== 'granted') return;

  try {
    const priorityLabel =
      event.priority === 'high'
        ? 'High Priority'
        : event.priority === 'medium'
        ? 'Medium Priority'
        : 'Low Priority';

    new window.Notification(`SONORA Demo Alert: ${event.soundType}`, {
      body: `${priorityLabel} · ${event.description} (Simulated Demo)`,
      tag: `sonora-demo-${event.id}`,
    });
  } catch {
    // Ignore if platform restricts Notification constructor
  }
}
