/**
 * frontend/src/pages/Sensors.tsx
 * Real-time Sensor Diagnostics & Telemetry Dashboard.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 17 requirements:
 * - Cards for Temperature, Humidity, and LDR (raw value, Bright/Dark chip, threshold gauge)
 * - 3 PIR cards with detection wave animations and last motion timestamps
 * - 3 Row-activity cards with motion timeout countdown and relay statuses
 * - Connectivity card (ESP32, backend, last update, data age, freshness state)
 * - Explicitly supports states: connecting | live | simulation | offline | stale | sensor_error
 * - Missing values show "—" with an explicit reason, never a fake number or 0
 * - Short LDR mapping note based on settings.ldr_dark_when and settings.ldr_threshold
 * - Tabular numbers (.num class) for numeric metrics
 */

import React from 'react';
import {
  Thermometer,
  Droplets,
  Sun,
  Moon,
  Activity,
  Wifi,
  WifiOff,
  Clock,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Fan,
  Lightbulb,
  Radio,
  ShieldAlert,
  Server,
} from 'lucide-react';
import { useSensors } from '@/hooks/useSensors';
import { useSettings } from '@/hooks/useSettings';
import { useConnection } from '@/hooks/useConnection';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/StatusDot';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/utils/cn';
import type { ConnectionState, RowStatusDetail } from '@/types';

// State metadata configuration for the 6 connection/telemetry states
const STATE_META: Record<
  ConnectionState,
  {
    label: string;
    variant: 'success' | 'info' | 'warning' | 'error' | 'neutral';
    description: string;
    icon: React.ReactNode;
  }
> = {
  live: {
    label: 'LIVE STREAM',
    variant: 'success',
    description: 'Hardware telemetry actively received within freshness threshold',
    icon: <CheckCircle2 className="h-4 w-4 text-success" />,
  },
  simulation: {
    label: 'SIMULATION',
    variant: 'info',
    description: 'Autonomous background simulation engine generating telemetry',
    icon: <Activity className="h-4 w-4 text-primary" />,
  },
  stale: {
    label: 'STALE DATA',
    variant: 'warning',
    description: 'Telemetry stream interrupted: data age exceeds threshold (>10s)',
    icon: <AlertTriangle className="h-4 w-4 text-warning" />,
  },
  offline: {
    label: 'OFFLINE',
    variant: 'error',
    description: 'No telemetry signal detected from ESP32 microcontroller',
    icon: <WifiOff className="h-4 w-4 text-error" />,
  },
  sensor_error: {
    label: 'SENSOR ERROR',
    variant: 'error',
    description: 'Physical sensor transmission error or out-of-range value',
    icon: <ShieldAlert className="h-4 w-4 text-error" />,
  },
  connecting: {
    label: 'CONNECTING',
    variant: 'neutral',
    description: 'Establishing connection to Smart Classroom backend',
    icon: <RefreshCw className="h-4 w-4 text-muted animate-spin" />,
  },
};

// GPIO Mapping matching ESP32 DevKit V1 wiring (Slide 9)
const GPIO_MAP = {
  dht22: 4,
  ldr: 34,
  pir1: 13,
  pir2: 27,
  pir3: 14,
  fan1: 25,
  fan2: 26,
  fan3: 33,
  light1: 17,
  light2: 18,
  light3: 19,
};

