import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { ToastItem } from '../types/sonora';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--accent-primary)' }}
              aria-hidden="true"
            />
          ) : toast.tone === 'warning' ? (
            <AlertCircle
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--priority-medium)' }}
              aria-hidden="true"
            />
          ) : (
            <Info
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--accent-secondary)' }}
              aria-hidden="true"
            />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto sonora-surface flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {icon}
              <p className="text-sm font-medium leading-snug">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1.5 rounded-lg shrink-0 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
