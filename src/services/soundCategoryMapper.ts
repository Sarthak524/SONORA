import {
  DEFAULT_CATEGORY_PRIORITY_MAP,
  SOUND_RECOGNITION_CONFIG,
} from '../config/soundRecognitionConfig';
import {
  MappedDisplayCategory,
  PriorityLevel,
  RawModelCategoryPrediction,
  SoundCategory,
  SupportingModelLabel,
} from '../types/sonora';

export interface CategoryMappingResult {
  kind: 'target' | 'other' | 'ignored' | 'uncertain';
  mappedCategory: MappedDisplayCategory;
  priority: PriorityLevel;
  originalLabel: string;
  rawScore: number;
  uncertainReason: string | null;
  supportingLabels: SupportingModelLabel[];
}

const BROAD_ANIMAL_LABELS = new Set<string>([
  'Animal',
  'Domestic animals, pets',
  'Livestock, farm animals, working animals',
  'Wild animals',
]);

const DOG_SPECIES_LABEL = 'Dog';

const DOG_VOCALIZATION_LABELS = new Set<string>([
  'Bark',
  'Bow-wow',
  'Yip',
  'Howl',
  'Growling',
  'Whimper (dog)',
]);

const COMPETING_NON_DOG_ANIMAL_LABELS = new Set<string>([
  'Cat',
  'Purr',
  'Meow',
  'Hiss',
  'Caterwaul',
]);

/**
 * Exact YAMNet AudioSet class labels (non-dog targets + specific dog vocalizations).
 *
 * Categories NOT natively isolated in AudioSet/YAMNet:
 * - "Public Announcement": YAMNet has no dedicated public-address / PA announcement label
 *   (only generic Speech / Speech synthesizer / Hubbub). SONORA therefore does not fabricate
 *   "Public Announcement" detections from speech; Stage 1/2 demo records retain it for demo mode.
 */
const NON_DOG_TARGET_LABEL_MAP: Record<
  string,
  { category: SoundCategory; priority: PriorityLevel }
> = {
  // Vehicle Horn
  'Vehicle horn, car horn, honking': {
    category: 'Vehicle Horn',
    priority: 'medium',
  },
  Toot: { category: 'Vehicle Horn', priority: 'medium' },
  'Air horn, truck horn': { category: 'Vehicle Horn', priority: 'medium' },
  'Train horn': { category: 'Vehicle Horn', priority: 'medium' },
  Foghorn: { category: 'Vehicle Horn', priority: 'medium' },
  'Reversing beeps': { category: 'Vehicle Horn', priority: 'medium' },

  // Emergency Siren
  Siren: { category: 'Emergency Siren', priority: 'high' },
  'Civil defense siren': { category: 'Emergency Siren', priority: 'high' },
  'Police car (siren)': { category: 'Emergency Siren', priority: 'high' },
  'Ambulance (siren)': { category: 'Emergency Siren', priority: 'high' },
  'Fire engine, fire truck (siren)': {
    category: 'Emergency Siren',
    priority: 'high',
  },
  'Emergency vehicle': { category: 'Emergency Siren', priority: 'high' },

  // Doorbell
  Doorbell: {
    category: 'Doorbell',
    priority: DEFAULT_CATEGORY_PRIORITY_MAP.Doorbell,
  },
  'Ding-dong': {
    category: 'Doorbell',
    priority: DEFAULT_CATEGORY_PRIORITY_MAP.Doorbell,
  },

  // Alarm
  Alarm: { category: 'Alarm', priority: 'high' },
  'Alarm clock': { category: 'Alarm', priority: 'high' },
  'Smoke detector, smoke alarm': { category: 'Alarm', priority: 'high' },
  'Fire alarm': { category: 'Alarm', priority: 'high' },
  'Car alarm': { category: 'Alarm', priority: 'high' },
  Buzzer: { category: 'Alarm', priority: 'high' },

  // Knocking
  Knock: { category: 'Knocking', priority: 'medium' },

  // Glass Breaking
  Glass: { category: 'Glass Breaking', priority: 'high' },
  Shatter: { category: 'Glass Breaking', priority: 'high' },
  Breaking: { category: 'Glass Breaking', priority: 'high' },
};

