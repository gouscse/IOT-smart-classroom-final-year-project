import React from 'react';
import { cn } from '@/utils/cn';

export type ConnectionState =
  | 'connecting'
  | 'live'
  | 'simulation'
  | 'offline'
  | 'stale'
  | 'sensor_error'
  | 'success'
  | 'warning'
  | 'error';

export interface StatusDotProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: ConnectionState;
  pulse?: boolean;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export const StatusDot: React.FC<StatusDotProps> = ({
  status,
  pulse = false,
  size = 'md',
  label,
  className,
  ...props
}) => {
  const colorMap: Record<ConnectionState, string> = {
    live: 'bg-success',
    success: 'bg-success',
    simulation: 'bg-primary',
    connecting: 'bg-warning',
    warning: 'bg-warning',
    stale: 'bg-warning',
    offline: 'bg-muted',
    sensor_error: 'bg-error',
    error: 'bg-error',
  };

  const sizeMap = {
    sm: 'h-1.5 w-1.5',
    md: 'h-2 w-2',
    lg: 'h-2.5 w-2.5',
  };

  const dotColor = colorMap[status] || 'bg-muted';
  const shouldPulse = pulse || status === 'connecting' || status === 'live';

  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)} {...props}>
      <span className="relative flex items-center justify-center">
        {shouldPulse && (
          <span
            className={cn(
              'absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping',
              dotColor
            )}
          />
        )}
        <span className={cn('relative inline-flex rounded-full', dotColor, sizeMap[size])} />
      </span>
      {label && <span className="text-sm font-medium text-content">{label}</span>}
    </span>
  );
};

