/**
 * frontend/src/components/controls/TimeoutQuickControl.tsx
 * Instant no-motion timeout (Auto-off delay) configuration tool.
 *
 * Adheres strictly to Prompt 29 requirements:
 * - Quick presets: 10 s (Demo), 30 s, 1 min, 5 min (Classroom), 10 min (Lecture)
 * - Custom seconds numeric input with Apply button (Enter key also applies)
 * - Validated against backend constraints: min 3 s, max 600 s (10 min)
 * - Clear distinction from temporary manual override durations (15m/30m/1h)
 * - Visible focus rings, 44px minimum tap targets, aria-pressed, aria-live on errors
 * - ErrorState fallback when backend is unreachable, never a blank card
 * - Uses Card primitive, design tokens, light/dark themes, zero horizontal overflow at 360px
 */

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Toast, ToastType } from '@/components/ui/Toast';
import { ErrorState } from '@/components/ui/ErrorState';
import { Clock, AlertCircle, RefreshCw, Timer } from 'lucide-react';
import { cn } from '@/utils/cn';
import {
  TIMEOUT_MIN_SECONDS,
  TIMEOUT_MAX_SECONDS,
  TIMEOUT_PRESETS,
  formatTimeoutHuman,
} from '@/utils/timeout';

export interface TimeoutQuickControlProps {
  value: number; // seconds
  onChange: (seconds: number) => Promise<void>;
  disabled?: boolean;
  isBackendUnreachable?: boolean;
  dataSource?: 'simulation' | 'hardware';
  onRetry?: () => void;
  className?: string;
}

interface ToastNotification {
  type: ToastType;
  title: string;
  message?: string;
}

