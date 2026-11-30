import { useMemo, useState } from 'react';
import { Calendar, Clock, ShieldCheck, Trash2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { EventCard } from '../components/EventCard';
import {
  CategoryFilter,
  DateFilter,
  FilterBar,
  PriorityFilter,
  SourceFilter,
} from '../components/FilterBar';
import { Modal } from '../components/Modal';
import { SearchBar } from '../components/SearchBar';
import {
  filterMemoryEvents,
  getEnvironmentalMemorySummary,
} from '../services/environmentalMemoryService';
import { SoundEvent } from '../types/sonora';
import {
  formatEventTime,
  getDateGroupLabel,
} from '../utils/soundHelpers';

interface SoundTimelineProps {
  events: SoundEvent[];
  onInspectEvent: (event: SoundEvent) => void;
  onClearAllEvents: () => void;
  onExploreDemo: () => void;
  onRestoreDemoEvents: () => void;
}

export function SoundTimeline({
  events,
  onInspectEvent,
  onClearAllEvents,
  onExploreDemo,
  onRestoreDemoEvents,
}: SoundTimelineProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [customDate, setCustomDate] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const summary = useMemo(
    () => getEnvironmentalMemorySummary(events),
    [events]
  );

  const filteredEvents = useMemo(() => {
    return filterMemoryEvents(events, {
      searchQuery,
      source: sourceFilter,
      priority: priorityFilter,
      category: categoryFilter,
      dateRange: dateFilter,
      customDate,
      timeFrom,
      timeTo,
    });
  }, [
    events,
    searchQuery,
    sourceFilter,
    priorityFilter,
    categoryFilter,
    dateFilter,
    customDate,
    timeFrom,
    timeTo,
  ]);

  const groupedEvents = useMemo(() => {
    const groups: { label: string; items: SoundEvent[] }[] = [];
    for (const evt of filteredEvents) {
      const label = getDateGroupLabel(evt.timestamp);
      const existing = groups.find((g) => g.label === label);
      if (existing) {
        existing.items.push(evt);
      } else {
        groups.push({ label, items: [evt] });
      }
    }
    return groups;
  }, [filteredEvents]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    sourceFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    dateFilter !== 'all' ||
    customDate !== '' ||
    timeFrom !== '' ||
    timeTo !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setSourceFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
    setDateFilter('all');
    setCustomDate('');
    setTimeFrom('');
    setTimeTo('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-1.5">
          <h1
            className="text-2xl sm:text-[28px] font-bold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            ENVIRONMENTAL MEMORY
          </h1>
          <p
            className="text-sm sm:text-base"
            style={{ color: 'var(--text-secondary)' }}
          >
            Searchable chronological memory of confirmed microphone detections and clearly labelled demo events.
          </p>
          <p
            className="inline-flex items-center gap-1.5 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Stores confirmed event metadata and optional notes locally in your browser — raw microphone audio is never saved.
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmClearOpen(true)}
          disabled={events.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer self-start sm:self-auto"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
            color: 'var(--priority-high)',
          }}
        >
          <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Clear Event History</span>
        </button>
      </header>

      {/* A. EVENT SUMMARY */}
      <section aria-labelledby="memory-summary-heading" className="space-y-3">
        <h2
          id="memory-summary-heading"
          className="text-xs font-bold tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          A. Event Summary
        </h2>

        <div
          className="sonora-surface rounded-lg border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Total Recorded Events
            </p>
            <p
              className="mt-0.5 text-2xl font-semibold tabular-nums"
              style={{ color: 'var(--text-primary)' }}
            >
              {summary.totalEvents}
            </p>
            <p className="mt-0.5 text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
              {summary.realMicCount} Real Mic · {summary.demoCount} Demo
            </p>
          </div>

          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Events Detected Today
            </p>
            <p
              className="mt-0.5 text-2xl font-semibold tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              {summary.todayCount}
            </p>
            <p className="mt-0.5 text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
              {summary.todayRealCount} from real microphone
            </p>
          </div>

          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Most Frequent Categories
            </p>
            {summary.topCategories.length === 0 ? (
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                None recorded
              </p>
            ) : (
              <ul className="mt-1 space-y-0.5 text-xs font-mono-tabular">
                {summary.topCategories.slice(0, 3).map((item) => (
                  <li key={item.category} className="flex justify-between gap-2">
                    <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                      {item.category}
                    </span>
                    <span style={{ color: 'var(--accent-secondary)' }}>{item.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Recent Events
            </p>
            {summary.recentEvents.length === 0 ? (
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                No recent events
              </p>
            ) : (
              <ul className="mt-1 space-y-1 text-xs">
                {summary.recentEvents.slice(0, 3).map((evt) => (
                  <li key={evt.id}>
                    <button
                      type="button"
                      onClick={() => onInspectEvent(evt)}
                      className="w-full text-left flex items-center justify-between gap-2 hover:underline cursor-pointer"
                    >
                      <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                        {evt.soundType}
                      </span>
                      <span className="shrink-0 font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                        {formatEventTime(evt.timestamp)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* C. SEARCH & D. FILTERS */}
      <section
        aria-labelledby="memory-search-filters-heading"
        className="sonora-surface rounded-lg border p-4 space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="memory-search-filters-heading"
            className="text-xs font-bold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            C. Search &amp; D. Filters
          </h2>
          <span
            className="text-xs font-mono-tabular"
            style={{ color: 'var(--text-secondary)' }}
          >
            Showing {filteredEvents.length} of {events.length} events
          </span>
        </div>

        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder='Search sound, note, date, or type "today", "yesterday", "last 30 minutes"...'
          label="Search Environmental Memory"
        />

        <FilterBar
          source={sourceFilter}
          onSourceChange={setSourceFilter}
          priority={priorityFilter}
          onPriorityChange={setPriorityFilter}
          category={categoryFilter}
          onCategoryChange={setCategoryFilter}
          dateRange={dateFilter}
          onDateRangeChange={(next) => {
            setDateFilter(next);
            if (next !== 'custom') {
              setCustomDate('');
            }
          }}
          onResetFilters={resetFilters}
          hasActiveFilters={hasActiveFilters}
        />

        {/* Specific Date & Local Time Range Controls */}
        <div
          className="pt-3 border-t grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <label
              htmlFor="memory-specific-date"
              className="inline-flex items-center gap-1.5 font-medium mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Specific Date (Local)</span>
            </label>
            <input
              id="memory-specific-date"
              type="date"
              value={customDate}
              onChange={(e) => {
                const val = e.target.value;
                setCustomDate(val);
                if (val) {
                  setDateFilter('custom');
                } else if (dateFilter === 'custom') {
                  setDateFilter('all');
                }
              }}
              className="w-full px-3 py-2 rounded-lg border text-xs font-mono-tabular"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="memory-time-from"
              className="block font-medium mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              Time Range From
            </label>
            <input
              id="memory-time-from"
              type="time"
              value={timeFrom}
              onChange={(e) => setTimeFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border text-xs font-mono-tabular"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="memory-time-to"
              className="block font-medium mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              Time Range To
            </label>
            <input
              id="memory-time-to"
              type="time"
              value={timeTo}
              onChange={(e) => setTimeTo(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border text-xs font-mono-tabular"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>
      </section>

      {/* B. CHRONOLOGICAL TIMELINE */}
      <section aria-labelledby="timeline-list-heading" className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="timeline-list-heading"
            className="text-xs font-bold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            B. Chronological Timeline
          </h2>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Select any event for E. Event Details
          </span>
        </div>

        {events.length === 0 ? (
          <EmptyState
            icon={<Clock className="w-6 h-6" aria-hidden="true" />}
            title="No sound events recorded yet."
            description="Your environmental memory is empty. Start listening on Live Radar to detect real sounds or restore the sample demo events."
            primaryAction={{
              label: 'Start Demo Experience',
              onClick: onExploreDemo,
            }}
            secondaryAction={{
              label: 'Restore Sample Events',
              onClick: onRestoreDemoEvents,
            }}
          />
        ) : groupedEvents.length === 0 ? (
          <EmptyState
            icon={<Clock className="w-6 h-6" aria-hidden="true" />}
            title="No matching sound events found"
            description="Adjust your search query or active source, priority, category, date, and time range filters."
            primaryAction={{
              label: 'Reset All Filters',
              onClick: resetFilters,
            }}
          />
        ) : (
          groupedEvents.map((group) => (
            <div key={group.label} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3
                  className="text-sm font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {group.label}
                </h3>
                <span
                  className="text-xs font-mono-tabular"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {group.items.length}{' '}
                  {group.items.length === 1 ? 'event' : 'events'}
                </span>
              </div>

              <div
                className="sonora-surface rounded-lg border divide-y overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {group.items.map((evt) => (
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
            </div>
          ))
        )}
      </section>

      {/* Clear History Confirmation Modal */}
      <Modal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear Environmental Memory"
        description="This removes all recorded real microphone detections and demo sound events currently stored in your browser."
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
                onClearAllEvents();
                setConfirmClearOpen(false);
              }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: '#DC2626' }}
            >
              Clear All Events
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Are you sure you want to delete all {events.length} events? Overview statistics, Environmental Memory, Alert History, and Ask SONORA queries will reflect the empty history until new microphone detections occur or sample data is restored.
        </p>
      </Modal>
    </div>
  );
}