/**
 * Recognised non-background environmental/household alert sounds supported by YAMNet
 * that fall outside the primary target classes.
 */
const OTHER_RECOGNISED_LABELS = new Set<string>([
  'Telephone bell ringing',
  'Ringtone',
  'Telephone',
  'Baby cry, infant cry',
  'Crying, sobbing',
  'Screaming',
  'Gunshot, gunfire',
  'Explosion',
  'Fireworks',
  'Firecracker',
  'Smash, crash',
  'Door',
  'Slam',
  'Bell',
  'Chime',
  'Whistle',
  'Train whistle',
  'Microwave oven',
  'Boiling',
  'Kettle whistle',
  'Water tap, faucet',
  'Cat',
  'Meow',
]);

/**
 * Common ambient, speech, room-tone, and music classes that should be displayed in live
 * diagnostics (when inspecting model output) but NEVER promoted into environmental sound
 * alerts or persisted into the Sound Timeline.
 */
const IGNORED_AMBIENT_LABELS = new Set<string>([
  'Silence',
  'Speech',
  'Child speech, kid speaking',
  'Conversation',
  'Narration, monologue',
  'Speech synthesizer',
  'Hubbub, speech noise, speech babble',
  'Whispering',
  'Laughter',
  'Giggle',
  'Breathing',
  'Snoring',
  'Throat clearing',
  'Cough',
  'Sneeze',
  'Sigh',
  'Music',
  'Background music',
  'Pop music',
  'Hip hop music',
  'Rock music',
  'Classical music',
  'Electronic music',
  'Vocal music',
  'Musical instrument',
  'Inside, small room',
  'Inside, large room or hall',
  'Inside, public space',
  'Outside, urban or manmade',
  'Outside, rural or natural',
  'White noise',
  'Pink noise',
  'Static',
  'Hum',
  'Wind',
  'Noise',
  'Environmental noise',
  'Typing',
  'Computer keyboard',
]);

function getLabel(pred: RawModelCategoryPrediction): string {
  return (pred.label || pred.displayName || '').trim();
}

function isDominatedByIgnoredAmbient(
  dominantIgnored: RawModelCategoryPrediction | null,
  candidateScore: number
): boolean {
  if (!dominantIgnored) return false;
  if (dominantIgnored.score < SOUND_RECOGNITION_CONFIG.speechDominanceMinScore) {
    return false;
  }
  return (
    candidateScore <
    Math.max(
      SOUND_RECOGNITION_CONFIG.candidateMinScore,
      dominantIgnored.score * SOUND_RECOGNITION_CONFIG.speechDominanceRatio
    )
  );
}

/**
 * Single-label convenience helper retained for compatibility; evaluates a single prediction.
 */
export function mapModelPredictionToSonoraCategory(
  prediction: RawModelCategoryPrediction | null
): CategoryMappingResult {
  if (!prediction) {
    return {
      kind: 'uncertain',
      mappedCategory: 'Uncertain sound',
      priority: 'low',
      originalLabel: 'None',
      rawScore: 0,
      uncertainReason: 'No model prediction available for this window.',
      supportingLabels: [],
    };
  }
  return mapPredictionsToSonoraCategory([prediction]);
}

/**
 * Evaluates the top-N YAMNet predictions together so hierarchical parent labels
 * (e.g. "Animal", "Domestic animals, pets") never mask specific lower-ranked target
 * labels (e.g. "Dog", "Bark", "Bow-wow"), while preventing broad animal labels
 * from independently triggering "Dog Bark".
 */
