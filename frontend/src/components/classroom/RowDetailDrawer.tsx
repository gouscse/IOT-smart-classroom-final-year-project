import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/utils/cn';
import {
  X,
  Activity,
  Fan,
  Lightbulb,
  Clock,
  Zap,
  Play,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/StatusDot';
import { Switch } from '@/components/ui/Switch';
import { useConnection } from '@/hooks/useConnection';
import { api } from '@/services/api';
import type { DashboardRowStatus, DataSource, SystemMode } from '@/types';

export interface RowDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  rowNumber: 1 | 2 | 3 | null;
  rowData: DashboardRowStatus | null;
  mode?: SystemMode;
  dataSource?: DataSource;
  onMotionTriggered?: () => void;
}

// Hardware GPIO pinouts matching ESP32 DevKit V1 wiring (Slide 9)
const GPIO_MAP: Record<1 | 2 | 3, { pir: number; fan: number; light: number }> = {
  1: { pir: 13, fan: 25, light: 17 },
  2: { pir: 27, fan: 26, light: 18 },
  3: { pir: 14, fan: 33, light: 19 },
};

export const RowDetailDrawer: React.FC<RowDetailDrawerProps> = ({
  isOpen,
  onClose,
  rowNumber,
  rowData,
  mode = 'automatic',
  dataSource = 'simulation',
  onMotionTriggered,
}) => {
  const { refetch } = useConnection();
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [triggering, setTriggering] = useState(false);
  const [commanding, setCommanding] = useState<Record<string, boolean>>({});
  const [deviceErrors, setDeviceErrors] = useState<Record<string, string | null>>({});
  const [deviceNotices, setDeviceNotices] = useState<Record<string, string | null>>({});
  const [localFan, setLocalFan] = useState<boolean | null>(null);
  const [localLight, setLocalLight] = useState<boolean | null>(null);

  // Keyboard accessibility: Escape to close & autofocus
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    // Prevent background scrolling while open
    document.body.style.overflow = 'hidden';

    // Autofocus close button
    setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 50);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen || !rowNumber) return null;

  const gpio = GPIO_MAP[rowNumber];
  const isRowActive = Boolean(rowData?.active);
  const hasMotion = rowData?.pir === 1;

  // Effective actuator states: optimistic local overrides when toggling, falling back to polled telemetry
  const effectiveFanOn = localFan !== null ? localFan : Boolean(rowData?.fan);
  const effectiveLightOn = localLight !== null ? localLight : Boolean(rowData?.light);
  const isFanOn = effectiveFanOn;
  const isLightOn = effectiveLightOn;

  const fanDeviceId = `fan${rowNumber}`;
  const lightDeviceId = `light${rowNumber}`;
  const isFanCommanding = Boolean(commanding[fanDeviceId]);
  const isLightCommanding = Boolean(commanding[lightDeviceId]);
  const fanError = deviceErrors[fanDeviceId] ?? null;
  const lightError = deviceErrors[lightDeviceId] ?? null;
  const fanNotice = deviceNotices[fanDeviceId] ?? null;
  const lightNotice = deviceNotices[lightDeviceId] ?? null;

  const secondsRemaining = rowData?.seconds_remaining ?? 0;
  const isSimulation = dataSource === 'simulation';

  const isTimerRunning = !hasMotion && (secondsRemaining > 0 || isRowActive);
  const isDeviceOnNoMotion = !hasMotion && !isTimerRunning && (isFanOn || isLightOn);
  const badgeText = hasMotion
    ? 'Motion detected'
    : isTimerRunning
    ? `Timer running (${Math.max(0, Math.ceil(secondsRemaining))}s)`
    : isDeviceOnNoMotion
    ? 'Manual ON'
    : 'No recent motion';

  const handleToggle = async (type: 'fan' | 'light', targetState: boolean) => {
    const deviceId = type === 'fan' ? fanDeviceId : lightDeviceId;
    if (commanding[deviceId]) return; // prevent duplicate clicks while pending

    setCommanding((prev) => ({ ...prev, [deviceId]: true }));
    setDeviceErrors((prev) => ({ ...prev, [deviceId]: null }));
    setDeviceNotices((prev) => ({ ...prev, [deviceId]: null }));

    try {
      const res = await api.commandDevice(deviceId, targetState);

      if (res.status === 'pending' || !res.confirmed) {
        // Hardware mode: command queued/sent awaiting ESP32 telemetry confirmation.
        if (type === 'fan') setLocalFan(null);
        else setLocalLight(null);
        setDeviceNotices((prev) => ({
          ...prev,
          [deviceId]: 'Command queued for ESP32 relay. Awaiting hardware confirmation...',
        }));
      } else {
        setDeviceNotices((prev) => ({ ...prev, [deviceId]: null }));
        if (type === 'fan') {
          setLocalFan(res.requested_state);
        } else {
          setLocalLight(res.requested_state);
        }
      }

      // Re-fetch connection data so map, indicators, and telemetry sync immediately
      await refetch();
    } catch (err: unknown) {
      // Restore toggle to last confirmed state immediately — never show failed command as ON or OFF
      if (type === 'fan') {
        setLocalFan(null);
      } else {
        setLocalLight(null);
      }
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'detail' in err
          ? String((err as { detail: unknown }).detail)
          : 'Failed to update device state';
      setDeviceErrors((prev) => ({ ...prev, [deviceId]: message }));
    } finally {
      setCommanding((prev) => ({ ...prev, [deviceId]: false }));
      // Clear local override after short delay so future polling updates flow through cleanly
      setTimeout(() => {
        if (type === 'fan') setLocalFan(null);
        else setLocalLight(null);
      }, 2000);
    }
  };

  const handleSimulateMotion = async () => {
    if (!isSimulation || triggering) return;
    try {
      setTriggering(true);
      const action = `motion_row${rowNumber}` as const;
      await api.triggerScenario(action);
      if (onMotionTriggered) {
        onMotionTriggered();
      }
    } catch (err) {
      console.error('Failed to trigger motion scenario:', err);
    } finally {
      setTriggering(false);
    }
  };

  const formatTimestamp = (iso: string | null | undefined) => {
    if (!iso) return 'No recorded motion';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="row-drawer-title"
      className="fixed inset-0 z-50 overflow-hidden"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-subtle animate-in fade-in-0"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container: bottom sheet on mobile (< md), slide-in panel on desktop (>= md) */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 md:pl-10">
        <aside
          className={cn(
            'w-screen max-w-md bg-card border-l border-line shadow-2xl p-4 sm:p-6 pb-8 md:pb-6 flex flex-col justify-between overflow-y-auto transition-transform',
            'fixed md:relative inset-x-0 bottom-0 md:inset-auto md:h-full max-h-[85vh] md:max-h-full rounded-t-2xl md:rounded-none'
          )}
        >
          {/* Mobile swipe indicator */}
          <div className="w-12 h-1.5 bg-line rounded-full mx-auto mb-4 md:hidden" />

          {/* Top Section */}
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-line">
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="row-drawer-title" className="text-xl font-bold text-content">
                    Row {rowNumber}
                  </h2>
                  <Badge
                    variant={hasMotion ? 'success' : isTimerRunning ? 'info' : isDeviceOnNoMotion ? 'info' : 'neutral'}
                    size="sm"
                  >
                    {badgeText}
                  </Badge>
                </div>
                <p className="text-xs text-muted mt-1">
                  Zone hardware telemetry & independent control state
                </p>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close row details panel"
                className="p-1.5 rounded-lg text-muted hover:text-content hover:bg-surface border border-transparent hover:border-line transition-colors focus-ring"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Motion & Occupancy Status Card */}
            <div className="rounded-xl border border-line bg-surface/50 p-4 space-y-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-muted uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  Motion & Occupancy
                </span>
                <span className="font-mono text-[10px] text-muted">GPIO {gpio.pir}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* PIR State */}
                <div className="p-3 rounded-lg bg-card border border-line flex flex-col justify-between">
                  <span className="text-[11px] text-muted">PIR Sensor</span>
                  <div className="flex items-center gap-2 mt-2">
                    <StatusDot
                      status={hasMotion ? 'live' : 'offline'}
                      pulse={hasMotion}
                      size="sm"
                    />
                    <span
                      className={cn(
                        'text-sm font-bold',
                        hasMotion ? 'text-success' : 'text-content'
                      )}
                    >
                      {rowData?.pir === null
                        ? 'No Signal'
                        : hasMotion
                        ? 'Detected'
                        : 'Clear'}
                    </span>
                  </div>
                </div>

                {/* Motion Timeout Remaining */}
                <div className="p-3 rounded-lg bg-card border border-line flex flex-col justify-between">
                  <span className="text-[11px] text-muted">Timeout Countdown</span>
                  <div className="mt-2 flex items-baseline gap-1">
                    {isRowActive ? (
                      <>
                        <span className="text-lg font-bold num text-primary">
                          {(rowData?.seconds_remaining ?? 0).toFixed(1)}
                        </span>
                        <span className="text-xs text-muted">s remaining</span>
                      </>
                    ) : (
                      <span className="text-sm font-medium text-muted">Idle</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Last Motion Detection */}
              <div className="flex items-center justify-between text-xs pt-1 text-muted">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  Last Motion Recorded:
                </span>
                <span className="font-medium text-content num">
                  {formatTimestamp(rowData?.last_motion_at)}
                </span>
              </div>
            </div>

            {/* Hardware Actuators (Fan & Light) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wider flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-warning" />
                  Row Actuators & Relays
                </h3>
                <span className="text-[11px] text-muted">
                  {mode === 'automatic' ? '30m override' : 'Manual control'}
                </span>
              </div>

              <div className="space-y-2.5">
                {/* Ceiling Fan */}
                <div className="p-3.5 rounded-xl border border-line bg-card space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'p-2.5 rounded-xl transition-colors shrink-0',
                          effectiveFanOn
                            ? 'bg-accent/10 text-accent'
                            : 'bg-surface text-muted'
                        )}
                      >
                        <Fan
                          className={cn(
                            'h-5 w-5',
                            effectiveFanOn && 'fan-spinning'
                          )}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-content">
                            Ceiling Fan {rowNumber}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface text-muted">
                            GPIO {gpio.fan}
                          </span>
                        </div>
                        <p className="text-xs text-muted mt-0.5 truncate">
                          Rating: 75 W · {effectiveFanOn ? 'Active (75 W est.)' : 'Standby (0 W)'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <Badge
                        variant={effectiveFanOn ? 'success' : 'neutral'}
                        size="sm"
                      >
                        {effectiveFanOn ? 'ON' : 'OFF'}
                      </Badge>

                      {isFanCommanding && (
                        <Loader2
                          className="h-4 w-4 animate-spin text-primary shrink-0"
                          aria-label="Updating fan state..."
                        />
                      )}

                      <Switch
                        checked={effectiveFanOn}
                        disabled={isFanCommanding}
                        onCheckedChange={(checked) => handleToggle('fan', checked)}
                        aria-label={`Toggle Ceiling Fan ${rowNumber}`}
                        id={`toggle-fan-${rowNumber}`}
                      />
                    </div>
                  </div>

                  {fanNotice && (
                    <div
                      role="status"
                      className="p-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning flex items-start gap-1.5 animate-in fade-in-0"
                    >
                      <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="flex-1">{fanNotice}</span>
                    </div>
                  )}

                  {fanError && (
                    <div
                      role="alert"
                      className="p-2 rounded-lg bg-danger/10 border border-danger/20 text-xs text-danger flex items-start gap-1.5 animate-in fade-in-0"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="flex-1">{fanError}</span>
                    </div>
                  )}
                </div>

                {/* Ceiling Light */}
                <div className="p-3.5 rounded-xl border border-line bg-card space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'p-2.5 rounded-xl transition-colors shrink-0',
                          effectiveLightOn
                            ? 'bg-warning/15 text-warning shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                            : 'bg-surface text-muted'
                        )}
                      >
                        <Lightbulb className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-content">
                            Ceiling Light {rowNumber}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface text-muted">
                            GPIO {gpio.light}
                          </span>
                        </div>
                        <p className="text-xs text-muted mt-0.5 truncate">
                          Rating: 18 W · {effectiveLightOn ? 'Active (18 W est.)' : 'Standby (0 W)'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <Badge
                        variant={effectiveLightOn ? 'warning' : 'neutral'}
                        size="sm"
                      >
                        {effectiveLightOn ? 'ON' : 'OFF'}
                      </Badge>

                      {isLightCommanding && (
                        <Loader2
                          className="h-4 w-4 animate-spin text-warning shrink-0"
                          aria-label="Updating light state..."
                        />
                      )}

                      <Switch
                        checked={effectiveLightOn}
                        disabled={isLightCommanding}
                        onCheckedChange={(checked) => handleToggle('light', checked)}
                        aria-label={`Toggle Ceiling Light ${rowNumber}`}
                        id={`toggle-light-${rowNumber}`}
                      />
                    </div>
                  </div>

                  {lightNotice && (
                    <div
                      role="status"
                      className="p-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning flex items-start gap-1.5 animate-in fade-in-0"
                    >
                      <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="flex-1">{lightNotice}</span>
                    </div>
                  )}

                  {lightError && (
                    <div
                      role="alert"
                      className="p-2 rounded-lg bg-danger/10 border border-danger/20 text-xs text-danger flex items-start gap-1.5 animate-in fade-in-0"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="flex-1">{lightError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Operating Context */}
            <div className="rounded-xl border border-line bg-surface/30 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted">Control Mode:</span>
                <span className="font-semibold text-content uppercase tracking-wider">
                  {mode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Data Source:</span>
                <Badge
                  variant={isSimulation ? 'info' : 'success'}
                  size="sm"
                >
                  {isSimulation ? 'SIMULATION' : 'LIVE HARDWARE'}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Relay Logic:</span>
                <span className="text-content">
                  Independent row · {mode === 'automatic' ? 'Rule-driven' : 'Manual override'}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="pt-6 border-t border-line mt-6 space-y-2.5">
            {isSimulation && (
              <Button
                variant="primary"
                className="w-full justify-center"
                loading={triggering}
                onClick={handleSimulateMotion}
              >
                <Play className="h-4 w-4 mr-1.5" />
                Trigger Motion on Row {rowNumber}
              </Button>
            )}

            <Button
              variant="secondary"
              className="w-full justify-center"
              onClick={onClose}
            >
              Close Details
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
};
