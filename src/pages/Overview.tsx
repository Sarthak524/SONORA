import {
  ArrowRight,
  Clock,
  Cpu,
  FlaskConical,
  MessageSquareText,
  Mic,
  MicOff,
  Play,
  Radar,
  Volume2,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { EventCard } from '../components/EventCard';
import { AcousticWaveformBar } from '../components/SoundRadar';
import {
  DemoEngineStatus,
  MicrophoneStatus,
  ModelLoaderState,
  PageId,
  SoundEvent,
} from '../types/sonora';
import {
  formatEventTime,
  getContextualGreeting,
  getFormattedCurrentDate,
  isTodayIso,
  sortEventsNewestFirst,
} from '../utils/soundHelpers';

interface OverviewProps {
  events: SoundEvent[];
  micStatus: MicrophoneStatus;
  modelState: ModelLoaderState;
  demoStatus: DemoEngineStatus;
  demoStepIndex: number;
  demoTotalSteps: number;
  hasLastAlert: boolean;
  onStartListeningClick: () => void;
  onStartDemoAndOpenRadar: () => void;
  onRepeatLastAlert: () => void;
  onNavigate: (page: PageId) => void;
  onInspectEvent: (event: SoundEvent) => void;
}

export function Overview({
  events,
  micStatus,
  modelState,
  demoStatus,
  demoStepIndex,
  demoTotalSteps,
  hasLastAlert,
  onStartListeningClick,
  onStartDemoAndOpenRadar,
  onRepeatLastAlert,
  onNavigate,
  onInspectEvent,
}: OverviewProps) {
  const sortedEvents = sortEventsNewestFirst(events);
  const recentFour = sortedEvents.slice(0, 4);

  const realMicEvents = sortedEvents.filter((e) => e.source === 'microphone');
  const demoEvents = sortedEvents.filter((e) => e.source === 'demo');
  const mostRecentReal = realMicEvents[0] ?? null;

  const highPriorityCount = events.filter((e) => e.priority === 'high').length;
  const todaysActivityCount = events.filter((e) => isTodayIso(e.timestamp)).length;

  const realCategoryDistribution = (() => {
    const counts = new Map<string, number>();
    for (const evt of realMicEvents) {
      counts.set(evt.soundType, (counts.get(evt.soundType) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  })();

  const isDemoActive = demoStatus === 'running' || demoStatus === 'paused';
  const isMicActive = micStatus === 'active';
  const greeting = getContextualGreeting();
  const currentDate = getFormattedCurrentDate();

  return (
    <div className="space-y-8">
      {/* Product Header */}
      <header
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <p
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            {greeting} <span aria-hidden="true">·</span> {currentDate}
          </p>
          <h1
            className="mt-1 text-2xl sm:text-[28px] font-bold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            SONORA
          </h1>
          <p
            className="mt-0.5 text-sm sm:text-base"
            style={{ color: 'var(--text-secondary)' }}
          >
            Hear Beyond Hearing. Understand Your Surroundings.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-md border"
            style={{
              backgroundColor: isDemoActive
                ? 'var(--accent-secondary-soft)'
                : isMicActive
                ? 'var(--accent-primary-soft)'
                : 'var(--bg-card)',
              borderColor: isDemoActive
                ? 'var(--accent-secondary)'
                : isMicActive
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
              color: isDemoActive
                ? 'var(--accent-secondary)'
                : isMicActive
                ? 'var(--accent-primary)'
                : 'var(--text-secondary)',
            }}
          >
            {isMicActive ? (
              <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : isDemoActive ? (
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isMicActive
                ? 'MICROPHONE ACTIVE'
                : isDemoActive
                ? 'DEMO MODE ACTIVE'
                : modelState === 'READY'
                ? 'YAMNet Model Ready'
                : 'On-Device Sound Recognition'}
            </span>
          </span>
        </div>
      </header>

      {/* Primary Listening & Demo Status Workspace */}
      <section
        aria-labelledby="overview-listening-heading"
        className="sonora-surface rounded-lg border p-5 sm:p-7"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: isDemoActive
            ? 'var(--accent-secondary)'
            : isMicActive
            ? 'var(--accent-primary)'
            : 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="inline-flex items-center gap-2 text-xs font-semibold"
                style={{
                  color: isMicActive
                    ? 'var(--accent-primary)'
                    : demoStatus === 'running'
                    ? 'var(--accent-primary)'
                    : demoStatus === 'paused'
                    ? 'var(--priority-medium)'
                    : 'var(--text-secondary)',
                }}
              >
                {isMicActive ? (
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : isDemoActive ? (
                  <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {isMicActive
                    ? 'MICROPHONE ACTIVE · CLASSIFYING'
                    : demoStatus === 'running'
                    ? `DEMO MODE · Simulated Listening (${Math.min(
                        demoStepIndex + 1,
                        demoTotalSteps
                      )}/${demoTotalSteps})`
                    : demoStatus === 'paused'
                    ? 'DEMO MODE · Paused'
                    : 'Not Listening'}
                </span>
              </span>
            </div>

            <h2
              id="overview-listening-heading"
              className="text-lg sm:text-xl font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {isDemoActive
                ? 'Simulated environmental alert demonstration in progress'
                : 'Real-time environmental sound recognition is ready on Live Radar'}
            </h2>

            <p
              className="text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isDemoActive
                ? 'SONORA is generating scripted sample events with visual notifications and spoken alerts. These events are simulated and clearly marked DEMO.'
                : 'Start Listening to classify live microphone audio on-device with MediaPipe YAMNet and save confirmed environmental sound detections to your Timeline. Or start Demo Mode for scripted spoken alerts.'}
            </p>

            <div className="pt-1">
              <AcousticWaveformBar
                active={demoStatus === 'running' || isMicActive}
                paused={demoStatus === 'paused'}
              />
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-col items-stretch sm:items-center lg:items-stretch gap-2.5 shrink-0">
            <button
              type="button"
              onClick={
                isMicActive || micStatus === 'requesting'
                  ? () => onNavigate('live-radar')
                  : onStartListeningClick
              }
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-fg)',
              }}
            >
              <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isMicActive
                  ? 'Open Live Radar (Active)'
                  : micStatus === 'requesting'
                  ? 'Connecting Microphone...'
                  : 'Start Listening'}
              </span>
            </button>

            <button
              type="button"
              onClick={onStartDemoAndOpenRadar}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {isDemoActive ? (
                <Radar className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isDemoActive ? 'Manage Live Demo' : 'Start Demo'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Clean Hairline Summary Strip (Real Mic vs Demo Separated) */}
      <section aria-label="Sound memory summary" className="space-y-3">
        <div
          className="sonora-surface rounded-lg border grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Real Mic Detections
            </p>
            <p
              className="mt-1 text-2xl font-semibold tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              {realMicEvents.length}
            </p>
          </div>

          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Demo Sample Events
            </p>
            <p
              className="mt-1 text-2xl font-semibold tabular-nums"
              style={{ color: 'var(--text-primary)' }}
            >
              {demoEvents.length}
            </p>
          </div>

          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              High-Priority Events
            </p>
            <p
              className="mt-1 text-2xl font-semibold tabular-nums"
              style={{ color: 'var(--priority-high)' }}
            >
              {highPriorityCount}
            </p>
          </div>

          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Today&apos;s Activity
            </p>
            <p
              className="mt-1 text-2xl font-semibold tabular-nums"
              style={{ color: 'var(--accent-secondary)' }}
            >
              {todaysActivityCount}
            </p>
          </div>
        </div>

        {/* Most Recently Recognised Real Sound + Real Category Distribution */}
        <div
          className="sonora-surface rounded-lg border px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Latest Real Detection:
            </span>
            {mostRecentReal ? (
              <button
                type="button"
                onClick={() => onInspectEvent(mostRecentReal)}
                className="font-medium underline-offset-2 hover:underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                {mostRecentReal.soundType} (
                {typeof (mostRecentReal.rawModelScore ?? mostRecentReal.modelScore) === 'number'
                  ? `${((mostRecentReal.rawModelScore ?? mostRecentReal.modelScore)! * 100).toFixed(1)}% raw`
                  : `${mostRecentReal.confidence}% score`}
                {mostRecentReal.originalModelLabel
                  ? ` · ${mostRecentReal.originalModelLabel}`
                  : ''}{' '}
                · {formatEventTime(mostRecentReal.timestamp)})
              </button>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>
                No confirmed microphone detections recorded yet.
              </span>
            )}
          </div>

          {realCategoryDistribution.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 font-mono-tabular">
              <span style={{ color: 'var(--text-muted)' }}>Real breakdown:</span>
              {realCategoryDistribution.map(([cat, count]) => (
                <span
                  key={cat}
                  className="px-2 py-0.5 rounded border"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {cat}: {count}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Lower Workspace: Recent Sound Events + Quick Access */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="overview-recent-heading"
          className="lg:col-span-8 space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <h2
              id="overview-recent-heading"
              className="text-base sm:text-lg font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Recent Sound Events
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sound-timeline')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              style={{ color: 'var(--accent-primary)' }}
            >
              <span>Open Memory</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentFour.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-6 h-6" aria-hidden="true" />}
              title="No sound events recorded yet."
              description="Start Listening on Live Radar to record real environmental sound detections, or run Demo Mode."
              primaryAction={{
                label: 'Start Listening',
                onClick: onStartListeningClick,
              }}
            />
          ) : (
            <div
              className="sonora-surface rounded-lg border divide-y overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {recentFour.map((evt) => (
                <div
                  key={evt.id}
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <EventCard
                    event={evt}
                    onSelect={onInspectEvent}
                    variant="row"
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside
          aria-labelledby="overview-shortcuts-heading"
          className="lg:col-span-4 space-y-3"
        >
          <h2
            id="overview-shortcuts-heading"
            className="text-base sm:text-lg font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            Quick Access
          </h2>

          <div
            className="sonora-surface rounded-lg border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => onNavigate('sound-timeline')}
              className="w-full px-4 py-4 text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <Clock
                  className="w-4 h-4 mt-0.5 shrink-0"
                  style={{ color: 'var(--accent-secondary)' }}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Environmental Memory
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Search and filter saved detections by sound, source, date, and time.
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('ask-sonora')}
              className="w-full px-4 py-4 text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <MessageSquareText
                  className="w-4 h-4 mt-0.5 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Ask SONORA
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Ask questions about doorbells, alarms, and recorded detections.
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onRepeatLastAlert}
              disabled={!hasLastAlert}
              className="w-full px-4 py-4 text-left flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <Volume2
                  className="w-4 h-4 mt-0.5 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Repeat Last Alert
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Replay the most recent alert notification and spoken announcement.
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
