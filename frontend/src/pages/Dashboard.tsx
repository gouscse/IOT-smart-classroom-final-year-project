/**
 * frontend/src/pages/Dashboard.tsx
 * Consolidated real-time dashboard for Smart Classroom.
 * Adheres strictly to docs/PROJECT_CONTEXT.md:
 * - 9-metric grid (Row 1 larger, Est. badges, real status hints, no invented percentages)
 * - Left 2/3: 1-hour power trend (single blue line, area fade)
 * - Right 1/3: 3 compact row status items (fan/light/PIR dots, countdown timer)
 * - Skeleton, offline, stale, and empty states.
 */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import {
  Zap,
  Activity,
  IndianRupee,
  Leaf,
  Users,
  Fan,
  Lightbulb,
  Thermometer,
  Droplets,
  RefreshCw,
  Wifi,
  WifiOff,
  Clock,
  Sliders,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

import { useConnection } from '@/hooks/useConnection';
import { useSettings } from '@/hooks/useSettings';
import { TimeoutQuickControl } from '@/components/controls/TimeoutQuickControl';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/StatusDot';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tooltip } from '@/components/ui/Tooltip';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ClassroomMap } from '@/components/classroom/ClassroomMap';
import { RowDetailDrawer } from '@/components/classroom/RowDetailDrawer';
import { cn } from '@/utils/cn';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const {
    dashboardData,
    isLoading,
    isStale,
    isBackendUnreachable,
    refetch,
    lastUpdate,
  } = useConnection();

  const {
    settings,
    updateSettings,
    isSaving: isSettingsSaving,
    refetch: refetchSettings,
  } = useSettings();

  const [rowViewMode, setRowViewMode] = React.useState<'map' | 'cards'>('map');
  const [selectedDrawerRow, setSelectedDrawerRow] = React.useState<1 | 2 | 3 | null>(null);

  // Format last updated timestamp
  const formatTime = (date: Date | null) => {
    if (!date) return '—';
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };

  // ── SKELETON STATE ────────────────────────────────────────────────────────
  if (isLoading && !dashboardData) {
    return (
      <div className="space-y-6">
        {/* Header Skeleton */}
        <div className="space-y-2">
          <Skeleton className="h-8 w-3/4 max-w-lg" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
        </div>

        {/* 9 Metrics Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={`lg-${i}`} className="h-32 rounded-card" />
          ))}
          {[...Array(6)].map((_, i) => (
            <Skeleton key={`sm-${i}`} className="h-24 rounded-card" />
          ))}
        </div>

        {/* Chart & Rows Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="lg:col-span-2 h-80 rounded-card" />
          <Skeleton className="h-80 rounded-card" />
        </div>
      </div>
    );
  }

  // ── TOTAL BACKEND OFFLINE (NO CACHED DATA) ───────────────────────────────
  if (isBackendUnreachable && !dashboardData) {
    return (
      <div className="py-12">
        <ErrorState
          title="Backend Unreachable"
          message="Cannot connect to the Smart Classroom backend at http://localhost:8000. Please ensure the FastAPI server is running."
          onRetry={refetch}
        />
      </div>
    );
  }

  // ── EMPTY STATE ──────────────────────────────────────────────────────────
  if (!dashboardData) {
    return (
      <div className="py-12">
        <EmptyState
          title="No Classroom Data Available"
          description="Waiting for initial telemetry or simulation loop tick."
          action={
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Refresh Data
            </Button>
          }
        />
      </div>
    );
  }

  const { connection, mode, metrics, per_row, ldr, power_series_1h } = dashboardData;
  const isSimulation = connection.data_source === 'simulation';

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ── STALE / OFFLINE BANNER ────────────────────────────────────────── */}
      {isBackendUnreachable && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 rounded-card border border-error/30 bg-error/10 text-error text-xs md:text-sm font-medium"
        >
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Backend API unreachable. Displaying cached telemetry from {formatTime(lastUpdate)}. Data is marked STALE.
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={refetch} className="shrink-0">
            <RefreshCw className="h-3 w-3 mr-1" /> Retry
          </Button>
        </div>
      )}

      {/* ── SENSOR FAULT / HARDWARE DISCONNECTED BANNER ───────────────────── */}
      {(connection.state === 'stale' || connection.state === 'offline' || connection.state === 'sensor_error' || (!isSimulation && connection.esp32 === 'disconnected')) && !isBackendUnreachable && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 rounded-card border border-warning/40 bg-warning/10 text-warning text-xs md:text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            <span>
              <strong>Sensor fault: use manual override.</strong> Telemetry stream is {connection.state}. Sensor-driven automation may not respond to classroom conditions.
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/control')}
            className="shrink-0"
          >
            Go to Control
          </Button>
        </div>
      )}

      {isStale && !isBackendUnreachable && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 p-3 rounded-card border border-warning/30 bg-warning/10 text-warning text-xs font-medium"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Connection lagging. Retaining last confirmed telemetry values.</span>
          </div>
          <Button variant="ghost" size="sm" onClick={refetch} className="h-7 text-xs">
            Refresh
          </Button>
        </div>
      )}

      {/* ── 1. HEADER SECTION ────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-line">
        <div className="space-y-1">
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-content leading-tight">
            Smart Classroom of Kishkinda University — Energy Monitoring & Automatic Control
          </h2>
          <p className="text-xs md:text-sm text-muted">
            Autonomous three-zone occupancy sensing, daylight harvesting, and ≥18 °C fan control.
          </p>
        </div>

        {/* Badges for ESP32, Backend, mode, SIMULATION/LIVE, last update */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Data Source Badge */}
          <Badge
            variant={isSimulation ? 'info' : 'success'}
            size="md"
            pulse={connection.state === 'live' || connection.state === 'simulation'}
          >
            <Wifi className="h-3 w-3 mr-0.5" />
            {isSimulation ? 'SIMULATION' : 'LIVE'}
          </Badge>

          {/* Mode Badge */}
          <Badge variant={mode === 'automatic' ? 'neutral' : 'warning'} size="md">
            <Sliders className="h-3 w-3 mr-0.5" />
            {mode.toUpperCase()}
          </Badge>

          {/* ESP32 Status Badge */}
          <Badge
            variant={
              isSimulation
                ? connection.esp32_details?.state === 'connected'
                  ? 'success'
                  : connection.esp32 === 'disconnected'
                  ? 'error'
                  : 'info'
                : connection.esp32 === 'connected'
                ? 'success'
                : 'error'
            }
            size="md"
          >
            {isSimulation && connection.esp32_details?.state !== 'connected'
              ? connection.esp32 === 'disconnected'
                ? 'ESP32: Offline (Sim)'
                : 'ESP32: Simulated'
              : `ESP32: ${connection.esp32 === 'connected' ? 'Connected' : 'Offline'}`}
          </Badge>

          {/* Backend Status Badge */}
          <Badge
            variant={connection.backend === 'ok' ? 'success' : 'error'}
            size="md"
          >
            Backend: {connection.backend === 'ok' ? 'Online' : 'Unreachable'}
          </Badge>

          {/* Last Update */}
          <Tooltip content="Authoritative timestamp of last telemetry payload received">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted bg-surface px-2.5 py-1 rounded-full border border-line">
              <Clock className="h-3 w-3" />
              <span className="num tabular-nums">{formatTime(lastUpdate)}</span>
            </span>
          </Tooltip>

          {/* Manual Refresh */}
          <Button
            variant="ghost"
            size="sm"
            onClick={refetch}
            aria-label="Refresh dashboard metrics"
            className="h-7 w-7 p-0 rounded-lg text-muted hover:text-content"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* ── 2. 9-METRIC GRID (1/2/3 Cols) ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* ROW 1: PRIMARY LARGER METRICS (Power, Today kWh, Cost) */}
        {/* Metric 1: Current Power */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Current Power
                </span>
                <Badge variant="neutral" size="sm">Est.</Badge>
              </div>
              <div className="flex items-baseline gap-1.5 pt-1">
                <span className="num text-3xl md:text-4xl font-bold tracking-tight text-content tabular-nums">
                  {metrics.current_power_w.toFixed(1)}
                </span>
                <span className="text-sm font-semibold text-muted">W</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Zap className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
            Real-time classroom load (active devices)
          </p>
        </Card>

        {/* Metric 2: Today's Energy */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Today's Energy
                </span>
                <Badge variant="neutral" size="sm">Est.</Badge>
              </div>
              <div className="flex items-baseline gap-1.5 pt-1">
                <span className="num text-3xl md:text-4xl font-bold tracking-tight text-content tabular-nums">
                  {metrics.today_kwh.toFixed(3)}
                </span>
                <span className="text-sm font-semibold text-muted">kWh</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-chart-1/10 text-chart-1">
              <Activity className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-success" />
            Accumulated consumption since 00:00
          </p>
        </Card>

        {/* Metric 3: Estimated Cost */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Estimated Cost
                </span>
                <Badge variant="neutral" size="sm">Est.</Badge>
              </div>
              <div className="flex items-baseline gap-1 pt-1">
                <span className="text-xl md:text-2xl font-bold text-content">₹</span>
                <span className="num text-3xl md:text-4xl font-bold tracking-tight text-content tabular-nums">
                  {metrics.cost_inr.toFixed(2)}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-warning/10 text-warning">
              <IndianRupee className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Calculated at configured tariff: ₹{(settings?.tariff ?? 8.0).toFixed(2)} / kWh
          </p>
        </Card>

        {/* ROW 2 & 3: SECONDARY METRICS (Saved, Active Rows, Fans, Lights, Temp, Humidity) */}
        {/* Metric 4: Energy Saved */}
        <Card className="p-4 border-line bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-muted">Energy Saved</span>
                <Badge variant="neutral" size="sm">Est.</Badge>
              </div>
              <div className="flex items-baseline gap-1 pt-0.5">
                <span className="num text-2xl font-bold text-success tabular-nums">
                  {metrics.saved_kwh.toFixed(3)}
                </span>
                <span className="text-xs font-semibold text-muted">kWh</span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-success/10 text-success">
              <Leaf className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted truncate">
            vs.{' '}
            {Math.round(
              (settings?.fan1_w ?? 75) +
                (settings?.fan2_w ?? 75) +
                (settings?.fan3_w ?? 75) +
                (settings?.light1_w ?? 18) +
                (settings?.light2_w ?? 18) +
                (settings?.light3_w ?? 18)
            )}
            W baseline (08:00 - 17:00 window)
          </p>
        </Card>

        {/* Metric 5: Active Rows */}
        <Card className="p-4 border-line bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-muted">Occupied Rows</span>
              <div className="flex items-baseline gap-1 pt-0.5">
                <span className="num text-2xl font-bold text-content tabular-nums">
                  {metrics.active_rows}
                </span>
                <span className="text-xs font-medium text-muted">/ 3 rows</span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted truncate">
            {metrics.active_rows > 0
              ? `${metrics.active_rows} row${metrics.active_rows > 1 ? 's' : ''} detected motion recently`
              : 'No motion detected in any row'}
          </p>
        </Card>

        {/* Metric 6: Fans Active */}
        <Card className="p-4 border-line bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-muted">Fans Running</span>
              <div className="flex items-baseline gap-1 pt-0.5">
                <span className="num text-2xl font-bold text-content tabular-nums">
                  {metrics.fans_on}
                </span>
                <span className="text-xs font-medium text-muted">/ 3 fans</span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-accent/10 text-accent">
              <Fan className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted truncate">
            {metrics.fans_on > 0
              ? `${Math.round(
                  (per_row.row1?.fan ? settings?.fan1_w ?? 75 : 0) +
                    (per_row.row2?.fan ? settings?.fan2_w ?? 75 : 0) +
                    (per_row.row3?.fan ? settings?.fan3_w ?? 75 : 0)
                )} W fan load active`
              : 'All ceiling fans idle'}
          </p>
        </Card>

        {/* Metric 7: Lights Active */}
        <Card className="p-4 border-line bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-muted">Lights Active</span>
              <div className="flex items-baseline gap-1 pt-0.5">
                <span className="num text-2xl font-bold text-content tabular-nums">
                  {metrics.lights_on}
                </span>
                <span className="text-xs font-medium text-muted">/ 3 lights</span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-warning/10 text-warning">
              <Lightbulb className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted truncate">
            LDR: {ldr.value !== null ? `${ldr.value} (${ldr.classification})` : 'Sensor pending'}
          </p>
        </Card>

        {/* Metric 8: Temperature */}
        <Card className="p-4 border-line bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-muted">Room Temperature</span>
              <div className="flex items-baseline gap-1 pt-0.5">
                <span className="num text-2xl font-bold text-content tabular-nums">
                  {metrics.temperature !== null ? metrics.temperature.toFixed(1) : '—'}
                </span>
                {metrics.temperature !== null && (
                  <span className="text-xs font-semibold text-muted">°C</span>
                )}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-error/10 text-error">
              <Thermometer className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted truncate">
            {metrics.temperature !== null
              ? metrics.temperature > 28
                ? 'Warm classroom temperature'
                : 'Comfortable classroom range'
              : 'DHT22 sensor awaiting data'}
          </p>
        </Card>

        {/* Metric 9: Relative Humidity */}
        <Card className="p-4 border-line bg-card shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-muted">Relative Humidity</span>
              <div className="flex items-baseline gap-1 pt-0.5">
                <span className="num text-2xl font-bold text-content tabular-nums">
                  {metrics.humidity !== null ? metrics.humidity.toFixed(1) : '—'}
                </span>
                {metrics.humidity !== null && (
                  <span className="text-xs font-semibold text-muted">% RH</span>
                )}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Droplets className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted truncate">
            {metrics.humidity !== null
              ? metrics.humidity >= 40 && metrics.humidity <= 65
                ? 'Optimal indoor humidity'
                : 'DHT22 indoor humidity'
              : 'DHT22 sensor awaiting data'}
          </p>
        </Card>
      </div>

      {/* ── 2.5 QUICK ACTIONS: AUTO-OFF DELAY ────────────────────────────── */}
      <TimeoutQuickControl
        value={settings?.motion_timeout_s ?? 10}
        onChange={async (newSeconds) => {
          await updateSettings({ motion_timeout_s: newSeconds });
        }}
        disabled={isBackendUnreachable || isSettingsSaving}
        isBackendUnreachable={isBackendUnreachable}
        dataSource={connection.data_source}
        onRetry={refetchSettings}
      />

      {/* ── 3. BOTTOM SECTION: POWER TREND (2/3) + ROW STATUS (1/3) ──────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2/3: Power Trend Chart */}
        <Card
          className="lg:col-span-2 border-line bg-card shadow-sm flex flex-col"
          title="Classroom Power Trend"
          description="Last 60 minutes power consumption curve in 5-minute intervals"
          headerAction={
            <Badge variant="neutral" size="sm">
              Single-line view · 150ms
            </Badge>
          }
        >
          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={power_series_1h}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="dashboardPowerGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E3E8EF"
                  className="dark:stroke-slate-800"
                />
                <XAxis
                  dataKey="timestamp"
                  tickLine={false}
                  stroke="#94A3B8"
                  fontSize={11}
                  dy={8}
                />
                <YAxis
                  unit="W"
                  tickLine={false}
                  axisLine={false}
                  stroke="#94A3B8"
                  fontSize={11}
                  dx={-4}
                />
                <RechartsTooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-line bg-card/95 backdrop-blur-md p-2.5 shadow-lg text-xs space-y-1">
                          <p className="font-semibold text-content">{item.timestamp}</p>
                          <p className="text-primary font-bold num">
                            {item.power_w} Watts
                          </p>
                          <p className="text-muted text-[11px] num">
                            Interval energy: {item.kwh} kWh
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="power_w"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#dashboardPowerGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-line mt-auto flex items-center justify-between text-xs text-muted">
            <span>Chart updates synchronously with energy intervals</span>
            <span className="num font-medium text-content">
              Max load capacity:{' '}
              {Math.round(
                (settings?.fan1_w ?? 75) +
                  (settings?.fan2_w ?? 75) +
                  (settings?.fan3_w ?? 75) +
                  (settings?.light1_w ?? 18) +
                  (settings?.light2_w ?? 18) +
                  (settings?.light3_w ?? 18)
              )}{' '}
              W (6 devices)
            </span>
          </div>
        </Card>

        {/* Right 1/3: Compact Classroom Map or Row Status Items */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col"
          title="Row Occupancy & Devices"
          description="Interactive zone map with real-time fan rotation & light glow"
          headerAction={
            <SegmentedControl
              size="sm"
              value={rowViewMode}
              onChange={(v) => setRowViewMode(v as 'map' | 'cards')}
              options={[
                { value: 'map', label: 'Map' },
                { value: 'cards', label: 'List' },
              ]}
            />
          }
        >
          {rowViewMode === 'map' ? (
            <div className="pt-1">
              <ClassroomMap
                variant="compact"
                onSelectRow={(r) => setSelectedDrawerRow(r)}
              />
            </div>
          ) : (
            <div className="space-y-3.5">
              {[1, 2, 3].map((r) => {
                const rowData = per_row[`row${r}`];
                if (!rowData) return null;

                const isRowActive = rowData.active;
                const hasMotion = rowData.pir === 1;

                return (
                  <div
                    key={`row-${r}`}
                    tabIndex={0}
                    role="button"
                    onClick={() => setSelectedDrawerRow(r as 1 | 2 | 3)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDrawerRow(r as 1 | 2 | 3);
                      }
                    }}
                    className={cn(
                      'p-3.5 rounded-xl border transition-all duration-subtle cursor-pointer hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary',
                      isRowActive
                        ? 'border-primary/30 bg-primary/[0.03]'
                        : 'border-line bg-surface/40'
                    )}
                  >
                    {/* Row Header & Status Badge */}
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-line/60">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-content">Row {r}</span>
                        <StatusDot
                          status={isRowActive ? 'live' : 'offline'}
                          pulse={hasMotion}
                          size="sm"
                        />
                      </div>
                      <Badge
                        variant={hasMotion ? 'success' : isRowActive ? 'info' : 'neutral'}
                        size="sm"
                      >
                        {rowData.status_label}
                      </Badge>
                    </div>

                    {/* Device Outputs & Countdown */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {/* Fan Output */}
                      <div className="flex items-center justify-between p-1.5 rounded-lg bg-card border border-line">
                        <div className="flex items-center gap-1.5">
                          <Fan className={cn('h-3.5 w-3.5', rowData.fan && 'fan-spinning text-accent')} />
                          <span className="text-muted">Fan {r}</span>
                        </div>
                        <span
                          className={cn(
                            'font-bold num text-[11px]',
                            rowData.fan ? 'text-success' : 'text-muted'
                          )}
                        >
                          {rowData.fan ? 'ON' : 'OFF'}
                        </span>
                      </div>

                      {/* Light Output */}
                      <div className="flex items-center justify-between p-1.5 rounded-lg bg-card border border-line">
                        <div className="flex items-center gap-1.5">
                          <Lightbulb className={cn('h-3.5 w-3.5', rowData.light ? 'text-warning' : 'text-muted')} />
                          <span className="text-muted">Light {r}</span>
                        </div>
                        <span
                          className={cn(
                            'font-bold num text-[11px]',
                            rowData.light ? 'text-success' : 'text-muted'
                          )}
                        >
                          {rowData.light ? 'ON' : 'OFF'}
                        </span>
                      </div>
                    </div>

                    {/* Motion Timer Countdown */}
                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted">
                      <span>Motion timeout:</span>
                      {isRowActive ? (
                        <span className="num font-semibold text-primary">
                          {rowData.seconds_remaining.toFixed(1)}s remaining
                        </span>
                      ) : (
                        <span className="text-muted/80">Idle</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Side Panel / Mobile Drawer for Selected Row */}
      <RowDetailDrawer
        key={selectedDrawerRow ?? 'drawer-closed'}
        isOpen={selectedDrawerRow !== null}
        onClose={() => setSelectedDrawerRow(null)}
        rowNumber={selectedDrawerRow}
        rowData={selectedDrawerRow ? per_row[`row${selectedDrawerRow}`] ?? null : null}
        mode={mode}
        dataSource={connection.data_source}
      />
    </div>
  );
};

export default Dashboard;
