import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { MicrophoneStatus as MicStatusType } from '../types/sonora';

interface MicrophoneStatusProps {
  status: MicStatusType;
  errorMessage?: string | null;
  onRetry?: () => void;
}

interface StatusDisplayConfig {
  headline: string;
  description: string;
  color: string;
  bgSoft: string;
  icon: typeof Mic;
  spinning?: boolean;
  canRetry?: boolean;
}

export function MicrophoneStatus({
  status,
  errorMessage,
  onRetry,
}: MicrophoneStatusProps) {
  const configs: Record<MicStatusType, StatusDisplayConfig> = {
    idle: {
      headline: 'NOT LISTENING',
      description: 'Microphone access is currently inactive.',
      color: 'var(--text-secondary)',
      bgSoft: 'var(--bg-elevated)',
      icon: MicOff,
    },
    requesting: {
      headline: 'CONNECTING MICROPHONE',
      description: 'Waiting for microphone permission.',
      color: 'var(--accent-secondary)',
      bgSoft: 'var(--accent-secondary-soft)',
      icon: Loader2,
      spinning: true,
    },
    active: {
      headline: 'MICROPHONE ACTIVE',
      description: 'SONORA is receiving live audio from your microphone.',
      color: 'var(--accent-primary)',
      bgSoft: 'var(--accent-primary-soft)',
      icon: Mic,
    },
    stopping: {
      headline: 'STOPPING',
      description: 'Releasing microphone resources.',
      color: 'var(--text-secondary)',
      bgSoft: 'var(--bg-elevated)',
      icon: Loader2,
      spinning: true,
    },
    denied: {
      headline: 'MICROPHONE ACCESS DENIED',
      description:
        errorMessage ||
        'Allow microphone permission in your browser settings to use live listening.',
      color: 'var(--priority-high)',
      bgSoft: 'var(--priority-high-soft)',
      icon: ShieldAlert,
      canRetry: true,
    },
    unavailable: {
      headline: 'MICROPHONE UNAVAILABLE',
      description:
        errorMessage ||
        'No usable microphone could be accessed. Connect a microphone and try again.',
      color: 'var(--priority-medium)',
      bgSoft: 'var(--priority-medium-soft)',
      icon: WifiOff,
      canRetry: true,
    },
    unsupported: {
      headline: 'MICROPHONE NOT SUPPORTED',
      description:
        errorMessage ||
        'Your browser or environment does not support the required audio functionality.',
      color: 'var(--priority-medium)',
      bgSoft: 'var(--priority-medium-soft)',
      icon: AlertCircle,
    },
    error: {
      headline: 'MICROPHONE ERROR',
      description:
        errorMessage ||
        'An unexpected audio error occurred. Check your microphone and try again.',
      color: 'var(--priority-high)',
      bgSoft: 'var(--priority-high-soft)',
      icon: AlertCircle,
      canRetry: true,
    },
  };

  const cfg = configs[status];
  const Icon = cfg.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border px-4 py-3.5"
      style={{
        backgroundColor: cfg.bgSoft,
        borderColor:
          status === 'idle' || status === 'stopping'
            ? 'var(--border-subtle)'
            : cfg.color,
      }}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-subtle)',
            color: cfg.color,
          }}
        >
          <Icon
            className={`w-4 h-4 ${cfg.spinning ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0">
          <p
            className="text-xs font-bold tracking-wider"
            style={{ color: cfg.color }}
          >
            {cfg.headline}
          </p>
          <p
            className="text-sm mt-0.5 leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {cfg.description}
          </p>
        </div>
      </div>

      {cfg.canRetry && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors self-start sm:self-center"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Try Again</span>
        </button>
      )}
    </div>
  );
}
