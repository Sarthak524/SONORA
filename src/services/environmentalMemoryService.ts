import { SoundCategory, SoundEvent } from '../types/sonora';
import {
  formatEventDate,
  formatEventTime,
  isSameDay,
  sortEventsNewestFirst,
} from '../utils/soundHelpers';

export type MemoryDateFilter =
  | 'all'
  | 'last30m'
  | 'today'
  | 'yesterday'
  | '7days'
  | 'custom';

export interface MemoryFilterCriteria {
  searchQuery?: string;
  source?: 'all' | 'microphone' | 'demo';
  priority?: 'all' | 'high' | 'medium' | 'low';
  category?: 'all' | SoundCategory;
  dateRange?: MemoryDateFilter;
  customDate?: string; // YYYY-MM-DD local date
  timeFrom?: string; // HH:MM
  timeTo?: string; // HH:MM
}

export interface CategoryFrequencyItem {
  category: SoundCategory;
  count: number;
}

export interface EnvironmentalMemorySummary {
  totalEvents: number;
  realMicCount: number;
  demoCount: number;
  todayCount: number;
  todayRealCount: number;
  topCategories: CategoryFrequencyItem[];
  recentEvents: SoundEvent[];
}

export function isSameLocalCalendarDay(
  iso: string,
  referenceDate: Date
): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return isSameDay(d, referenceDate);
}

export function isYesterdayLocal(
  iso: string,
  nowMs = Date.now()
): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const yesterday = new Date(nowMs);
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameDay(d, yesterday);
}

export function isWithinLastMinutes(
  iso: string,
  minutes: number,
  nowMs = Date.now()
): boolean {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return t >= nowMs - minutes * 60 * 1000 && t <= nowMs + 60 * 1000;
}

function toLocalYyyyMmDd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseHhMmToMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function deduplicateEvents(events: SoundEvent[]): SoundEvent[] {
  const seen = new Set<string>();
  const result: SoundEvent[] = [];
  for (const evt of events) {
    if (!evt || typeof evt.id !== 'string' || seen.has(evt.id)) continue;
    seen.add(evt.id);
    result.push(evt);
  }
  return result;
}

export function upsertConfirmedMemoryEvent(
  events: SoundEvent[],
  incoming: SoundEvent
): SoundEvent[] {
  if (incoming.source === 'microphone') {
    const isConfirmed =
      incoming.confirmationStatus === 'confirmed' ||
      incoming.detectionStatus === 'confirmed';
    if (!isConfirmed) return events;
  }
  if (events.some((e) => e.id === incoming.id)) {
    return events;
  }
  return [incoming, ...events];
}

export function getEnvironmentalMemorySummary(
  events: SoundEvent[],
  nowMs = Date.now()
): EnvironmentalMemorySummary {
  const sorted = sortEventsNewestFirst(deduplicateEvents(events));
  const nowDate = new Date(nowMs);

  let realMicCount = 0;
  let demoCount = 0;
  let todayCount = 0;
  let todayRealCount = 0;

  const counts = new Map<SoundCategory, number>();
  for (const evt of sorted) {
    if (evt.source === 'microphone') {
      realMicCount += 1;
    } else {
      demoCount += 1;
    }

    if (isSameLocalCalendarDay(evt.timestamp, nowDate)) {
      todayCount += 1;
      if (evt.source === 'microphone') {
        todayRealCount += 1;
      }
    }

    counts.set(evt.soundType, (counts.get(evt.soundType) ?? 0) + 1);
  }

  const topCategories: CategoryFrequencyItem[] = Array.from(counts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  return {
    totalEvents: sorted.length,
    realMicCount,
    demoCount,
    todayCount,
    todayRealCount,
    topCategories,
    recentEvents: sorted.slice(0, 4),
  };
}

export function filterMemoryEvents(
  events: SoundEvent[],
  criteria: MemoryFilterCriteria,
  nowMs = Date.now()
): SoundEvent[] {
  const sorted = sortEventsNewestFirst(deduplicateEvents(events));
  const nowDate = new Date(nowMs);
  const rawSearch = (criteria.searchQuery ?? '').trim().toLowerCase();

  const timeFromMinutes = criteria.timeFrom
    ? parseHhMmToMinutes(criteria.timeFrom)
    : null;
  const timeToMinutes = criteria.timeTo
    ? parseHhMmToMinutes(criteria.timeTo)
    : null;

  return sorted.filter((evt) => {
    if (
      criteria.source &&
      criteria.source !== 'all' &&
      evt.source !== criteria.source
    ) {
      return false;
    }

    if (
      criteria.priority &&
      criteria.priority !== 'all' &&
      evt.priority !== criteria.priority
    ) {
      return false;
    }

    if (
      criteria.category &&
      criteria.category !== 'all' &&
      evt.soundType !== criteria.category
    ) {
      return false;
    }

    const evtDate = new Date(evt.timestamp);
    if (Number.isNaN(evtDate.getTime())) {
      return false;
    }

    // Explicit date filter
    switch (criteria.dateRange) {
      case 'last30m':
        if (!isWithinLastMinutes(evt.timestamp, 30, nowMs)) return false;
        break;
      case 'today':
        if (!isSameLocalCalendarDay(evt.timestamp, nowDate)) return false;
        break;
      case 'yesterday':
        if (!isYesterdayLocal(evt.timestamp, nowMs)) return false;
        break;
      case '7days':
        if (evtDate.getTime() < nowMs - 7 * 24 * 60 * 60 * 1000) return false;
        break;
      case 'custom':
        if (criteria.customDate) {
          if (toLocalYyyyMmDd(evtDate) !== criteria.customDate) return false;
        }
        break;
      case 'all':
      default:
        break;
    }

    // Specific date if set outside 'custom' mode
    if (criteria.dateRange !== 'custom' && criteria.customDate) {
      if (toLocalYyyyMmDd(evtDate) !== criteria.customDate) return false;
    }

    // Time-of-day range filter (local time)
    if (timeFromMinutes !== null || timeToMinutes !== null) {
      const evtMinutes = evtDate.getHours() * 60 + evtDate.getMinutes();
      if (timeFromMinutes !== null && evtMinutes < timeFromMinutes) return false;
      if (timeToMinutes !== null && evtMinutes > timeToMinutes) return false;
    }

    if (rawSearch) {
      // Natural search shortcuts
      if (rawSearch === 'today') {
        return isSameLocalCalendarDay(evt.timestamp, nowDate);
      }
      if (rawSearch === 'yesterday') {
        return isYesterdayLocal(evt.timestamp, nowMs);
      }
      if (
        rawSearch === 'last 30 minutes' ||
        rawSearch === 'last 30 mins' ||
        rawSearch === 'last 30 min'
      ) {
        return isWithinLastMinutes(evt.timestamp, 30, nowMs);
      }

      const localYmd = toLocalYyyyMmDd(evtDate);
      const searchable = [
        evt.soundType,
        evt.originalModelLabel ?? '',
        evt.description,
        evt.userNote ?? '',
        evt.priority,
        evt.source === 'microphone' ? 'real microphone live mic' : 'demo sample',
        evt.speechStatus ?? '',
        formatEventDate(evt.timestamp),
        formatEventTime(evt.timestamp),
        localYmd,
      ]
        .join(' ')
        .toLowerCase();

      if (!searchable.includes(rawSearch)) {
        return false;
      }
    }

    return true;
  });
}
