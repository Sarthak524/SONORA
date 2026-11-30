import { ScriptedDemoStep, SoundEvent } from '../types/sonora';

/**
 * Scripted sequence for interactive Demo Mode.
 * Timing: 3s for first event, then 7s between subsequent events.
 */
export const SCRIPTED_DEMO_SEQUENCE: ScriptedDemoStep[] = [
  {
    stepKey: 'vehicle-horn',
    soundType: 'Vehicle Horn',
    priority: 'medium',
    confidence: 94,
    spokenMessage: 'SONORA Alert. Vehicle horn detected.',
    description: 'A vehicle horn sound was identified.',
    delayMs: 3000,
  },
  {
    stepKey: 'doorbell',
    soundType: 'Doorbell',
    priority: 'high',
    confidence: 97,
    spokenMessage: 'SONORA Alert. Doorbell detected.',
    description: 'A doorbell sound was identified.',
    delayMs: 7000,
  },
  {
    stepKey: 'dog-bark',
    soundType: 'Dog Bark',
    priority: 'low',
    confidence: 91,
    spokenMessage: 'SONORA Update. Dog barking detected.',
    description: 'A dog barking sound was identified.',
    delayMs: 7000,
  },
  {
    stepKey: 'alarm',
    soundType: 'Alarm',
    priority: 'high',
    confidence: 96,
    spokenMessage: 'SONORA Important Alert. Alarm sound detected.',
    description: 'An alarm sound was identified.',
    delayMs: 7000,
  },
];

/**
 * Generates baseline sample events anchored around the user's current
 * time on initial load so Today, Last 30 Minutes, and Last 7 Days filters
 * behave naturally while preserving stable IDs and localStorage edits.
 */
