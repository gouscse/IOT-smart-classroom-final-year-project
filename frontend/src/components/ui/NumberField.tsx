import React from 'react';
import { cn } from '@/utils/cn';

export interface NumberFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label?: string;
  unit?: string;
  helperText?: string;
  error?: string;
  value?: number | string;
  onChange?: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
}

export const NumberField = React.forwardRef<HTMLInputElement, NumberFieldProps>(
  (
    {
      className,
      label,
      unit,
      helperText,
      error,
      value,
      onChange,
      min,
      max,
      step = 1,
      id,
      disabled,
      ...props
    },
    ref
  ) => {
    const inputId =
      id || (label ? `num-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}` : undefined);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const valStr = e.target.value;
      if (valStr === '') {
        onChange?.(0);
        return;
      }
      const parsed = parseFloat(valStr);
      if (!isNaN(parsed) && onChange) {
        onChange(parsed);
      }
    };

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label htmlFor={inputId} className="text-xs font-semibold uppercase tracking-wider text-muted">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          <input
            id={inputId}
            ref={ref}
            type="number"
            value={value ?? ''}
            onChange={handleChange}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            className={cn(
              'num h-9 w-full rounded-lg border bg-card px-3 text-sm text-content placeholder:text-muted/60 transition-colors duration-subtle',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:border-primary',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error ? 'border-error focus-visible:ring-error' : 'border-line',
              unit && 'pr-12',
              className
            )}
            {...props}
          />
          {unit && (
            <span className="pointer-events-none absolute right-3 text-xs font-medium text-muted">
              {unit}
            </span>
          )}
        </div>
        {error && <p className="text-xs text-error font-medium">{error}</p>}
        {!error && helperText && <p className="text-xs text-muted">{helperText}</p>}
      </div>
    );
  }
);
NumberField.displayName = 'NumberField';

