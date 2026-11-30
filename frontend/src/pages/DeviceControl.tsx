/**
 * frontend/src/pages/DeviceControl.tsx
 * Remote Device Actuation, Automatic Mode Overrides, Safety Controls & Simulation Scenarios.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 28 requirements:
 * - Automatic / Manual segmented control
 * - In Automatic mode: per-device temporary overrides (15m, 30m, 1h, until cancelled)
 * - Clear override countdown badges (e.g. "Override: 28 min left") and persistent warning for "Until cancelled"
 * - "Return to Auto" button per overridden device
 * - "All OFF" global safety override button with duration confirmation dialog
 * - Sensor fault warning banner when telemetry is stale, offline, or sensor error
 * - 44px tap targets, visible focus rings, dark/light mode, and prefers-reduced-motion
 * - Simulation tools card in simulation mode
 */

import React, { useState, useCallback } from 'react';
import {
  Fan,
  Lightbulb,
  Radio,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  Play,
  RotateCcw,
  Wifi,
  WifiOff,
  Sun,
  Moon,
  Sparkles,
  RefreshCw,
  PowerOff,
  Timer,
} from 'lucide-react';
import { useDevices } from '@/hooks/useDevices';
import { useSettings } from '@/hooks/useSettings';
import { useSensors } from '@/hooks/useSensors';
import { useConnection } from '@/hooks/useConnection';
import { TimeoutQuickControl } from '@/components/controls/TimeoutQuickControl';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { StatusDot } from '@/components/ui/StatusDot';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Toast, ToastType } from '@/components/ui/Toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/services/api';
import { cn } from '@/utils/cn';
import type { DeviceDetail, ScenarioAction, SystemMode } from '@/types';

// Hardware GPIO pinouts matching ESP32 DevKit V1 wiring (Slide 9)
const GPIO_LIGHT_MAP: Record<1 | 2 | 3, number> = {
  1: 17,
  2: 18,
  3: 19,
};

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

const DURATION_OPTIONS: { label: string; value: number | null; desc: string }[] = [
  { label: '15 Min', value: 15, desc: 'Quick temporary override' },
  { label: '30 Min', value: 30, desc: 'Standard class period (Recommended)' },
  { label: '1 Hour', value: 60, desc: 'Extended lecture override' },
  { label: 'Until Cancelled', value: null, desc: '⚠️ Persistent: must manually return to Auto' },
];