export function createInitialDemoEvents(referenceNow = Date.now()): SoundEvent[] {
  const minsAgo = (minutes: number) =>
    new Date(referenceNow - minutes * 60 * 1000).toISOString();

  const daysAgoAt = (days: number, hour: number, minute: number) => {
    const d = new Date(referenceNow);
    d.setDate(d.getDate() - days);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  return [
    {
      id: 'demo-evt-001',
      soundType: 'Doorbell',
      timestamp: minsAgo(11),
      confidence: 96,
      priority: 'medium',
      description: 'Front entrance chime pattern matching residential doorbell.',
      source: 'demo',
    },
    {
      id: 'demo-evt-002',
      soundType: 'Vehicle Horn',
      timestamp: minsAgo(24),
      confidence: 94,
      priority: 'high',
      description: 'Short dual-tone car horn outside near street intersection.',
      source: 'demo',
    },
    {
      id: 'demo-evt-003',
      soundType: 'Knock',
      timestamp: minsAgo(48),
      confidence: 89,
      priority: 'medium',
      description: 'Three rhythmic wooden door knocks detected at hallway entrance.',
      source: 'demo',
    },
    {
      id: 'demo-evt-004',
      soundType: 'Alarm',
      timestamp: minsAgo(115),
      confidence: 97,
      priority: 'high',
      description: 'High-frequency repeating kitchen timer or appliance alert signal.',
      source: 'demo',
    },
    {
      id: 'demo-evt-005',
      soundType: 'Dog Bark',
      timestamp: minsAgo(190),
      confidence: 84,
      priority: 'low',
      description: 'Brief barking sequence heard from adjacent courtyard area.',
      source: 'demo',
    },
    {
      id: 'demo-evt-006',
      soundType: 'Public Announcement',
      timestamp: minsAgo(260),
      confidence: 91,
      priority: 'medium',
      description: 'Intercom broadcast chime followed by spoken transit platform notice.',
      source: 'demo',
    },
    {
      id: 'demo-evt-007',
      soundType: 'Siren',
      timestamp: daysAgoAt(1, 18, 42),
      confidence: 95,
      priority: 'high',
      description: 'Emergency vehicle wail siren passing along main avenue.',
      source: 'demo',
    },
    {
      id: 'demo-evt-008',
      soundType: 'Doorbell',
      timestamp: daysAgoAt(1, 14, 15),
      confidence: 93,
      priority: 'medium',
      description: 'Afternoon parcel delivery doorbell ring at front entrance.',
      source: 'demo',
    },
    {
      id: 'demo-evt-009',
      soundType: 'Dog Bark',
      timestamp: daysAgoAt(1, 9, 20),
      confidence: 81,
      priority: 'low',
      description: 'Single mid-range bark near ground-floor window.',
      source: 'demo',
    },
    {
      id: 'demo-evt-010',
      soundType: 'Glass Breaking',
      timestamp: daysAgoAt(2, 21, 10),
      confidence: 92,
      priority: 'high',
      description: 'Sharp high-frequency shatter impulse detected in kitchen zone.',
      source: 'demo',
    },
    {
      id: 'demo-evt-011',
      soundType: 'Knock',
      timestamp: daysAgoAt(3, 16, 5),
      confidence: 88,
      priority: 'medium',
      description: 'Firm knock on apartment entry door lasting two seconds.',
      source: 'demo',
    },
    {
      id: 'demo-evt-012',
      soundType: 'Vehicle Horn',
      timestamp: daysAgoAt(4, 8, 34),
      confidence: 90,
      priority: 'high',
      description: 'Sustained traffic horn alert near crosswalk outside building.',
      source: 'demo',
    },
    {
      id: 'demo-evt-013',
      soundType: 'Public Announcement',
      timestamp: daysAgoAt(5, 12, 48),
      confidence: 86,
      priority: 'low',
      description: 'Building lobby speaker announcement regarding maintenance schedule.',
      source: 'demo',
    },
    {
      id: 'demo-evt-014',
      soundType: 'Alarm',
      timestamp: daysAgoAt(6, 7, 30),
      confidence: 95,
      priority: 'high',
      description: 'Morning smoke detector test chirp lasting three pulses.',
      source: 'demo',
    },
  ];
}

export function isValidSoundEventArray(data: unknown): data is SoundEvent[] {
  if (!Array.isArray(data)) return false;
  return data.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as SoundEvent).id === 'string' &&
      typeof (item as SoundEvent).soundType === 'string' &&
      typeof (item as SoundEvent).timestamp === 'string' &&
      !Number.isNaN(new Date((item as SoundEvent).timestamp).getTime()) &&
      typeof (item as SoundEvent).confidence === 'number' &&
      ['high', 'medium', 'low'].includes((item as SoundEvent).priority) &&
      typeof (item as SoundEvent).description === 'string' &&
      ((item as SoundEvent).source === 'demo' ||
        (item as SoundEvent).source === 'microphone') &&
      ((item as SoundEvent).originalModelLabel === undefined ||
        typeof (item as SoundEvent).originalModelLabel === 'string') &&
      ((item as SoundEvent).rawModelScore === undefined ||
        typeof (item as SoundEvent).rawModelScore === 'number') &&
      ((item as SoundEvent).modelScore === undefined ||
        typeof (item as SoundEvent).modelScore === 'number') &&
      ((item as SoundEvent).confirmationScore === undefined ||
        typeof (item as SoundEvent).confirmationScore === 'number') &&
      ((item as SoundEvent).spokenMessage === undefined ||
        typeof (item as SoundEvent).spokenMessage === 'string') &&
      ((item as SoundEvent).speechStatus === undefined ||
        typeof (item as SoundEvent).speechStatus === 'string') &&
      ((item as SoundEvent).notificationStatus === undefined ||
        typeof (item as SoundEvent).notificationStatus === 'string') &&
      ((item as SoundEvent).alertStatus === undefined ||
        typeof (item as SoundEvent).alertStatus === 'string') &&
      ((item as SoundEvent).userNote === undefined ||
        typeof (item as SoundEvent).userNote === 'string')
  );
}
