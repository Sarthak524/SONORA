import {
  EventSource,
  LanguageOption,
  PriorityLevel,
  SoundCategory,
  SoundEvent,
} from '../types/sonora';
import {
  formatEventDate,
  formatEventTime,
  getDateGroupLabel,
  getPriorityLabel,
  sortEventsNewestFirst,
} from '../utils/soundHelpers';
import {
  deduplicateEvents,
  isSameLocalCalendarDay,
  isWithinLastMinutes,
  isYesterdayLocal,
} from './environmentalMemoryService';
import { localizePriority, localizeSoundCategory } from './languageService';

export interface MemoryQueryResult {
  answer: string;
  matchedEvents: SoundEvent[];
  needsClarification?: boolean;
  triggersRepeatLastAlert?: boolean;
}

type TimeScope =
  | { kind: 'all'; label: string }
  | { kind: 'today'; label: string }
  | { kind: 'yesterday'; label: string }
  | { kind: 'minutes'; minutes: number; label: string }
  | { kind: 'days'; days: number; label: string };

const CATEGORY_PATTERNS: Array<{
  categories: SoundCategory[];
  displayLabel: string;
  keywords: string[];
}> = [
  {
    categories: ['Doorbell'],
    displayLabel: 'doorbell',
    keywords: [
      'doorbell',
      'door bell',
      'bell ring',
      'chime',
      'rang',
      'ring',
      'डोरबेल',
      'घंटी',
      'डोर बेल',
      'ಡೋರ್‌ಬೆಲ್',
      'ಡೋರ್ ಬೆಲ್',
      'ಗಂಟೆ',
    ],
  },
  {
    categories: ['Dog Bark'],
    displayLabel: 'dog bark',
    keywords: [
      'dog bark',
      'dog barking',
      'dog barks',
      'dogs',
      'dog',
      'barking',
      'barked',
      'barks',
      'bark',
      'puppy',
      'bow-wow',
      'कुत्ता',
      'कुत्ते',
      'भौंका',
      'भौंकना',
      'ಭೊಗಳ',
      'ಬೊಗಳ',
      'ನಾಯಿ',
    ],
  },
  {
    categories: ['Vehicle Horn'],
    displayLabel: 'vehicle horn',
    keywords: [
      'vehicle horn',
      'car horn',
      'truck horn',
      'traffic horn',
      'horns',
      'horn',
      'honking',
      'honk',
      'toot',
      'हॉर्न',
      'गाड़ी का हॉर्न',
      'वाहन',
      'ಹಾರ್ನ್',
      'ವಾಹನದ ಹಾರ್ನ್',
    ],
  },
  {
    categories: ['Emergency Siren', 'Siren'],
    displayLabel: 'siren',
    keywords: [
      'emergency siren',
      'sirens',
      'siren',
      'ambulance',
      'police car',
      'fire truck',
      'सायरन',
      'ಸೈರನ್',
    ],
  },
  {
    categories: ['Alarm'],
    displayLabel: 'alarm',
    keywords: [
      'smoke alarm',
      'fire alarm',
      'car alarm',
      'alarms',
      'alarm',
      'buzzer',
      'smoke detector',
      'अलार्म',
      'ಅಲಾರಾಂ',
      'ಅಲಾರಂ',
    ],
  },
  {
    categories: ['Knocking', 'Knock'],
    displayLabel: 'knocking',
    keywords: [
      'knocking',
      'knocked',
      'knocks',
      'knock',
      'door knock',
      'दस्तक',
      'खटखटाया',
      'ಬಾಗಿಲು ಬಡಿದ',
      'ಬಡಿಯುವುದು',
    ],
  },
  {
    categories: ['Glass Breaking'],
    displayLabel: 'glass breaking',
    keywords: [
      'glass breaking',
      'broken glass',
      'breaking glass',
      'shatter',
      'shattering',
      'glass',
      'काँच',
      'कांच',
      'ಗಾಜು',
    ],
  },
  {
    categories: ['Public Announcement'],
    displayLabel: 'public announcement',
    keywords: [
      'public announcement',
      'announcement',
      'announcements',
      'pa system',
      'loudspeaker',
      'घोषणा',
      'ಪ್ರಕಟಣೆ',
    ],
  },
  {
    categories: ['Other Recognised Sound'],
    displayLabel: 'other recognised sound',
    keywords: [
      'other recognised sound',
      'other recognized sound',
      'ringtone',
      'telephone',
      'baby cry',
    ],
  },
];

