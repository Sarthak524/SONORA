import { useCallback, useEffect, useRef, useState } from 'react';
import { DetectionConfirmationService } from '../services/detectionConfirmationService';
import { ModelLoaderSnapshot, soundModelLoader } from '../services/modelLoader';
import { SoundClassificationService } from '../services/soundClassificationService';
import {
  ClassificationStatus,
  LatestClassificationSnapshot,
  SoundEvent,
} from '../types/sonora';
import { UseAudioCaptureResult } from './useAudioCapture';

interface UseSoundClassificationOptions {
  shouldPreloadModel: boolean;
  audioCapture: UseAudioCaptureResult;
  onConfirmedDetection: (event: SoundEvent) => void;
}

export interface UseSoundClassificationResult {
  modelState: ModelLoaderSnapshot['state'];
  modelError: string | null;
  modelSource: string | null;
  classificationStatus: ClassificationStatus;
  classificationError: string | null;
  latestSnapshot: LatestClassificationSnapshot | null;
  latestConfirmedEvent: SoundEvent | null;
  loadModel: () => Promise<void>;
  retryModelLoad: () => Promise<void>;
}

export function useSoundClassification({
  shouldPreloadModel,
  audioCapture,
  onConfirmedDetection,
}: UseSoundClassificationOptions): UseSoundClassificationResult {
  const [modelSnapshot, setModelSnapshot] = useState<ModelLoaderSnapshot>(() =>
    soundModelLoader.getSnapshot()
  );
  const [classificationStatus, setClassificationStatus] =
    useState<ClassificationStatus>('idle');
  const [classificationError, setClassificationError] = useState<string | null>(
    null
  );
  const [latestSnapshot, setLatestSnapshot] =
    useState<LatestClassificationSnapshot | null>(null);
  const [latestConfirmedEvent, setLatestConfirmedEvent] =
    useState<SoundEvent | null>(null);

  const classificationServiceRef = useRef<SoundClassificationService | null>(
    null
  );
  if (!classificationServiceRef.current) {
    classificationServiceRef.current = new SoundClassificationService();
  }

  const confirmationServiceRef = useRef<DetectionConfirmationService | null>(
    null
  );
  if (!confirmationServiceRef.current) {
    confirmationServiceRef.current = new DetectionConfirmationService();
  }

  const onConfirmedRef = useRef(onConfirmedDetection);
  onConfirmedRef.current = onConfirmedDetection;

  // Subscribe to singleton YAMNet model loader state
  useEffect(() => {
    return soundModelLoader.subscribe((snap) => {
      setModelSnapshot(snap);
    });
  }, []);

  const loadModel = useCallback(async () => {
    try {
      await soundModelLoader.load();
    } catch {
      // Error state is captured in modelSnapshot
    }
  }, []);

  const retryModelLoad = useCallback(async () => {
    try {
      await soundModelLoader.retry();
    } catch {
      // Error state is captured in modelSnapshot
    }
  }, []);

  // Preload YAMNet on demand when entering Live Radar Microphone Mode or when mic starts
  useEffect(() => {
    if (
      (shouldPreloadModel || audioCapture.isListening) &&
      modelSnapshot.state === 'NOT_INITIALISED'
    ) {
      void loadModel();
    }
  }, [audioCapture.isListening, loadModel, modelSnapshot.state, shouldPreloadModel]);

  const { isListening, attachPcmConsumer, detachPcmConsumer } = audioCapture;

  // Coordinate live PCM worklet attachment ONLY while mic is actively listening & model is READY
  useEffect(() => {
    const classifierService = classificationServiceRef.current;
    const confirmationService = confirmationServiceRef.current;
    if (!classifierService || !confirmationService) return;

    if (!isListening) {
      detachPcmConsumer();
      classifierService.reset();
      confirmationService.reset();
      setClassificationError(null);
      setClassificationStatus('idle');
      return;
    }

    if (modelSnapshot.state === 'LOADING' || modelSnapshot.state === 'NOT_INITIALISED') {
      detachPcmConsumer();
      setClassificationError(null);
      setClassificationStatus('waiting_for_model');
      return;
    }

    if (modelSnapshot.state === 'FAILED' || modelSnapshot.state === 'DISPOSED') {
      detachPcmConsumer();
      setClassificationError(
        modelSnapshot.errorMessage ??
          'Sound recognition model is unavailable. Retry loading the model.'
      );
      setClassificationStatus('error');
      return;
    }

    const activeClassifier = soundModelLoader.getClassifier();
    if (!activeClassifier) {
      setClassificationStatus('waiting_for_model');
      return;
    }

    let cancelled = false;
    classifierService.reset(audioCapture.deviceInfo?.sampleRate ?? undefined);
    confirmationService.reset();
    setClassificationError(null);

    void attachPcmConsumer((samples, sampleRate) => {
      if (cancelled) return;
      try {
        const rawOutput = classifierService.pushPcmChunkAndClassify(
          samples,
          sampleRate,
          soundModelLoader.getClassifier()
        );
        if (!rawOutput) return;

        const evaluation = confirmationService.evaluate(rawOutput);
        setLatestSnapshot(evaluation.snapshot);

        if (evaluation.confirmedEvent) {
          setLatestConfirmedEvent(evaluation.confirmedEvent);
          onConfirmedRef.current(evaluation.confirmedEvent);
        }
      } catch (err) {
        setClassificationStatus('error');
        setClassificationError(
          err instanceof Error && err.message
            ? `Classification runtime error: ${err.message}`
            : 'Unexpected error while classifying live audio.'
        );
      }
    }).then((attachResult) => {
      if (cancelled) {
        detachPcmConsumer();
        return;
      }
      if (!attachResult.ok) {
        setClassificationStatus(
          attachResult.error.toLowerCase().includes('audioworklet')
            ? 'worklet_unavailable'
            : 'error'
        );
        setClassificationError(attachResult.error);
      } else {
        setClassificationStatus('classifying');
      }
    });

    return () => {
      cancelled = true;
      detachPcmConsumer();
      classifierService.reset();
      confirmationService.reset();
    };
  }, [
    attachPcmConsumer,
    audioCapture.deviceInfo?.sampleRate,
    detachPcmConsumer,
    isListening,
    modelSnapshot.errorMessage,
    modelSnapshot.state,
  ]);

  return {
    modelState: modelSnapshot.state,
    modelError: modelSnapshot.errorMessage,
    modelSource: modelSnapshot.modelSource,
    classificationStatus,
    classificationError,
    latestSnapshot,
    latestConfirmedEvent,
    loadModel,
    retryModelLoad,
  };
}
