import {
  CATEGORY_CONFIRMATION_RULES,
  SOUND_RECOGNITION_CONFIG,
} from '../config/soundRecognitionConfig';
import {
  DetectionEvidenceState,
  LatestClassificationSnapshot,
  SoundCategory,
  SoundEvent,
  SupportingModelLabel,
} from '../types/sonora';
import {
  buildConfirmedEventDescription,
  mapPredictionsToSonoraCategory,
} from './soundCategoryMapper';
import { RawClassificationOutput } from './soundClassificationService';

interface CandidateEvidence {
  timestampMs: number;
  score: number;
  originalLabel: string;
  supportingLabels: SupportingModelLabel[];
}

interface ActiveOccurrence {
  confirmedAtMs: number;
  lastSeenAtMs: number;
}

export interface ConfirmationEvaluationResult {
  snapshot: LatestClassificationSnapshot;
  confirmedEvent: SoundEvent | null;
}

/**
 * Separates raw single-window ML predictions from Candidate, Uncertain, and Confirmed
 * detections using top-5 category mapping, multi-window consistency, RMS gating,
 * and occurrence-based duplicate suppression.
 */
export class DetectionConfirmationService {
  private candidateHistory = new Map<SoundCategory, CandidateEvidence[]>();
  private activeOccurrenceByCategory = new Map<
    SoundCategory,
    ActiveOccurrence
  >();
  private lastConfirmedEventTimestampIso: string | null = null;

  public reset(): void {
    this.candidateHistory.clear();
    this.activeOccurrenceByCategory.clear();
    this.lastConfirmedEventTimestampIso = null;
  }

