import React from 'react';
import { cn } from '@/utils/cn';

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = 'md',
  disabled = false,
  className,
  ariaLabel = 'Segmented options',
}: SegmentedControlProps<T>) {
  const sizeStyles = {
    sm: 'h-8 min-h-[36px] sm:min-h-0 text-xs px-2.5',
    md: 'h-10 sm:h-9 min-h-[44px] sm:min-h-0 text-xs sm:text-sm px-3.5',
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-lg border border-line bg-surface p-1 text-muted select-none',
        disabled && 'opacity-50 pointer-events-none',
        className
      )}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled || option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-all duration-subtle',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              sizeStyles[size],
              isSelected
                ? 'bg-card text-content shadow-sm font-semibold'
                : 'hover:text-content text-muted'
            )}
          >
            {option.icon && <span className="shrink-0">{option.icon}</span>}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

