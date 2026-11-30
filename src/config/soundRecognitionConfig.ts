import { SoundCategory } from '../types/sonora';

/**
 * Central configuration for client-side MediaPipe YAMNet environmental sound classification.
 *
 * NOTE: Thresholds, window overlap, multi-window confirmation counts, and cooldown windows
 * below are provisional heuristic settings for browser microphone evaluation—not calibrated
 * acoustic accuracy guarantees.
 */
export const SOUND_RECOGNITION_CONFIG = {
  /** Primary YAMNet TFLite model hosted by LiteRT community on HuggingFace */
  primaryModelUrl:
    'https://huggingface.co/litert-community/MediaPipe-AudioClassifier-YAMNet/resolve/main/yamnet.tflite',

  /** Secondary official MediaPipe fallback URL if HuggingFace is unreachable */
  fallbackModelUrl:
    'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite',

  /** Local WASM directory bundled from @mediapipe/tasks-audio@1.2.3 */
  localWasmPath: '/mediapipe/wasm',

  /** Pinned CDN WASM fallback matching installed @mediapipe/tasks-audio@1.2.3 */
  cdnWasmPath:
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@1.2.3/wasm',

  /** Static AudioWorklet module path served from /public */
  workletModuleUrl: '/worklets/pcm-chunk-processor.js',

  /** AudioWorklet chunk size in samples per postMessage (~85ms at 48 kHz) */
  workletChunkSize: 4096,

  /** Analysis window duration matching YAMNet's ~0.975s receptive field */
  windowDurationSeconds: 0.975,

  /** Hop interval between consecutive sliding-window classifications */
  hopDurationSeconds: 0.5,

  /** Maximum top classes requested per MediaPipe classify() call */
  classifierMaxResults: 5,

  /** Low model-level floor so diagnostics and uncertainty layer see weak outputs honestly */
  classifierScoreThreshold: 0.05,

  /** Minimum RMS energy required to consider a window above near-zero electrical silence */
  minWindowRmsEnergy: 0.004,

  /** Minimum raw score to treat a mapped label as a Candidate Detection */
  candidateMinScore: 0.25,

  /** Minimum score margin above ambiguous runner-up when evaluating uncertain states */
  minimumLeadMargin: 0.04,

  /**
   * When an ignored speech/music/ambient label dominates at >= 0.45, any secondary
   * target prediction must reach at least (dominantScore * speechDominanceRatio)
   * to avoid false alerts during ordinary conversation or background music.
   */
  speechDominanceMinScore: 0.45,
  speechDominanceRatio: 0.85,

  /** Provisional specificity thresholds for Dog Bark disambiguation */
  dogSpeciesStandaloneMinScore: 0.55,
  dogSupportingVocalizationMinScore: 0.1,
  competingAnimalSuppressionMargin: 0.12,

  /** Sliding time window (ms) for aggregating multi-window confirmation evidence */
  confirmationWindowHistoryMs: 3500,

  /** Maximum number of recent confirmed detections retained in the Live Radar quick list */
  liveRadarRecentLimit: 8,
} as const;

export interface CategoryConfirmationRule {
  /** Minimum multi-window average score required to confirm */
  confirmMinScore: number;
  /** Number of supporting candidate windows needed within confirmationWindowHistoryMs */
  requiredWindows: number;
  /** High-confidence single-window threshold for clear transient impulses (0 = always require multi-window) */
  singleWindowImpulseScore: number;
  /** Minimum cooldown (ms) after a confirmed event before a new occurrence can be recorded */
  cooldownMs: number;
  /** Quiet/non-matching gap (ms) required to consider the current sound occurrence finished */
  occurrenceEndGapMs: number;
}

export const CATEGORY_CONFIRMATION_RULES: Record<
  SoundCategory,
  CategoryConfirmationRule
> = {
  'Vehicle Horn': {
    confirmMinScore: 0.44,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.68,
    cooldownMs: 3000,
    occurrenceEndGapMs: 2500,
  },
  'Emergency Siren': {
    confirmMinScore: 0.42,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.72,
    cooldownMs: 3000,
    occurrenceEndGapMs: 3000,
  },
  Siren: {
    confirmMinScore: 0.42,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.72,
    cooldownMs: 3000,
    occurrenceEndGapMs: 3000,
  },
  Doorbell: {
    confirmMinScore: 0.42,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.65,
    cooldownMs: 3000,
    occurrenceEndGapMs: 2500,
  },
  'Dog Bark': {
    confirmMinScore: 0.48,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.72,
    cooldownMs: 3000,
    occurrenceEndGapMs: 2500,
  },
  Alarm: {
    confirmMinScore: 0.42,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.7,
    cooldownMs: 3000,
    occurrenceEndGapMs: 3000,
  },
  Knocking: {
    confirmMinScore: 0.44,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.65,
    cooldownMs: 2500,
    occurrenceEndGapMs: 2200,
  },
  Knock: {
    confirmMinScore: 0.44,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.65,
    cooldownMs: 2500,
    occurrenceEndGapMs: 2200,
  },
  'Glass Breaking': {
    confirmMinScore: 0.45,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.66,
    cooldownMs: 3000,
    occurrenceEndGapMs: 2500,
  },
  'Public Announcement': {
    confirmMinScore: 0.5,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.75,
    cooldownMs: 4000,
    occurrenceEndGapMs: 3000,
  },
  'Other Recognised Sound': {
    confirmMinScore: 0.48,
    requiredWindows: 2,
    singleWindowImpulseScore: 0.74,
    cooldownMs: 3000,
    occurrenceEndGapMs: 2500,
  },
};

/**
 * Configurable default application notification priority mapping.
 *
 * NOTE: These are product-design notification priorities (high / medium / low) for
 * assistive alerts, not medically or scientifically validated danger classifications.
 */
export const DEFAULT_CATEGORY_PRIORITY_MAP: Record<
  SoundCategory,
  'high' | 'medium' | 'low'
> = {
  'Emergency Siren': 'high',
  Siren: 'high',
  Alarm: 'high',
  'Glass Breaking': 'high',
  'Vehicle Horn': 'medium',
  Doorbell: 'medium',
  Knocking: 'medium',
  Knock: 'medium',
  'Public Announcement': 'medium',
  'Dog Bark': 'low',
  'Other Recognised Sound': 'low',
};