  public evaluate(
    raw: RawClassificationOutput,
    nowMs = Date.now()
  ): ConfirmationEvaluationResult {
    this.pruneExpiredCandidates(nowMs);
    this.pruneEndedOccurrences(nowMs);

    const top = raw.topPredictions[0] ?? null;

    // 1. Near-silent window guard: avoid classifying electrical noise floor as sound events
    if (raw.rmsEnergy < SOUND_RECOGNITION_CONFIG.minWindowRmsEnergy) {
      return {
        snapshot: {
          timestampIso: raw.timestampIso,
          rawTopLabel: top?.label ?? 'Silence',
          rawTopScore: top?.score ?? 0,
          matchedModelLabel: null,
          matchedModelScore: null,
          topPredictions: raw.topPredictions,
          mappedCategory: 'Background / Ignored',
          evidenceState: 'IGNORED',
          uncertainReason: null,
          confirmationScore: null,
          supportingWindowCount: 0,
          lastConfirmedEventTimestampIso: this.lastConfirmedEventTimestampIso,
          sampleRate: raw.sampleRate,
          windowDurationMs: raw.windowDurationMs,
          rmsEnergy: raw.rmsEnergy,
        },
        confirmedEvent: null,
      };
    }

    const mapped = mapPredictionsToSonoraCategory(raw.topPredictions);

    // 2. Explicitly ignored everyday background (Speech, Silence, Music, Room noise)
    if (mapped.kind === 'ignored') {
      return {
        snapshot: {
          timestampIso: raw.timestampIso,
          rawTopLabel: top?.label ?? null,
          rawTopScore: top?.score ?? 0,
          matchedModelLabel: mapped.originalLabel,
          matchedModelScore: mapped.rawScore,
          topPredictions: raw.topPredictions,
          mappedCategory: 'Background / Ignored',
          evidenceState: 'IGNORED',
          uncertainReason: null,
          confirmationScore: null,
          supportingWindowCount: 0,
          lastConfirmedEventTimestampIso: this.lastConfirmedEventTimestampIso,
          sampleRate: raw.sampleRate,
          windowDurationMs: raw.windowDurationMs,
          rmsEnergy: raw.rmsEnergy,
        },
        confirmedEvent: null,
      };
    }

    // 3. Unmapped, broad/ambiguous animal, conflicting, or weak model output -> Uncertain (never persisted)
    if (mapped.kind === 'uncertain') {
      return {
        snapshot: {
          timestampIso: raw.timestampIso,
          rawTopLabel: top?.label ?? null,
          rawTopScore: top?.score ?? 0,
          matchedModelLabel: mapped.originalLabel,
          matchedModelScore: mapped.rawScore,
          topPredictions: raw.topPredictions,
          mappedCategory: mapped.mappedCategory,
          evidenceState: 'UNCERTAIN DETECTION',
          uncertainReason: mapped.uncertainReason,
          confirmationScore: null,
          supportingWindowCount: 0,
          lastConfirmedEventTimestampIso: this.lastConfirmedEventTimestampIso,
          sampleRate: raw.sampleRate,
          windowDurationMs: raw.windowDurationMs,
          rmsEnergy: raw.rmsEnergy,
        },
        confirmedEvent: null,
      };
    }

    // 4. Target or Other Recognised Sound passed mapping and candidate floor
    const targetCategory = mapped.mappedCategory as SoundCategory;
    const rule = CATEGORY_CONFIRMATION_RULES[targetCategory];

    // If this sound occurrence is already active/confirmed, keep occurrence alive without flooding timeline
    const ongoing = this.activeOccurrenceByCategory.get(targetCategory);
    if (ongoing) {
      ongoing.lastSeenAtMs = nowMs;
      return {
        snapshot: {
          timestampIso: raw.timestampIso,
          rawTopLabel: top?.label ?? mapped.originalLabel,
          rawTopScore: top?.score ?? mapped.rawScore,
          matchedModelLabel: mapped.originalLabel,
          matchedModelScore: mapped.rawScore,
          topPredictions: raw.topPredictions,
          mappedCategory: targetCategory,
          evidenceState: 'CONFIRMED DETECTION',
          uncertainReason: null,
          confirmationScore: null,
          supportingWindowCount: 1,
          lastConfirmedEventTimestampIso: this.lastConfirmedEventTimestampIso,
          sampleRate: raw.sampleRate,
          windowDurationMs: raw.windowDurationMs,
          rmsEnergy: raw.rmsEnergy,
        },
        confirmedEvent: null,
      };
    }

    const list = this.candidateHistory.get(targetCategory) ?? [];
    list.push({
      timestampMs: nowMs,
      score: mapped.rawScore,
      originalLabel: mapped.originalLabel,
      supportingLabels: mapped.supportingLabels,
    });
    this.candidateHistory.set(targetCategory, list);

    const avgScore =
      list.reduce((sum, item) => sum + item.score, 0) / list.length;
    const peakItem = list.reduce((best, curr) =>
      curr.score > best.score ? curr : best
    );

    const meetsMultiWindow =
      list.length >= rule.requiredWindows && avgScore >= rule.confirmMinScore;
    const meetsSingleImpulse =
      rule.singleWindowImpulseScore > 0 &&
      mapped.rawScore >= rule.singleWindowImpulseScore;

    let evidenceState: DetectionEvidenceState = 'CANDIDATE DETECTION';
    let confirmedEvent: SoundEvent | null = null;
    const confirmationScoreForSnapshot =
      list.length > 1 ? Number(avgScore.toFixed(4)) : null;

    if (meetsMultiWindow || meetsSingleImpulse) {
      evidenceState = 'CONFIRMED DETECTION';
      this.activeOccurrenceByCategory.set(targetCategory, {
        confirmedAtMs: nowMs,
        lastSeenAtMs: nowMs,
      });
      this.candidateHistory.delete(targetCategory);
      this.lastConfirmedEventTimestampIso = raw.timestampIso;

      const rawModelScore = Number(peakItem.score.toFixed(4));
      const windowCount = list.length;
      const confirmationScore =
        windowCount > 1 ? Number(avgScore.toFixed(4)) : undefined;

      const scoreCalculationMethod =
        windowCount > 1
          ? `Peak supporting window raw YAMNet score ("${peakItem.originalLabel}": ${(
              peakItem.score * 100
            ).toFixed(1)}%); ${windowCount}-window confirmation average: ${(
              avgScore * 100
            ).toFixed(1)}%.`
          : `Single high-confidence YAMNet window raw score ("${peakItem.originalLabel}": ${(
              peakItem.score * 100
            ).toFixed(1)}%).`;

      confirmedEvent = {
        id: `mic-evt-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        soundType: targetCategory,
        timestamp: raw.timestampIso,
        confidence: Math.min(
          100,
          Math.max(1, Math.round(peakItem.score * 100))
        ),
        priority: mapped.priority,
        description: buildConfirmedEventDescription(
          targetCategory,
          peakItem.originalLabel,
          rawModelScore,
          confirmationScore,
          windowCount
        ),
        source: 'microphone',
        originalModelLabel: peakItem.originalLabel,
        rawModelScore,
        modelScore: rawModelScore,
        confirmationStatus: 'confirmed',
        detectionStatus: 'confirmed',
        confirmationScore,
        confirmationWindowCount: windowCount,
        scoreCalculationMethod,
        supportingLabels: peakItem.supportingLabels,
      };
    }

    return {
      snapshot: {
        timestampIso: raw.timestampIso,
        rawTopLabel: top?.label ?? mapped.originalLabel,
        rawTopScore: top?.score ?? mapped.rawScore,
        matchedModelLabel: mapped.originalLabel,
        matchedModelScore: mapped.rawScore,
        topPredictions: raw.topPredictions,
        mappedCategory: targetCategory,
        evidenceState,
        uncertainReason: null,
        confirmationScore: confirmationScoreForSnapshot,
        supportingWindowCount: list.length,
        lastConfirmedEventTimestampIso: this.lastConfirmedEventTimestampIso,
        sampleRate: raw.sampleRate,
        windowDurationMs: raw.windowDurationMs,
        rmsEnergy: raw.rmsEnergy,
      },
      confirmedEvent,
    };
  }

  private pruneExpiredCandidates(nowMs: number): void {
    const cutoff =
      nowMs - SOUND_RECOGNITION_CONFIG.confirmationWindowHistoryMs;
    for (const [category, entries] of this.candidateHistory.entries()) {
      const fresh = entries.filter((e) => e.timestampMs >= cutoff);
      if (fresh.length === 0) {
        this.candidateHistory.delete(category);
      } else {
        this.candidateHistory.set(category, fresh);
      }
    }
  }

  private pruneEndedOccurrences(nowMs: number): void {
    for (const [
      category,
      occurrence,
    ] of this.activeOccurrenceByCategory.entries()) {
      const rule = CATEGORY_CONFIRMATION_RULES[category];
      const gapElapsed = nowMs - occurrence.lastSeenAtMs >= rule.occurrenceEndGapMs;
      const cooldownElapsed = nowMs - occurrence.confirmedAtMs >= rule.cooldownMs;
      if (gapElapsed && cooldownElapsed) {
        this.activeOccurrenceByCategory.delete(category);
      }
    }
  }
}
