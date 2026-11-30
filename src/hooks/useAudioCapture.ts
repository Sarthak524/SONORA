import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioCaptureService } from '../services/audioCaptureService';
import {
  AudioCaptureDeviceInfo,
  AudioConstraintsConfig,
  MicrophoneStatus,
} from '../types/sonora';

export interface UseAudioCaptureResult {
  status: MicrophoneStatus;
  isListening: boolean;
  relativeLevel: number;
  durationSeconds: number;
  errorMessage: string | null;
  deviceInfo: AudioCaptureDeviceInfo | null;
  analyser: AnalyserNode | null;
  capabilitySupported: boolean;
  capabilityMessage: string | null;
  startListening: () => Promise<boolean>;
  stopListening: () => Promise<void>;
  attachPcmConsumer: (
    onChunk: (samples: Float32Array, sampleRate: number) => void
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  detachPcmConsumer: () => void;
}

export function useAudioCapture(
  constraintsConfig: AudioConstraintsConfig
): UseAudioCaptureResult {
  const serviceRef = useRef<AudioCaptureService | null>(null);
  if (!serviceRef.current) {
    serviceRef.current = new AudioCaptureService();
  }

  const capability = serviceRef.current.checkCapabilities();

  const [status, setStatus] = useState<MicrophoneStatus>(
    capability.supported ? 'idle' : 'unsupported'
  );
  const statusRef = useRef<MicrophoneStatus>(status);
  statusRef.current = status;
  const [relativeLevel, setRelativeLevel] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    capability.supported ? null : capability.reason
  );
  const [deviceInfo, setDeviceInfo] = useState<AudioCaptureDeviceInfo | null>(
    null
  );
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const rafRef = useRef<number | null>(null);
  const durationTimerRef = useRef<number | null>(null);
  const lastLevelUpdateRef = useRef<number>(0);
  const smoothedLevelRef = useRef<number>(0);
  const timeDomainBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const isMountedRef = useRef(true);
  const constraintsRef = useRef(constraintsConfig);
  constraintsRef.current = constraintsConfig;

  const stopLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (durationTimerRef.current !== null) {
      window.clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(async () => {
    const service = serviceRef.current;
    if (!service) return;

    if (isMountedRef.current && service.isActive()) {
      setStatus('stopping');
    }

    stopLoops();
    await service.stop();

    smoothedLevelRef.current = 0;

    if (isMountedRef.current) {
      const cap = service.checkCapabilities();
      setAnalyser(null);
      setRelativeLevel(0);
      setDurationSeconds(0);
      setDeviceInfo(null);
      setErrorMessage(cap.supported ? null : cap.reason);
      setStatus(cap.supported ? 'idle' : 'unsupported');
    }
  }, [stopLoops]);

  const startLevelSamplingLoop = useCallback((activeAnalyser: AnalyserNode) => {
    const bufferLength = activeAnalyser.fftSize;
    if (
      !timeDomainBufferRef.current ||
      timeDomainBufferRef.current.length !== bufferLength
    ) {
      timeDomainBufferRef.current = new Uint8Array(new ArrayBuffer(bufferLength));
    }

    const tick = (now: number) => {
      const service = serviceRef.current;
      const buffer = timeDomainBufferRef.current;
      if (!service || !service.isActive() || !buffer) {
        return;
      }

      activeAnalyser.getByteTimeDomainData(buffer);
      const instantLevel = service.computeRelativeLevel(buffer);

      // Smooth upward slightly faster than decay for responsive yet calm meter
      const prev = smoothedLevelRef.current;
      const factor = instantLevel > prev ? 0.35 : 0.16;
      const nextSmoothed = prev + (instantLevel - prev) * factor;
      smoothedLevelRef.current = nextSmoothed;

      // Throttle React state updates (~18fps) to avoid excessive rerenders
      if (now - lastLevelUpdateRef.current >= 55) {
        lastLevelUpdateRef.current = now;
        if (isMountedRef.current) {
          setRelativeLevel(Math.round(nextSmoothed));
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const startListening = useCallback(async (): Promise<boolean> => {
    const service = serviceRef.current;
    if (!service) return false;

    if (
      service.isRequesting() ||
      service.isActive() ||
      statusRef.current === 'requesting' ||
      statusRef.current === 'active'
    ) {
      return false;
    }

    const cap = service.checkCapabilities();
    if (!cap.supported) {
      setStatus('unsupported');
      setErrorMessage(
        cap.reason ??
          'Your browser or environment does not support the required audio functionality.'
      );
      return false;
    }

    setErrorMessage(null);
    setStatus('requesting');

    const handleUnexpectedDisconnect = () => {
      stopLoops();
      void service.stop().then(() => {
        if (!isMountedRef.current) return;
        smoothedLevelRef.current = 0;
        setAnalyser(null);
        setRelativeLevel(0);
        setDurationSeconds(0);
        setDeviceInfo(null);
        setStatus('unavailable');
        setErrorMessage(
          'Your microphone was disconnected or became unavailable. Reconnect it and try again.'
        );
      });
    };

    const result = await service.start(
      constraintsRef.current,
      handleUnexpectedDisconnect
    );

    if (!isMountedRef.current) {
      await service.stop();
      return false;
    }

    if (!result.ok) {
      setStatus(result.status);
      setErrorMessage(result.message);
      setAnalyser(null);
      setDeviceInfo(null);
      setRelativeLevel(0);
      setDurationSeconds(0);
      return false;
    }

    setAnalyser(result.analyser);
    setDeviceInfo(result.deviceInfo);
    setDurationSeconds(0);
    setRelativeLevel(0);
    smoothedLevelRef.current = 0;
    setStatus('active');

    durationTimerRef.current = window.setInterval(() => {
      if (isMountedRef.current) {
        setDurationSeconds((prev) => prev + 1);
      }
    }, 1000);

    startLevelSamplingLoop(result.analyser);
    return true;
  }, [startLevelSamplingLoop, stopLoops]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopLoops();
      void serviceRef.current?.stop();
    };
  }, [stopLoops]);

  const attachPcmConsumer = useCallback(
    async (onChunk: (samples: Float32Array, sampleRate: number) => void) => {
      const service = serviceRef.current;
      if (!service) {
        return {
          ok: false as const,
          error: 'Audio capture service is not initialised.',
        };
      }
      return service.attachPcmConsumer(onChunk);
    },
    []
  );

  const detachPcmConsumer = useCallback(() => {
    serviceRef.current?.detachPcmConsumer();
  }, []);

  return {
    status,
    isListening: status === 'active',
    relativeLevel,
    durationSeconds,
    errorMessage,
    deviceInfo,
    analyser,
    capabilitySupported: capability.supported,
    capabilityMessage: capability.reason,
    startListening,
    stopListening,
    attachPcmConsumer,
    detachPcmConsumer,
  };
}
