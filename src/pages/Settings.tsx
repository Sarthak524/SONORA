import { useState } from 'react';
import {
  Accessibility,
  Bell,
  Globe,
  Info,
  Mic,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import {
  checkLanguageSpeechSupport,
  getLocalizedStrings,
} from '../services/languageService';
import { SpeechEngineSnapshot, speechService } from '../services/speechService';
import { isVoiceRecognitionSupported } from '../services/voiceQueryService';
import { AppSettings, LanguageOption, ThemeMode } from '../types/sonora';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../utils/demoAudio';

interface SettingsProps {
  settings: AppSettings;
  speechSnapshot: SpeechEngineSnapshot;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onClearAllDemoData: () => void;
  onRestoreDemoData: () => void;
  eventCount: number;
  onNotifyToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: ToggleRowProps) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-4 border-b last:border-b-0"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="text-sm font-medium block cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
        >
          {label}
        </label>
        <p
          className="text-xs mt-0.5 leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          {description}
        </p>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors p-0.5"
        style={{
          backgroundColor: checked
            ? 'var(--accent-primary)'
            : 'var(--bg-elevated)',
          borderColor: checked
            ? 'var(--accent-primary)'
            : 'var(--border-strong)',
        }}
      >
        <span className="sr-only">{label}</span>
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
          style={{
            backgroundColor: checked
              ? 'var(--accent-primary-fg)'
              : 'var(--text-secondary)',
          }}
        />
      </button>
    </div>
  );
}

const LANGUAGES: { value: LanguageOption; label: string; locale: string }[] = [
  { value: 'English', label: 'English (India)', locale: 'en-IN' },
  { value: 'Hindi', label: 'Hindi (हिन्दी)', locale: 'hi-IN' },
  { value: 'Kannada', label: 'Kannada (ಕನ್ನಡ)', locale: 'kn-IN' },
];