function containsKeyword(q: string, kw: string): boolean {
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isAscii = /^[\x00-\x7F]+$/.test(kw);
  if (!isAscii) {
    const regex = new RegExp(`(?:^|[\\s,?.!।'"“”()-])${escaped}`, 'i');
    return regex.test(q);
  }
  const regex = new RegExp(`\\b${escaped}\\b`, 'i');
  return regex.test(q);
}

function localizedTimeScopeLabel(
  scope: TimeScope,
  language: LanguageOption
): string {
  if (language === 'English') return scope.label;

  if (language === 'Hindi') {
    switch (scope.kind) {
      case 'today':
        return 'आज';
      case 'yesterday':
        return 'कल';
      case 'minutes':
        if (scope.minutes === 60) return 'पिछले एक घंटे में';
        if (scope.minutes % 60 === 0) {
          const hrs = scope.minutes / 60;
          return `पिछले ${hrs} घंटों में`;
        }
        return `पिछले ${scope.minutes} मिनट में`;
      case 'days':
        return `पिछले ${scope.days} दिनों में`;
      case 'all':
      default:
        return '';
    }
  }

  // Kannada
  switch (scope.kind) {
    case 'today':
      return 'ಇಂದು';
    case 'yesterday':
      return 'ನಿನ್ನೆ';
    case 'minutes':
      if (scope.minutes === 60) return 'ಕಳೆದ ಒಂದು ಗಂಟೆಯಲ್ಲಿ';
      if (scope.minutes % 60 === 0) {
        const hrs = scope.minutes / 60;
        return `ಕಳೆದ ${hrs} ಗಂಟೆಗಳಲ್ಲಿ`;
      }
      return `ಕಳೆದ ${scope.minutes} ನಿಮಿಷಗಳಲ್ಲಿ`;
    case 'days':
      return `ಕಳೆದ ${scope.days} ದಿನಗಳಲ್ಲಿ`;
    case 'all':
    default:
      return '';
  }
}

