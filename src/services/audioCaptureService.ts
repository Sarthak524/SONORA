import { SOUND_RECOGNITION_CONFIG } from '../config/soundRecognitionConfig';
import {
  AudioCaptureDeviceInfo,
  AudioConstraintsConfig,
  MicrophoneStatus,
} from '../types/sonora';

export interface CapabilityCheckResult {
  supported: boolean;
  reason: string | null;
}

export interface AudioStartResult {
  ok: true;
  deviceInfo: AudioCaptureDeviceInfo;
  analyser: AnalyserNode;
}

export interface AudioStartFailure {
  ok: false;
  status: Extract<
    MicrophoneStatus,
    'denied' | 'unavailable' | 'unsupported' | 'error'
  >;
  message: string;
}

export class AudioCaptureService {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletLoadedContexts = new WeakSet<AudioContext>();
  private trackEndedCleanup: (() => void) | null = null;
  private requestInProgress = false;

  public checkCapabilities(): CapabilityCheckResult {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {
        supported: false,
        reason: 'Browser audio APIs are unavailable in this environment.',
      };
    }

    if (!window.isSecureContext) {
      return {
        supported: false,
        reason:
          'Microphone access requires a secure context (HTTPS or localhost).',
      };
    }

    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return {
        supported: false,
        reason:
          'Your browser does not support navigator.mediaDevices.getUserMedia.',
      };
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      return {
        supported: false,
        reason: 'The Web Audio API is not supported in this browser.',
      };
    }

    return { supported: true, reason: null };
  }

  public isRequesting(): boolean {
    return this.requestInProgress;
  }

  public isActive(): boolean {
    return Boolean(this.stream && this.analyserNode && this.audioContext);
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  public getSampleRate(): number | null {
    return this.audioContext ? this.audioContext.sampleRate : null;
  }

  public async attachPcmConsumer(
    onChunk: (samples: Float32Array, sampleRate: number) => void
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const ctx = this.audioContext;
    const source = this.sourceNode;

    if (!ctx || !source || ctx.state !== 'running') {
      return {
        ok: false,
        error: 'Microphone audio context is not currently active.',
      };
    }

    if (typeof AudioWorkletNode === 'undefined' || !ctx.audioWorklet) {
      return {
        ok: false,
        error: 'AudioWorklet is unavailable in this browser environment.',
      };
    }

    this.detachPcmConsumer();

    try {
      if (!this.workletLoadedContexts.has(ctx)) {
        await ctx.audioWorklet.addModule(
          SOUND_RECOGNITION_CONFIG.workletModuleUrl
        );
        this.workletLoadedContexts.add(ctx);
      }

      // Guard in case stop() ran while addModule() was awaiting
      if (this.audioContext !== ctx || this.sourceNode !== source || ctx.state !== 'running') {
        return {
          ok: false,
          error: 'Microphone capture stopped before AudioWorklet finished attaching.',
        };
      }

      const node = new AudioWorkletNode(ctx, 'pcm-chunk-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 0,
        channelCount: 1,
        processorOptions: {
          chunkSize: SOUND_RECOGNITION_CONFIG.workletChunkSize,
        },
      });

      const activeSampleRate = ctx.sampleRate;
      node.port.onmessage = (event: MessageEvent<{ samples?: Float32Array }>) => {
        const samples = event.data?.samples;
        if (samples instanceof Float32Array && samples.length > 0) {
          onChunk(samples, activeSampleRate);
        }
      };

      // Connect existing Stage 2 source -> worklet ONLY (never to audioContext.destination)
      source.connect(node);
      this.workletNode = node;

      return { ok: true };
    } catch (err) {
      this.detachPcmConsumer();
      return {
        ok: false,
        error:
          err instanceof Error && err.message
            ? `AudioWorklet unavailable: ${err.message}`
            : 'AudioWorklet failed to attach to the live microphone stream.',
      };
    }
  }

  public detachPcmConsumer(): void {
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.port.postMessage('stop');
      } catch {
        // Ignore port shutdown errors
      }
      try {
        this.workletNode.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.workletNode = null;
    }
  }

  public async start(
    constraintsConfig: AudioConstraintsConfig,
    onUnexpectedEnd: () => void
  ): Promise<AudioStartResult | AudioStartFailure> {
    if (this.requestInProgress) {
      return {
        ok: false,
        status: 'error',
        message: 'A microphone connection request is already in progress.',
      };
    }

    const capability = this.checkCapabilities();
    if (!capability.supported) {
      return {
        ok: false,
        status: 'unsupported',
        message:
          capability.reason ??
          'Your browser or environment does not support the required audio functionality.',
      };
    }

    this.requestInProgress = true;

    // Ensure any stale prior session is fully closed before creating a new one
    await this.stop();

    let acquiredStream: MediaStream | null = null;
    let createdContext: AudioContext | null = null;

    try {
      const requestedConstraints: MediaStreamConstraints = {
        video: false,
        audio: {
          echoCancellation: constraintsConfig.echoCancellation,
          noiseSuppression: constraintsConfig.noiseSuppression,
          autoGainControl: constraintsConfig.autoGainControl,
        },
      };

      try {
        acquiredStream =
          await navigator.mediaDevices.getUserMedia(requestedConstraints);
      } catch (constraintErr) {
        // Fallback if optional audio constraints are unsupported by device/browser
        const errName =
          constraintErr instanceof Error ? constraintErr.name : '';
        if (errName === 'OverconstrainedError' || errName === 'TypeError') {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
        } else {
          throw constraintErr;
        }
      }

      const audioTracks = acquiredStream.getAudioTracks();
      if (audioTracks.length === 0) {
        throw new DOMException(
          'No audio tracks were returned by the browser.',
          'NotFoundError'
        );
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;

      if (!AudioCtx) {
        throw new Error('AudioContext unavailable');
      }

      createdContext = new AudioCtx();
      if (createdContext.state === 'suspended') {
        await createdContext.resume();
      }
      if (createdContext.state !== 'running') {
        throw new Error('AudioContext failed to enter running state.');
      }

      const source = createdContext.createMediaStreamSource(acquiredStream);
      const analyser = createdContext.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.75;

      // Connect source -> analyser ONLY (never to audioContext.destination)
      source.connect(analyser);

      const primaryTrack = audioTracks[0];
      const handleEnded = () => {
        onUnexpectedEnd();
      };
      primaryTrack.addEventListener('ended', handleEnded);

      this.stream = acquiredStream;
      this.audioContext = createdContext;
      this.sourceNode = source;
      this.analyserNode = analyser;
      this.trackEndedCleanup = () => {
        primaryTrack.removeEventListener('ended', handleEnded);
      };

      const settings = primaryTrack.getSettings ? primaryTrack.getSettings() : {};
      const deviceInfo: AudioCaptureDeviceInfo = {
        inputAvailable: true,
        deviceLabel: primaryTrack.label ? primaryTrack.label : null,
        sampleRate: createdContext.sampleRate || settings.sampleRate || null,
        channelCount: settings.channelCount ?? null,
        trackState: primaryTrack.readyState ?? 'live',
        constraintsApplied: {
          echoCancellation:
            typeof settings.echoCancellation === 'boolean'
              ? settings.echoCancellation
              : constraintsConfig.echoCancellation,
          noiseSuppression:
            typeof settings.noiseSuppression === 'boolean'
              ? settings.noiseSuppression
              : constraintsConfig.noiseSuppression,
          autoGainControl:
            typeof settings.autoGainControl === 'boolean'
              ? settings.autoGainControl
              : constraintsConfig.autoGainControl,
        },
      };

      return {
        ok: true,
        deviceInfo,
        analyser,
      };
    } catch (err) {
      // Clean up any partial stream or AudioContext immediately
      if (acquiredStream) {
        acquiredStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore cleanup errors
          }
        });
      }
      if (createdContext && createdContext.state !== 'closed') {
        try {
          await createdContext.close();
        } catch {
          // Ignore cleanup errors
        }
      }

      return this.mapErrorToFailure(err);
    } finally {
      this.requestInProgress = false;
    }
  }

  public computeRelativeLevel(timeDomainData: Uint8Array): number {
    if (timeDomainData.length === 0) return 0;

    let sumSquares = 0;
    for (let i = 0; i < timeDomainData.length; i++) {
      const normalized = (timeDomainData[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }

    const rms = Math.sqrt(sumSquares / timeDomainData.length);
    if (rms < 0.002) return 0;

    // Gentle perceptual curve mapped strictly to 0–100 relative units (not dB)
    const scaled = Math.pow(Math.min(1, rms * 3.1), 0.72) * 100;
    return Math.min(100, Math.max(0, Math.round(scaled)));
  }

  public async stop(): Promise<void> {
    this.detachPcmConsumer();

    if (this.trackEndedCleanup) {
      try {
        this.trackEndedCleanup();
      } catch {
        // Ignore
      }
      this.trackEndedCleanup = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }

    if (this.analyserNode) {
      try {
        this.analyserNode.disconnect();
      } catch {
        // Ignore
      }
      this.analyserNode = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      this.stream = null;
    }

    if (this.audioContext) {
      const ctx = this.audioContext;
      this.audioContext = null;
      if (ctx.state !== 'closed') {
        try {
          await ctx.close();
        } catch {
          // Ignore
        }
      }
    }
  }

  private mapErrorToFailure(err: unknown): AudioStartFailure {
    const name = err instanceof Error ? err.name : '';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        ok: false,
        status: 'denied',
        message:
          'Allow microphone permission in your browser settings to use live listening.',
      };
    }

    if (
      name === 'NotFoundError' ||
      name === 'DevicesNotFoundError' ||
      name === 'NotReadableError' ||
      name === 'TrackStartError'
    ) {
      return {
        ok: false,
        status: 'unavailable',
        message:
          'No usable microphone could be accessed. Connect a microphone and try again.',
      };
    }

    if (name === 'SecurityError' || name === 'NotSupportedError') {
      return {
        ok: false,
        status: 'unsupported',
        message:
          'Your browser or environment does not support the required audio functionality.',
      };
    }

    return {
      ok: false,
      status: 'error',
      message:
        'Unable to start microphone audio capture. Check your device connection and try again.',
    };
  }
}
