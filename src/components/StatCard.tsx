import { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  icon?: ReactNode;
  accentColor?: string;
}

export function StatCard({ label, value, helperText, icon, accentColor }: StatCardProps) {
  return (
    <div
      className="sonora-surface rounded-xl p-5 border transition-colors"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            {label}
          </p>
          <p
            className="mt-2 text-2xl font-semibold tracking-tight tabular-nums"
            style={{ color: accentColor || 'var(--text-primary)' }}
          >
            {value}
          </p>
          {helperText && (
            <p
              className="mt-1 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {helperText}
            </p>
          )}
        </div>
        {icon && (
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: accentColor || 'var(--accent-primary)',
            }}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
