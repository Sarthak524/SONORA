import { Radio, MicOff, FlaskConical } from 'lucide-react';

interface StatusIndicatorProps {
  status: 'inactive' | 'demo-active' | 'demo-mode';
  label: string;
}

export function StatusIndicator({ status, label }: StatusIndicatorProps) {
  const isDemoActive = status === 'demo-active';
  const isDemoMode = status === 'demo-mode';

  const Icon = isDemoActive ? Radio : isDemoMode ? FlaskConical : MicOff;

  const textColor = isDemoActive
    ? 'var(--accent-primary)'
    : isDemoMode
    ? 'var(--accent-secondary)'
    : 'var(--text-secondary)';

  return (
    <span
      className="inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0"
      style={{ color: textColor }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
