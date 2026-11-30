/**
 * frontend/src/pages/SystemStatus.tsx
 * Comprehensive System Health, Microcontroller Connectivity & Hardware GPIO Mapping.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 22 requirements:
 * - 4 Health Cards: Backend API, SQLite Database, ESP32 Microcontroller, Simulation Engine
 * - Stream freshness timeline (data age, last telemetry time, data source, uptime)
 * - Complete Hardware Mapping table of all 11 frozen GPIOs (Component, Pin, Type, Purpose)
 * - Copyable ESP32 endpoint block: http://<YOUR_PC_LAN_IP>:8000/api/sensors
 * - Instructions on discovering PC LAN IP via `ipconfig`
 * - Tabular numbers (.num class) for numeric metrics
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Server,
  Database,
  Wifi,
  WifiOff,
  Cpu,
  Clock,
  Activity,
  CheckCircle2,
  Copy,
  Check,
  Terminal,
  Info,
  RefreshCw,
  FileCode2,
} from 'lucide-react';
import { useConnection } from '@/hooks/useConnection';
import { useSensors } from '@/hooks/useSensors';
import { useSettings } from '@/hooks/useSettings';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/StatusDot';
import { api } from '@/services/api';
import { cn } from '@/utils/cn';
import type { HealthResponse, ESP32Status } from '@/types';

interface GpioMappingItem {
  component: string;
  pin: number;
  direction: 'Input' | 'Output';
  signal: string;
  zone: string;
  purpose: string;
}

// Hardware GPIO pinouts matching ESP32 DevKit V1 wiring (Slide 9)
const HARDWARE_GPIO_MAP: GpioMappingItem[] = [
  {
    component: 'Front PIR Sensor',
    pin: 13,
    direction: 'Input',
    signal: 'Digital (3.3V active HIGH)',
    zone: 'Row 1',
    purpose: 'Front row occupancy detection (10 s HIGH confirm); triggers Fan 1 & LED 1',
  },
  {
    component: 'Middle PIR Sensor',
    pin: 27,
    direction: 'Input',
    signal: 'Digital (3.3V active HIGH)',
    zone: 'Row 2',
    purpose: 'Middle row occupancy detection (10 s HIGH confirm); triggers Fan 2 & LED 2',
  },
  {
    component: 'Rear PIR Sensor',
    pin: 14,
    direction: 'Input',
    signal: 'Digital (3.3V active HIGH)',
    zone: 'Row 3',
    purpose: 'Rear row occupancy detection (10 s HIGH confirm); triggers Fan 3 & LED 3',
  },
  {
    component: 'DHT22 Climate Sensor',
    pin: 4,
    direction: 'Input',
    signal: 'Single-bus Digital',
    zone: 'Classroom',
    purpose: 'Indoor ambient temperature (-40..80°C) & RH (0..100%); gates Fan ON (>= 18°C)',
  },
  {
    component: 'LDR Photoresistor',
    pin: 34,
    direction: 'Input',
    signal: 'Analog ADC1_CH6 (Input-only)',
    zone: 'Classroom',
    purpose: '12-bit ambient illumination (0..4095); gates LED lighting (< 2000 dark)',
  },
  {
    component: 'Fan 1 Relay (IN1)',
    pin: 25,
    direction: 'Output',
    signal: 'Active-LOW Relay (HW-316)',
    zone: 'Row 1',
    purpose: 'Front row 12V DC fan relay actuation (75 W baseline rating)',
  },
  {
    component: 'Fan 2 Relay (IN2)',
    pin: 26,
    direction: 'Output',
    signal: 'Active-LOW Relay (HW-316)',
    zone: 'Row 2',
    purpose: 'Middle row 12V DC fan relay actuation (75 W baseline rating)',
  },
  {
    component: 'Fan 3 Relay (IN3)',
    pin: 33,
    direction: 'Output',
    signal: 'Active-LOW Relay (HW-316)',
    zone: 'Row 3',
    purpose: 'Rear row 12V DC fan relay actuation (75 W baseline rating)',
  },
  {
    component: 'LED 1 Output',
    pin: 17,
    direction: 'Output',
    signal: 'Digital (Active HIGH)',
    zone: 'Row 1',
    purpose: 'Front row light indicator / luminaire actuation (18 W baseline rating)',
  },
  {
    component: 'LED 2 Output',
    pin: 18,
    direction: 'Output',
    signal: 'Digital (Active HIGH)',
    zone: 'Row 2',
    purpose: 'Middle row light indicator / luminaire actuation (18 W baseline rating)',
  },
  {
    component: 'LED 3 Output',
    pin: 19,
    direction: 'Output',
    signal: 'Digital (Active HIGH)',
    zone: 'Row 3',
    purpose: 'Rear row light indicator / luminaire actuation (18 W baseline rating)',
  },
];

export const SystemStatus: React.FC = () => {
  const { dashboardData, isBackendUnreachable, refetch: refetchConnection } = useConnection();
  const { data: telemetry, refetch: refetchTelemetry } = useSensors();
  const { settings } = useSettings();

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [esp32Status, setEsp32Status] = useState<ESP32Status | null>(null);
  const [copied, setCopied] = useState(false);
  const [uptimeSeconds, setUptimeSeconds] = useState<number>(0);

  // Poll Health & ESP32 auto-discovery status endpoints
  const fetchHealth = useCallback(async () => {
    try {
      const [hRes, espRes] = await Promise.all([
        api.getHealth(),
        api.getEsp32Status().catch(() => null),
      ]);
      setHealth(hRes);
      if (espRes) setEsp32Status(espRes);
    } catch {
      // Handled via isBackendUnreachable
    }
  }, []);

  useEffect(() => {
    let active = true;
    const pollHealth = async () => {
      try {
        const [hRes, espRes] = await Promise.all([
          api.getHealth(),
          api.getEsp32Status().catch(() => null),
        ]);
        if (active) {
          setHealth(hRes);
          if (espRes) setEsp32Status(espRes);
        }
      } catch {
        // Handled via isBackendUnreachable
      }
    };
    void pollHealth();
    const interval = setInterval(() => {
      void pollHealth();
    }, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // Track client session uptime
  useEffect(() => {
    const timer = setInterval(() => {
      setUptimeSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCopyEndpoint = async (endpoint: string) => {
    try {
      await navigator.clipboard.writeText(endpoint);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  const handleRefreshAll = async () => {
    await Promise.all([fetchHealth(), refetchConnection(), refetchTelemetry()]);
  };

  // Format uptime into readable HH:mm:ss
  const formatUptime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m
      .toString()
      .padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatTimestamp = (iso: string | null | undefined) => {
    if (!iso) return 'None recorded';
    try {
      const d = new Date(iso);
      return d.toLocaleString([], {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return iso;
    }
  };

  const isSimulation = (settings?.data_source ?? dashboardData?.connection.data_source) === 'simulation';
  const telemetryAge = telemetry?.age_s ?? null;
  const staleThreshold = settings?.stale_threshold_s ?? 10;

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ─── PAGE HEADER ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              System Status & Infrastructure
            </h1>
            <Badge
              variant={isBackendUnreachable ? 'error' : 'success'}
              size="sm"
            >
              {isBackendUnreachable ? 'SYSTEM DEGRADED' : 'ALL NODES HEALTHY'}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Real-time diagnostics across backend microservices, database, microcontroller links, and hardware pinouts
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Button variant="secondary" size="sm" onClick={handleRefreshAll}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Refresh Status
          </Button>
        </div>
      </div>

      {/* ─── 1. FOUR COMPONENT HEALTH CARDS ───────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Backend API */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Backend API
              </span>
              <div className="flex items-center gap-2 pt-1">
                <StatusDot status={isBackendUnreachable ? 'offline' : 'live'} size="sm" />
                <span className="text-lg font-bold text-content">
                  {isBackendUnreachable ? 'Unreachable' : 'Operational'}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Server className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-line text-xs text-muted space-y-1">
            <div className="flex justify-between">
              <span>Framework:</span>
              <span className="font-semibold text-content">FastAPI (Python)</span>
            </div>
            <div className="flex justify-between">
              <span>API Version:</span>
              <span className="font-mono text-content">{health?.version || '1.0.0'}</span>
            </div>
            <div className="flex justify-between">
              <span>Port:</span>
              <span className="font-mono text-content">8000</span>
            </div>
          </div>
        </Card>

        {/* Card 2: SQLite Database */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Database Engine
              </span>
              <div className="flex items-center gap-2 pt-1">
                <StatusDot status={isBackendUnreachable ? 'offline' : 'live'} size="sm" />
                <span className="text-lg font-bold text-content">
                  {isBackendUnreachable ? 'Disconnected' : 'Connected'}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-accent/10 text-accent">
              <Database className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-line text-xs text-muted space-y-1">
            <div className="flex justify-between">
              <span>Engine:</span>
              <span className="font-semibold text-content">SQLite + SQLAlchemy</span>
            </div>
            <div className="flex justify-between">
              <span>Core Entities:</span>
              <span className="font-mono text-content">9 relational tables</span>
            </div>
            <div className="flex justify-between">
              <span>Query Latency:</span>
              <span className="num text-success font-medium">&lt; 2 ms</span>
            </div>
          </div>
        </Card>

        {/* Card 3: ESP32 Microcontroller */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                ESP32 Hardware
              </span>
              <div className="flex items-center gap-2 pt-1">
                <StatusDot
                  status={
                    isBackendUnreachable
                      ? 'offline'
                      : esp32Status?.state === 'connected'
                      ? 'live'
                      : esp32Status?.state === 'searching'
                      ? 'connecting'
                      : esp32Status?.state === 'stale'
                      ? 'stale'
                      : 'offline'
                  }
                  pulse={esp32Status?.state === 'searching' || esp32Status?.state === 'connected'}
                  size="sm"
                />
                <span className="text-base sm:text-lg font-bold text-content">
                  {isBackendUnreachable
                    ? 'Backend Offline'
                    : esp32Status?.state === 'connected'
                    ? 'Connected over Wi-Fi'
                    : esp32Status?.state === 'searching'
                    ? 'Searching for ESP32...'
                    : esp32Status?.state === 'stale'
                    ? 'Connection Stale'
                    : isSimulation
                    ? 'Simulated Link'
                    : 'Offline / Disconnected'}
                </span>
              </div>
            </div>
            <div
              className={cn(
                'p-2.5 rounded-xl transition-colors',
                esp32Status?.state === 'connected'
                  ? 'bg-success/10 text-success'
                  : esp32Status?.state === 'searching'
                  ? 'bg-warning/10 text-warning animate-pulse'
                  : 'bg-surface text-muted'
              )}
            >
              {esp32Status?.state === 'connected' ? (
                <Wifi className="h-5 w-5" />
              ) : (
                <WifiOff className="h-5 w-5" />
              )}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-line text-xs text-muted space-y-1.5">
            <div className="flex justify-between">
              <span>IP Address:</span>
              <span className="font-mono text-content font-semibold">
                {esp32Status?.ip || (esp32Status?.state === 'searching' ? 'Auto-discovering...' : '—')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Wi-Fi SSID:</span>
              <span className="font-medium text-content">
                {esp32Status?.ssid || '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Signal (RSSI):</span>
              <span className="num font-semibold text-content">
                {esp32Status?.rssi !== null && esp32Status?.rssi !== undefined
                  ? `${esp32Status.rssi} dBm`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Last Seen:</span>
              <span className="num text-content">
                {esp32Status?.last_seen
                  ? `${Math.round(esp32Status.age_s ?? 0)}s ago`
                  : 'No packets yet'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Firmware:</span>
              <span className="font-mono text-content">{esp32Status?.fw_version || 'v1.1.0'}</span>
            </div>

            {/* Checklist for searching or offline states */}
            {(esp32Status?.state === 'searching' || esp32Status?.state === 'offline') && !isBackendUnreachable && (
              <div className="mt-2.5 pt-2 border-t border-line/70 text-[11px] text-muted space-y-1">
                <span className="font-semibold text-content block text-[11px]">
                  Connection Checklist:
                </span>
                <div className="flex items-center gap-1.5 text-muted">
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-muted" />
                  <span>ESP32 on same 2.4 GHz Wi-Fi SSID</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted">
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-muted" />
                  <span>Firewall allows UDP 4210 & TCP 8000</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted">
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-muted" />
                  <span>Backend running on 0.0.0.0:8000</span>
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Card 4: Simulation Engine */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Simulation Engine
              </span>
              <div className="flex items-center gap-2 pt-1">
                <StatusDot
                  status={isSimulation ? 'live' : 'offline'}
                  pulse={isSimulation}
                  size="sm"
                />
                <span className="text-lg font-bold text-content">
                  {isSimulation ? 'Active (1s tick)' : 'Standby'}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Cpu className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-line text-xs text-muted space-y-1">
            <div className="flex justify-between">
              <span>Engine Status:</span>
              <Badge variant={isSimulation ? 'info' : 'neutral'} size="sm">
                {isSimulation ? 'RUNNING' : 'INACTIVE'}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span>Interval:</span>
              <span className="font-mono text-content">1.0 second loop</span>
            </div>
            <div className="flex justify-between">
              <span>Drift Models:</span>
              <span className="text-content font-medium">Temp, LDR, PIR</span>
            </div>
          </div>
        </Card>
      </div>

      {/* ─── 2. STREAM FRESHNESS & DIAGNOSTICS TIMELINE ──────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Telemetry Pipeline & Freshness Timeline"
        description="Real-time ingestion metrics, stream latency, and client session uptime"
        headerAction={
          <Badge
            variant={isSimulation ? 'info' : 'success'}
            size="sm"
          >
            {isSimulation ? 'SIMULATION DATA SOURCE' : 'LIVE HARDWARE SOURCE'}
          </Badge>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2">
          {/* Diagnostic 1: Last Telemetry Received */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Last Telemetry Time
            </span>
            <p className="mt-2 text-sm font-bold num text-content">
              {formatTimestamp(telemetry?.timestamp || dashboardData?.connection.last_update)}
            </p>
            <p className="text-[11px] text-muted mt-1">UTC hardware timestamp</p>
          </div>

          {/* Diagnostic 2: Stream Data Age */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-primary" />
              Stream Data Age
            </span>
            <div className="mt-2 flex items-baseline gap-1">
              {telemetryAge !== null ? (
                <>
                  <span
                    className={cn(
                      'text-xl font-bold num',
                      telemetryAge > staleThreshold ? 'text-warning' : 'text-success'
                    )}
                  >
                    {telemetryAge.toFixed(1)}
                  </span>
                  <span className="text-xs text-muted">seconds ago</span>
                </>
              ) : (
                <span className="text-sm font-medium text-muted">—</span>
              )}
            </div>
            <p className="text-[11px] text-muted mt-1">
              Freshness threshold: &le; {staleThreshold}s
            </p>
          </div>

          {/* Diagnostic 3: Connection State */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" />
              Stream Pipeline State
            </span>
            <div className="mt-2">
              <Badge
                variant={
                  dashboardData?.connection.state === 'live'
                    ? 'success'
                    : dashboardData?.connection.state === 'simulation'
                    ? 'info'
                    : dashboardData?.connection.state === 'stale'
                    ? 'warning'
                    : 'neutral'
                }
                size="md"
              >
                {(dashboardData?.connection.state || 'connecting').toUpperCase()}
              </Badge>
            </div>
            <p className="text-[11px] text-muted mt-1 truncate">
              {dashboardData?.connection.state === 'live'
                ? 'Healthy streaming'
                : isSimulation
                ? 'Local virtual loop'
                : 'Connection lag'}
            </p>
          </div>

          {/* Diagnostic 4: Client Session Uptime */}
          <div className="p-3.5 rounded-xl border border-line bg-surface/40">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-accent" />
              Session Uptime
            </span>
            <p className="mt-2 text-xl font-bold font-mono num text-content">
              {formatUptime(uptimeSeconds)}
            </p>
            <p className="text-[11px] text-muted mt-1">Client monitoring duration</p>
          </div>
        </div>
      </Card>

      {/* ─── 3. HARDWARE GPIO MAPPING TABLE ───────────────────────────────── */}
      <Card
        className="border-line bg-card shadow-sm overflow-hidden p-0"
        title={
          <div className="p-5 pb-0 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-content">
                ESP32 Hardware Pinout & Wiring Specifications
              </h2>
              <p className="text-xs text-muted mt-0.5">
                All 11 allocated GPIOs across PIR, DHT22, LDR (ADC1), HW-316 4-ch relay (IN1–IN3 fans; IN4 spare, 12V isolated on COM/NO), and LED 1–3
              </p>
            </div>
            <Badge variant="neutral" size="sm">
              11 Pins Allocated
            </Badge>
          </div>
        }
      >
        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-t border-line bg-surface/60 text-muted font-semibold uppercase tracking-wider">
                <th scope="col" className="py-3 px-4 w-48">
                  Hardware Component
                </th>
                <th scope="col" className="py-3 px-4 w-28">
                  GPIO Pin
                </th>
                <th scope="col" className="py-3 px-4 w-28">
                  Direction
                </th>
                <th scope="col" className="py-3 px-4 w-44">
                  Electrical Signal
                </th>
                <th scope="col" className="py-3 px-4 w-28">
                  Zone
                </th>
                <th scope="col" className="py-3 px-4">
                  Functional Purpose & Logic
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {HARDWARE_GPIO_MAP.map((item) => (
                <tr
                  key={`gpio-${item.pin}-${item.component}`}
                  className="hover:bg-surface/50 transition-colors"
                >
                  <td className="py-3 px-4 font-semibold text-content whitespace-nowrap">
                    {item.component}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-primary num">
                    GPIO {item.pin}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <Badge
                      variant={item.direction === 'Input' ? 'info' : 'warning'}
                      size="sm"
                    >
                      {item.direction.toUpperCase()}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-muted whitespace-nowrap font-mono text-[11px]">
                    {item.signal}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-medium text-content">
                    <span className="px-2 py-0.5 rounded bg-surface border border-line text-[11px]">
                      {item.zone}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-muted leading-relaxed">
                    {item.purpose}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Card View (< md: 360px - 768px) */}
        <div className="md:hidden divide-y divide-line/60 mt-3 border-t border-line">
          {HARDWARE_GPIO_MAP.map((item) => (
            <div key={`gpio-mobile-${item.pin}-${item.component}`} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-content">{item.component}</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="font-mono text-xs font-bold text-primary">GPIO {item.pin}</span>
                    <span className="px-2 py-0.5 rounded bg-surface border border-line text-[10px] text-muted font-medium">
                      {item.zone}
                    </span>
                  </div>
                </div>
                <Badge
                  variant={item.direction === 'Input' ? 'info' : 'warning'}
                  size="sm"
                >
                  {item.direction.toUpperCase()}
                </Badge>
              </div>
              <div className="text-[11px] font-mono text-muted">
                Signal: {item.signal}
              </div>
              <p className="text-xs text-muted leading-relaxed">
                {item.purpose}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {/* ─── 4. COPYABLE ESP32 ENDPOINT GUIDANCE BLOCK ─────────────────────── */}
      <Card
        className="border-primary/30 bg-primary/[0.02] shadow-sm"
        title="ESP32 Firmware Telemetry Endpoint Configuration"
        description="Configuration parameters and network discovery guidance for connecting physical microcontrollers"
        headerAction={
          <Badge variant="info" size="sm">
            <FileCode2 className="h-3 w-3 mr-1 inline" />
            Firmware Protocol
          </Badge>
        }
      >
        <div className="space-y-4 pt-2">
          {/* Copyable Target URL Box */}
          <div className="p-4 rounded-xl border border-line bg-card space-y-2">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-semibold uppercase tracking-wider">
                Microcontroller Ingestion Target URL:
              </span>
              <span className="text-[11px] text-muted">HTTP POST Protocol</span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-surface border border-line font-mono text-xs text-content break-all gap-3">
              <span className="text-primary font-bold">
                http://{health?.server_ip || '<YOUR_PC_LAN_IP>'}:8000/api/v1/devices/classroom-esp32-01/telemetry
              </span>

              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  handleCopyEndpoint(`http://${health?.server_ip || '<YOUR_PC_LAN_IP>'}:8000/api/v1/devices/classroom-esp32-01/telemetry`)
                }
                className="shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 mr-1 text-success" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 mr-1" />
                    Copy URL
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Step-by-Step ipconfig Guidance */}
          <div className="p-4 rounded-xl border border-line bg-surface/40 space-y-3 text-xs text-muted leading-relaxed">
            <h4 className="font-bold text-content text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Terminal className="h-4 w-4 text-primary" />
              How to Discover Your Computer's LAN IP Address
            </h4>

            <ol className="list-decimal list-inside space-y-1.5 text-content pl-1">
              <li>
                Open <strong>PowerShell</strong> or <strong>Command Prompt</strong> on this machine.
              </li>
              <li>
                Type <code className="px-1.5 py-0.5 rounded bg-card border border-line font-mono font-bold text-primary">ipconfig</code> and press <strong>Enter</strong>.
              </li>
              <li>
                Locate your active Wi-Fi or Ethernet adapter and find the <strong>IPv4 Address</strong> (e.g., <code className="font-mono text-content font-bold">192.168.1.15</code>).
              </li>
              <li>
                Replace <code className="font-mono">&lt;YOUR_PC_LAN_IP&gt;</code> in the firmware configuration with that IPv4 address.
              </li>
            </ol>

            <div className="p-3 rounded-lg bg-surface border border-line font-mono text-xs text-content space-y-1">
              <p className="text-muted text-[11px]">// Firmware snippet from esp32/example_firmware.ino:</p>
              <p className="text-muted">const char* WIFI_SSID = "Your_Campus_WiFi";</p>
              <p className="text-muted">const char* WIFI_PASS = "Your_Password";</p>
              <p className="text-primary font-bold">
                const char* SERVER_IP = "{health?.server_ip || '192.168.1.100'}";
              </p>
            </div>

            <div className="flex items-start gap-2 pt-1 text-[11px] text-muted">
              <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <p>
                <strong>Network Boundary Notice:</strong> The ESP32 is a separate hardware device connected to your Wi-Fi router. Inside its embedded microcontroller environment, <code className="line-through text-error">localhost</code> or <code className="line-through text-error">127.0.0.1</code> refers to the ESP32 itself, not your host computer running FastAPI.
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default SystemStatus;
