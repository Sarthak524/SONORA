import {
  AlertTriangle,
  Bell,
  Car,
  Dog,
  DoorClosed,
  Info,
  Megaphone,
  ShieldAlert,
  Siren,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PriorityLevel, SoundCategory } from '../types/sonora';

interface CategoryIconProps {
  category: SoundCategory | string;
  className?: string;
}

export function SoundCategoryIcon({ category, className = 'w-5 h-5' }: CategoryIconProps) {
  switch (category) {
    case 'Vehicle Horn':
      return <Car className={className} aria-hidden="true" />;
    case 'Siren':
    case 'Emergency Siren':
      return <Siren className={className} aria-hidden="true" />;
    case 'Alarm':
      return <ShieldAlert className={className} aria-hidden="true" />;
    case 'Doorbell':
      return <Bell className={className} aria-hidden="true" />;
    case 'Knock':
    case 'Knocking':
      return <DoorClosed className={className} aria-hidden="true" />;
    case 'Dog Bark':
      return <Dog className={className} aria-hidden="true" />;
    case 'Glass Breaking':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'Public Announcement':
      return <Megaphone className={className} aria-hidden="true" />;
    case 'Uncertain animal sound':
    case 'Uncertain sound':
      return <Info className={className} aria-hidden="true" />;
    case 'Other Recognised Sound':
    default:
      return <Volume2 className={className} aria-hidden="true" />;
  }
}

interface PriorityBadgeProps {
  priority: PriorityLevel;
}

export function PriorityIndicator({ priority }: PriorityBadgeProps) {
  const config = {
    high: {
      label: 'High Priority',
      color: 'var(--priority-high)',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    medium: {
      label: 'Medium Priority',
      color: 'var(--priority-medium)',
      icon: <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    low: {
      label: 'Low Priority',
      color: 'var(--priority-low)',
      icon: <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
  }[priority];

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
      style={{ color: config.color }}
    >
      {config.icon}
      <span>{config.label}</span>
    </span>
  );
}