export const DeviceControl: React.FC = () => {
  const { devices, isLoading: isDevicesLoading, commandDevice, refetch: refetchDevices } = useDevices();
  const { settings, updateSettings, isSaving: isSettingsSaving } = useSettings();
  const { data: telemetry } = useSensors();
  const { dashboardData, isBackendUnreachable, refetch: refetchConnection } = useConnection();

  // Mode change confirmation dialog state
  const [targetMode, setTargetMode] = useState<SystemMode | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // In-flight command tracking per device ID
  const [pendingDeviceIds, setPendingDeviceIds] = useState<Set<string>>(new Set());
  const [deviceErrors, setDeviceErrors] = useState<Record<string, string | null>>({});

  // Scenario in-flight action tracking
  const [scenarioPending, setScenarioPending] = useState<string | null>(null);

  // Toast notifications state
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Per-device override modal state
  const [overrideModalDevice, setOverrideModalDevice] = useState<DeviceDetail | null>(null);
  const [overrideModalTargetState, setOverrideModalTargetState] = useState<boolean>(true);
  const [overrideSelectedDuration, setOverrideSelectedDuration] = useState<number | null>(30);
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState<boolean>(false);
  const [isOverrideSubmitting, setIsOverrideSubmitting] = useState<boolean>(false);

  // All OFF modal state
  const [isAllOffOpen, setIsAllOffOpen] = useState<boolean>(false);
  const [allOffDuration, setAllOffDuration] = useState<number | null>(30);
  const [isAllOffSubmitting, setIsAllOffSubmitting] = useState<boolean>(false);

  const addToast = useCallback((type: ToastType, title: string, message?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const currentMode = settings?.mode ?? dashboardData?.mode ?? 'automatic';
  const dataSource = settings?.data_source ?? dashboardData?.connection.data_source ?? 'simulation';
  const isSimulation = dataSource === 'simulation';
  const isEsp32Connected = dashboardData?.connection.esp32 === 'connected';
  const connectionState = dashboardData?.connection.state;

  const isSensorFault =
    connectionState === 'stale' ||
    connectionState === 'offline' ||
    connectionState === 'sensor_error' ||
    (!isSimulation && !isEsp32Connected);

  const getDevice = (deviceId: string): DeviceDetail | undefined => {
    return devices.find((d) => d.device_id === deviceId);
  };

  // Handle Mode Segmented Control selection
  const handleModeChangeRequest = (newMode: string) => {
    const typedMode = newMode as SystemMode;
    if (typedMode === currentMode) return;
    setTargetMode(typedMode);
    setIsConfirmOpen(true);
  };

  // Confirm mode transition
  const handleConfirmModeChange = async () => {
    if (!targetMode) return;
    try {
      await updateSettings({ mode: targetMode });
      await Promise.all([refetchDevices(), refetchConnection()]);

      addToast(
        'success',
        `Mode Changed to ${targetMode.toUpperCase()}`,
        targetMode === 'automatic'
          ? 'Automatic sensor-driven control restored. All active manual overrides have been cleared.'
          : 'Manual mode enabled. You now have direct control over fans and lights.'
      );
    } catch (err: any) {
      addToast('error', 'Mode Change Failed', err.message || 'Unable to update system control mode');
    } finally {
      setIsConfirmOpen(false);
      setTargetMode(null);
    }
  };

  // Open override picker for a device
  const handleOpenOverridePicker = (device: DeviceDetail, targetState: boolean) => {
    setOverrideModalDevice(device);
    setOverrideModalTargetState(targetState);
    setOverrideSelectedDuration(30);
    setIsOverrideModalOpen(true);
  };

  // Submit per-device override
  const handleApplyOverride = async () => {
    if (!overrideModalDevice) return;
    const deviceId = overrideModalDevice.device_id;
    const targetState = overrideModalTargetState;
    const duration = overrideSelectedDuration;

    setIsOverrideSubmitting(true);
    setPendingDeviceIds((prev) => new Set(prev).add(deviceId));
    setDeviceErrors((prev) => ({ ...prev, [deviceId]: null }));

    try {
      await api.overrideDevice(deviceId, targetState, duration);
      await Promise.all([refetchDevices(), refetchConnection()]);

      const durText = duration ? `${duration} min` : 'until cancelled';
      addToast(
        'success',
        `Override Active: ${overrideModalDevice.name}`,
        `Held ${targetState ? 'ON' : 'OFF'} for ${durText}. Other rows stay in Automatic.`
      );
      setIsOverrideModalOpen(false);
    } catch (err: any) {
      const errorMsg = err?.message || 'Server rejected override command.';
      setDeviceErrors((prev) => ({ ...prev, [deviceId]: errorMsg }));
      addToast(
        'error',
        `Override Failed: ${overrideModalDevice.name}`,
        errorMsg
      );
    } finally {
      setIsOverrideSubmitting(false);
      setPendingDeviceIds((prev) => {
        const next = new Set(prev);
        next.delete(deviceId);
        return next;
      });
    }
  };

  // Cancel override and return device to automatic control
  const handleCancelOverride = async (deviceId: string) => {
    setPendingDeviceIds((prev) => new Set(prev).add(deviceId));
    setDeviceErrors((prev) => ({ ...prev, [deviceId]: null }));
    try {
      await api.cancelOverride(deviceId);
      await Promise.all([refetchDevices(), refetchConnection()]);
      const dev = getDevice(deviceId);
      addToast(
        'info',
        `Returned to Auto: ${dev?.name || deviceId}`,
        'Override cancelled. Sensor automation resumed for this row.'
      );
    } catch (err: any) {
      const errorMsg = err?.message || 'Unable to cancel override.';
      setDeviceErrors((prev) => ({ ...prev, [deviceId]: errorMsg }));
      addToast('error', 'Cancel Failed', errorMsg);
    } finally {
      setPendingDeviceIds((prev) => {
        const next = new Set(prev);
        next.delete(deviceId);
        return next;
      });
    }
  };

  // Handle direct manual toggle in Manual mode
  const handleManualToggle = async (device: DeviceDetail, newState: boolean) => {
    const deviceId = device.device_id;
    if (isBackendUnreachable) {
      const offlineMsg = 'Backend API is currently disconnected.';
      setDeviceErrors((prev) => ({ ...prev, [deviceId]: offlineMsg }));
      addToast('error', 'Backend Unreachable', offlineMsg);
      return;
    }

    setPendingDeviceIds((prev) => new Set(prev).add(deviceId));
    setDeviceErrors((prev) => ({ ...prev, [deviceId]: null }));

    try {
      const response = await commandDevice(deviceId, newState);
      addToast(
        'success',
        `${device.name} ${newState ? 'Turned ON' : 'Turned OFF'}`,
        isSimulation
          ? 'Virtual relay command applied immediately (Simulation mode).'
          : response.status === 'pending'
          ? 'Command queued for ESP32 confirmation within 10s.'
          : 'Relay state confirmed by hardware telemetry.'
      );
    } catch (err: any) {
      const errorMsg = err?.message || 'The server rejected command.';
      setDeviceErrors((prev) => ({ ...prev, [deviceId]: errorMsg }));
      addToast('error', `Command Failed: ${device.name}`, errorMsg);
    } finally {
      setPendingDeviceIds((prev) => {
        const next = new Set(prev);
        next.delete(deviceId);
        return next;
      });
    }
  };

  // Submit All OFF
  const handleApplyAllOff = async () => {
    setIsAllOffSubmitting(true);
    try {
      await api.allOff(allOffDuration);
      await Promise.all([refetchDevices(), refetchConnection()]);
      const durText = allOffDuration ? `${allOffDuration} min` : 'until cancelled';
      addToast(
        'success',
        'All Devices Overridden OFF',
        `All 6 fans and lights overridden to OFF (${durText}).`
      );
      setIsAllOffOpen(false);
    } catch (err: any) {
      addToast('error', 'All OFF Failed', err.message || 'Unable to execute All OFF.');
    } finally {
      setIsAllOffSubmitting(false);
    }
  };

  // Handle Simulation Scenario Trigger
  const handleTriggerScenario = async (action: ScenarioAction) => {
    if (!isSimulation || scenarioPending) return;
    setScenarioPending(action);
    try {
      const res = await api.triggerScenario(action);
      await Promise.all([refetchDevices(), refetchConnection()]);
      addToast('info', 'Scenario Triggered', res.message || `Executed simulation scenario: ${action}`);
    } catch (err: any) {
      addToast('error', 'Scenario Failed', err.message || 'Unable to execute simulation scenario');
    } finally {
      setScenarioPending(null);
    }
  };

  const formatTimestamp = (iso: string | null | undefined) => {
    if (!iso) return 'None recorded';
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

  const renderAckBadge = (dev: DeviceDetail | undefined, inFlight: boolean) => {
    if (inFlight) {
      return (
        <Badge variant="warning" size="sm">
          <RefreshCw className="h-3 w-3 mr-1 inline animate-spin" />
          Sending...
        </Badge>
      );
    }
    if (dev?.pending) {
      return (
        <Badge variant="warning" size="sm">
          <RefreshCw className="h-3 w-3 mr-1 inline animate-spin" />
          Queued · Awaiting ESP32
        </Badge>
      );
    }
    if (dev && !dev.confirmed) {
      return (
        <Badge variant="warning" size="sm">
          <Clock className="h-3 w-3 mr-1 inline" />
          Sent · Awaiting ACK
        </Badge>
      );
    }
    return (
      <Badge variant="success" size="sm">
        <CheckCircle2 className="h-3 w-3 mr-1 inline" />
        Confirmed
      </Badge>
    );
  };

  if (isDevicesLoading && devices.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ─── TOAST NOTIFICATION CONTAINER ─────────────────────────────────── */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto">
            <Toast
              type={t.type}
              title={t.title}
              message={t.message}
              onClose={() => removeToast(t.id)}
            />
          </div>
        ))}
      </div>

      {/* ─── PAGE HEADER & CONTROLS ───────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              Device Control & Overrides
            </h1>
            <Badge
              variant={currentMode === 'automatic' ? 'neutral' : 'warning'}
              size="sm"
            >
              {currentMode.toUpperCase()} MODE
            </Badge>
            <Badge
              variant={isSimulation ? 'info' : 'success'}
              size="sm"
            >
              {isSimulation ? 'SIMULATION' : 'LIVE HARDWARE'}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Remote actuation of fans & lights, per-device sensor overrides, and occupancy status
          </p>
        </div>

        {/* Action Controls: All OFF + Global Mode Switch */}
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {/* ALL OFF BUTTON */}
          <Button
            variant="danger"
            size="sm"
            onClick={() => setIsAllOffOpen(true)}
            className="flex items-center gap-1.5 min-h-[44px] px-3.5 font-semibold shadow-sm"
            title="Override all fans and lights to OFF"
          >
            <PowerOff className="h-4 w-4" />
            <span>All OFF</span>
          </Button>

          {/* Automatic / Manual Segmented Control */}
          <div className="flex items-center gap-2 bg-card p-1 rounded-xl border border-line shadow-sm">
            <SegmentedControl
              size="sm"
              value={currentMode}
              onChange={handleModeChangeRequest}
              disabled={isSettingsSaving}
              options={[
                {
                  value: 'automatic',
                  label: 'Automatic',
                  icon: <Lock className="h-3.5 w-3.5 text-primary" />,
                },
                {
                  value: 'manual',
                  label: 'Manual',
                  icon: <Unlock className="h-3.5 w-3.5 text-warning" />,
                },
              ]}
            />
          </div>
        </div>
      </div>

      {/* ─── SENSOR FAULT BANNER ────────────────────────────────────────── */}
      {isSensorFault && !isBackendUnreachable && (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs sm:text-sm text-warning flex items-start gap-3 shadow-sm"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-warning" />
          <div className="flex-1">
            <p className="font-bold text-content">
              Sensor fault: use manual override
            </p>
            <p className="mt-0.5 text-muted leading-relaxed">
              Telemetry stream is <strong>{connectionState || 'disconnected'}</strong>. Automated sensor rules may fail to respond to classroom activity. You can override any fan or light below to guarantee comfort and safety.
            </p>
          </div>
        </div>
      )}

      {/* ─── MODE CONTEXT & SAFETY BANNER ─────────────────────────────────── */}
      {currentMode === 'automatic' ? (
        <div
          role="status"
          className="rounded-xl border border-line bg-surface/70 p-4 text-xs sm:text-sm text-muted flex items-start gap-3"
        >
          <Lock className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-content">
              Automatic Mode Active · Sensor Rules with Per-Device Overrides
            </p>
            <p className="mt-0.5 text-muted leading-relaxed">
              Fans and lights turn ON/OFF automatically via PIR occupancy and ambient LDR lighting rules.
              To override an individual device without disabling the entire room's automation, click <strong>ON</strong> or <strong>OFF</strong> below to set a temporary override (default 30 min).
            </p>
          </div>
        </div>
      ) : (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs sm:text-sm text-warning flex items-start gap-3"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-content">
              Manual Override Mode Active · Automated Sensor Rules Suspended
            </p>
            <p className="mt-0.5 text-muted leading-relaxed">
              Direct relay control is enabled. Automated PIR occupancy and ambient lighting logic are currently bypassed.
              Switching back to <strong>Automatic</strong> mode will clear all manual overrides and return full control to the sensors.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleModeChangeRequest('automatic')}
            className="shrink-0 min-h-[44px]"
          >
            Restore Automatic
          </Button>
        </div>
      )}

      {/* Backend Unreachable Alert */}
      {isBackendUnreachable && (
        <div
          role="alert"
          className="rounded-xl border border-error/40 bg-error/10 p-4 text-xs sm:text-sm text-error flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5">
            <WifiOff className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Backend Server Unreachable</p>
              <p className="text-xs text-muted">
                Cannot connect to backend server. Device commands are currently disabled.
              </p>
            </div>
          </div>
          <Badge variant="error" size="sm">
            BACKEND OFFLINE
          </Badge>
        </div>
      )}

      {/* ─── QUICK NO-MOTION TIMEOUT CONTROL (AUTO-OFF DELAY) ─────────────── */}
      <TimeoutQuickControl
        value={settings?.motion_timeout_s ?? 10}
        onChange={async (newSeconds) => {
          await updateSettings({ motion_timeout_s: newSeconds });
        }}
        disabled={isBackendUnreachable || isSettingsSaving}
        isBackendUnreachable={isBackendUnreachable}
        dataSource={dashboardData?.connection.data_source}
        onRetry={refetchConnection}
      />

      {/* ─── 3 ROW ACTUATOR PANELS (ROWS 1, 2, 3) ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((r) => {
          const pirGpio = r === 1 ? 13 : r === 2 ? 27 : 14;
          const fanGpio = r === 1 ? 25 : r === 2 ? 26 : 33;
          const lightGpio = GPIO_LIGHT_MAP[r as 1 | 2 | 3];

          const fanDev = getDevice(`fan${r}`);
          const lightDev = getDevice(`light${r}`);

          const rowTelemetry = telemetry?.[`row${r}` as 'row1' | 'row2' | 'row3'];
          const hasMotion = rowTelemetry?.pir === 1;
          const isRowActive = Boolean(rowTelemetry?.active);
          const lastMotionTime = rowTelemetry?.last_motion_at || fanDev?.last_motion_at;

          const isFanPending = pendingDeviceIds.has(`fan${r}`);
          const isLightPending = pendingDeviceIds.has(`light${r}`);
          const fanWatts = Math.round(fanDev?.watts ?? settings?.[`fan${r}_w` as 'fan1_w' | 'fan2_w' | 'fan3_w'] ?? 75);
          const lightWatts = Math.round(lightDev?.watts ?? settings?.[`light${r}_w` as 'light1_w' | 'light2_w' | 'light3_w'] ?? 18);

          return (
            <Card
              key={`row-control-panel-${r}`}
              className={cn(
                'border transition-colors duration-subtle flex flex-col justify-between',
                isRowActive
                  ? 'border-primary/40 bg-card shadow-sm'
                  : 'border-line bg-card'
              )}
              title={`Row ${r} Actuators`}
              description={`12V Fan Relay (IN${r}) & LED ${r} Output · Zone ${r}`}
              headerAction={
                <Badge
                  variant={hasMotion ? 'success' : isRowActive ? 'info' : 'neutral'}
                  size="sm"
                >
                  {rowTelemetry?.status_label || (hasMotion ? 'Motion detected' : isRowActive ? 'Active' : 'Idle')}
                </Badge>
              }
            >
              <div className="space-y-4 pt-1">
                {/* Zone Telemetry Context */}
                <div className="p-3.5 rounded-xl border border-line bg-surface/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted flex items-center gap-1.5">
                      <Radio className="h-3.5 w-3.5 text-primary" />
                      PIR {r} Sensor (GPIO {pirGpio}):
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusDot
                        status={hasMotion ? 'live' : 'offline'}
                        pulse={hasMotion}
                        size="sm"
                      />
                      <span
                        className={cn(
                          'font-bold',
                          hasMotion ? 'text-success' : 'text-content'
                        )}
                      >
                        {rowTelemetry?.pir === null
                          ? 'No Signal'
                          : hasMotion
                          ? 'Motion Detected'
                          : 'Clear'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-muted">
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Last Motion:
                    </span>
                    <span className="font-medium text-content num">
                      {formatTimestamp(lastMotionTime)}
                    </span>
                  </div>
                </div>

                {/* ── ACTUATOR 1: CEILING FAN ─────────────────────────────── */}
                <div className="p-4 rounded-xl border border-line bg-card flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'p-2.5 rounded-xl transition-colors',
                          fanDev?.state
                            ? 'bg-accent/15 text-accent shadow-sm'
                            : 'bg-surface text-muted'
                        )}
                      >
                        <Fan className={cn('h-5 w-5', fanDev?.state && 'fan-spinning')} />
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-content">
                            Fan {r}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-muted">
                            GPIO {fanGpio}
                          </span>
                        </div>
                        <div className="text-xs text-muted num mt-0.5">
                          Rating: {fanWatts} W · {fanDev?.state ? `${fanWatts} W active` : '0 W'}
                        </div>
                      </div>
                    </div>

                    {/* Status & Confirmation */}
                    <div className="flex flex-col items-end gap-1">
                      {renderAckBadge(fanDev, isFanPending)}
                    </div>
                  </div>

                  {/* Override Status & Return to Auto */}
                  {currentMode === 'automatic' && fanDev?.override_active && (
                    <div className="flex items-center justify-between p-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning">
                      <span className="flex items-center gap-1 font-medium">
                        <Timer className="h-3.5 w-3.5" />
                        {fanDev.override_until
                          ? `Override: ${Math.max(1, Math.ceil((fanDev.override_remaining_s ?? 0) / 60))} min left`
                          : '⚠️ Override: Until cancelled'}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCancelOverride(`fan${r}`)}
                        disabled={isFanPending}
                        className="min-h-[32px] text-xs"
                      >
                        <RotateCcw className="h-3 w-3 mr-1" />
                        Return to Auto
                      </Button>
                    </div>
                  )}

                  {/* Controls: Auto / ON / OFF in Automatic mode, Switch in Manual mode */}
                  <div className="pt-2 border-t border-line/60 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">
                      {currentMode === 'automatic' ? 'Row Control:' : 'Manual Toggle:'}
                    </span>

                    {currentMode === 'automatic' ? (
                      <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-line">
                        <button
                          type="button"
                          onClick={() => {
                            if (fanDev?.override_active) {
                              handleCancelOverride(`fan${r}`);
                            }
                          }}
                          disabled={isFanPending}
                          className={cn(
                            'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all min-h-[36px] flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                            !fanDev?.override_active
                              ? 'bg-primary text-white shadow-sm'
                              : 'text-muted hover:text-content hover:bg-card/50'
                          )}
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          onClick={() => fanDev && handleOpenOverridePicker(fanDev, true)}
                          disabled={isFanPending}
                          className={cn(
                            'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all min-h-[36px] flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                            fanDev?.override_active && fanDev?.override_state === true
                              ? 'bg-success text-white shadow-sm'
                              : 'text-muted hover:text-content hover:bg-card/50'
                          )}
                        >
                          ON
                        </button>
                        <button
                          type="button"
                          onClick={() => fanDev && handleOpenOverridePicker(fanDev, false)}
                          disabled={isFanPending}
                          className={cn(
                            'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all min-h-[36px] flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                            fanDev?.override_active && fanDev?.override_state === false
                              ? 'bg-error text-white shadow-sm'
                              : 'text-muted hover:text-content hover:bg-card/50'
                          )}
                        >
                          OFF
                        </button>
                      </div>
                    ) : (
                      <Switch
                        checked={Boolean(fanDev?.state)}
                        onCheckedChange={(checked) => {
                          if (fanDev) handleManualToggle(fanDev, checked);
                        }}
                        disabled={isFanPending}
                        aria-label={`Toggle Fan ${r}`}
                      />
                    )}
                  </div>

                  {deviceErrors[`fan${r}`] && (
                    <div
                      role="alert"
                      className="p-2 rounded-lg bg-error/10 border border-error/20 text-xs text-error flex items-start gap-1.5 animate-in fade-in-0"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="flex-1">{deviceErrors[`fan${r}`]}</span>
                    </div>
                  )}
                </div>

                {/* ── ACTUATOR 2: CEILING LIGHT ───────────────────────────── */}
                <div className="p-4 rounded-xl border border-line bg-card flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'p-2.5 rounded-xl transition-colors',
                          lightDev?.state
                            ? 'bg-warning/15 text-warning shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                            : 'bg-surface text-muted'
                        )}
                      >
                        <Lightbulb className="h-5 w-5" />
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-content">
                            Light {r}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-muted">
                            GPIO {lightGpio}
                          </span>
                        </div>
                        <div className="text-xs text-muted num mt-0.5">
                          Rating: {lightWatts} W · {lightDev?.state ? `${lightWatts} W active` : '0 W'}
                        </div>
                      </div>
                    </div>

                    {/* Status & Confirmation */}
                    <div className="flex flex-col items-end gap-1">
                      {renderAckBadge(lightDev, isLightPending)}
                    </div>
                  </div>

                  {/* Override Status & Return to Auto */}
                  {currentMode === 'automatic' && lightDev?.override_active && (
                    <div className="flex items-center justify-between p-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning">
                      <span className="flex items-center gap-1 font-medium">
                        <Timer className="h-3.5 w-3.5" />
                        {lightDev.override_until
                          ? `Override: ${Math.max(1, Math.ceil((lightDev.override_remaining_s ?? 0) / 60))} min left`
                          : '⚠️ Override: Until cancelled'}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCancelOverride(`light${r}`)}
                        disabled={isLightPending}
                        className="min-h-[32px] text-xs"
                      >
                        <RotateCcw className="h-3 w-3 mr-1" />
                        Return to Auto
                      </Button>
                    </div>
                  )}

                  {/* Controls: Auto / ON / OFF in Automatic mode, Switch in Manual mode */}
                  <div className="pt-2 border-t border-line/60 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">
                      {currentMode === 'automatic' ? 'Row Control:' : 'Manual Toggle:'}
                    </span>

                    {currentMode === 'automatic' ? (
                      <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-line">
                        <button
                          type="button"
                          onClick={() => {
                            if (lightDev?.override_active) {
                              handleCancelOverride(`light${r}`);
                            }
                          }}
                          disabled={isLightPending}
                          className={cn(
                            'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all min-h-[36px] flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                            !lightDev?.override_active
                              ? 'bg-primary text-white shadow-sm'
                              : 'text-muted hover:text-content hover:bg-card/50'
                          )}
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          onClick={() => lightDev && handleOpenOverridePicker(lightDev, true)}
                          disabled={isLightPending}
                          className={cn(
                            'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all min-h-[36px] flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                            lightDev?.override_active && lightDev?.override_state === true
                              ? 'bg-success text-white shadow-sm'
                              : 'text-muted hover:text-content hover:bg-card/50'
                          )}
                        >
                          ON
                        </button>
                        <button
                          type="button"
                          onClick={() => lightDev && handleOpenOverridePicker(lightDev, false)}
                          disabled={isLightPending}
                          className={cn(
                            'px-2.5 py-1 text-xs font-semibold rounded-lg transition-all min-h-[36px] flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                            lightDev?.override_active && lightDev?.override_state === false
                              ? 'bg-error text-white shadow-sm'
                              : 'text-muted hover:text-content hover:bg-card/50'
                          )}
                        >
                          OFF
                        </button>
                      </div>
                    ) : (
                      <Switch
                        checked={Boolean(lightDev?.state)}
                        onCheckedChange={(checked) => {
                          if (lightDev) handleManualToggle(lightDev, checked);
                        }}
                        disabled={isLightPending}
                        aria-label={`Toggle Light ${r}`}
                      />
                    )}
                  </div>

                  {deviceErrors[`light${r}`] && (
                    <div
                      role="alert"
                      className="p-2 rounded-lg bg-error/10 border border-error/20 text-xs text-error flex items-start gap-1.5 animate-in fade-in-0"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="flex-1">{deviceErrors[`light${r}`]}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 mt-4 border-t border-line text-[11px] text-muted flex items-center justify-between font-mono">
                <span>Row {r} Circuit</span>
                <span>Combined Load: {(fanDev?.state ? fanWatts : 0) + (lightDev?.state ? lightWatts : 0)} W</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* ─── SIMULATION TOOLS CARD (SIMULATION MODE ONLY) ─────────────────── */}
      {isSimulation && (
        <Card
          className="border-primary/30 bg-primary/[0.02] shadow-sm"
          title="Simulation Tools & Scenario Injection"
          description="Inject simulated real-time telemetry events and test hardware connection failsafes"
          headerAction={
            <Badge variant="info" size="sm">
              <Sparkles className="h-3 w-3 mr-1 inline" />
              Simulator Controls
            </Badge>
          }
        >
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Motion Triggers */}
              <Button
                variant="secondary"
                size="sm"
                loading={scenarioPending === 'motion_row1'}
                onClick={() => handleTriggerScenario('motion_row1')}
                className="min-h-[44px]"
              >
                <Play className="h-3.5 w-3.5 mr-1" />
                Motion: Row 1
              </Button>

              <Button
                variant="secondary"
                size="sm"
                loading={scenarioPending === 'motion_row2'}
                onClick={() => handleTriggerScenario('motion_row2')}
                className="min-h-[44px]"
              >
                <Play className="h-3.5 w-3.5 mr-1" />
                Motion: Row 2
              </Button>

              <Button
                variant="secondary"
                size="sm"
                loading={scenarioPending === 'motion_row3'}
                onClick={() => handleTriggerScenario('motion_row3')}
                className="min-h-[44px]"
              >
                <Play className="h-3.5 w-3.5 mr-1" />
                Motion: Row 3
              </Button>

              <div className="h-5 w-px bg-line hidden sm:block mx-1" />

              {/* LDR Lighting Environment Triggers */}
              <Button
                variant="secondary"
                size="sm"
                loading={scenarioPending === 'dark'}
                onClick={() => handleTriggerScenario('dark')}
                className="min-h-[44px]"
              >
                <Moon className="h-3.5 w-3.5 mr-1 text-warning" />
                Set Room Dark
              </Button>

              <Button
                variant="secondary"
                size="sm"
                loading={scenarioPending === 'bright'}
                onClick={() => handleTriggerScenario('bright')}
                className="min-h-[44px]"
              >
                <Sun className="h-3.5 w-3.5 mr-1 text-primary" />
                Set Room Bright
              </Button>

              <div className="h-5 w-px bg-line hidden sm:block mx-1" />

              {/* ESP32 Connect/Disconnect Toggle */}
              {isEsp32Connected ? (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={scenarioPending === 'disconnect'}
                  onClick={() => handleTriggerScenario('disconnect')}
                  className="text-error hover:bg-error/10 hover:border-error/30 min-h-[44px]"
                >
                  <WifiOff className="h-3.5 w-3.5 mr-1 text-error" />
                  Disconnect ESP32
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={scenarioPending === 'reconnect'}
                  onClick={() => handleTriggerScenario('reconnect')}
                  className="text-success hover:bg-success/10 hover:border-success/30 min-h-[44px]"
                >
                  <Wifi className="h-3.5 w-3.5 mr-1 text-success" />
                  Reconnect ESP32
                </Button>
              )}

              {/* Reset Simulator */}
              <Button
                variant="ghost"
                size="sm"
                loading={scenarioPending === 'reset'}
                onClick={() => handleTriggerScenario('reset')}
                className="text-muted hover:text-content ml-auto min-h-[44px]"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset Simulation State
              </Button>
            </div>

            <p className="text-xs text-muted pt-2 border-t border-line/60">
              Triggering motion simulates a PIR detection pulse on that row, resetting its 10-second activity timer.
              Dark/Bright toggles alter simulated LDR readings across the threshold to test automated illumination logic.
            </p>
          </div>
        </Card>
      )}

      {/* ─── MODAL: PER-DEVICE OVERRIDE DURATION PICKER ───────────────────── */}
      <Modal
        isOpen={isOverrideModalOpen}
        onClose={() => setIsOverrideModalOpen(false)}
        title={
          <div className="flex items-center gap-2">
            <Timer className="h-5 w-5 text-primary" />
            <span>Override {overrideModalDevice?.name}</span>
          </div>
        }
        description={`Set temporary ${overrideModalTargetState ? 'ON' : 'OFF'} override while system is in Automatic mode.`}
      >
        <div className="space-y-4 pt-2">
          <div className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between text-xs">
            <span className="text-muted">Target State:</span>
            <Badge variant={overrideModalTargetState ? 'success' : 'neutral'} size="sm">
              FORCE {overrideModalTargetState ? 'ON' : 'OFF'}
            </Badge>
          </div>

          <p className="text-xs font-semibold text-content uppercase tracking-wider">
            Select Override Duration:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={`duration-${opt.value ?? 'none'}`}
                type="button"
                onClick={() => setOverrideSelectedDuration(opt.value)}
                className={cn(
                  'p-3 rounded-xl border text-left transition-all min-h-[44px] flex flex-col justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  overrideSelectedDuration === opt.value
                    ? 'border-primary bg-primary/10 text-primary shadow-sm font-semibold'
                    : 'border-line bg-card hover:bg-surface text-content'
                )}
              >
                <div className="text-sm font-bold flex items-center justify-between">
                  <span>{opt.label}</span>
                  {overrideSelectedDuration === opt.value && (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  )}
                </div>
                <div className="text-[11px] text-muted mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          {overrideSelectedDuration === null && (
            <div className="p-2.5 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>Warning:</strong> Indefinite override will NOT expire automatically. You must click 'Return to Auto' to resume sensor automation for this row.
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-line">
            <Button
              variant="secondary"
              onClick={() => setIsOverrideModalOpen(false)}
              disabled={isOverrideSubmitting}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleApplyOverride}
              loading={isOverrideSubmitting}
              className="min-h-[44px]"
            >
              Apply Override
            </Button>
          </div>
        </div>
      </Modal>

      {/* ─── MODAL: ALL OFF GLOBAL SAFETY SHUTDOWN ─────────────────────────── */}
      <Modal
        isOpen={isAllOffOpen}
        onClose={() => setIsAllOffOpen(false)}
        title={
          <div className="flex items-center gap-2 text-error">
            <PowerOff className="h-5 w-5 text-error" />
            <span>Override All Devices to OFF</span>
          </div>
        }
        description="Immediately override all 3 ceiling fans and all 3 lights to OFF. Choose how long to hold them OFF:"
      >
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={`all-off-duration-${opt.value ?? 'none'}`}
                type="button"
                onClick={() => setAllOffDuration(opt.value)}
                className={cn(
                  'p-3 rounded-xl border text-left transition-all min-h-[44px] flex flex-col justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  allOffDuration === opt.value
                    ? 'border-error bg-error/10 text-error shadow-sm font-semibold'
                    : 'border-line bg-card hover:bg-surface text-content'
                )}
              >
                <div className="text-sm font-bold flex items-center justify-between">
                  <span>{opt.label}</span>
                  {allOffDuration === opt.value && (
                    <CheckCircle2 className="h-4 w-4 text-error shrink-0" />
                  )}
                </div>
                <div className="text-[11px] text-muted mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-error/10 border border-error/20 text-xs text-error flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              All 6 classroom circuits will be commanded OFF. After this duration, devices will return to automatic occupancy control.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-line">
            <Button
              variant="secondary"
              onClick={() => setIsAllOffOpen(false)}
              disabled={isAllOffSubmitting}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleApplyAllOff}
              loading={isAllOffSubmitting}
              className="min-h-[44px]"
            >
              Turn All OFF
            </Button>
          </div>
        </div>
      </Modal>

      {/* ─── CONFIRMATION DIALOG: MODE TRANSITION ─────────────────────────── */}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => {
          setIsConfirmOpen(false);
          setTargetMode(null);
        }}
        onConfirm={handleConfirmModeChange}
        loading={isSettingsSaving}
        title={
          targetMode === 'automatic'
            ? 'Restore Automatic Sensor Control?'
            : 'Switch to Manual Override Mode?'
        }
        description={
          targetMode === 'automatic'
            ? 'Automatic mode restores sensor-driven control. All active per-device overrides will be cleared immediately, and ceiling fans and lights will be governed strictly by PIR motion and ambient LDR lighting rules.'
            : 'Manual mode allows direct user control over all 6 classroom relays without duration timers. Automated motion and daylight rules will be suspended until Automatic mode is restored.'
        }
        confirmText={
          targetMode === 'automatic' ? 'Restore Automatic' : 'Enable Manual Control'
        }
        cancelText="Cancel"
        variant={targetMode === 'automatic' ? 'primary' : 'primary'}
      />
    </div>
  );
};

export default DeviceControl;
