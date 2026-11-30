import React from 'react';
import { cn } from '@/utils/cn';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'warning' | 'error' | 'info';

export interface ToastProps {
  id?: string;
  type?: ToastType;
  title: string;
  message?: string;
  onClose?: () => void;
  className?: string;
}

export const Toast: React.FC<ToastProps> = ({
  type = 'info',
  title,
  message,
  onClose,
  className,
}) => {
  const iconMap: Record<ToastType, React.ReactNode> = {
    success: <CheckCircle2 className="h-5 w-5 text-success shrink-0" />,
    warning: <AlertTriangle className="h-5 w-5 text-warning shrink-0" />,
    error: <AlertCircle className="h-5 w-5 text-error shrink-0" />,
    info: <Info className="h-5 w-5 text-primary shrink-0" />,
  };

  const borderMap: Record<ToastType, string> = {
    success: 'border-success/30',
    warning: 'border-warning/30',
    error: 'border-error/30',
    info: 'border-primary/30',
  };

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
      className={cn(
        'flex items-start gap-3 rounded-card border bg-card p-4 shadow-lg transition-all duration-subtle text-content',
        borderMap[type],
        className
      )}
    >
      {iconMap[type]}
      <div className="flex-1">
        <h4 className="text-sm font-semibold text-content">{title}</h4>
        {message && <p className="mt-1 text-xs text-muted leading-relaxed">{message}</p>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="rounded p-1 text-muted hover:bg-surface hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