export function Settings({
  settings,
  speechSnapshot,
  onUpdateSettings,
  onClearAllDemoData,
  onRestoreDemoData,
  eventCount,
  onNotifyToast,
}: SettingsProps) {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotificationPermission());

  const setTheme = (theme: ThemeMode) => {
    onUpdateSettings((prev) => ({ ...prev, theme }));
  };

  const handleToggleBrowserNotifications = async (next: boolean) => {
    if (!next) {
      onUpdateSettings((prev) => ({ ...prev, browserNotifications: false }));
      return;
    }

    const perm = getBrowserNotificationPermission();
    setNotifPermission(perm);

    if (perm === 'unsupported') {
      onNotifyToast(
        'Browser notifications are not supported on this device. In-app notifications remain active.',
        'warning'
      );
      return;
    }

    if (perm === 'denied') {
      onUpdateSettings((prev) => ({ ...prev, browserNotifications: false }));
      onNotifyToast(
        'Browser notification permission was denied in browser settings. In-app alerts remain active.',
        'warning'
      );
      return;
    }

    if (perm === 'default') {
      const result = await requestBrowserNotificationPermission();
      setNotifPermission(result);
      if (result !== 'granted') {
        onUpdateSettings((prev) => ({ ...prev, browserNotifications: false }));
        onNotifyToast(
          'Browser notifications were not enabled. In-app notifications will continue working.',
          'info'
        );
        return;
      }
    }

    onUpdateSettings((prev) => ({ ...prev, browserNotifications: true }));
    onNotifyToast(
      'Optional browser notifications enabled for confirmed alerts and Demo Mode.',
      'success'
    );
  };

  const speechAvailable = speechSnapshot.supported;
  const strings = getLocalizedStrings(settings.language);
  const langSupport = checkLanguageSpeechSupport(
    settings.language,
    speechService.getVoices(),
    isVoiceRecognitionSupported(),
    speechAvailable
  );

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <header
        className="border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <h1
          className="text-2xl sm:text-[28px] font-bold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          Settings
        </h1>
        <p
          className="mt-1 text-sm sm:text-base"
          style={{ color: 'var(--text-secondary)' }}
        >
          Configure accessibility preferences, microphone audio processing, real-time alert speech &amp; notifications, and local storage.
        </p>
      </header>

      {/* A. Accessibility */}
      <section
        aria-labelledby="settings-accessibility-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5 mb-2">
          <Accessibility
            className="w-5 h-5"
            style={{ color: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          <h2
            id="settings-accessibility-heading"
            className="text-lg font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            Accessibility
          </h2>
        </div>

        <div>
          <ToggleRow
            id="toggle-accessibility-mode"
            label="Accessibility Mode"
            description="Enhances keyboard focus outlines, screen-reader cues, and high-clarity control spacing across SONORA."
            checked={settings.accessibilityMode}
            onChange={(val) =>
              onUpdateSettings((prev) => ({ ...prev, accessibilityMode: val }))
            }
          />
          <ToggleRow
            id="toggle-large-text"
            label="Large Text"
            description="Increases base typography and control sizing across all screens for easier reading."
            checked={settings.largeText}
            onChange={(val) =>
              onUpdateSettings((prev) => ({ ...prev, largeText: val }))
            }
          />
          <ToggleRow
            id="toggle-high-contrast"
            label="High Contrast"
            description="Maximises foreground-to-background contrast and sharpens container borders."
            checked={settings.highContrast}
            onChange={(val) =>
              onUpdateSettings((prev) => ({ ...prev, highContrast: val }))
            }
          />
          <ToggleRow
            id="toggle-reduced-motion"
            label="Reduced Motion"
            description="Disables radar sweep, waveform pulse, and UI transition animations throughout the interface."
            checked={settings.reducedMotion}
            onChange={(val) =>
              onUpdateSettings((prev) => ({ ...prev, reducedMotion: val }))
            }
          />
        </div>
      </section>

      {/* B. Microphone Audio Processing (Stage 2 Constraints) */}
      <section
        aria-labelledby="settings-mic-processing-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5 mb-1">
          <Mic
            className="w-5 h-5"
            style={{ color: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          <h2
            id="settings-mic-processing-heading"
            className="text-lg font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            Microphone Audio Processing
          </h2>
        </div>
        <p className="text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
          Applied only when you explicitly click Start Listening on Live Radar. Does not activate the microphone automatically.
        </p>

        <div>
          <ToggleRow
            id="toggle-echo-cancellation"
            label="Echo Cancellation"
            description="Reduces feedback from device speakers during live microphone capture where supported by your browser."
            checked={settings.audioInput.echoCancellation}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                audioInput: { ...prev.audioInput, echoCancellation: val },
              }))
            }
          />
          <ToggleRow
            id="toggle-noise-suppression"
            label="Noise Suppression"
            description="Applies browser background noise filtering; disable if raw ambient sound capture is needed."
            checked={settings.audioInput.noiseSuppression}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                audioInput: { ...prev.audioInput, noiseSuppression: val },
              }))
            }
          />
          <ToggleRow
            id="toggle-auto-gain"
            label="Automatic Gain Control"
            description="Automatically balances microphone input gain across quiet and loud environments."
            checked={settings.audioInput.autoGainControl}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                audioInput: { ...prev.audioInput, autoGainControl: val },
              }))
            }
          />
        </div>
      </section>

      {/* C. Accessibility Alerts (Real Microphone + Demo Speech & Notifications) */}
      <section
        aria-labelledby="settings-voice-audio-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5">
            <Volume2
              className="w-5 h-5"
              style={{ color: 'var(--accent-primary)' }}
              aria-hidden="true"
            />
            <h2
              id="settings-voice-audio-heading"
              className="text-lg font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Accessibility Alerts
            </h2>
          </div>
          <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            {!speechAvailable
              ? 'Speech Synthesis Unsupported'
              : speechSnapshot.voicesLoaded
              ? `Speech Ready (${speechSnapshot.voiceCount} voices)`
              : 'Speech API Ready (checking voices)'}
          </span>
        </div>

        <div>
          <ToggleRow
            id="toggle-spoken-alerts-enabled"
            label="Spoken Alerts"
            description="Automatically speak confirmed environmental sound alerts aloud using the browser Web Speech API. Visual alerts and Environmental Memory continue working if turned off."
            checked={settings.spokenAlertsEnabled}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                spokenAlertsEnabled: val,
              }))
            }
          />
          <ToggleRow
            id="toggle-speak-query-answers"
            label="Speak Ask SONORA Answers"
            description="Automatically read Environmental Memory query answers aloud when you ask a question by voice or text."
            checked={settings.speakQueryAnswers}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                speakQueryAnswers: val,
              }))
            }
          />
          <ToggleRow
            id="toggle-mute-voice-alerts"
            label="Mute Voice Alerts"
            description="Temporarily silence spoken speech synthesis across Live Radar, Ask SONORA, and Demo Mode while keeping visual notifications and memory recording active."
            checked={settings.muteVoiceAlerts}
            onChange={(val) =>
              onUpdateSettings((prev) => ({ ...prev, muteVoiceAlerts: val }))
            }
          />

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-4 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="settings-speech-volume"
                  className="text-sm font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Default Speech Volume
                </label>
                <span
                  className="text-xs font-mono-tabular"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {Math.round(settings.speechVolume * 100)}%
                </span>
              </div>
              <input
                id="settings-speech-volume"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.speechVolume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateSettings((prev) => ({
                    ...prev,
                    speechVolume: Number.isFinite(val) ? val : prev.speechVolume,
                  }));
                }}
                className="w-full cursor-pointer accent-[var(--accent-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="settings-speech-rate"
                  className="text-sm font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Speech Rate
                </label>
                <span
                  className="text-xs font-mono-tabular"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {settings.speechRate.toFixed(2)}x
                </span>
              </div>
              <input
                id="settings-speech-rate"
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={settings.speechRate}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateSettings((prev) => ({
                    ...prev,
                    speechRate: Number.isFinite(val) ? val : prev.speechRate,
                  }));
                }}
                className="w-full cursor-pointer accent-[var(--accent-primary)]"
              />
            </div>
          </div>

          <ToggleRow
            id="toggle-sound-tone"
            label="Notification Tone"
            description="Plays a short, gentle tone via Web Audio API alongside confirmed alerts."
            checked={settings.soundNotificationTone}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                soundNotificationTone: val,
              }))
            }
          />
          <ToggleRow
            id="toggle-browser-notifications"
            label="Browser Notifications"
            description={`Show system-level notifications while this tab is open when permitted (Permission: ${notifPermission}). Notifications do not fire when the browser tab is closed or suspended.`}
            checked={
              settings.browserNotifications && notifPermission === 'granted'
            }
            onChange={handleToggleBrowserNotifications}
          />

          {notifPermission === 'denied' && (
            <p
              className="mt-3 text-xs leading-relaxed px-3 py-2 rounded-md border"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--priority-medium)',
              }}
            >
              Browser notifications are currently blocked. Open your browser site settings (click the lock or site-info icon next to the address bar), set Notifications to Allow, and reload or toggle this control again. In-app alerts remain active.
            </p>
          )}
        </div>
      </section>

      {/* D. Language */}
      <section
        aria-labelledby="settings-language-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Globe
              className="w-5 h-5"
              style={{ color: 'var(--accent-secondary)' }}
              aria-hidden="true"
            />
            <h2
              id="settings-language-heading"
              className="text-lg font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {strings.settingsLanguage.heading}
            </h2>
          </div>
          <span
            className="text-xs font-mono-tabular px-2 py-1 rounded border"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {strings.settingsLanguage.activeLocaleLabel}: {langSupport.locale}
          </span>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          role="radiogroup"
          aria-labelledby="settings-language-heading"
        >
          {LANGUAGES.map((lang) => {
            const isSelected = settings.language === lang.value;
            const note =
              lang.value === 'English'
                ? strings.settingsLanguage.englishNote
                : lang.value === 'Hindi'
                ? strings.settingsLanguage.hindiNote
                : strings.settingsLanguage.kannadaNote;
            return (
              <button
                key={lang.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() =>
                  onUpdateSettings((prev) => ({ ...prev, language: lang.value }))
                }
                className="p-3.5 rounded-lg border text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--accent-primary-soft)'
                    : 'var(--bg-secondary)',
                  borderColor: isSelected
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="text-sm font-semibold"
                    style={{
                      color: isSelected
                        ? 'var(--accent-primary)'
                        : 'var(--text-primary)',
                    }}
                  >
                    {lang.label}
                  </p>
                  <span
                    className="text-[11px] font-mono-tabular"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {lang.locale}
                  </span>
                </div>
                <p
                  className="text-xs mt-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {note}
                </p>
              </button>
            );
          })}
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs"
          style={{ color: 'var(--text-secondary)' }}
        >
          <div
            className="p-3 rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              {strings.settingsLanguage.recognitionStatusLabel}:{' '}
              <span
                style={{
                  color: langSupport.speechRecognitionApiAvailable
                    ? 'var(--accent-primary)'
                    : 'var(--priority-medium)',
                }}
              >
                {langSupport.speechRecognitionApiAvailable
                  ? strings.settingsLanguage.supported
                  : strings.settingsLanguage.unsupported}
              </span>
            </p>
            <p className="mt-1 leading-relaxed">{langSupport.recognitionNotice}</p>
          </div>

          <div
            className="p-3 rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              {strings.settingsLanguage.ttsStatusLabel}:{' '}
              <span
                style={{
                  color: langSupport.ttsVoiceAvailable
                    ? 'var(--accent-primary)'
                    : 'var(--priority-medium)',
                }}
              >
                {langSupport.ttsVoiceAvailable
                  ? `${strings.settingsLanguage.available} (${langSupport.matchedVoiceLang})`
                  : strings.settingsLanguage.unavailable}
              </span>
            </p>
            <p className="mt-1 leading-relaxed">
              {langSupport.ttsNotice ??
                `Active voice: ${langSupport.matchedVoiceName ?? langSupport.locale}`}
            </p>
          </div>
        </div>
      </section>

      {/* E. Alert Preferences */}
      <section
        aria-labelledby="settings-alerts-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5 mb-2">
          <Bell
            className="w-5 h-5"
            style={{ color: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          <h2
            id="settings-alerts-heading"
            className="text-lg font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            Alert Priority &amp; Vibration Preferences
          </h2>
        </div>

        <div>
          <ToggleRow
            id="toggle-high-priority-alerts"
            label="High-priority alerts"
            description="Immediate alert preference for urgent sounds such as sirens, alarms, and doorbells."
            checked={settings.alerts.highPriority}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                alerts: { ...prev.alerts, highPriority: val },
              }))
            }
          />
          <ToggleRow
            id="toggle-medium-priority-alerts"
            label="Medium-priority alerts"
            description="Standard notification preference for vehicle horns, knocks, and public announcements."
            checked={settings.alerts.mediumPriority}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                alerts: { ...prev.alerts, mediumPriority: val },
              }))
            }
          />
          <ToggleRow
            id="toggle-low-priority-alerts"
            label="Low-priority alerts"
            description="Subtle logging preference for ambient events such as distant dog barks."
            checked={settings.alerts.lowPriority}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                alerts: { ...prev.alerts, lowPriority: val },
              }))
            }
          />
          <ToggleRow
            id="toggle-vibration-alerts"
            label="Vibration alerts"
            description="Preference for tactile haptic feedback on supported devices when alerts trigger."
            checked={settings.alerts.vibration}
            onChange={(val) =>
              onUpdateSettings((prev) => ({
                ...prev,
                alerts: { ...prev.alerts, vibration: val },
              }))
            }
          />
        </div>
      </section>

      {/* F. Appearance */}
      <section
        aria-labelledby="settings-appearance-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5">
          {settings.theme === 'dark' ? (
            <Moon
              className="w-5 h-5"
              style={{ color: 'var(--accent-secondary)' }}
              aria-hidden="true"
            />
          ) : (
            <Sun
              className="w-5 h-5"
              style={{ color: 'var(--accent-secondary)' }}
              aria-hidden="true"
            />
          )}
          <h2
            id="settings-appearance-heading"
            className="text-lg font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            Appearance
          </h2>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          role="radiogroup"
          aria-labelledby="settings-appearance-heading"
        >
          <button
            type="button"
            role="radio"
            aria-checked={settings.theme === 'dark'}
            onClick={() => setTheme('dark')}
            className="p-4 rounded-lg border text-left flex items-center gap-3 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                settings.theme === 'dark'
                  ? 'var(--accent-primary-soft)'
                  : 'var(--bg-secondary)',
              borderColor:
                settings.theme === 'dark'
                  ? 'var(--accent-primary)'
                  : 'var(--border-subtle)',
            }}
          >
            <Moon
              className="w-5 h-5 shrink-0"
              style={{
                color:
                  settings.theme === 'dark'
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
              }}
              aria-hidden="true"
            />
            <div>
              <p
                className="text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Dark Theme
              </p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Low-glare slate canvas (#0B1220)
              </p>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={settings.theme === 'light'}
            onClick={() => setTheme('light')}
            className="p-4 rounded-lg border text-left flex items-center gap-3 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                settings.theme === 'light'
                  ? 'var(--accent-primary-soft)'
                  : 'var(--bg-secondary)',
              borderColor:
                settings.theme === 'light'
                  ? 'var(--accent-primary)'
                  : 'var(--border-subtle)',
            }}
          >
            <Sun
              className="w-5 h-5 shrink-0"
              style={{
                color:
                  settings.theme === 'light'
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
              }}
              aria-hidden="true"
            />
            <div>
              <p
                className="text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Light Theme
              </p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Daylight high-legibility canvas
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* G. Privacy and Data */}
      <section
        aria-labelledby="settings-privacy-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-5"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <ShieldCheck
            className="w-5 h-5"
            style={{ color: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          <h2
            id="settings-privacy-heading"
            className="text-lg font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            Privacy and Data
          </h2>
        </div>

        <div
          className="space-y-3 text-sm leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          <p>
            <strong style={{ color: 'var(--text-primary)' }}>
              Microphone Permission &amp; Control:
            </strong>{' '}
            Microphone access is never requested automatically. It is requested only after you click Start Listening on Live Radar, and all microphone tracks and classification processors are released immediately when you click Stop Listening or leave Live Radar.
          </p>
          <p>
            <strong style={{ color: 'var(--text-primary)' }}>
              On-Device In-Memory Classification:
            </strong>{' '}
            Live microphone audio is analysed strictly in browser memory using the local MediaPipe YAMNet model. Raw audio is never saved, recorded, or uploaded to external servers or generative AI APIs.
          </p>
          <p>
            <strong style={{ color: 'var(--text-primary)' }}>
              Local Environmental Memory Storage:
            </strong>{' '}
            Only confirmed event metadata (category, timestamp, confidence/score, priority, speech status, and optional user note) plus demo records ({eventCount} total currently stored), query history, and your settings are persisted locally in browser localStorage. No camera images, personal identity data, or raw audio files are stored.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-strong)',
              color: 'var(--priority-high)',
            }}
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Clear Local Demo Data</span>
          </button>

          <button
            type="button"
            onClick={onRestoreDemoData}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Restore Default Demo Data</span>
          </button>
        </div>
      </section>

      {/* H. About SONORA */}
      <section
        aria-labelledby="settings-about-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <Info
            className="w-5 h-5"
            style={{ color: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          <h2
            id="settings-about-heading"
            className="text-base font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            H. About SONORA
          </h2>
        </div>

        <div className="space-y-3 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          <div>
            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              SONORA — Voice-First Environmental Sound Awareness and Memory System
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--accent-primary)' }}>
              Hear Beyond Hearing. Understand Your Surroundings.
            </p>
          </div>

          <p>
            Built primarily for blind, low-vision, and sound-awareness accessibility workflows, SONORA monitors environmental sounds on-device, delivers automatic spoken alerts, stores structured events in Environmental Memory, and answers natural-language and voice queries about past sound activity.
          </p>

          <div
            className="rounded-lg border p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="space-y-1.5">
              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                Core Implemented Modules
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Live Web Audio + AudioWorklet microphone capture</li>
                <li>On-device MediaPipe AudioClassifier (YAMNet) recognition</li>
                <li>Multi-window confirmation &amp; cooldown deduplication</li>
                <li>Priority-aware Automatic Accessibility Alert Engine</li>
                <li>Persistent localStorage Environmental Memory</li>
                <li>Natural-language Memory Query &amp; Voice Command assistant</li>
                <li>English, Hindi, and Kannada UI localization &amp; voice settings</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                Technology Stack &amp; Limitations
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Frontend: React 19, TypeScript, Vite, Tailwind CSS</li>
                <li>Audio &amp; ML: Web Audio API, AudioWorklet, MediaPipe YAMNet</li>
                <li>Speech: Browser Web Speech Synthesis &amp; SpeechRecognition APIs</li>
                <li>Browser dependency: Speech Recognition and non-English TTS voices depend on OS/browser support</li>
                <li>Assistive scope: Designed as a situational awareness aid, not a certified life-safety alarm replacement</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Confirm Clear Local Demo Data Modal */}
      <Modal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear Local Demo Data"
        description="Remove all sample sound events and demo query history from localStorage."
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
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClearAllDemoData();
                setConfirmClearOpen(false);
              }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: '#DC2626' }}
            >
              Clear Local Data
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          This clears all sample sound events and recent demo questions stored locally in your browser. You can restore the default sample dataset at any time from Settings or the empty Timeline view.
        </p>
      </Modal>
    </div>
  );
}
