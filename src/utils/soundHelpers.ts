import { PriorityLevel, SoundCategory, SoundEvent } from '../types/sonora';

export function formatEventTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isTodayIso(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return isSameDay(d, new Date());
}

export function isWithinLastDays(iso: string, days: number): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return d.getTime() >= cutoff;
}

export function getDateGroupLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown Date';
  const now = new Date();
  if (isSameDay(d, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function getContextualGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getFormattedCurrentDate(): string {
  return new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function sortEventsNewestFirst(events: SoundEvent[]): SoundEvent[] {
  return [...events].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export function getMostFrequentCategory(events: SoundEvent[]): string {
  if (events.length === 0) return 'None';
  const counts = new Map<SoundCategory, number>();
  for (const evt of events) {
    counts.set(evt.soundType, (counts.get(evt.soundType) ?? 0) + 1);
  }
  let topCategory = '';
  let topCount = 0;
  for (const [cat, count] of counts.entries()) {
    if (count > topCount) {
      topCount = count;
      topCategory = cat;
    }
  }
  return topCategory ? `${topCategory} (${topCount})` : 'None';
}

export function getPriorityLabel(priority: PriorityLevel): string {
  switch (priority) {
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
  }
}

export interface DemoQueryResult {
  answer: string;
  matchedEvents: SoundEvent[];
  needsClarification?: boolean;
  triggersRepeatLastAlert?: boolean;
}

import { answerMemoryQuestion } from '../services/memoryQueryService';

export function answerDemoQuestion(
  rawQuestion: string,
  events: SoundEvent[]
): DemoQueryResult {
  return answerMemoryQuestion(rawQuestion, events);
}
