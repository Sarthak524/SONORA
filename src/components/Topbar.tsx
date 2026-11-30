import {
  Accessibility,
  FlaskConical,
  Menu,
  Mic,
  Moon,
  PauseCircle,
  Square,
  Sun,
} from 'lucide-react';
import { getLocalizedStrings } from '../services/languageService';
import {
  AppSettings,
  DemoEngineStatus,
  MicrophoneStatus,
  MonitoringPausedReason,
  PageId,
} from '../types/sonora';

interface TopbarProps {
  activePage: PageId;
  settings: AppSettings;
  demoStatus: DemoEngineStatus;
  micStatus: MicrophoneStatus;
  monitoringPausedReason?: MonitoringPausedReason;
  onStopMonitoringQuick?: () => void;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onOpenAccessibilityShortcut: () => void;
}

export function Topbar({
  activePage,
  settings,
  demoStatus,
  micStatus,
  monitoringPausedReason = null,
  onStopMonitoringQuick,
  onToggleTheme,
  onOpenMobileMenu,
  onOpenAccessibilityShortcut,
}: TopbarProps) {
  const isDark = settings.theme === 'dark';
  const strings = getLocalizedStrings(settings.language);

  const isMicActive = micStatus === 'active';
  const isMicRequesting = micStatus === 'requesting';
  const isMonitoringPaused =
    !isMicActive &&
    (monitoringPausedReason === 'user_paused' ||
      monitoringPausedReason === 'voice_input');

  const statusText = isMicActive
    ? strings.topbar.micActive
    : isMicRequesting
    ? strings.topbar.micConnecting
    : isMonitoringPaused
    ? strings.topbar.micPaused
    : demoStatus === 'running'
    ? strings.topbar.demoRunning
    : demoStatus === 'paused'
    ? strings.topbar.demoPaused
    : strings.topbar.notListening;

  const statusColor = isMicActive
    ? 'var(--accent-primary)'
    : isMicRequesting
    ? 'var(--accent-secondary)'
    : isMonitoringPaused
    ? 'var(--priority-medium)'
    : demoStatus === 'running'
    ? 'var(--accent-primary)'
    : demoStatus === 'paused'
    ? 'var(--priority-medium)'
    : 'var(--text-secondary)';

  const StatusIcon = isMonitoringPaused
    ? PauseCircle
    : isMicActive || isMicRequesting
    ? Mic
    : FlaskConical;

  return (
    <header
      className="sticky top-0 z-30 border-b px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Left: Mobile Menu Trigger + Page Title / Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden p-2 rounded-lg border shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span
            className="hidden sm:inline font-medium whitespace-nowrap"
            style={{ color: 'var(--text-muted)' }}
          >
            SONORA
          </span>
          <span
            className="hidden sm:inline"
            style={{ color: 'var(--text-muted)' }}
            aria-hidden="true"
          >
            /
          </span>
          <span
            className="font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {strings.nav[activePage]}
          </span>
        </div>
      </div>

      {/* Right: Live Status, Quick Stop Listening (when active), Theme Toggle, Accessibility Shortcut */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div
          className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap pr-1"
          style={{ color: statusColor }}
          aria-live="polite"
        >
          <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{statusText}</span>
        </div>

        {isMicActive && onStopMonitoringQuick && (
          <button
            type="button"
            onClick={onStopMonitoringQuick}
            aria-label={strings.topbar.stopListening}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--priority-high)',
              color: 'var(--priority-high)',
            }}
          >
            <Square className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">{strings.topbar.stopListening}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          {isDark ? (
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {isDark ? strings.topbar.light : strings.topbar.dark}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenAccessibilityShortcut}
          aria-label="Open quick accessibility controls"
          title="Quick Accessibility Controls"
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          style={{
            backgroundColor: settings.accessibilityMode
              ? 'var(--accent-primary-soft)'
              : 'var(--bg-card)',
            borderColor: settings.accessibilityMode
              ? 'var(--accent-primary)'
              : 'var(--border-subtle)',
            color: settings.accessibilityMode
              ? 'var(--accent-primary)'
              : 'var(--text-primary)',
          }}
        >
          <Accessibility className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">{strings.topbar.accessibility}</span>
        </button>
      </div>
    </header>
  );
}