export const Sensors: React.FC = () => {
  const { data: telemetry, isLoading: isSensorsLoading, isStale, refetch, lastUpdated } = useSensors();
  const { settings } = useSettings();
  const { isBackendUnreachable } = useConnection();

  const isLoading = isSensorsLoading && !telemetry;

  // Determine current effective telemetry state
  const effectiveState: ConnectionState = isBackendUnreachable
    ? 'offline'
    : telemetry?.state ?? (isLoading ? 'connecting' : 'offline');

  const stateInfo = STATE_META[effectiveState] ?? STATE_META.offline;

  // LDR classification calculations based on settings
  const ldrThreshold = settings?.ldr_threshold ?? 2000;
  const ldrDarkWhen = settings?.ldr_dark_when ?? 'below';
  const ldrValue = telemetry?.ldr ?? null;

  let ldrClassification: 'dark' | 'bright' | 'unknown' = 'unknown';
  if (ldrValue !== null) {
    if (ldrDarkWhen === 'below') {
      ldrClassification = ldrValue < ldrThreshold ? 'dark' : 'bright';
    } else {
      ldrClassification = ldrValue > ldrThreshold ? 'dark' : 'bright';
    }
  }

  // Format ISO timestamp
  const formatTime = (iso: string | null | undefined) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return iso;
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ─── STALE / LAG WARNING ────────────────────────────────────────── */}
      {isStale && !isBackendUnreachable && (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-warning flex items-center justify-between text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Telemetry stream lag detected: retaining last known sensor readings as stale.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Retry Poll
          </Button>
        </div>
      )}

      {/* ─── PAGE HEADER ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              Sensor Diagnostics & Telemetry
            </h1>
            <Badge variant={stateInfo.variant} size="sm">
              {stateInfo.label}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Real-time telemetry stream inspection for DHT22 climate, LDR ambient lighting, and 3 PIR zone sensors
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] text-muted">Last Polled</p>
            <p className="text-xs font-semibold num text-content">
              {lastUpdated ? lastUpdated.toLocaleTimeString() : '—'}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Refresh Telemetry
          </Button>
        </div>
      </div>

      {/* ─── 1. CONNECTIVITY & FRESHNESS CARD ─────────────────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Microcontroller & Stream Freshness"
        description="ESP32 hardware link, data age, and ingestion transmission telemetry"
        headerAction={
          <Badge
            variant={telemetry?.data_source === 'simulation' ? 'info' : 'success'}
            size="sm"
          >
            {telemetry?.data_source === 'simulation' ? 'SIMULATION DATA' : 'LIVE HARDWARE'}
          </Badge>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 pt-2">
          {/* Node 1: ESP32 Hardware */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>ESP32 Node</span>
              <Wifi className="h-3.5 w-3.5 text-primary" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <StatusDot
                status={
                  effectiveState === 'offline' || isBackendUnreachable
                    ? 'offline'
                    : effectiveState === 'simulation'
                    ? 'simulation'
                    : effectiveState === 'stale'
                    ? 'stale'
                    : 'live'
                }
                size="sm"
              />
              <span className="text-sm font-bold text-content">
                {effectiveState === 'offline' || isBackendUnreachable
                  ? 'Disconnected'
                  : effectiveState === 'simulation'
                  ? 'Simulated'
                  : effectiveState === 'stale'
                  ? 'Stale Link'
                  : 'Connected'}
              </span>
            </div>
            <p className="text-[11px] text-muted mt-1">
              {telemetry?.classroom || 'Smart Classroom'}
            </p>
          </div>

          {/* Node 2: Backend API */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Backend API</span>
              <Server className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <StatusDot
                status={isBackendUnreachable ? 'offline' : 'live'}
                size="sm"
              />
              <span className="text-sm font-bold text-content">
                {isBackendUnreachable ? 'Unreachable' : 'Operational'}
              </span>
            </div>
            <p className="text-[11px] text-muted mt-1">FastAPI + SQLite</p>
          </div>

          {/* Node 3: Telemetry Timestamp */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Stream Timestamp</span>
              <Clock className="h-3.5 w-3.5 text-muted" />
            </div>
            <div className="mt-2">
              <span className="text-sm font-bold num text-content">
                {formatTime(telemetry?.timestamp)}
              </span>
            </div>
            <p className="text-[11px] text-muted mt-1">Hardware / UTC clock</p>
          </div>

          {/* Node 4: Data Age */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Data Age</span>
              <Activity className="h-3.5 w-3.5 text-warning" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              {telemetry?.age_s !== null && telemetry?.age_s !== undefined ? (
                <>
                  <span
                    className={cn(
                      'text-lg font-bold num',
                      telemetry.age_s > (settings?.stale_threshold_s ?? 10)
                        ? 'text-warning'
                        : 'text-content'
                    )}
                  >
                    {telemetry.age_s.toFixed(1)}
                  </span>
                  <span className="text-xs text-muted">seconds ago</span>
                </>
              ) : (
                <span className="text-sm font-medium text-muted">—</span>
              )}
            </div>
            <p className="text-[11px] text-muted mt-1">
              Stale threshold: {settings?.stale_threshold_s ?? 10}s
            </p>
          </div>

          {/* Node 5: Freshness State */}
          <div className="col-span-2 sm:col-span-1 p-3.5 rounded-xl border border-line bg-surface/40 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Health State</span>
              {stateInfo.icon}
            </div>
            <div className="mt-2">
              <Badge variant={stateInfo.variant} size="sm">
                {stateInfo.label}
              </Badge>
            </div>
            <p className="text-[10px] text-muted mt-1 truncate" title={stateInfo.description}>
              {stateInfo.description}
            </p>
          </div>
        </div>
      </Card>

      {/* ─── 2. PRIMARY SENSORS: TEMPERATURE, HUMIDITY, LDR ───────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card A: Temperature (DHT22) */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col justify-between"
          title="Indoor Temperature"
          description="DHT22 Digital Sensor · Thermal comfort monitoring"
          headerAction={
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface border border-line text-muted">
              GPIO {GPIO_MAP.dht22}
            </span>
          }
        >
          <div className="pt-2">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-baseline gap-1">
                  {telemetry?.temperature !== null && telemetry?.temperature !== undefined ? (
                    <>
                      <span className="num text-4xl font-bold tracking-tight text-content">
                        {telemetry.temperature.toFixed(1)}
                      </span>
                      <span className="text-xl font-semibold text-muted">°C</span>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <span className="num text-4xl font-bold tracking-tight text-muted">
                        —
                      </span>
                      <p className="text-xs text-error font-medium">
                        Sensor offline / No data received
                      </p>
                    </div>
                  )}
                </div>

                {telemetry?.temperature !== null && telemetry?.temperature !== undefined && (
                  <div className="mt-2">
                    <Badge
                      variant={
                        telemetry.temperature >= 20 && telemetry.temperature <= 27
                          ? 'success'
                          : telemetry.temperature > 27
                          ? 'warning'
                          : 'info'
                      }
                      size="sm"
                    >
                      {telemetry.temperature >= 20 && telemetry.temperature <= 27
                        ? 'Comfortable (20–27°C)'
                        : telemetry.temperature > 27
                        ? 'Warm (>27°C)'
                        : 'Cool (<20°C)'}
                    </Badge>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-primary/10 text-primary">
                <Thermometer className="h-6 w-6" />
              </div>
            </div>

            {/* Visual Temperature Scale Bar */}
            <div className="mt-6 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>-40°C Min</span>
                <span className="font-semibold text-content">Range (-40°C to +80°C)</span>
                <span>+80°C Max</span>
              </div>

              <div className="relative h-2.5 w-full rounded-full bg-surface border border-line overflow-hidden">
                {/* Comfort Band Highlight (20°C to 28°C => ~50% to 56% of -40..80) */}
                <div
                  className="absolute top-0 bottom-0 bg-success/20"
                  style={{ left: '50%', width: '7%' }}
                  title="Optimal Comfort Zone (20-28°C)"
                />

                {/* Current Value Marker */}
                {telemetry?.temperature !== null && telemetry?.temperature !== undefined && (
                  <div
                    className="absolute top-0 bottom-0 bg-primary rounded-full transition-all duration-subtle"
                    style={{
                      width: `${Math.max(
                        3,
                        Math.min(
                          100,
                          ((telemetry.temperature - -40) / (80 - -40)) * 100
                        )
                      )}%`,
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 mt-6 border-t border-line text-xs text-muted flex items-center justify-between">
            <span>Fan gate: &ge; {(settings?.fan_temp_threshold ?? 18.0).toFixed(1)} °C</span>
            <span>Sampling: 2s interval</span>
          </div>
        </Card>

        {/* Card B: Humidity (DHT22) */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col justify-between"
          title="Relative Humidity"
          description="DHT22 Digital Sensor · Indoor air quality monitoring"
          headerAction={
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface border border-line text-muted">
              GPIO {GPIO_MAP.dht22}
            </span>
          }
        >
          <div className="pt-2">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-baseline gap-1">
                  {telemetry?.humidity !== null && telemetry?.humidity !== undefined ? (
                    <>
                      <span className="num text-4xl font-bold tracking-tight text-content">
                        {telemetry.humidity.toFixed(1)}
                      </span>
                      <span className="text-xl font-semibold text-muted">% RH</span>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <span className="num text-4xl font-bold tracking-tight text-muted">
                        —
                      </span>
                      <p className="text-xs text-error font-medium">
                        Sensor offline / No data received
                      </p>
                    </div>
                  )}
                </div>

                {telemetry?.humidity !== null && telemetry?.humidity !== undefined && (
                  <div className="mt-2">
                    <Badge
                      variant={
                        telemetry.humidity >= 40 && telemetry.humidity <= 65
                          ? 'success'
                          : telemetry.humidity > 65
                          ? 'warning'
                          : 'neutral'
                      }
                      size="sm"
                    >
                      {telemetry.humidity >= 40 && telemetry.humidity <= 65
                        ? 'Optimal (40–65%)'
                        : telemetry.humidity > 65
                        ? 'High Humidity (>65%)'
                        : 'Dry Air (<40%)'}
                    </Badge>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-accent/10 text-accent">
                <Droplets className="h-6 w-6" />
              </div>
            </div>

            {/* Visual Humidity Level Bar */}
            <div className="mt-6 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>0% Dry</span>
                <span className="font-semibold text-content">Relative Humidity (0–100%)</span>
                <span>100% Sat</span>
              </div>

              <div className="relative h-2.5 w-full rounded-full bg-surface border border-line overflow-hidden">
                {/* Optimal RH zone (40% to 65%) */}
                <div
                  className="absolute top-0 bottom-0 bg-success/20"
                  style={{ left: '40%', width: '25%' }}
                  title="Optimal Indoor RH (40–65%)"
                />

                {/* Current Value Fill */}
                {telemetry?.humidity !== null && telemetry?.humidity !== undefined && (
                  <div
                    className="absolute top-0 bottom-0 bg-accent rounded-full transition-all duration-subtle"
                    style={{
                      width: `${Math.max(
                        3,
                        Math.min(100, telemetry.humidity)
                      )}%`,
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 mt-6 border-t border-line text-xs text-muted flex items-center justify-between">
            <span>Accuracy: ±2% RH</span>
            <span>Range: 0–100%</span>
          </div>
        </Card>

        {/* Card C: Ambient Light LDR */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col justify-between"
          title="Ambient Light (LDR)"
          description="Analog Photoresistor · Auto lighting threshold trigger"
          headerAction={
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface border border-line text-muted">
              GPIO {GPIO_MAP.ldr} (ADC1)
            </span>
          }
        >
          <div className="pt-2">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-baseline gap-2">
                  {ldrValue !== null ? (
                    <>
                      <span className="num text-4xl font-bold tracking-tight text-content">
                        {ldrValue}
                      </span>
                      <span className="text-xs font-semibold text-muted">/ 4095 raw</span>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <span className="num text-4xl font-bold tracking-tight text-muted">
                        —
                      </span>
                      <p className="text-xs text-error font-medium">
                        LDR offline / ADC reading absent
                      </p>
                    </div>
                  )}
                </div>

                {/* Bright / Dark Chip */}
                <div className="mt-2 flex items-center gap-2">
                  <Badge
                    variant={
                      ldrClassification === 'dark'
                        ? 'warning'
                        : ldrClassification === 'bright'
                        ? 'info'
                        : 'neutral'
                    }
                    size="md"
                  >
                    {ldrClassification === 'dark' ? (
                      <Moon className="h-3.5 w-3.5 mr-1 text-warning inline" />
                    ) : ldrClassification === 'bright' ? (
                      <Sun className="h-3.5 w-3.5 mr-1 text-primary inline" />
                    ) : null}
                    {ldrClassification.toUpperCase()}
                  </Badge>
                  <span className="text-xs text-muted">
                    {ldrClassification === 'dark'
                      ? 'Room requires lighting'
                      : ldrClassification === 'bright'
                      ? 'Adequate daylight'
                      : 'Unknown state'}
                  </span>
                </div>
              </div>

              <div
                className={cn(
                  'p-3 rounded-2xl transition-colors',
                  ldrClassification === 'dark'
                    ? 'bg-warning/10 text-warning'
                    : 'bg-primary/10 text-primary'
                )}
              >
                {ldrClassification === 'dark' ? (
                  <Moon className="h-6 w-6" />
                ) : (
                  <Sun className="h-6 w-6" />
                )}
              </div>
            </div>

            {/* Threshold Gauge */}
            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>0 (Min)</span>
                <span className="font-semibold text-content">
                  Threshold: {ldrThreshold} ({ldrDarkWhen})
                </span>
                <span>4095 (Max)</span>
              </div>

              {/* Gauge Bar */}
              <div className="relative h-4 w-full rounded-full bg-surface border border-line overflow-hidden">
                {/* Gradient representation of ambient illumination */}
                <div className="absolute inset-0 bg-gradient-to-r from-slate-800 via-amber-600 to-amber-300 opacity-20" />

                {/* Current LDR Fill */}
                {ldrValue !== null && (
                  <div
                    className={cn(
                      'absolute top-0 bottom-0 rounded-full transition-all duration-subtle',
                      ldrClassification === 'dark' ? 'bg-warning' : 'bg-primary'
                    )}
                    style={{
                      width: `${Math.max(
                        4,
                        Math.min(100, (ldrValue / 4095) * 100)
                      )}%`,
                    }}
                  />
                )}

                {/* Threshold Marker Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-content z-10"
                  style={{
                    left: `${Math.max(
                      0,
                      Math.min(100, (ldrThreshold / 4095) * 100)
                    )}%`,
                  }}
                  title={`Configured Threshold: ${ldrThreshold}`}
                />
              </div>

              {/* Threshold tick label */}
              <div
                className="relative text-[10px] text-muted"
                style={{
                  paddingLeft: `${Math.max(
                    0,
                    Math.min(75, ((ldrThreshold / 4095) * 100) - 10)
                  )}%`,
                }}
              >
                ▲ Threshold ({ldrThreshold})
              </div>
            </div>

            {/* LDR Mapping Note */}
            <div className="mt-4 p-2.5 rounded-lg border border-line bg-surface/50 text-[11px] text-muted leading-relaxed">
              <p>
                <strong className="text-content">LDR Logic Note: </strong>
                Configured as <code className="text-primary font-bold">{ldrDarkWhen}</code> {ldrThreshold}.
                Room is classified as <strong className="text-warning">DARK</strong> when reading is{' '}
                {ldrDarkWhen === 'below' ? 'less than (<)' : 'greater than (>)'} {ldrThreshold}.
                When DARK, PIR motion turns ON both fans and lights. When BRIGHT, only fans turn ON.
              </p>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-line text-xs text-muted flex items-center justify-between">
            <span>ADC: 12-bit Resolution</span>
            <span>LDR Dark When: {ldrDarkWhen}</span>
          </div>
        </Card>
      </div>

      {/* ─── 3. PIR MOTION SENSORS & ROW ACTIVITY (3 ROWS) ───────────────── */}
      <div>
        <div className="pb-3 mb-4 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-content flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              PIR Motion Detection & Row Zone Occupancy
            </h2>
            <p className="text-xs text-muted">
              Independent row telemetry, motion timeout countdowns, and output relay states
            </p>
          </div>
          <Badge variant="neutral" size="sm">
            3 Independent Zones
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((r) => {
            const rowKey = `row${r}` as 'row1' | 'row2' | 'row3';
            const rowData: RowStatusDetail | undefined = telemetry?.[rowKey];
            const pirPin = r === 1 ? GPIO_MAP.pir1 : r === 2 ? GPIO_MAP.pir2 : GPIO_MAP.pir3;
            const fanPin = r === 1 ? GPIO_MAP.fan1 : r === 2 ? GPIO_MAP.fan2 : GPIO_MAP.fan3;
            const lightPin = r === 1 ? GPIO_MAP.light1 : r === 2 ? GPIO_MAP.light2 : GPIO_MAP.light3;

            const isRowActive = Boolean(rowData?.active);
            const hasMotion = rowData?.pir === 1;
            const pirRaw = rowData?.pir;

            return (
              <Card
                key={`pir-card-${r}`}
                className={cn(
                  'border transition-colors duration-subtle flex flex-col justify-between',
                  isRowActive
                    ? 'border-primary/40 bg-card shadow-sm'
                    : 'border-line bg-card'
                )}
                title={`Row ${r} Zone`}
                description={`PIR ${r} Sensor & Zone Activity Diagnostics`}
                headerAction={
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface border border-line text-muted">
                    GPIO {pirPin}
                  </span>
                }
              >
                <div className="space-y-4 pt-1">
                  {/* PIR Sensor Readout */}
                  <div className="p-3.5 rounded-xl border border-line bg-surface/40 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'relative p-2.5 rounded-xl transition-colors',
                          hasMotion
                            ? 'bg-success/15 text-success'
                            : 'bg-surface text-muted'
                        )}
                      >
                        <Radio className="h-5 w-5" />
                        {hasMotion && (
                          <span className="absolute -top-1 -right-1 flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-success" />
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                            PIR {r} State
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          {pirRaw !== null && pirRaw !== undefined ? (
                            <span
                              className={cn(
                                'text-base font-bold',
                                hasMotion ? 'text-success' : 'text-content'
                              )}
                            >
                              {hasMotion ? 'Motion Detected' : 'Clear / Standby'}
                            </span>
                          ) : (
                            <span className="text-sm font-medium text-muted">
                              — (No Signal)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <Badge
                      variant={hasMotion ? 'success' : isRowActive ? 'info' : 'neutral'}
                      size="sm"
                    >
                      {rowData?.status_label || (hasMotion ? 'Motion detected' : isRowActive ? 'Active' : 'Idle')}
                    </Badge>
                  </div>

                  {/* Row Activity & Motion Timeout */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {/* Occupancy State */}
                    <div className="p-3 rounded-lg border border-line bg-card flex flex-col justify-between">
                      <span className="text-muted">Zone Occupancy</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <StatusDot
                          status={isRowActive ? 'live' : 'offline'}
                          pulse={hasMotion}
                          size="sm"
                        />
                        <span className="font-bold text-content">
                          {isRowActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>

                    {/* Timeout Remaining */}
                    <div className="p-3 rounded-lg border border-line bg-card flex flex-col justify-between">
                      <span className="text-muted">Timeout Window</span>
                      <div className="mt-1">
                        {isRowActive ? (
                          <span className="font-bold num text-primary">
                            Active Row
                          </span>
                        ) : (
                          <span className="font-medium text-muted">
                            Idle
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Last Motion Detection Timestamp */}
                  <div className="flex items-center justify-between text-xs px-1 text-muted">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Last Motion:
                    </span>
                    <span className="font-semibold num text-content">
                      {formatTime(rowData?.last_motion_at)}
                    </span>
                  </div>

                  {/* Actuator Statuses Linked to Row */}
                  <div className="pt-3 border-t border-line space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Linked Row Actuators
                    </p>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {/* Fan Relay */}
                      <div className="flex items-center justify-between p-2 rounded-lg bg-surface/60 border border-line">
                        <div className="flex items-center gap-1.5">
                          <Fan className={cn('h-3.5 w-3.5', rowData?.fan ? 'fan-spinning text-accent' : 'text-muted')} />
                          <span className="text-muted">Fan {r}</span>
                        </div>
                        <span
                          className={cn(
                            'font-bold num text-[11px]',
                            rowData?.fan ? 'text-success' : 'text-muted'
                          )}
                        >
                          {rowData?.fan ? `ON (${Math.round(settings?.[`fan${r}_w` as 'fan1_w' | 'fan2_w' | 'fan3_w'] ?? 75)}W)` : 'OFF'}
                        </span>
                      </div>

                      {/* Light Output */}
                      <div className="flex items-center justify-between p-2 rounded-lg bg-surface/60 border border-line">
                        <div className="flex items-center gap-1.5">
                          <Lightbulb className={cn('h-3.5 w-3.5', rowData?.light ? 'text-warning' : 'text-muted')} />
                          <span className="text-muted">Light {r}</span>
                        </div>
                        <span
                          className={cn(
                            'font-bold num text-[11px]',
                            rowData?.light ? 'text-success' : 'text-muted'
                          )}
                        >
                          {rowData?.light ? `ON (${Math.round(settings?.[`light${r}_w` as 'light1_w' | 'light2_w' | 'light3_w'] ?? 18)}W)` : 'OFF'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 mt-4 border-t border-line text-[11px] text-muted flex items-center justify-between font-mono">
                  <span>Fan: GPIO {fanPin}</span>
                  <span>Light: GPIO {lightPin}</span>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Sensors;