function detectTimeScope(q: string, language: LanguageOption): TimeScope {
  const minMatch = /\blast\s+(\d+)\s*(?:minute|minutes|min|mins)\b/.exec(q);
  if (minMatch) {
    const mins = Math.max(1, Math.min(1440, Number(minMatch[1])));
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: mins,
      label: `in the last ${mins} minutes`,
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  const hiMinMatch = /पिछले\s*(\d+)\s*मिनट/.exec(q);
  if (hiMinMatch) {
    const mins = Math.max(1, Math.min(1440, Number(hiMinMatch[1])));
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: mins,
      label: `in the last ${mins} minutes`,
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  const knMinMatch = /ಕಳೆದ\s*(\d+)\s*ನಿಮಿಷ/.exec(q);
  if (knMinMatch) {
    const mins = Math.max(1, Math.min(1440, Number(knMinMatch[1])));
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: mins,
      label: `in the last ${mins} minutes`,
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  const hourMatch = /\blast\s+(\d+|an|one|a)\s*(?:hour|hours|hr|hrs)\b/.exec(q);
  if (hourMatch) {
    const raw = hourMatch[1];
    const hrs =
      raw === 'an' || raw === 'one' || raw === 'a'
        ? 1
        : Math.max(1, Math.min(48, Number(raw)));
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: hrs * 60,
      label: `in the last ${hrs} ${hrs === 1 ? 'hour' : 'hours'}`,
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  if (
    q.includes('पिछले एक घंटे') ||
    q.includes('पिछले 1 घंटे') ||
    q.includes('ಕಳೆದ ಒಂದು ಗಂಟೆ') ||
    q.includes('ಕಳೆದ 1 ಗಂಟೆ')
  ) {
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: 60,
      label: 'in the last 1 hour',
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  if (
    q.includes('half an hour') ||
    q.includes('30 min') ||
    q.includes('आधे घंटे') ||
    q.includes('30 मिनट') ||
    q.includes('ಅರ್ಧ ಗಂಟೆ') ||
    q.includes('30 ನಿಮಿಷ')
  ) {
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: 30,
      label: 'in the last 30 minutes',
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  if (
    q.includes('recently') ||
    q.includes('just happened') ||
    q.includes('recent') ||
    q.includes('अभी') ||
    q.includes('हाल ही') ||
    q.includes('ಇತ್ತೀಚೆಗೆ')
  ) {
    const scope: TimeScope = {
      kind: 'minutes',
      minutes: 30,
      label: 'in the last 30 minutes',
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  if (q.includes('yesterday') || q.includes('कल') || q.includes('ನಿನ್ನೆ')) {
    const scope: TimeScope = { kind: 'yesterday', label: 'yesterday' };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  if (
    q.includes('today') ||
    q.includes('earlier today') ||
    q.includes('this morning') ||
    q.includes('tonight') ||
    q.includes('आज') ||
    q.includes('ಇಂದು')
  ) {
    const scope: TimeScope = { kind: 'today', label: 'today' };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  const dayMatch = /\blast\s+(\d+)\s*(?:day|days)\b/.exec(q);
  if (dayMatch) {
    const days = Math.max(1, Math.min(30, Number(dayMatch[1])));
    const scope: TimeScope = {
      kind: 'days',
      days,
      label: `in the last ${days} days`,
    };
    return { ...scope, label: localizedTimeScopeLabel(scope, language) };
  }

  return { kind: 'all', label: '' };
}

function filterByTimeScope(
  events: SoundEvent[],
  scope: TimeScope,
  nowMs: number
): SoundEvent[] {
  const nowDate = new Date(nowMs);
  switch (scope.kind) {
    case 'today':
      return events.filter((e) => isSameLocalCalendarDay(e.timestamp, nowDate));
    case 'yesterday':
      return events.filter((e) => isYesterdayLocal(e.timestamp, nowMs));
    case 'minutes':
      return events.filter((e) =>
        isWithinLastMinutes(e.timestamp, scope.minutes, nowMs)
      );
    case 'days': {
      const cutoff = nowMs - scope.days * 24 * 60 * 60 * 1000;
      return events.filter((e) => new Date(e.timestamp).getTime() >= cutoff);
    }
    case 'all':
    default:
      return events;
  }
}

function detectSourceFilter(q: string): EventSource | null {
  if (/\b(real|microphone|live mic|mic)\b/.test(q) && !/\bdemo\b/.test(q)) {
    return 'microphone';
  }
  if (/\b(demo|simulated|sample)\b/.test(q) && !/\b(real|microphone)\b/.test(q)) {
    return 'demo';
  }
  return null;
}

function detectPriorityFilter(q: string): PriorityLevel | null {
  if (
    /\b(high-priority|high priority|urgent|critical)\b/.test(q) ||
    q.includes('उच्च प्राथमिकता') ||
    q.includes('अत्यावश्यक') ||
    q.includes('ಹೆಚ್ಚಿನ ಆದ್ಯತೆ') ||
    q.includes('ತುರ್ತು')
  ) {
    return 'high';
  }
  if (/\b(medium-priority|medium priority)\b/.test(q)) return 'medium';
  if (/\b(low-priority|low priority)\b/.test(q)) return 'low';
  return null;
}

function detectCategories(q: string): {
  categories: SoundCategory[];
  displayLabel: string;
} | null {
  for (const entry of CATEGORY_PATTERNS) {
    for (const kw of entry.keywords) {
      if (containsKeyword(q, kw)) {
        return {
          categories: entry.categories,
          displayLabel: entry.displayLabel,
        };
      }
    }
  }
  return null;
}

function formatSourceTag(evt: SoundEvent, language: LanguageOption): string {
  if (language === 'Hindi') {
    return evt.source === 'microphone' ? 'लाइव माइक्रोफ़ोन' : 'डेमो';
  }
  if (language === 'Kannada') {
    return evt.source === 'microphone' ? 'ನೇರ ಮೈಕ್ರೋಫೋನ್' : 'ಡೆಮೊ';
  }
  return evt.source === 'microphone' ? 'real microphone' : 'demo';
}

function formatEventTimePhrase(
  evt: SoundEvent,
  nowMs: number,
  language: LanguageOption
): string {
  const nowDate = new Date(nowMs);
  const timeStr = formatEventTime(evt.timestamp);
  if (language === 'Hindi') {
    if (isSameLocalCalendarDay(evt.timestamp, nowDate)) {
      return `आज ${timeStr} बजे`;
    }
    if (isYesterdayLocal(evt.timestamp, nowMs)) {
      return `कल ${timeStr} बजे`;
    }
    return `${formatEventDate(evt.timestamp)} को ${timeStr} बजे`;
  }
  if (language === 'Kannada') {
    if (isSameLocalCalendarDay(evt.timestamp, nowDate)) {
      return `ಇಂದು ${timeStr} ಕ್ಕೆ`;
    }
    if (isYesterdayLocal(evt.timestamp, nowMs)) {
      return `ನಿನ್ನೆ ${timeStr} ಕ್ಕೆ`;
    }
    return `${formatEventDate(evt.timestamp)} ರಂದು ${timeStr} ಕ್ಕೆ`;
  }
  if (isSameLocalCalendarDay(evt.timestamp, nowDate)) {
    return `today at ${timeStr}`;
  }
  if (isYesterdayLocal(evt.timestamp, nowMs)) {
    return `yesterday at ${timeStr}`;
  }
  return `on ${formatEventDate(evt.timestamp)} at ${timeStr}`;
}

function summarizeSourceBreakdown(
  events: SoundEvent[],
  language: LanguageOption
): string {
  const realCount = events.filter((e) => e.source === 'microphone').length;
  const demoCount = events.length - realCount;

  if (language === 'Hindi') {
    if (realCount > 0 && demoCount > 0) {
      return `${realCount} लाइव माइक्रोफ़ोन पहचान और ${demoCount} डेमो घटनाएँ`;
    }
    if (realCount > 0) {
      return `${realCount} लाइव माइक्रोफ़ोन पहचान`;
    }
    return `${demoCount} डेमो घटनाएँ`;
  }

  if (language === 'Kannada') {
    if (realCount > 0 && demoCount > 0) {
      return `${realCount} ನೇರ ಮೈಕ್ರೋಫೋನ್ ಗುರುತಿಸುವಿಕೆಗಳು ಮತ್ತು ${demoCount} ಡೆಮೊ ಘಟನೆಗಳು`;
    }
    if (realCount > 0) {
      return `${realCount} ನೇರ ಮೈಕ್ರೋಫೋನ್ ಗುರುತಿಸುವಿಕೆಗಳು`;
    }
    return `${demoCount} ಡೆಮೊ ಘಟನೆಗಳು`;
  }

  if (realCount > 0 && demoCount > 0) {
    return `${realCount} real microphone ${
      realCount === 1 ? 'detection' : 'detections'
    } and ${demoCount} demo ${demoCount === 1 ? 'record' : 'records'}`;
  }
  if (realCount > 0) {
    return `${realCount} real microphone ${
      realCount === 1 ? 'detection' : 'detections'
    }`;
  }
  return `${demoCount} demo ${demoCount === 1 ? 'event' : 'events'}`;
}

/**
 * Deterministic Environmental Memory query engine.
 * Answers strictly from stored events using the local device timezone and selected language.
 * Never invents events, counts, or unrecorded categories.
 */
export function answerMemoryQuestion(
  rawQuestion: string,
  events: SoundEvent[],
  nowMs = Date.now(),
  language: LanguageOption = 'English'
): MemoryQueryResult {
  const question = rawQuestion.trim();
  const q = question.toLowerCase();
  const sorted = sortEventsNewestFirst(deduplicateEvents(events));

  if (!question) {
    return {
      answer:
        language === 'Hindi'
          ? 'कृपया दर्ज की गई ध्वनियों के बारे में प्रश्न पूछें, जैसे "क्या आज डोरबेल बजी?"'
          : language === 'Kannada'
          ? 'ದಯವಿಟ್ಟು ದಾಖಲಾದ ಶಬ್ದಗಳ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಕೇಳಿ, ಉದಾ: "ಇಂದು ಡೋರ್‌ಬೆಲ್ ಬಾರಿಸಿತೇ?"'
          : 'Please ask a question about recorded sounds, such as "Did my doorbell ring today?" or "What happened in the last 30 minutes?".',
      matchedEvents: [],
      needsClarification: true,
    };
  }

  // 0. Repeat last alert command
  if (
    (/\brepeat\b/.test(q) &&
      (/\blast\b/.test(q) || /\blatest\b/.test(q) || /\balert\b/.test(q))) ||
    q.includes('अंतिम अलर्ट दोहरा') ||
    q.includes('ಕೊನೆಯ ಎಚ್ಚರಿಕೆ')
  ) {
    if (sorted.length === 0) {
      return {
        answer:
          language === 'Hindi'
            ? 'आपकी पर्यावरणीय स्मृति अभी खाली है, इसलिए दोहराने के लिए कोई पिछला अलर्ट नहीं है।'
            : language === 'Kannada'
            ? 'ನಿಮ್ಮ ಪರಿಸರ ಸ್ಮೃತಿ ಸದ್ಯ ಖಾಲಿಯಾಗಿದೆ, ಆದ್ದರಿಂದ ಪುನರಾವರ್ತಿಸಲು ಯಾವುದೇ ಹಿಂದಿನ ಎಚ್ಚರಿಕೆ ಇಲ್ಲ.'
            : "I don't have any recorded environmental events to report, so there is no previous alert to repeat.",
        matchedEvents: [],
        triggersRepeatLastAlert: false,
      };
    }
    const latest = sorted[0];
    const catLabel = localizeSoundCategory(latest.soundType, language);
    const prioLabel = localizePriority(latest.priority, language);
    const timePhrase = formatEventTimePhrase(latest, nowMs, language);
    const scoreText =
      latest.source === 'microphone' &&
      typeof (latest.rawModelScore ?? latest.modelScore) === 'number'
        ? `${Math.round((latest.rawModelScore ?? latest.modelScore)! * 100)}%`
        : `${latest.confidence}%`;

    const answer =
      language === 'Hindi'
        ? `अंतिम दर्ज ${formatSourceTag(latest, language)} अलर्ट दोहराया जा रहा है: ${catLabel} (${prioLabel} प्राथमिकता, ${scoreText}), ${timePhrase} पहचाना गया।`
        : language === 'Kannada'
        ? `ಕೊನೆಯದಾಗಿ ದಾಖಲಾದ ${formatSourceTag(latest, language)} ಎಚ್ಚರಿಕೆಯನ್ನು ಪುನರಾವರ್ತಿಸಲಾಗುತ್ತಿದೆ: ${catLabel} (${prioLabel} ಆದ್ಯತೆ, ${scoreText}), ${timePhrase} ಗುರುತಿಸಲಾಗಿದೆ.`
        : `Repeating the last recorded ${formatSourceTag(latest, language)} alert: ${latest.soundType} (${getPriorityLabel(latest.priority)} priority, ${scoreText} ${latest.source === 'microphone' ? 'model score' : 'sample confidence'}), detected ${timePhrase}.`;

    return {
      answer,
      matchedEvents: [latest],
      triggersRepeatLastAlert: true,
    };
  }

  // Empty environmental memory check — honest, zero hallucination
  if (sorted.length === 0) {
    return {
      answer:
        language === 'Hindi'
          ? 'मेरे पास रिपोर्ट करने के लिए कोई दर्ज पर्यावरणीय ध्वनि घटना नहीं है।'
          : language === 'Kannada'
          ? 'ವರದಿ ಮಾಡಲು ನನ್ನ ಬಳಿ ಯಾವುದೇ ದಾಖಲಾದ ಪರಿಸರ ಶಬ್ದ ಘಟನೆಗಳಿಲ್ಲ.'
          : "I don't have any recorded environmental events to report.",
      matchedEvents: [],
    };
  }

  const timeScope = detectTimeScope(q, language);
  const sourceFilter = detectSourceFilter(q);
  const priorityFilter = detectPriorityFilter(q);
  const categoryMatch = detectCategories(q);
  const isCountQuery =
    /\bhow many\b/.test(q) ||
    /\bcount\b/.test(q) ||
    /\bnumber of\b/.test(q) ||
    q.includes('कितनी बार') ||
    q.includes('कितने') ||
    q.includes('ಎಷ್ಟು ಬಾರಿ') ||
    q.includes('ಎಷ್ಟು');
  const isLastSoundQuery =
    /\b(what was the last|last sound|latest sound|most recent sound|last detected|latest detection)\b/.test(
      q
    ) ||
    q.includes('आखिरी') ||
    q.includes('अंतिम ध्वनि') ||
    q.includes('अंतिम आवाज़') ||
    q.includes('ಕೊನೆಯದಾಗಿ') ||
    q.includes('ಕೊನೆಯ ಶಬ್ದ');
  const isHistoryQuery =
    /\b(history|what happened|what did i miss|what have i missed|did i miss|anything i missed|what sounds|which sounds|all sounds|summary|summarise|summarize|list|show me)\b/.test(
      q
    ) ||
    q.includes('क्या हुआ') ||
    q.includes('क्या छूटा') ||
    q.includes('मिस किया') ||
    q.includes('इतिहास') ||
    q.includes('सारांश') ||
    q.includes('ಏನಾಯಿತು') ||
    q.includes('ಏನು ತಪ್ಪಿ') ||
    q.includes('ಇತಿಹಾಸ') ||
    q.includes('ಸಾರಾಂಶ');

  let scoped = sorted;
  if (sourceFilter) {
    scoped = scoped.filter((e) => e.source === sourceFilter);
  }
  if (priorityFilter) {
    scoped = scoped.filter((e) => e.priority === priorityFilter);
  }
  scoped = filterByTimeScope(scoped, timeScope, nowMs);

  // 1. "What was the last sound detected?"
  if (isLastSoundQuery && !categoryMatch) {
    if (scoped.length === 0) {
      const periodNote = timeScope.label ? ` ${timeScope.label}` : '';
      return {
        answer:
          language === 'Hindi'
            ? `${periodNote ? `${timeScope.label} में ` : ''}कोई दर्ज ध्वनि पहचान नहीं मिली।`
            : language === 'Kannada'
            ? `${periodNote ? `${timeScope.label} ` : ''}ಯಾವುದೇ ದಾಖಲಾದ ಶಬ್ದ ಗುರುತಿಸುವಿಕೆ ಕಂಡುಬಂದಿಲ್ಲ.`
            : `I could not find any recorded sound detection${periodNote}.`,
        matchedEvents: [],
      };
    }
    const latest = scoped[0];
    const catLabel = localizeSoundCategory(latest.soundType, language);
    const prioLabel = localizePriority(latest.priority, language);
    const timePhrase = formatEventTimePhrase(latest, nowMs, language);

    return {
      answer:
        language === 'Hindi'
          ? `अंतिम दर्ज ध्वनि ${catLabel} (${formatSourceTag(latest, language)}, ${prioLabel} प्राथमिकता) थी, जो ${timePhrase} पहचानी गई।`
          : language === 'Kannada'
          ? `ಕೊನೆಯದಾಗಿ ದಾಖಲಾದ ಶಬ್ದ ${catLabel} (${formatSourceTag(latest, language)}, ${prioLabel} ಆದ್ಯತೆ), ಇದು ${timePhrase} ಗುರುತಿಸಲ್ಪಟ್ಟಿದೆ.`
          : `The last recorded sound was a ${latest.soundType} (${formatSourceTag(latest, language)}, ${getPriorityLabel(latest.priority)} priority) detected ${timePhrase}.`,
      matchedEvents: [latest],
    };
  }

  // 2. Category-specific questions
  if (categoryMatch) {
    const matches = scoped.filter((e) =>
      categoryMatch.categories.includes(e.soundType)
    );
    const localizedCat = localizeSoundCategory(
      categoryMatch.categories[0],
      language
    );

    if (matches.length === 0) {
      const periodText = timeScope.label;
      if (language === 'Hindi') {
        return {
          answer: periodText
            ? `${periodText} में कोई ${localizedCat} दर्ज नहीं किया गया है।`
            : `उस समय अवधि के लिए कोई ${localizedCat} दर्ज नहीं किया गया है।`,
          matchedEvents: [],
        };
      }
      if (language === 'Kannada') {
        return {
          answer: periodText
            ? `${periodText} ಯಾವುದೇ ${localizedCat} ದಾಖಲಾಗಿಲ್ಲ.`
            : `ಆ ಅವಧಿಯಲ್ಲಿ ಯಾವುದೇ ${localizedCat} ದಾಖಲಾಗಿಲ್ಲ.`,
          matchedEvents: [],
        };
      }
      const sourceText =
        sourceFilter === 'microphone'
          ? 'real microphone '
          : sourceFilter === 'demo'
          ? 'demo '
          : '';
      return {
        answer: periodText
          ? `No ${sourceText}${categoryMatch.displayLabel} events were recorded ${periodText}.`
          : `No ${sourceText}${categoryMatch.displayLabel} events were recorded for that time period.`,
        matchedEvents: [],
      };
    }

    const latest = matches[0];
    const timePhrase = formatEventTimePhrase(latest, nowMs, language);

    if (isCountQuery) {
      if (language === 'Hindi') {
        return {
          answer: `सोनोरा ने ${timeScope.label ? `${timeScope.label} ` : ''}${matches.length} ${localizedCat} घटनाएँ दर्ज कीं (${summarizeSourceBreakdown(matches, language)})। सबसे हाल की पहचान: ${timePhrase}।`,
          matchedEvents: matches,
        };
      }
      if (language === 'Kannada') {
        return {
          answer: `ಸೋನೋರಾ ${timeScope.label ? `${timeScope.label} ` : ''}${matches.length} ${localizedCat} ಘಟನೆಗಳನ್ನು ದಾಖಲಿಸಿದೆ (${summarizeSourceBreakdown(matches, language)}). ಇತ್ತೀಚಿನದು: ${timePhrase}.`,
          matchedEvents: matches,
        };
      }
      const periodText = timeScope.label ? ` ${timeScope.label}` : '';
      return {
        answer: `SONORA recorded ${matches.length} ${categoryMatch.displayLabel} ${
          matches.length === 1 ? 'event' : 'events'
        }${periodText} (${summarizeSourceBreakdown(matches, language)}). Most recent: ${timePhrase}.`,
        matchedEvents: matches,
      };
    }

    if (language === 'Hindi') {
      const demoSuffix = latest.source === 'demo' ? ' (डेमो घटना के रूप में दर्ज)' : '';
      return {
        answer: `हाँ। ${localizedCat} की ध्वनि ${timePhrase} पहचानी गई थी${demoSuffix}।${
          matches.length > 1 ? ` कुल ${matches.length} बार दर्ज।` : ''
        }`,
        matchedEvents: matches,
      };
    }

    if (language === 'Kannada') {
      const demoSuffix = latest.source === 'demo' ? ' (ಡೆಮೊ ಘಟನೆಯಾಗಿ ದಾಖಲಾಗಿದೆ)' : '';
      return {
        answer: `ಹೌದು. ${localizedCat} ಶಬ್ದವು ${timePhrase} ಗುರುತಿಸಲ್ಪಟ್ಟಿದೆ${demoSuffix}.${
          matches.length > 1 ? ` ಒಟ್ಟು ${matches.length} ಬಾರಿ ದಾಖಲಾಗಿದೆ.` : ''
        }`,
        matchedEvents: matches,
      };
    }

    const otherTimes = matches
      .slice(1, 4)
      .map((m) => formatEventTimePhrase(m, nowMs, language))
      .join(', ');
    const extra =
      matches.length > 1
        ? ` Earlier ${matches.length === 2 ? 'detection' : 'detections'}: ${otherTimes}${
            matches.length > 4 ? ` (and ${matches.length - 4} more)` : ''
          }.`
        : '';

    const sourceSuffix =
      latest.source === 'demo' ? ' (recorded as a demo event)' : '';

    return {
      answer: `Yes. A ${latest.soundType.toLowerCase()} sound was detected ${timePhrase}${sourceSuffix}.${extra}`,
      matchedEvents: matches,
    };
  }

  // 3. Time-window or history summary queries
  if (timeScope.kind !== 'all' || isHistoryQuery || priorityFilter || sourceFilter) {
    if (scoped.length === 0) {
      if (language === 'Hindi') {
        return {
          answer: `${timeScope.label ? `${timeScope.label} में ` : ''}कोई दर्ज ध्वनि घटना नहीं मिली।`,
          matchedEvents: [],
        };
      }
      if (language === 'Kannada') {
        return {
          answer: `${timeScope.label ? `${timeScope.label} ` : ''}ಯಾವುದೇ ದಾಖಲಾದ ಶಬ್ದ ಘಟನೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.`,
          matchedEvents: [],
        };
      }
      const periodNote = timeScope.label ? ` ${timeScope.label}` : '';
      const priorityNote = priorityFilter ? ` ${priorityFilter}-priority` : '';
      return {
        answer: `No${priorityNote} sound detections were recorded${periodNote}.`,
        matchedEvents: [],
      };
    }

    if (isCountQuery) {
      if (language === 'Hindi') {
        return {
          answer: `${timeScope.label ? `${timeScope.label} ` : ''}कुल ${summarizeSourceBreakdown(scoped, language)} दर्ज की गईं।`,
          matchedEvents: scoped,
        };
      }
      if (language === 'Kannada') {
        return {
          answer: `${timeScope.label ? `${timeScope.label} ` : ''}ಒಟ್ಟು ${summarizeSourceBreakdown(scoped, language)} ದಾಖಲಾಗಿವೆ.`,
          matchedEvents: scoped,
        };
      }
      return {
        answer: `There ${scoped.length === 1 ? 'was' : 'were'} ${summarizeSourceBreakdown(
          scoped,
          language
        )}${timeScope.label ? ` ${timeScope.label}` : ''}.`,
        matchedEvents: scoped,
      };
    }

    const preview = scoped
      .slice(0, 4)
      .map(
        (e) =>
          `${localizeSoundCategory(e.soundType, language)} (${formatSourceTag(
            e,
            language
          )}, ${formatEventTimePhrase(e, nowMs, language)})`
      )
      .join('; ');

    if (language === 'Hindi') {
      const more =
        scoped.length > 4 ? `, और ${scoped.length - 4} अन्य।` : '।';
      return {
        answer: `${timeScope.label ? `${timeScope.label}, ` : ''}सोनोरा को ${summarizeSourceBreakdown(
          scoped,
          language
        )} मिले: ${preview}${more}`,
        matchedEvents: scoped.slice(0, 8),
      };
    }

    if (language === 'Kannada') {
      const more =
        scoped.length > 4 ? `, ಮತ್ತು ಇನ್ನೂ ${scoped.length - 4}.` : '.';
      return {
        answer: `${timeScope.label ? `${timeScope.label}, ` : ''}ಸೋನೋರಾ ${summarizeSourceBreakdown(
          scoped,
          language
        )} ಕಂಡುಕೊಂಡಿದೆ: ${preview}${more}`,
        matchedEvents: scoped.slice(0, 8),
      };
    }

    const moreText =
      scoped.length > 4 ? `, plus ${scoped.length - 4} more.` : '.';

    return {
      answer: `${
        timeScope.label
          ? `${timeScope.label.charAt(0).toUpperCase() + timeScope.label.slice(1)}, `
          : ''
      }SONORA found ${summarizeSourceBreakdown(scoped, language)}: ${preview}${moreText}`,
      matchedEvents: scoped.slice(0, 8),
    };
  }

  // 4. General keyword search across notes, labels, and descriptions
  const stopWords = new Set([
    'did',
    'was',
    'were',
    'the',
    'any',
    'anything',
    'something',
    'what',
    'which',
    'show',
    'have',
    'had',
    'for',
    'are',
    'hear',
    'heard',
    'happen',
    'happened',
    'detected',
    'sound',
    'sounds',
    'noise',
    'noises',
    'there',
    'about',
    'please',
    'sonora',
    'tell',
    'check',
    'when',
    'that',
    'this',
    'earlier',
  ]);
  const tokens = q
    .replace(/[?.,!']/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stopWords.has(t));

  if (tokens.length === 0) {
    return {
      answer:
        language === 'Hindi'
          ? 'कृपया बताएं कि आप किस ध्वनि या समय के बारे में जानना चाहते हैं, जैसे "क्या आज डोरबेल बजी?"'
          : language === 'Kannada'
          ? 'ನೀವು ಯಾವ ಶಬ್ದ ಅಥವಾ ಸಮಯದ ಬಗ್ಗೆ ಕೇಳಲು ಬಯಸುತ್ತೀರಿ ಎಂದು ತಿಳಿಸಿ, ಉದಾ: "ಇಂದು ಡೋರ್‌ಬೆಲ್ ಬಾರಿಸಿತೇ?"'
          : 'Could you specify which sound or time period you want to check, such as "Did my doorbell ring today?" or "What happened in the last 30 minutes?"?',
      matchedEvents: [],
      needsClarification: true,
    };
  }

  const keywordMatches = scoped.filter((evt) => {
    const haystack = [
      evt.soundType,
      evt.originalModelLabel ?? '',
      evt.description,
      evt.userNote ?? '',
      evt.priority,
      evt.source,
      getDateGroupLabel(evt.timestamp),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.some((token) => haystack.includes(token));
  });

  if (keywordMatches.length === 0) {
    return {
      answer:
        language === 'Hindi'
          ? `पर्यावरणीय स्मृति में "${question}" से मेल खाने वाली कोई पहचान नहीं मिली।`
          : language === 'Kannada'
          ? `ಪರಿಸರ ಸ್ಮೃತಿಯಲ್ಲಿ "${question}" ಗೆ ಹೊಂದಿಕೆಯಾಗುವ ಯಾವುದೇ ಗುರುತಿಸುವಿಕೆ ಕಂಡುಬಂದಿಲ್ಲ.`
          : `I could not find a matching detection in environmental memory for "${question}".`,
      matchedEvents: [],
    };
  }

  const latest = keywordMatches[0];
  const timePhrase = formatEventTimePhrase(latest, nowMs, language);

  if (language === 'Hindi') {
    return {
      answer: `${summarizeSourceBreakdown(keywordMatches, language)} मिले। सबसे हाल का: ${localizeSoundCategory(latest.soundType, language)} (${formatSourceTag(latest, language)}) ${timePhrase}।`,
      matchedEvents: keywordMatches.slice(0, 8),
    };
  }

  if (language === 'Kannada') {
    return {
      answer: `${summarizeSourceBreakdown(keywordMatches, language)} ಕಂಡುಬಂದಿವೆ. ಇತ್ತೀಚಿನದು: ${localizeSoundCategory(latest.soundType, language)} (${formatSourceTag(latest, language)}) ${timePhrase}.`,
      matchedEvents: keywordMatches.slice(0, 8),
    };
  }

  return {
    answer: `Found ${summarizeSourceBreakdown(keywordMatches, language)}. Most recent: ${
      latest.soundType
    } (${formatSourceTag(latest, language)}) ${timePhrase}.`,
    matchedEvents: keywordMatches.slice(0, 8),
  };
}