export function mapPredictionsToSonoraCategory(
  rawPredictions: RawModelCategoryPrediction[]
): CategoryMappingResult {
  const predictions = rawPredictions
    .filter((p) => getLabel(p).length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, SOUND_RECOGNITION_CONFIG.classifierMaxResults);

  const top = predictions[0] ?? null;
  if (!top) {
    return {
      kind: 'uncertain',
      mappedCategory: 'Uncertain sound',
      priority: 'low',
      originalLabel: 'None',
      rawScore: 0,
      uncertainReason: 'No model predictions were returned for this audio window.',
      supportingLabels: [],
    };
  }

  const topLabel = getLabel(top);
  const candidateMin = SOUND_RECOGNITION_CONFIG.candidateMinScore;
  const dominantIgnored =
    predictions.find((p) => IGNORED_AMBIENT_LABELS.has(getLabel(p))) ?? null;

  // 1. Evaluate Dog Bark specificity across top predictions
  const dogPred =
    predictions.find((p) => getLabel(p) === DOG_SPECIES_LABEL) ?? null;
  const dogVocalizations = predictions.filter((p) =>
    DOG_VOCALIZATION_LABELS.has(getLabel(p))
  );
  const bestVocalization = dogVocalizations[0] ?? null;
  const broadAnimalPreds = predictions.filter((p) =>
    BROAD_ANIMAL_LABELS.has(getLabel(p))
  );
  const competingAnimalPred =
    predictions.find((p) =>
      COMPETING_NON_DOG_ANIMAL_LABELS.has(getLabel(p))
    ) ?? null;

  const dogSupportingLabels: SupportingModelLabel[] = [
    ...(dogPred ? [{ label: getLabel(dogPred), score: dogPred.score }] : []),
    ...dogVocalizations.map((v) => ({ label: getLabel(v), score: v.score })),
  ].sort((a, b) => b.score - a.score);

  let dogCandidate: CategoryMappingResult | null = null;
  let dogUncertainReason: string | null = null;

  if (bestVocalization && bestVocalization.score >= candidateMin) {
    const beatenByCompetingAnimal =
      competingAnimalPred !== null &&
      competingAnimalPred.score >=
        bestVocalization.score + SOUND_RECOGNITION_CONFIG.minimumLeadMargin;

    if (!beatenByCompetingAnimal) {
      dogCandidate = {
        kind: 'target',
        mappedCategory: 'Dog Bark',
        priority: 'low',
        originalLabel: getLabel(bestVocalization),
        rawScore: bestVocalization.score,
        uncertainReason: null,
        supportingLabels: dogSupportingLabels,
      };
    } else {
      dogUncertainReason = `Competing non-dog animal label "${getLabel(
        competingAnimalPred
      )}" (${(competingAnimalPred.score * 100).toFixed(1)}%) exceeds "${getLabel(
        bestVocalization
      )}" (${(bestVocalization.score * 100).toFixed(1)}%).`;
    }
  } else if (dogPred && dogPred.score >= candidateMin) {
    const hasSupportingVocalization =
      bestVocalization !== null &&
      bestVocalization.score >=
        SOUND_RECOGNITION_CONFIG.dogSupportingVocalizationMinScore;
    const competingClose =
      competingAnimalPred !== null &&
      competingAnimalPred.score >=
        dogPred.score -
          SOUND_RECOGNITION_CONFIG.competingAnimalSuppressionMargin;

    if (competingClose) {
      dogUncertainReason = `Ambiguous animal predictions: "${getLabel(
        competingAnimalPred
      )}" (${(competingAnimalPred.score * 100).toFixed(1)}%) competes with "Dog" (${(
        dogPred.score * 100
      ).toFixed(1)}%).`;
    } else if (
      hasSupportingVocalization ||
      dogPred.score >= SOUND_RECOGNITION_CONFIG.dogSpeciesStandaloneMinScore
    ) {
      dogCandidate = {
        kind: 'target',
        mappedCategory: 'Dog Bark',
        priority: 'low',
        originalLabel: DOG_SPECIES_LABEL,
        rawScore: dogPred.score,
        uncertainReason: null,
        supportingLabels: dogSupportingLabels,
      };
    } else {
      dogUncertainReason = `"Dog" (${(dogPred.score * 100).toFixed(
        1
      )}%) lacks a supporting bark vocalization (Bark, Bow-wow, Yip, or Howl >= ${(
        SOUND_RECOGNITION_CONFIG.dogSupportingVocalizationMinScore * 100
      ).toFixed(0)}%) to confirm Dog Bark.`;
    }
  }

  // 2. Evaluate non-dog target labels across top predictions
  const nonDogTargetMatches = predictions
    .map((p) => {
      const label = getLabel(p);
      const entry = NON_DOG_TARGET_LABEL_MAP[label];
      return entry ? { pred: p, label, entry } : null;
    })
    .filter(
      (
        item
      ): item is {
        pred: RawModelCategoryPrediction;
        label: string;
        entry: { category: SoundCategory; priority: PriorityLevel };
      } => item !== null && item.pred.score >= candidateMin
    );

  let nonDogCandidate: CategoryMappingResult | null = null;
  if (nonDogTargetMatches.length > 0) {
    const primary = nonDogTargetMatches[0];
    const conflictingOther = nonDogTargetMatches.find(
      (m) =>
        m.entry.category !== primary.entry.category &&
        primary.pred.score - m.pred.score <
          SOUND_RECOGNITION_CONFIG.minimumLeadMargin
    );

    if (conflictingOther) {
      return {
        kind: 'uncertain',
        mappedCategory: 'Uncertain sound',
        priority: 'low',
        originalLabel: primary.label,
        rawScore: primary.pred.score,
        uncertainReason: `Ambiguous predictions: "${primary.label}" (${(
          primary.pred.score * 100
        ).toFixed(1)}%) and "${conflictingOther.label}" (${(
          conflictingOther.pred.score * 100
        ).toFixed(1)}%) are within the lead margin.`,
        supportingLabels: [
          { label: primary.label, score: primary.pred.score },
          { label: conflictingOther.label, score: conflictingOther.pred.score },
        ],
      };
    }

    nonDogCandidate = {
      kind: 'target',
      mappedCategory: primary.entry.category,
      priority: primary.entry.priority,
      originalLabel: primary.label,
      rawScore: primary.pred.score,
      uncertainReason: null,
      supportingLabels: [{ label: primary.label, score: primary.pred.score }],
    };
  }

  // 3. Arbitrate between Dog Bark and Non-Dog Target candidates
  let winningTarget: CategoryMappingResult | null = null;
  if (dogCandidate && nonDogCandidate) {
    const diff = Math.abs(dogCandidate.rawScore - nonDogCandidate.rawScore);
    if (diff < SOUND_RECOGNITION_CONFIG.minimumLeadMargin) {
      return {
        kind: 'uncertain',
        mappedCategory: 'Uncertain sound',
        priority: 'low',
        originalLabel:
          dogCandidate.rawScore >= nonDogCandidate.rawScore
            ? dogCandidate.originalLabel
            : nonDogCandidate.originalLabel,
        rawScore: Math.max(dogCandidate.rawScore, nonDogCandidate.rawScore),
        uncertainReason: `Conflicting target predictions between "${dogCandidate.originalLabel}" (${(
          dogCandidate.rawScore * 100
        ).toFixed(1)}%) and "${nonDogCandidate.originalLabel}" (${(
          nonDogCandidate.rawScore * 100
        ).toFixed(1)}%).`,
        supportingLabels: [
          { label: dogCandidate.originalLabel, score: dogCandidate.rawScore },
          {
            label: nonDogCandidate.originalLabel,
            score: nonDogCandidate.rawScore,
          },
        ],
      };
    }
    winningTarget =
      dogCandidate.rawScore >= nonDogCandidate.rawScore
        ? dogCandidate
        : nonDogCandidate;
  } else {
    winningTarget = dogCandidate ?? nonDogCandidate;
  }

  if (winningTarget) {
    if (isDominatedByIgnoredAmbient(dominantIgnored, winningTarget.rawScore)) {
      return {
        kind: 'ignored',
        mappedCategory: 'Background / Ignored',
        priority: 'low',
        originalLabel: getLabel(dominantIgnored!),
        rawScore: dominantIgnored!.score,
        uncertainReason: null,
        supportingLabels: [],
      };
    }
    return winningTarget;
  }

  // 4. Other Recognised Sounds (e.g., Cat, Meow, Baby cry, Telephone bell)
  const otherMatch = predictions.find(
    (p) =>
      OTHER_RECOGNISED_LABELS.has(getLabel(p)) && p.score >= candidateMin
  );
  if (otherMatch) {
    const otherLabel = getLabel(otherMatch);
    if (isDominatedByIgnoredAmbient(dominantIgnored, otherMatch.score)) {
      return {
        kind: 'ignored',
        mappedCategory: 'Background / Ignored',
        priority: 'low',
        originalLabel: getLabel(dominantIgnored!),
        rawScore: dominantIgnored!.score,
        uncertainReason: null,
        supportingLabels: [],
      };
    }
    return {
      kind: 'other',
      mappedCategory: 'Other Recognised Sound',
      priority:
        otherLabel === 'Screaming' ||
        otherLabel === 'Gunshot, gunfire' ||
        otherLabel === 'Explosion' ||
        otherLabel === 'Baby cry, infant cry' ||
        otherLabel === 'Smash, crash'
          ? 'high'
          : 'low',
      originalLabel: otherLabel,
      rawScore: otherMatch.score,
      uncertainReason: null,
      supportingLabels: [{ label: otherLabel, score: otherMatch.score }],
    };
  }

  // 5. Broad animal evidence without qualifying Dog Bark or specific animal match -> Uncertain animal sound
  if (
    dogUncertainReason ||
    (broadAnimalPreds.length > 0 && broadAnimalPreds[0].score >= 0.2)
  ) {
    const primaryBroad = broadAnimalPreds[0] ?? top;
    const reason =
      dogUncertainReason ??
      `Broad animal label "${getLabel(primaryBroad)}" (${(
        primaryBroad.score * 100
      ).toFixed(1)}%) detected without specific Dog or Bark vocalization support.`;
    return {
      kind: 'uncertain',
      mappedCategory: 'Uncertain animal sound',
      priority: 'low',
      originalLabel: getLabel(primaryBroad),
      rawScore: primaryBroad.score,
      uncertainReason: reason,
      supportingLabels: broadAnimalPreds.map((p) => ({
        label: getLabel(p),
        score: p.score,
      })),
    };
  }

  // 6. Ignored everyday speech / music / silence / room tone
  if (IGNORED_AMBIENT_LABELS.has(topLabel)) {
    return {
      kind: 'ignored',
      mappedCategory: 'Background / Ignored',
      priority: 'low',
      originalLabel: topLabel,
      rawScore: top.score,
      uncertainReason: null,
      supportingLabels: [],
    };
  }

  // 7. Remaining unmapped or weak model predictions -> Uncertain sound
  return {
    kind: 'uncertain',
    mappedCategory: 'Uncertain sound',
    priority: 'low',
    originalLabel: topLabel,
    rawScore: top.score,
    uncertainReason:
      top.score < candidateMin
        ? `Top model prediction "${topLabel}" (${(top.score * 100).toFixed(
            1
          )}%) is below the candidate threshold (${(candidateMin * 100).toFixed(
            0
          )}%).`
        : `Top model label "${topLabel}" (${(top.score * 100).toFixed(
            1
          )}%) does not map to a supported SONORA environmental sound category.`,
    supportingLabels: [],
  };
}

export function buildConfirmedEventDescription(
  category: SoundCategory,
  originalLabel: string,
  rawModelScore: number,
  confirmationScore?: number,
  confirmationWindowCount?: number
): string {
  const rawPct = (rawModelScore * 100).toFixed(1);
  const confirmSuffix =
    typeof confirmationScore === 'number' &&
    typeof confirmationWindowCount === 'number' &&
    confirmationWindowCount > 1
      ? ` (${confirmationWindowCount}-window confirmation avg: ${(
          confirmationScore * 100
        ).toFixed(1)}%)`
      : '';

  if (category === 'Other Recognised Sound') {
    return `Live microphone audio matched YAMNet class "${originalLabel}" (raw model score ${rawPct}%)${confirmSuffix}.`;
  }
  return `Recognised ${category.toLowerCase()} from live microphone audio (YAMNet label: "${originalLabel}", raw model score ${rawPct}%)${confirmSuffix}.`;
}