export const TimeoutQuickControl: React.FC<TimeoutQuickControlProps> = ({
  value,
  onChange,
  disabled = false,
  isBackendUnreachable = false,
  dataSource = 'simulation',
  onRetry,
  className,
}) => {
  // Store custom input; initialize to current value string
  const [customInput, setCustomInput] = useState<string>(String(value || 10));
  const [prevPropValue, setPrevPropValue] = useState<number>(value);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotification | null>(null);

  // Sync state if external prop changed during non-submitting state (pattern recommended by React)
  if (value !== prevPropValue && !isSubmitting) {
    setPrevPropValue(value);
    setCustomInput(String(value));
  }

  // Handle preset selection
  const handlePresetSelect = async (presetValue: number) => {
    if (disabled || isSubmitting) return;
    if (presetValue === value) return; // already active

    setInlineError(null);
    setIsSubmitting(true);
    try {
      await onChange(presetValue);
      setCustomInput(String(presetValue));
      setToast({
        type: 'success',
        title: 'Auto-Off Delay Updated',
        message: `Vacancy timeout set to ${formatTimeoutHuman(presetValue)}. Takes effect on next evaluation.`,
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err: any) {
      setInlineError(err.message || 'Failed to update auto-off delay.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle custom input submission
  const handleCustomApply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (disabled || isSubmitting) return;

    setInlineError(null);
    const parsed = parseInt(customInput.trim(), 10);

    if (isNaN(parsed)) {
      setInlineError('Please enter a valid whole number of seconds.');
      return;
    }

    if (parsed < TIMEOUT_MIN_SECONDS || parsed > TIMEOUT_MAX_SECONDS) {
      setInlineError(
        `Delay must be between ${TIMEOUT_MIN_SECONDS} and ${TIMEOUT_MAX_SECONDS} seconds (${formatTimeoutHuman(
          TIMEOUT_MIN_SECONDS
        )} to ${formatTimeoutHuman(TIMEOUT_MAX_SECONDS)}).`
      );
      return;
    }

    if (parsed === value) {
      setToast({
        type: 'info',
        title: 'No Change Needed',
        message: `Auto-off delay is already ${formatTimeoutHuman(parsed)}.`,
      });
      setTimeout(() => setToast(null), 3000);
      return;
    }

    setIsSubmitting(true);
    try {
      await onChange(parsed);
      setToast({
        type: 'success',
        title: 'Auto-Off Delay Updated',
        message: `Vacancy timeout set to ${formatTimeoutHuman(parsed)}. Takes effect on next evaluation.`,
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err: any) {
      setInlineError(err.message || 'Failed to apply custom delay.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render ErrorState if backend is unreachable
  if (isBackendUnreachable) {
    return (
      <Card
        className={cn('border-line bg-card shadow-sm', className)}
        title="Auto-Off Delay (No-Motion Timeout)"
        description="Automatic vacancy shutoff holding period for fans and lights"
      >
        <ErrorState
          title="Auto-Off Delay Unavailable"
          message="Backend API is currently offline. Cannot read or adjust no-motion delay."
          onRetry={onRetry}
        />
      </Card>
    );
  }

  const isMatchedPreset = TIMEOUT_PRESETS.some((p) => p.value === value);

  return (
    <>
      {/* Toast container */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm pointer-events-none">
          <div className="pointer-events-auto">
            <Toast
              type={toast.type}
              title={toast.title}
              message={toast.message}
              onClose={() => setToast(null)}
            />
          </div>
        </div>
      )}

      <Card
        className={cn('border-line bg-card shadow-sm transition-colors', className)}
        title={
          <div className="flex items-center gap-2">
            <Timer className="h-5 w-5 text-primary" />
            <span>Auto-Off Delay</span>
          </div>
        }
        description={
          dataSource === 'hardware'
            ? 'Applies to Simulation & /api/sensors mode. Hardware slide firmware uses 10s continuous HIGH confirm and turns OFF immediately when PIR goes LOW.'
            : 'Hold fans & lights ON after last detected occupancy before turning OFF. (Separate from manual overrides).'
        }
        headerAction={
          <Badge variant="info" size="md">
            <Clock className="h-3.5 w-3.5 mr-1" />
            Current: {formatTimeoutHuman(value)}
          </Badge>
        }
      >
        <div className="space-y-4">
          {/* Quick Presets Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Quick Presets:
              </span>
              <span className="text-[11px] text-muted hidden sm:inline">
                Click preset to change instantly
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {TIMEOUT_PRESETS.map((preset) => {
                const isSelected = value === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    role="button"
                    aria-pressed={isSelected}
                    disabled={disabled || isSubmitting}
                    onClick={() => handlePresetSelect(preset.value)}
                    title={preset.description}
                    className={cn(
                      'min-h-[44px] min-w-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all duration-subtle flex items-center justify-center gap-1.5 select-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      isSelected
                        ? 'border-primary bg-primary text-white shadow-sm ring-1 ring-primary'
                        : 'border-line bg-surface hover:bg-surface/80 text-content hover:border-primary/40'
                    )}
                  >
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Duration Input Section */}
          <div className="pt-2 border-t border-line/60">
            <form onSubmit={handleCustomApply} className="space-y-2">
              <label
                htmlFor="custom-timeout-input"
                className="text-xs font-semibold uppercase tracking-wider text-muted block"
              >
                Custom Delay ({TIMEOUT_MIN_SECONDS} – {TIMEOUT_MAX_SECONDS} s):
              </label>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="custom-timeout-input"
                    type="number"
                    min={TIMEOUT_MIN_SECONDS}
                    max={TIMEOUT_MAX_SECONDS}
                    step={1}
                    value={customInput}
                    onChange={(e) => {
                      setCustomInput(e.target.value);
                      if (inlineError) setInlineError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCustomApply();
                      }
                    }}
                    disabled={disabled || isSubmitting}
                    placeholder={`Enter seconds (${TIMEOUT_MIN_SECONDS}–${TIMEOUT_MAX_SECONDS})`}
                    aria-label="Custom auto-off delay in seconds"
                    className={cn(
                      'num min-h-[44px] h-11 w-full rounded-xl border bg-card px-3.5 pr-14 text-sm text-content placeholder:text-muted/60 transition-colors duration-subtle',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      'disabled:cursor-not-allowed disabled:opacity-50',
                      inlineError ? 'border-error focus-visible:ring-error' : 'border-line'
                    )}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                    seconds
                  </span>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  disabled={disabled || isSubmitting || !customInput}
                  className="min-h-[44px] px-5 font-semibold shrink-0"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-1.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Apply'
                  )}
                </Button>
              </div>
            </form>
          </div>

          {/* Inline Validation / Error Message */}
          {inlineError && (
            <div
              role="alert"
              aria-live="polite"
              className="p-3 rounded-lg bg-error/10 border border-error/30 text-xs font-medium text-error flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{inlineError}</span>
            </div>
          )}

          {/* Informational Guidance Footer */}
          <div className="pt-2 border-t border-line/60 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-muted gap-2">
            <div>
              <span>Current timeout: </span>
              <strong className="text-content num font-semibold">
                {formatTimeoutHuman(value)}
              </strong>
              {!isMatchedPreset && (
                <span className="ml-1 text-[11px] text-muted">(Custom value)</span>
              )}
            </div>
            <span className="text-[11px] text-muted">
              Applies from the next evaluation cycle · Active overrides are unaffected
            </span>
          </div>
        </div>
      </Card>
    </>
  );
};
export default TimeoutQuickControl;
