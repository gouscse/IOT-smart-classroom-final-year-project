/**
 * frontend/src/pages/Settings.tsx
 * System Configuration, Threshold Calibration & Parameter Tuning.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 21 requirements:
 * - Grouped cards: Control, Energy, Data and connectivity, Data management
 * - Sticky "Save changes" bar shown ONLY when form is dirty
 * - Control: mode, motion timeout, LDR threshold, LDR dark direction, stale threshold
 * - Energy: tariff, 3 fan watts, 3 light watts (units, helper text, dynamic total load)
 * - Data and connectivity: Simulation/Hardware control, backend status, freshness, ESP32 guidance (use PC LAN IP, not localhost)
 * - Data management: "Reset energy history" with ConfirmDialog
 * - Client validation matching backend ranges, inline errors, success/failure toasts
 * - Tabular numbers (.num class) for numeric fields
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sliders,
  Zap,
  Activity,
  RotateCcw,
  Save,
  Undo2,
  Info,
  Radio,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { useConnection } from '@/hooks/useConnection';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Toast, ToastType } from '@/components/ui/Toast';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/services/api';
import type { SettingsUpdate, SystemMode, DataSource } from '@/types';

interface SettingsFormState {
  mode: SystemMode;
  motion_timeout_s: number;
  ldr_threshold: number;
  ldr_dark_when: 'below' | 'above';
  fan_temp_threshold: number;
  stale_threshold_s: number;
  tariff: number;
  fan1_w: number;
  fan2_w: number;
  fan3_w: number;
  light1_w: number;
  light2_w: number;
  light3_w: number;
  data_source: DataSource;
}

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

export const Settings: React.FC = () => {
  const { settings, isLoading, updateSettings, isSaving, refetch } = useSettings();
  const { dashboardData, isBackendUnreachable, refetch: refetchConnection } = useConnection();

  // Track only locally-edited overrides so external updates (e.g. ESP32 connect) sync cleanly
  const [formEdits, setFormEdits] = useState<Partial<SettingsFormState>>({});
  const [detectedServerIp, setDetectedServerIp] = useState<string | null>(null);

  // Data reset dialog
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    let active = true;
    api.getHealth()
      .then((h) => {
        if (active && h.server_ip) {
          setDetectedServerIp(h.server_ip);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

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

  const form = useMemo<SettingsFormState | null>(() => {
    if (!settings) return null;
    return {
      mode: settings.mode,
      motion_timeout_s: settings.motion_timeout_s,
      ldr_threshold: settings.ldr_threshold,
      ldr_dark_when: settings.ldr_dark_when,
      fan_temp_threshold: settings.fan_temp_threshold ?? 18.0,
      stale_threshold_s: settings.stale_threshold_s,
      tariff: settings.tariff,
      fan1_w: settings.fan1_w,
      fan2_w: settings.fan2_w,
      fan3_w: settings.fan3_w,
      light1_w: settings.light1_w,
      light2_w: settings.light2_w,
      light3_w: settings.light3_w,
      data_source: settings.data_source,
      ...formEdits,
    };
  }, [settings, formEdits]);

  const setForm = useCallback(
    (next: SettingsFormState) => {
      if (!settings) return;
      const diff: Partial<SettingsFormState> = {};
      (Object.keys(next) as (keyof SettingsFormState)[]).forEach((k) => {
        if (next[k] !== settings[k]) {
          (diff as Record<string, unknown>)[k] = next[k];
        }
      });
      setFormEdits(diff);
    },
    [settings]
  );

  // Determine if form has unsaved modifications
  const isDirty = useMemo(() => {
    if (!settings || !form) return false;
    return (
      form.mode !== settings.mode ||
      form.motion_timeout_s !== settings.motion_timeout_s ||
      form.ldr_threshold !== settings.ldr_threshold ||
      form.ldr_dark_when !== settings.ldr_dark_when ||
      form.fan_temp_threshold !== (settings.fan_temp_threshold ?? 18.0) ||
      form.stale_threshold_s !== settings.stale_threshold_s ||
      form.tariff !== settings.tariff ||
      form.fan1_w !== settings.fan1_w ||
      form.fan2_w !== settings.fan2_w ||
      form.fan3_w !== settings.fan3_w ||
      form.light1_w !== settings.light1_w ||
      form.light2_w !== settings.light2_w ||
      form.light3_w !== settings.light3_w ||
      form.data_source !== settings.data_source
    );
  }, [form, settings]);

  // Client validation matching backend Pydantic constraints
  const errors = useMemo(() => {
    if (!form) return {};
    const errs: Record<string, string> = {};

    if (form.motion_timeout_s < 3 || form.motion_timeout_s > 600) {
      errs.motion_timeout_s = 'Motion timeout must be between 3 and 600 seconds';
    }
    if (form.ldr_threshold < 0 || form.ldr_threshold > 4095) {
      errs.ldr_threshold = 'LDR threshold must be between 0 and 4095 ADC';
    }
    if (form.fan_temp_threshold < 10 || form.fan_temp_threshold > 45) {
      errs.fan_temp_threshold = 'Fan temperature threshold must be between 10.0 and 45.0 °C';
    }
    if (form.stale_threshold_s < 5 || form.stale_threshold_s > 300) {
      errs.stale_threshold_s = 'Stale threshold must be between 5 and 300 seconds';
    }
    if (form.tariff < 0 || form.tariff > 100) {
      errs.tariff = 'Tariff must be between 0.0 and 100.0 INR/kWh';
    }
    if (form.fan1_w < 0 || form.fan1_w > 2000) errs.fan1_w = 'Must be between 0 and 2000 W';
    if (form.fan2_w < 0 || form.fan2_w > 2000) errs.fan2_w = 'Must be between 0 and 2000 W';
    if (form.fan3_w < 0 || form.fan3_w > 2000) errs.fan3_w = 'Must be between 0 and 2000 W';
    if (form.light1_w < 0 || form.light1_w > 2000) errs.light1_w = 'Must be between 0 and 2000 W';
    if (form.light2_w < 0 || form.light2_w > 2000) errs.light2_w = 'Must be between 0 and 2000 W';
    if (form.light3_w < 0 || form.light3_w > 2000) errs.light3_w = 'Must be between 0 and 2000 W';

    return errs;
  }, [form]);

  const hasErrors = Object.keys(errors).length > 0;

  // Revert form state back to last synced server settings
  const handleDiscardChanges = () => {
    if (!settings) return;
    setFormEdits({});
    addToast('info', 'Changes Discarded', 'Restored settings to current database state.');
  };

  // Submit changes to backend
  const handleSaveChanges = async () => {
    if (!form || hasErrors || isSaving) return;
    try {
      const updates: SettingsUpdate = {
        mode: form.mode,
        motion_timeout_s: form.motion_timeout_s,
        ldr_threshold: form.ldr_threshold,
        ldr_dark_when: form.ldr_dark_when,
        fan_temp_threshold: form.fan_temp_threshold,
        stale_threshold_s: form.stale_threshold_s,
        tariff: form.tariff,
        fan1_w: form.fan1_w,
        fan2_w: form.fan2_w,
        fan3_w: form.fan3_w,
        light1_w: form.light1_w,
        light2_w: form.light2_w,
        light3_w: form.light3_w,
        data_source: form.data_source,
      };

      await updateSettings(updates);
      setFormEdits({});
      await Promise.all([refetch(), refetchConnection()]);

      addToast(
        'success',
        'Settings Saved Successfully',
        'System parameters and thresholds have been persisted to SQLite database.'
      );
    } catch (err: any) {
      addToast(
        'error',
        'Failed to Save Settings',
        err.message || 'Validation error or network failure while updating settings.'
      );
    }
  };

  // Confirm Reset Energy Records
  const handleResetEnergy = async () => {
    try {
      setIsResetting(true);
      await api.resetEnergy();
      await refetchConnection();
      addToast(
        'success',
        'Energy History Cleared',
        'Accumulated energy records and cost tallies have been reset to zero.'
      );
    } catch (err: any) {
      addToast('error', 'Reset Failed', err.message || 'Unable to reset energy records.');
    } finally {
      setIsResetting(false);
      setIsResetConfirmOpen(false);
    }
  };

  // Dynamic calculated total connected load
  const totalLoadW = useMemo(() => {
    if (!form) return 279;
    return (
      (form.fan1_w || 0) +
      (form.fan2_w || 0) +
      (form.fan3_w || 0) +
      (form.light1_w || 0) +
      (form.light2_w || 0) +
      (form.light3_w || 0)
    );
  }, [form]);

  if (isLoading && !form) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!form) return null;

  return (
    <div className="space-y-6 pb-24 animate-in fade-in-0 duration-subtle">
      {/* ─── TOAST NOTIFICATIONS ─────────────────────────────────────────── */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none">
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

      {/* ─── PAGE HEADER ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              System Settings & Calibration
            </h1>
            <Badge variant="neutral" size="sm">
              Configuration Panel
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Fine-tune automation thresholds, appliance wattages, electricity tariffs, and microcontroller integration
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Reload Settings
          </Button>
        </div>
      </div>

      {/* ─── GROUP 1: AUTOMATION & CONTROL SETTINGS ──────────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Automation & Sensor Control Rules"
        description="PIR motion timeouts, ambient LDR light threshold calibration, and stale timeouts"
        headerAction={
          <Badge variant="neutral" size="sm">
            Core Engine Logic
          </Badge>
        }
      >
        <div className="space-y-5 pt-2">
          {/* Operating Mode Selector */}
          <div className="p-4 rounded-xl border border-line bg-surface/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-content flex items-center gap-2">
                <Sliders className="h-4 w-4 text-primary" />
                Default System Operating Mode
              </p>
              <p className="text-xs text-muted mt-0.5">
                Automatic evaluates PIR and LDR rules. Manual allows direct user relay override.
              </p>
            </div>

            <SegmentedControl
              size="sm"
              value={form.mode}
              onChange={(v) => setForm({ ...form, mode: v as SystemMode })}
              options={[
                { value: 'automatic', label: 'Automatic (Rule-driven)' },
                { value: 'manual', label: 'Manual (Override)' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Motion Timeout */}
            <NumberField
              label="Motion Inactivity Timeout (s)"
              unit="sec"
              min={3}
              max={600}
              step={1}
              value={form.motion_timeout_s}
              onChange={(val) => setForm({ ...form, motion_timeout_s: Math.round(val) })}
              error={errors.motion_timeout_s}
              helperText="Hold delay in Simulation & /api/sensors (3–600s). ESP32 slide firmware uses 10s HIGH confirm -> immediate OFF on LOW."
            />

            {/* Fan Temperature Threshold */}
            <NumberField
              label="Fan Temp Activation Threshold"
              unit="°C"
              min={10}
              max={45}
              step={0.5}
              value={form.fan_temp_threshold}
              onChange={(val) => setForm({ ...form, fan_temp_threshold: val })}
              error={errors.fan_temp_threshold}
              helperText="Fans activate automatically when motion confirmed AND indoor temp >= threshold. Default: 18.0 °C."
            />

            {/* Stale Telemetry Threshold */}
            <NumberField
              label="Stream Stale Threshold (s)"
              unit="sec"
              min={5}
              max={300}
              step={1}
              value={form.stale_threshold_s}
              onChange={(val) => setForm({ ...form, stale_threshold_s: Math.round(val) })}
              error={errors.stale_threshold_s}
              helperText="Grace period before missing telemetry stream is flagged as STALE. Allowed: 5–300s. Default: 15s."
            />
          </div>

          {/* LDR Threshold and Direction Configuration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-line/60">
            {/* LDR Threshold */}
            <NumberField
              label="LDR Darkness Threshold (ADC)"
              unit="raw"
              min={0}
              max={4095}
              step={10}
              value={form.ldr_threshold}
              onChange={(val) => setForm({ ...form, ldr_threshold: Math.round(val) })}
              error={errors.ldr_threshold}
              helperText="12-bit ADC threshold separating daylight from room darkness. Allowed: 0–4095. Default: 2000."
            />

            {/* LDR Dark When Direction */}
            <Select
              label="LDR Darkness Direction"
              value={form.ldr_dark_when}
              onChange={(val) => setForm({ ...form, ldr_dark_when: val as 'below' | 'above' })}
              options={[
                { value: 'below', label: 'Dark when reading is BELOW threshold (<)' },
                { value: 'above', label: 'Dark when reading is ABOVE threshold (>)' },
              ]}
              helperText="Select 'below' if photoresistor resistance drops with light (typical pull-up divider)."
            />
          </div>
        </div>
      </Card>

      {/* ─── GROUP 2: ENERGY & APPLIANCE RATINGS ─────────────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Energy Accounting & Appliance Wattages"
        description="Electricity tariff and rated power consumption for each ceiling fan and light circuit"
        headerAction={
          <span className="text-xs font-semibold text-muted font-mono bg-surface px-2.5 py-1 rounded-md border border-line">
            Total Load: {totalLoadW} W
          </span>
        }
      >
        <div className="space-y-5 pt-2">
          {/* Electricity Tariff */}
          <div className="p-4 rounded-xl border border-line bg-surface/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="max-w-md">
              <p className="text-sm font-bold text-content flex items-center gap-2">
                <Zap className="h-4 w-4 text-warning" />
                Electricity Tariff Rate
              </p>
              <p className="text-xs text-muted mt-0.5">
                Cost per kilowatt-hour (kWh) applied to compute all financial cost metrics and savings estimates.
              </p>
            </div>

            <div className="w-full sm:w-56">
              <NumberField
                unit="₹ / kWh"
                min={0}
                max={100}
                step={0.5}
                value={form.tariff}
                onChange={(val) => setForm({ ...form, tariff: val })}
                error={errors.tariff}
                helperText="Allowed: 0.0–100.0 INR/kWh. Default: ₹8.00."
              />
            </div>
          </div>

          {/* 3 Ceiling Fans Wattages */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-3 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-accent" />
              Ceiling Fans Rated Power (Watts)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <NumberField
                label="Fan 1 (Row 1 · GPIO 25)"
                unit="Watts"
                min={0}
                max={2000}
                step={1}
                value={form.fan1_w}
                onChange={(val) => setForm({ ...form, fan1_w: val })}
                error={errors.fan1_w}
                helperText="Row 1 fan circuit load. Default: 75 W."
              />

              <NumberField
                label="Fan 2 (Row 2 · GPIO 26)"
                unit="Watts"
                min={0}
                max={2000}
                step={1}
                value={form.fan2_w}
                onChange={(val) => setForm({ ...form, fan2_w: val })}
                error={errors.fan2_w}
                helperText="Row 2 fan circuit load. Default: 75 W."
              />

              <NumberField
                label="Fan 3 (Row 3 · GPIO 33)"
                unit="Watts"
                min={0}
                max={2000}
                step={1}
                value={form.fan3_w}
                onChange={(val) => setForm({ ...form, fan3_w: val })}
                error={errors.fan3_w}
                helperText="Row 3 fan circuit load. Default: 75 W."
              />
            </div>
          </div>

          {/* 3 Ceiling Lights Wattages */}
          <div className="pt-2 border-t border-line/60">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-3 flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-warning" />
              Ceiling Lights Rated Power (Watts)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <NumberField
                label="Light 1 (Row 1 · GPIO 17)"
                unit="Watts"
                min={0}
                max={2000}
                step={1}
                value={form.light1_w}
                onChange={(val) => setForm({ ...form, light1_w: val })}
                error={errors.light1_w}
                helperText="Row 1 LED luminaire load. Default: 18 W."
              />

              <NumberField
                label="Light 2 (Row 2 · GPIO 18)"
                unit="Watts"
                min={0}
                max={2000}
                step={1}
                value={form.light2_w}
                onChange={(val) => setForm({ ...form, light2_w: val })}
                error={errors.light2_w}
                helperText="Row 2 LED luminaire load. Default: 18 W."
              />

              <NumberField
                label="Light 3 (Row 3 · GPIO 19)"
                unit="Watts"
                min={0}
                max={2000}
                step={1}
                value={form.light3_w}
                onChange={(val) => setForm({ ...form, light3_w: val })}
                error={errors.light3_w}
                helperText="Row 3 LED luminaire load. Default: 18 W."
              />
            </div>
          </div>
        </div>
      </Card>

      {/* ─── GROUP 3: DATA SOURCE & CONNECTIVITY GUIDANCE ────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Data Ingestion & Connectivity Protocol"
        description="Select active telemetry stream source and inspect microcontroller configuration guidelines"
      >
        <div className="space-y-5 pt-2">
          {/* Data Source Selector */}
          <div className="p-4 rounded-xl border border-line bg-surface/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-content flex items-center gap-2">
                <Radio className="h-4 w-4 text-primary" />
                Active Telemetry Source
              </p>
              <p className="text-xs text-muted mt-0.5">
                Switch between autonomous local simulation engine and live ESP32 hardware stream.
              </p>
            </div>

            <SegmentedControl
              size="sm"
              value={form.data_source}
              onChange={(v) => setForm({ ...form, data_source: v as DataSource })}
              options={[
                { value: 'simulation', label: 'Simulation (Autonomous)' },
                { value: 'hardware', label: 'Hardware (ESP32 Live)' },
              ]}
            />
          </div>

          {/* Node Health Status Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-line bg-card flex items-center justify-between">
              <span className="text-muted">Backend Server:</span>
              <Badge variant={isBackendUnreachable ? 'error' : 'success'} size="sm">
                {isBackendUnreachable ? 'Unreachable' : 'Operational (Port 8000)'}
              </Badge>
            </div>

            <div className="p-3 rounded-lg border border-line bg-card flex items-center justify-between">
              <span className="text-muted">ESP32 Hardware:</span>
              <Badge
                variant={
                  dashboardData?.connection.esp32_details?.state === 'connected' ||
                  (dashboardData?.connection.data_source === 'hardware' &&
                    dashboardData?.connection.esp32 === 'connected')
                    ? 'success'
                    : form.data_source === 'simulation'
                    ? 'info'
                    : 'neutral'
                }
                size="sm"
              >
                {dashboardData?.connection.esp32_details?.state === 'connected' ||
                (dashboardData?.connection.data_source === 'hardware' &&
                  dashboardData?.connection.esp32 === 'connected')
                  ? 'Connected'
                  : form.data_source === 'simulation'
                  ? 'Simulated'
                  : 'Awaiting Stream'}
              </Badge>
            </div>

            <div className="p-3 rounded-lg border border-line bg-card flex items-center justify-between">
              <span className="text-muted">Active Pipeline:</span>
              <Badge
                variant={form.data_source === 'simulation' ? 'info' : 'success'}
                size="sm"
              >
                {form.data_source === 'simulation' ? 'SIMULATION MODE' : 'HARDWARE MODE'}
              </Badge>
            </div>
          </div>

          {/* ESP32 LAN IP Guidance Callout Box */}
          <div className="p-4 rounded-xl border border-primary/30 bg-primary/[0.03] space-y-2.5">
            <div className="flex items-center gap-2 text-primary font-bold text-sm">
              <Info className="h-4 w-4" />
              <span>Critical ESP32 Wi-Fi Configuration Guidance</span>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              When compiling and flashing your ESP32 board with <code className="text-content font-bold">esp32/example_firmware.ino</code>,
              you <strong>MUST</strong> configure the backend endpoint using your host machine's{' '}
              <strong className="text-content">local Wi-Fi LAN IP address</strong> (e.g.,{' '}
              <code className="text-primary font-mono font-bold">
                http://{detectedServerIp || '<YOUR_PC_LAN_IP>'}:8000/api/v1/devices/classroom-esp32-01/telemetry
              </code>),{' '}
              <strong className="text-error">NEVER</strong> <code className="line-through text-error">http://localhost:8000</code> or{' '}
              <code className="line-through text-error">http://127.0.0.1:8000</code>.
            </p>

            <div className="p-3 rounded-lg bg-surface border border-line font-mono text-xs text-content space-y-1">
              <p className="text-muted text-[11px]">// Firmware snippet: esp32/example_firmware.ino</p>
              <p>const char* WIFI_SSID = "Your_Campus_WiFi_SSID";</p>
              <p>const char* WIFI_PASS = "Your_WiFi_Password";</p>
              <p className="text-primary font-bold">
                const char* SERVER_IP = "{detectedServerIp || '<YOUR_PC_LAN_IP>'}";
              </p>
              <p className="text-muted text-[11px]">
                // Telemetry endpoint: http://{detectedServerIp || '<YOUR_PC_LAN_IP>'}:8000/api/v1/devices/classroom-esp32-01/telemetry
              </p>
            </div>

            <p className="text-[11px] text-muted">
              Reason: The ESP32 runs as an independent network device on your router. Inside its firmware, <em>localhost</em> refers to the ESP32 itself, not your PC running the FastAPI server.
            </p>
          </div>
        </div>
      </Card>

      {/* ─── GROUP 4: DATA MANAGEMENT & RESET ────────────────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Data Retention & Maintenance"
        description="Clear historical energy interval logs to prepare for new laboratory experiments or demonstration runs"
      >
        <div className="p-4 rounded-xl border border-error/20 bg-error/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-content flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-error" />
              Reset Energy Consumption History
            </p>
            <p className="text-xs text-muted leading-relaxed max-w-xl">
              Permanently deletes all persisted <code className="text-content">EnergyRecord</code> rows from SQLite and resets today's kWh and cost estimates back to zero.
              Device states, telemetry readings, and settings remain untouched.
            </p>
          </div>

          <Button
            variant="danger"
            size="sm"
            onClick={() => setIsResetConfirmOpen(true)}
            className="shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Reset Energy History
          </Button>
        </div>
      </Card>

      {/* ─── STICKY "SAVE CHANGES" FLOATING BAR (SHOWN ONLY WHEN DIRTY) ───── */}
      {isDirty && (
        <aside
          role="region"
          aria-label="Unsaved settings changes banner"
          className="fixed bottom-16 lg:bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-md border-t border-line shadow-2xl py-3.5 px-4 sm:px-6 animate-in slide-in-from-bottom-4 duration-subtle"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-2.5 w-2.5 rounded-full bg-warning animate-pulse" />
              <div>
                <p className="text-sm font-bold text-content">
                  You have unsaved changes across settings
                </p>
                <p className="text-xs text-muted">
                  {hasErrors ? (
                    <span className="text-error font-medium">
                      Please resolve highlighted validation errors before saving.
                    </span>
                  ) : (
                    'Click Save Changes to apply new thresholds and wattages.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDiscardChanges}
                disabled={isSaving}
              >
                <Undo2 className="h-3.5 w-3.5 mr-1" />
                Discard Changes
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveChanges}
                loading={isSaving}
                disabled={hasErrors || isSaving}
              >
                <Save className="h-3.5 w-3.5 mr-1" />
                Save Changes
              </Button>
            </div>
          </div>
        </aside>
      )}

      {/* ─── RESET CONFIRMATION DIALOG ────────────────────────────────────── */}
      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={handleResetEnergy}
        loading={isResetting}
        title="Reset Energy Consumption Logs?"
        description="Are you sure you want to delete all historical EnergyRecord rows from SQLite? This cannot be undone. Accumulated energy and cost calculations will restart from zero."
        confirmText="Reset Records"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
};

export default Settings;
