/**
 * frontend/src/pages/ClassroomPage.tsx
 * Dedicated real-time classroom architectural visualization page.
 * Features:
 * - 2D top-down SVG layout of 3 rows with desk benches, fans, lights, and PIRs
 * - Interactive side drawer on desktop and mobile
 * - Environmental telemetry summary (DHT22 temp/humidity, LDR ambient light)
 * - Interactive scenario simulation trigger controls
 * - Fully keyboard accessible, respects prefers-reduced-motion
 */

import React, { useState } from 'react';
import {
  Users,
  Fan,
  Lightbulb,
  Sun,
  Moon,
  Thermometer,
  Droplets,
  Play,
  RotateCcw,
  Sparkles,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { useConnection } from '@/hooks/useConnection';
import { ClassroomMap } from '@/components/classroom/ClassroomMap';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { api } from '@/services/api';
import type { ScenarioAction } from '@/types';

export const ClassroomPage: React.FC = () => {
  const { dashboardData, isLoading, isStale, isBackendUnreachable, refetch } = useConnection();
  const [triggeringAction, setTriggeringAction] = useState<string | null>(null);

  const metrics = dashboardData?.metrics;
  const ldr = dashboardData?.ldr;
  const mode = dashboardData?.mode ?? 'automatic';
  const dataSource = dashboardData?.connection.data_source ?? 'simulation';
  const isSimulation = dataSource === 'simulation';

  const handleTriggerScenario = async (action: ScenarioAction) => {
    if (!isSimulation || triggeringAction) return;
    try {
      setTriggeringAction(action);
      await api.triggerScenario(action);
      await refetch();
    } catch (err) {
      console.error('Failed to trigger scenario:', err);
    } finally {
      setTriggeringAction(null);
    }
  };

  if (isLoading && !dashboardData) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-[520px] w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ─── STALE / OFFLINE WARNING BANNER ──────────────────────────────── */}
      {(isBackendUnreachable || isStale) && (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-warning flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span className="text-xs sm:text-sm font-medium">
              {isBackendUnreachable
                ? 'Backend unreachable. Retrying connection...'
                : 'Connection lag detected. Classroom map displaying cached state.'}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      )}

      {/* ─── PAGE HEADER ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              Classroom Visualization
            </h1>
            <Badge
              variant={isSimulation ? 'info' : 'success'}
              size="sm"
            >
              {isSimulation ? 'SIMULATION' : 'LIVE'}
            </Badge>
            <Badge
              variant={mode === 'automatic' ? 'neutral' : 'warning'}
              size="sm"
            >
              {mode.toUpperCase()} MODE
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Top-down architectural map of 3 independent zones with real-time fan rotation, light illumination, and PIR waves
          </p>
        </div>

        {/* Quick legend pill */}
        <div className="flex items-center gap-2 self-start sm:self-auto text-xs text-muted bg-card px-3 py-1.5 rounded-lg border border-line">
          <Info className="h-3.5 w-3.5 text-primary" />
          <span>Click any row for detailed hardware diagnostics</span>
        </div>
      </div>

      {/* ─── ENVIRONMENTAL & HARDWARE CONTEXT STRIP ─────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Active Occupancy */}
        <Card className="border-line bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Occupied Rows
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-bold num text-content">
                  {metrics?.active_rows ?? 0}
                </span>
                <span className="text-xs text-muted">/ 3 rows</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Users className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* Active Fans */}
        <Card className="border-line bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Active Fans
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-bold num text-accent">
                  {metrics?.fans_on ?? 0}
                </span>
                <span className="text-xs text-muted">
                  ({((metrics?.fans_on ?? 0) * 75)} W)
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-accent/10 text-accent">
              <Fan className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* Active Lights */}
        <Card className="border-line bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Active Lights
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-bold num text-warning">
                  {metrics?.lights_on ?? 0}
                </span>
                <span className="text-xs text-muted">
                  ({((metrics?.lights_on ?? 0) * 18)} W)
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-warning/10 text-warning">
              <Lightbulb className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* Ambient Light LDR */}
        <Card className="border-line bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Ambient Light (LDR)
              </p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-xl font-bold num text-content">
                  {ldr?.value ?? '—'}
                </span>
                <Badge
                  variant={ldr?.classification === 'dark' ? 'warning' : 'neutral'}
                  size="sm"
                >
                  {(ldr?.classification ?? 'unknown').toUpperCase()}
                </Badge>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-surface text-muted">
              {ldr?.classification === 'dark' ? (
                <Moon className="h-5 w-5 text-warning" />
              ) : (
                <Sun className="h-5 w-5 text-primary" />
              )}
            </div>
          </div>
        </Card>

        {/* Climate (DHT22) */}
        <Card className="col-span-1 sm:col-span-2 md:col-span-1 border-line bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Room Climate
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-lg font-bold num text-content">
                  {metrics?.temperature != null ? `${metrics.temperature.toFixed(1)}°C` : '—'}
                </span>
                <span className="text-xs text-muted num">
                  {metrics?.humidity != null ? `${metrics.humidity.toFixed(0)}% RH` : '—'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 text-primary">
              <Thermometer className="h-4 w-4" />
              <Droplets className="h-4 w-4 text-accent" />
            </div>
          </div>
        </Card>
      </div>

      {/* ─── SIMULATION SCENARIO TRIGGER CONTROLS (SIMULATION MODE ONLY) ─── */}
      {isSimulation && (
        <Card
          className="border-primary/20 bg-primary/[0.02] p-4 shadow-sm"
          title="Interactive Demonstration Controls"
          description="Inject simulated real-time sensor events to observe immediate automated control responses"
          headerAction={
            <Badge variant="info" size="sm">
              <Sparkles className="h-3 w-3 mr-1 inline" />
              Simulated Inputs
            </Badge>
          }
        >
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Button
              variant="secondary"
              size="sm"
              loading={triggeringAction === 'motion_row1'}
              onClick={() => handleTriggerScenario('motion_row1')}
            >
              <Play className="h-3.5 w-3.5 mr-1" />
              Trigger Row 1 Motion
            </Button>

            <Button
              variant="secondary"
              size="sm"
              loading={triggeringAction === 'motion_row2'}
              onClick={() => handleTriggerScenario('motion_row2')}
            >
              <Play className="h-3.5 w-3.5 mr-1" />
              Trigger Row 2 Motion
            </Button>

            <Button
              variant="secondary"
              size="sm"
              loading={triggeringAction === 'motion_row3'}
              onClick={() => handleTriggerScenario('motion_row3')}
            >
              <Play className="h-3.5 w-3.5 mr-1" />
              Trigger Row 3 Motion
            </Button>

            <div className="h-4 w-px bg-line hidden sm:block" />

            <Button
              variant="secondary"
              size="sm"
              loading={triggeringAction === 'dark'}
              onClick={() => handleTriggerScenario('dark')}
            >
              <Moon className="h-3.5 w-3.5 mr-1 text-warning" />
              Set Dark (Room Darkness)
            </Button>

            <Button
              variant="secondary"
              size="sm"
              loading={triggeringAction === 'bright'}
              onClick={() => handleTriggerScenario('bright')}
            >
              <Sun className="h-3.5 w-3.5 mr-1 text-primary" />
              Set Bright (Daylight)
            </Button>

            <Button
              variant="ghost"
              size="sm"
              loading={triggeringAction === 'reset'}
              onClick={() => handleTriggerScenario('reset')}
              className="text-muted hover:text-content ml-auto"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1" />
              Reset State
            </Button>
          </div>
        </Card>
      )}

      {/* ─── INTERACTIVE TOP-DOWN CLASSROOM MAP ──────────────────────────── */}
      <ClassroomMap variant="full" />
    </div>
  );
};

export default ClassroomPage;
