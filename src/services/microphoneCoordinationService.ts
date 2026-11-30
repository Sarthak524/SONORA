import { AssistantActionResult } from './assistantResponseService';
import { MonitoringPausedReason } from '../types/sonora';

export interface CoordinationState {
  pausedReason: MonitoringPausedReason;
  wasActiveBeforeVoice: boolean;
  voiceSessionInProgress: boolean;
}

export interface CoordinationHooks {
  isMonitoringCurrentlyActive: () => boolean;
  pauseCaptureForVoice: () => Promise<void>;
  resumeCaptureAfterVoice: () => Promise<AssistantActionResult>;
}

/**
 * Coordinates Web SpeechRecognition voice input with live environmental microphone capture
 * so the two never silently collide, monitoring never claims to run while paused,
 * and monitoring automatically resumes ONLY if it was active prior to voice input
 * and the user did not stop or pause monitoring during the interaction.
 */
export class MicrophoneCoordinator {
  private state: CoordinationState = {
    pausedReason: null,
    wasActiveBeforeVoice: false,
    voiceSessionInProgress: false,
  };

  public getState(): CoordinationState {
    return { ...this.state };
  }

  public setUserPaused(paused: boolean): void {
    this.state = {
      ...this.state,
      pausedReason: paused ? 'user_paused' : null,
      wasActiveBeforeVoice: false,
    };
  }

  public markUserStopped(): void {
    this.state = {
      ...this.state,
      pausedReason: null,
      wasActiveBeforeVoice: false,
    };
  }

  public async beginVoiceInput(
    hooks: Pick<CoordinationHooks, 'isMonitoringCurrentlyActive' | 'pauseCaptureForVoice'>
  ): Promise<{ pausedMonitoring: boolean }> {
    const currentlyActive = hooks.isMonitoringCurrentlyActive();
    this.state.voiceSessionInProgress = true;

    if (!currentlyActive) {
      this.state.wasActiveBeforeVoice = false;
      return { pausedMonitoring: false };
    }

    this.state.wasActiveBeforeVoice = true;
    this.state.pausedReason = 'voice_input';
    await hooks.pauseCaptureForVoice();
    return { pausedMonitoring: true };
  }

  public async finishVoiceInput(
    options: { preventsMonitoringAutoResume: boolean },
    hooks: Pick<CoordinationHooks, 'resumeCaptureAfterVoice'>
  ): Promise<{
    attemptedResume: boolean;
    resumedOk: boolean;
    errorMessage?: string;
  }> {
    const shouldResume =
      this.state.wasActiveBeforeVoice &&
      this.state.pausedReason === 'voice_input' &&
      !options.preventsMonitoringAutoResume;

    this.state.voiceSessionInProgress = false;
    this.state.wasActiveBeforeVoice = false;

    if (!options.preventsMonitoringAutoResume && this.state.pausedReason === 'voice_input') {
      this.state.pausedReason = null;
    }

    if (!shouldResume) {
      return { attemptedResume: false, resumedOk: false };
    }

    const res = await hooks.resumeCaptureAfterVoice();
    return {
      attemptedResume: true,
      resumedOk: res.ok,
      errorMessage: res.errorMessage,
    };
  }
}
