import React from 'react';
import { cn } from '@/utils/cn';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  name?: string;
  label?: string;
  description?: string;
  className?: string;
  'aria-label'?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onCheckedChange,
  disabled = false,
  id,
  name,
  label,
  description,
  className,
  'aria-label': ariaLabel,
}) => {
  const switchId = id || (label ? `switch-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}` : undefined);

  const handleToggle = () => {
    if (!disabled) {
      onCheckedChange(!checked);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      handleToggle();
    }
  };

  return (
    <div className={cn('inline-flex items-center gap-3 min-h-[44px]', className)}>
      <button
        type="button"
        role="switch"
        id={switchId}
        name={name}
        aria-checked={checked}
        aria-label={ariaLabel || label}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 before:absolute before:-inset-2 before:content-[""]',
          checked ? 'bg-primary' : 'bg-muted/30',
          disabled && 'cursor-not-allowed opacity-50'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-subtle',
            checked ? 'translate-x-5' : 'translate-x-0'
          )}
        />
      </button>
      {(label || description) && (
        <label
          htmlFor={switchId}
          className={cn('select-none cursor-pointer', disabled && 'cursor-not-allowed opacity-50')}
          onClick={handleToggle}
        >
          {label && <span className="block text-sm font-medium text-content">{label}</span>}
          {description && <span className="block text-xs text-muted mt-0.5">{description}</span>}
        </label>
      )}
    </div>
  );
};

