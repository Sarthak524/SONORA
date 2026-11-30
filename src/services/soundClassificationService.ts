import { AudioClassifier } from '@mediapipe/tasks-audio';
import { SOUND_RECOGNITION_CONFIG } from '../config/soundRecognitionConfig';
import { RawModelCategoryPrediction } from '../types/sonora';

export interface RawClassificationOutput {
  timestampIso: string;
  sampleRate: number;
  windowDurationMs: number;
  rmsEnergy: number;
  topPredictions: RawModelCategoryPrediction[];
}

/**
 * Manages a continuous sliding Float32 PCM buffer fed by the AudioWorkletNode and runs
 * synchronous MediaPipe AudioClassifier inference when a full analysis window is ready.
 */
export class SoundClassificationService {
  private sampleRate = 48000;
  private windowSampleCount = 46800;
  private hopSampleCount = 24000;
  private pendingChunks: Float32Array[] = [];
  private totalSamplesStored = 0;
  private samplesSinceLastInference = 0;
  private isInferring = false;
  private sessionId = 0;

  public reset(sampleRate?: number): void {
    this.sessionId += 1;
    if (sampleRate && Number.isFinite(sampleRate) && sampleRate > 0) {
      this.sampleRate = sampleRate;
    }
    this.windowSampleCount = Math.max(
      1024,
      Math.round(
        this.sampleRate * SOUND_RECOGNITION_CONFIG.windowDurationSeconds
      )
    );
    this.hopSampleCount = Math.max(
      512,
      Math.round(this.sampleRate * SOUND_RECOGNITION_CONFIG.hopDurationSeconds)
    );
    this.pendingChunks = [];
    this.totalSamplesStored = 0;
    this.samplesSinceLastInference = 0;
    this.isInferring = false;
  }

  public getWindowDurationMs(): number {
    return Math.round((this.windowSampleCount / this.sampleRate) * 1000);
  }

  /**
   * Appends a PCM chunk from AudioWorklet. When enough new samples have arrived and a
   * full sliding window is available, invokes the loaded AudioClassifier.
   */
  public pushPcmChunkAndClassify(
    chunk: Float32Array,
    chunkSampleRate: number,
    classifier: AudioClassifier | null
  ): RawClassificationOutput | null {
    if (!classifier) return null;
    if (!chunk || chunk.length === 0) return null;

    if (
      chunkSampleRate > 0 &&
      Number.isFinite(chunkSampleRate) &&
      chunkSampleRate !== this.sampleRate
    ) {
      this.reset(chunkSampleRate);
    }

    this.pendingChunks.push(chunk);
    this.totalSamplesStored += chunk.length;
    this.samplesSinceLastInference += chunk.length;

    // Trim oldest samples beyond one window + one hop to keep memory bounded
    const maxRetained = this.windowSampleCount + this.hopSampleCount;
    while (
      this.pendingChunks.length > 1 &&
      this.totalSamplesStored - this.pendingChunks[0].length >= maxRetained
    ) {
      const removed = this.pendingChunks.shift();
      if (removed) {
        this.totalSamplesStored -= removed.length;
      }
    }

    if (
      this.totalSamplesStored < this.windowSampleCount ||
      this.samplesSinceLastInference < this.hopSampleCount ||
      this.isInferring
    ) {
      return null;
    }

    this.samplesSinceLastInference = 0;
    const activeSessionId = this.sessionId;
    const windowBuffer = this.extractLatestWindow();
    if (!windowBuffer) return null;

    const rmsEnergy = this.computeRms(windowBuffer);
    if (!Number.isFinite(rmsEnergy)) {
      return null;
    }

    this.isInferring = true;
    try {
      const results = classifier.classify(windowBuffer, this.sampleRate);
      if (activeSessionId !== this.sessionId) {
        return null;
      }

      const firstHead = results?.[0]?.classifications?.[0];
      const rawCategories = firstHead?.categories ?? [];

      const topPredictions: RawModelCategoryPrediction[] = rawCategories.map(
        (cat) => ({
          label: cat.categoryName || cat.displayName || 'Unknown',
          displayName: cat.displayName || cat.categoryName || 'Unknown',
          score: typeof cat.score === 'number' && Number.isFinite(cat.score) ? cat.score : 0,
          index: typeof cat.index === 'number' ? cat.index : -1,
        })
      );

      return {
        timestampIso: new Date().toISOString(),
        sampleRate: this.sampleRate,
        windowDurationMs: this.getWindowDurationMs(),
        rmsEnergy,
        topPredictions,
      };
    } finally {
      this.isInferring = false;
    }
  }

  private extractLatestWindow(): Float32Array | null {
    if (this.totalSamplesStored < this.windowSampleCount) return null;

    const windowSamples = new Float32Array(this.windowSampleCount);
    let skip = this.totalSamplesStored - this.windowSampleCount;
    let writePos = 0;

    for (const chunk of this.pendingChunks) {
      if (skip >= chunk.length) {
        skip -= chunk.length;
        continue;
      }

      const startIdx = skip;
      skip = 0;
      const available = chunk.length - startIdx;
      const needed = this.windowSampleCount - writePos;
      const copyLen = Math.min(available, needed);

      windowSamples.set(chunk.subarray(startIdx, startIdx + copyLen), writePos);
      writePos += copyLen;

      if (writePos >= this.windowSampleCount) {
        break;
      }
    }

    return writePos === this.windowSampleCount ? windowSamples : null;
  }

  private computeRms(samples: Float32Array): number {
    if (samples.length === 0) return 0;
    let sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i];
      if (!Number.isFinite(v)) return Number.NaN;
      sumSq += v * v;
    }
    return Math.sqrt(sumSq / samples.length);
  }
}
