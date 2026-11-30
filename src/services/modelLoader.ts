import { AudioClassifier, FilesetResolver } from '@mediapipe/tasks-audio';
import { SOUND_RECOGNITION_CONFIG } from '../config/soundRecognitionConfig';
import { ModelLoaderState } from '../types/sonora';

export interface ModelLoaderSnapshot {
  state: ModelLoaderState;
  errorMessage: string | null;
  modelSource: string | null;
  wasmSource: string | null;
}

type ModelLoaderListener = (snapshot: ModelLoaderSnapshot) => void;

class SoundModelLoader {
  private state: ModelLoaderState = 'NOT_INITIALISED';
  private errorMessage: string | null = null;
  private modelSource: string | null = null;
  private wasmSource: string | null = null;
  private classifier: AudioClassifier | null = null;
  private loadPromise: Promise<AudioClassifier> | null = null;
  private listeners = new Set<ModelLoaderListener>();

  public getSnapshot(): ModelLoaderSnapshot {
    return {
      state: this.state,
      errorMessage: this.errorMessage,
      modelSource: this.modelSource,
      wasmSource: this.wasmSource,
    };
  }

  public getClassifier(): AudioClassifier | null {
    if (this.state !== 'READY') return null;
    return this.classifier;
  }

  public subscribe(listener: ModelLoaderListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((listener) => {
      try {
        listener(snap);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  public async load(): Promise<AudioClassifier> {
    if (this.state === 'READY' && this.classifier) {
      return this.classifier;
    }

    if (this.state === 'LOADING' && this.loadPromise) {
      return this.loadPromise;
    }

    if (this.state === 'DISPOSING') {
      throw new Error('Sound recognition model is currently disposing.');
    }

    this.state = 'LOADING';
    this.errorMessage = null;
    this.emit();

    const promise = this.performLoad();
    this.loadPromise = promise;

    try {
      const instance = await promise;
      return instance;
    } finally {
      if (this.loadPromise === promise) {
        this.loadPromise = null;
      }
    }
  }

  public async retry(): Promise<AudioClassifier> {
    if (this.state === 'LOADING' && this.loadPromise) {
      return this.loadPromise;
    }
    this.cleanupClassifierInstance();
    this.state = 'NOT_INITIALISED';
    this.errorMessage = null;
    this.emit();
    return this.load();
  }

  public dispose(): void {
    if (this.state === 'DISPOSED' || this.state === 'DISPOSING') {
      return;
    }
    this.state = 'DISPOSING';
    this.emit();

    this.cleanupClassifierInstance();
    this.modelSource = null;
    this.wasmSource = null;
    this.errorMessage = null;
    this.state = 'DISPOSED';
    this.emit();
  }

  private cleanupClassifierInstance(): void {
    if (this.classifier) {
      try {
        this.classifier.close();
      } catch {
        // Ignore native cleanup failures
      }
      this.classifier = null;
    }
  }

  private async performLoad(): Promise<AudioClassifier> {
    try {
      const { fileset, wasmPath } = await this.resolveAudioWasmFileset();
      const { instance, modelUrl } = await this.createClassifierWithFallback(
        fileset
      );

      // If dispose() was called while async initialization was in flight, clean up immediately
      if (this.state === 'DISPOSING' || this.state === 'DISPOSED') {
        try {
          instance.close();
        } catch {
          // Ignore
        }
        throw new Error('Model load aborted because loader was disposed.');
      }

      this.classifier = instance;
      this.wasmSource = wasmPath;
      this.modelSource = modelUrl;
      this.errorMessage = null;
      this.state = 'READY';
      this.emit();
      return instance;
    } catch (err) {
      this.cleanupClassifierInstance();
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to load the YAMNet environmental sound recognition model.';
      this.errorMessage = message;
      this.state = 'FAILED';
      this.emit();
      throw err;
    }
  }

  private async resolveAudioWasmFileset() {
    const candidates = [
      SOUND_RECOGNITION_CONFIG.localWasmPath,
      SOUND_RECOGNITION_CONFIG.cdnWasmPath,
    ];

    let lastError: unknown = null;
    for (const wasmPath of candidates) {
      try {
        const fileset = await FilesetResolver.forAudioTasks(wasmPath);
        return { fileset, wasmPath };
      } catch (err) {
        lastError = err;
      }
    }

    throw new Error(
      `Unable to initialize MediaPipe Audio WASM runtime: ${
        lastError instanceof Error ? lastError.message : 'WASM load failed'
      }`
    );
  }

  private async createClassifierWithFallback(
    fileset: Awaited<ReturnType<typeof FilesetResolver.forAudioTasks>>
  ) {
    const modelCandidates = [
      SOUND_RECOGNITION_CONFIG.primaryModelUrl,
      SOUND_RECOGNITION_CONFIG.fallbackModelUrl,
    ];

    let lastError: unknown = null;
    for (const modelUrl of modelCandidates) {
      try {
        const instance = await AudioClassifier.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: modelUrl,
          },
          maxResults: SOUND_RECOGNITION_CONFIG.classifierMaxResults,
          scoreThreshold: SOUND_RECOGNITION_CONFIG.classifierScoreThreshold,
        });
        return { instance, modelUrl };
      } catch (err) {
        lastError = err;
      }
    }

    throw new Error(
      `Unable to load YAMNet model asset (${
        lastError instanceof Error ? lastError.message : 'network or CORS error'
      }). Check internet connectivity and retry.`
    );
  }
}

export const soundModelLoader = new SoundModelLoader();
