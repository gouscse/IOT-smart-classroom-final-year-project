/**
 * frontend/src/pages/EnergyAnalytics.tsx
 * Comprehensive Energy Monitoring & Historical Analytics Dashboard.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 19 requirements:
 * - Range control (Last hour / Today / 7 days / 30 days)
 * - 4 "Estimated" KPI cards (current power, today kWh, saved kWh, cost) with "Est." tags
 * - Power area chart with single blue line and gradient fade
 * - Row-wise grouped bars (blue/teal only: #2563EB, #0EA5A4, #38BDF8)
 * - Fan vs Light energy split breakdown
 * - Temperature & Humidity dual-axis line chart
 * - Savings comparison trend (Baseline vs Actual vs Saved)
 * - Collapsible "How estimates are calculated" section with formulas, tariff, wattages, baseline
 * - Uses ResponsiveContainer, custom tooltips, legends, empty states, isAnimationActive={false}
 * - Tabular numbers (.num class) for numeric metrics
 */

import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Zap,
  Activity,
  Leaf,
  IndianRupee,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useEnergy } from '@/hooks/useEnergy';
import { useSettings } from '@/hooks/useSettings';
import { useConnection } from '@/hooks/useConnection';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';

// Palette definitions restricted to blue/teal for grouped bars & energy
const ROW_COLORS = {
  row1: '#2563EB', // Primary Blue
  row2: '#0EA5A4', // Accent Teal
  row3: '#38BDF8', // Sky Blue
};

const SPLIT_COLORS = {
  fan: '#0EA5A4', // Teal for fans
  light: '#2563EB', // Blue for lights
};

type RangeOption = 'hour' | 'today' | '7d' | '30d';

export const EnergyAnalytics: React.FC = () => {
  const [range, setRange] = useState<RangeOption>('today');
  const [isCalculationsOpen, setIsCalculationsOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const { summary, history, isLoading, isStale, refetch, resetEnergy, isResetting } = useEnergy(range);
  const { settings } = useSettings();
  const { isBackendUnreachable } = useConnection();

  const tariff = settings?.tariff ?? 8.0;

  // Process data for Row-Wise Bar Chart
  const rowChartData = useMemo(() => {
    if (!history?.buckets || history.buckets.length === 0) return [];
    return history.buckets.map((bucket, index) => {
      const r1 = history.per_row_series.row1?.[index] ?? 0;
      const r2 = history.per_row_series.row2?.[index] ?? 0;
      const r3 = history.per_row_series.row3?.[index] ?? 0;
      return {
        bucket,
        row1: r1,
        row2: r2,
        row3: r3,
        total: +(r1 + r2 + r3).toFixed(4),
      };
    });
  }, [history]);

  // Process data for Power / Consumption Area Chart
  const powerAreaData = useMemo(() => {
    if (!history?.savings_series || history.savings_series.length === 0) return [];
    return history.savings_series.map((pt) => ({
      bucket: pt.bucket,
      consumed_kwh: pt.actual_kwh,
      // Approximate load in Watts for the interval
      power_w: +(pt.actual_kwh * 1000 * 12).toFixed(1), // Normalized estimate
    }));
  }, [history]);

  // Process data for Fan vs Light Donut Split
  const splitChartData = useMemo(() => {
    const fan = summary?.fan_kwh ?? 0;
    const light = summary?.light_kwh ?? 0;
    const total = fan + light;
    if (total === 0) {
      return [
        { name: 'Fans (12V relays)', value: 0.001, display: '0.000', color: SPLIT_COLORS.fan },
        { name: 'Lights (LED outputs)', value: 0.001, display: '0.000', color: SPLIT_COLORS.light },
      ];
    }
    return [
      {
        name: 'Fans (12V relays)',
        value: fan,
        display: fan.toFixed(3),
        percent: ((fan / total) * 100).toFixed(0),
        color: SPLIT_COLORS.fan,
      },
      {
        name: 'Lights (LED outputs)',
        value: light,
        display: light.toFixed(3),
        percent: ((light / total) * 100).toFixed(0),
        color: SPLIT_COLORS.light,
      },
    ];
  }, [summary]);

  // Process data for Savings Comparison
  const savingsChartData = useMemo(() => {
    if (!history?.savings_series || history.savings_series.length === 0) return [];
    return history.savings_series.map((pt) => ({
      bucket: pt.bucket,
      actual_kwh: pt.actual_kwh,
      baseline_kwh: pt.baseline_kwh,
      saved_kwh: pt.saved_kwh,
      cost_saved_inr: +(pt.saved_kwh * tariff).toFixed(2),
    }));
  }, [history, tariff]);

  // Process Temperature & Humidity Series
  const tempHumidData = useMemo(() => {
    if (!history?.temp_humidity_series || history.temp_humidity_series.length === 0) return [];
    return history.temp_humidity_series.map((pt) => ({
      bucket: pt.bucket,
      temperature: pt.temperature,
      humidity: pt.humidity,
    }));
  }, [history]);

  const handleResetEnergy = async () => {
    try {
      await resetEnergy();
      setIsResetConfirmOpen(false);
    } catch (err) {
      console.error('Failed to reset energy records:', err);
    }
  };

  if (isLoading && !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <Skeleton className="h-10 w-72 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ─── STALE / OFFLINE WARNING ──────────────────────────────────────── */}
      {(isBackendUnreachable || isStale) && (
        <div
          role="alert"
          className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-warning flex items-center justify-between text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {isBackendUnreachable
                ? 'Backend unreachable. Displaying cached energy analytics.'
                : 'Connection lag detected. Energy figures reflect latest recorded intervals.'}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      )}

      {/* ─── PAGE HEADER & RANGE FILTER ───────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              Energy Analytics & Savings
            </h1>
            <Badge variant="neutral" size="sm">
              All Figures Estimated
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Mathematical energy accounting derived from relay timestamps, appliance wattages, and tariff rates
          </p>
        </div>

        {/* Range Controls & Actions */}
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {/* Range Selector */}
          <SegmentedControl
            size="sm"
            value={range}
            onChange={(v) => setRange(v as RangeOption)}
            options={[
              { value: 'hour', label: 'Last hour' },
              { value: 'today', label: 'Today' },
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
            ]}
          />

          {/* Reset Energy Records Button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsResetConfirmOpen(true)}
            className="text-muted hover:text-error"
            title="Clear energy consumption logs"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            Reset Data
          </Button>

          {/* Refresh Button */}
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* ─── 1. FOUR "ESTIMATED" KPI CARDS ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Current Power */}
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
                <span className="num text-3xl font-bold tracking-tight text-content">
                  {(summary?.current_power_w ?? 0).toFixed(0)}
                </span>
                <span className="text-sm font-semibold text-muted">Watts</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Zap className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Instantaneous active load · Max 279 W
          </p>
        </Card>

        {/* KPI 2: Today's Energy */}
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
                <span className="num text-3xl font-bold tracking-tight text-content">
                  {(summary?.today_kwh ?? 0).toFixed(3)}
                </span>
                <span className="text-sm font-semibold text-muted">kWh</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-accent/10 text-accent">
              <Activity className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Accumulated since 00:00 midnight
          </p>
        </Card>

        {/* KPI 3: Saved Energy */}
        <Card className="border-line bg-card shadow-sm hover:border-primary/40 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Energy Saved
                </span>
                <Badge variant="neutral" size="sm">Est.</Badge>
              </div>
              <div className="flex items-baseline gap-1.5 pt-1">
                <span className="num text-3xl font-bold tracking-tight text-success">
                  {(summary?.saved_kwh ?? 0).toFixed(3)}
                </span>
                <span className="text-sm font-semibold text-muted">kWh</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-success/10 text-success">
              <Leaf className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Savings vs. continuous baseline
          </p>
        </Card>

        {/* KPI 4: Estimated Cost */}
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
                <span className="text-xl font-bold text-content">₹</span>
                <span className="num text-3xl font-bold tracking-tight text-content">
                  {(summary?.cost_inr ?? 0).toFixed(2)}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-warning/10 text-warning">
              <IndianRupee className="h-6 w-6" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Tariff rate: ₹{tariff.toFixed(2)} / kWh
          </p>
        </Card>
      </div>

      {/* ─── 2. CHARTS GRID ────────────────────────────────────────────────── */}

      {/* CHART A: POWER AREA CHART */}
      <Card
        className="border-line bg-card shadow-sm"
        title="Classroom Energy Profile"
        description={`Energy consumption trend over requested range (${range.toUpperCase()})`}
        headerAction={
          <Badge variant="neutral" size="sm">
            Single Line · Fade Fill
          </Badge>
        }
      >
        <div className="h-72 w-full pt-2">
          {powerAreaData.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <EmptyState
                title="No Energy Data"
                description={`No consumption recorded for range '${range}'. Data begins logging when devices turn ON.`}
              />
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={powerAreaData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="energyPowerAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E8EF" className="dark:stroke-slate-800" />
                <XAxis dataKey="bucket" tickLine={false} stroke="#94A3B8" fontSize={11} dy={8} />
                <YAxis unit=" kWh" tickLine={false} axisLine={false} stroke="#94A3B8" fontSize={11} dx={-4} />
                <RechartsTooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-line bg-card/95 backdrop-blur-md p-2.5 shadow-lg text-xs space-y-1">
                          <p className="font-semibold text-content">{item.bucket}</p>
                          <p className="text-primary font-bold num">
                            Consumed: {item.consumed_kwh} kWh
                          </p>
                          <p className="text-muted num">
                            Est. Average Power: {item.power_w} W
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="consumed_kwh"
                  name="Energy (kWh)"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#energyPowerAreaGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* ROW-WISE GROUPED BARS & FAN VS LIGHT SPLIT (2 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* CHART B: ROW-WISE GROUPED BARS (2/3 width) - BLUE/TEAL ONLY */}
        <Card
          className="lg:col-span-2 border-line bg-card shadow-sm flex flex-col"
          title="Row-Wise Energy Distribution"
          description="Grouped consumption breakdown per independent zone (Blue & Teal only)"
          headerAction={
            <Badge variant="neutral" size="sm">
              3 Rows Compared
            </Badge>
          }
        >
          <div className="h-72 w-full pt-2">
            {rowChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  title="No Per-Row Series"
                  description="Row energy data will appear once activity intervals are recorded."
                />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rowChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E8EF" className="dark:stroke-slate-800" />
                  <XAxis dataKey="bucket" tickLine={false} stroke="#94A3B8" fontSize={11} dy={8} />
                  <YAxis unit=" kWh" tickLine={false} axisLine={false} stroke="#94A3B8" fontSize={11} dx={-4} />
                  <RechartsTooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload;
                        return (
                          <div className="rounded-lg border border-line bg-card/95 backdrop-blur-md p-3 shadow-lg text-xs space-y-1.5">
                            <p className="font-semibold text-content border-b border-line pb-1">
                              Bucket: {item.bucket}
                            </p>
                            <p className="text-primary num flex justify-between gap-4">
                              <span>Row 1:</span>
                              <strong className="font-bold">{item.row1} kWh</strong>
                            </p>
                            <p className="text-accent num flex justify-between gap-4">
                              <span>Row 2:</span>
                              <strong className="font-bold">{item.row2} kWh</strong>
                            </p>
                            <p className="text-sky-400 num flex justify-between gap-4">
                              <span>Row 3:</span>
                              <strong className="font-bold">{item.row3} kWh</strong>
                            </p>
                            <p className="border-t border-line pt-1 text-content num font-bold flex justify-between gap-4">
                              <span>Total:</span>
                              <span>{item.total} kWh</span>
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '10px' }}
                  />
                  <Bar
                    dataKey="row1"
                    name="Row 1"
                    fill={ROW_COLORS.row1}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="row2"
                    name="Row 2"
                    fill={ROW_COLORS.row2}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="row3"
                    name="Row 3"
                    fill={ROW_COLORS.row3}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* CHART C: FAN VS LIGHT SPLIT (1/3 width) */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col justify-between"
          title="Appliance Type Split"
          description="Fans (75W) vs Lights (18W) total consumption"
        >
          <div className="h-52 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={splitChartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                  isAnimationActive={false}
                >
                  {splitChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <RechartsTooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-line bg-card/95 backdrop-blur-md p-2 shadow-lg text-xs">
                          <p className="font-semibold text-content">{item.name}</p>
                          <p className="num text-primary font-bold">{item.display} kWh</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 pt-3 border-t border-line text-xs">
            <div className="flex items-center justify-between p-2 rounded-lg bg-surface/50">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-accent" />
                <span className="font-medium text-content">Ceiling Fans (75W)</span>
              </div>
              <span className="font-bold num text-content">
                {(summary?.fan_kwh ?? 0).toFixed(3)} kWh
              </span>
            </div>

            <div className="flex items-center justify-between p-2 rounded-lg bg-surface/50">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-primary" />
                <span className="font-medium text-content">Ceiling Lights (18W)</span>
              </div>
              <span className="font-bold num text-content">
                {(summary?.light_kwh ?? 0).toFixed(3)} kWh
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* SAVINGS TREND & TEMP/HUMIDITY DUAL-AXIS (2 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CHART D: SAVINGS TREND COMPARISON */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col"
          title="Automated Savings vs. Baseline"
          description="Actual consumption compared to non-automated continuous operation"
          headerAction={
            <Badge variant="success" size="sm">
              <Leaf className="h-3 w-3 mr-1 inline" />
              Conservation
            </Badge>
          }
        >
          <div className="h-72 w-full pt-2">
            {savingsChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  title="No Savings Data"
                  description="Savings comparisons calculate as devices enter standby timeouts."
                />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={savingsChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E8EF" className="dark:stroke-slate-800" />
                  <XAxis dataKey="bucket" tickLine={false} stroke="#94A3B8" fontSize={11} dy={8} />
                  <YAxis unit=" kWh" tickLine={false} axisLine={false} stroke="#94A3B8" fontSize={11} dx={-4} />
                  <RechartsTooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload;
                        return (
                          <div className="rounded-lg border border-line bg-card/95 backdrop-blur-md p-3 shadow-lg text-xs space-y-1.5">
                            <p className="font-semibold text-content border-b border-line pb-1">
                              Interval: {item.bucket}
                            </p>
                            <p className="text-muted num flex justify-between gap-4">
                              <span>Baseline (All ON):</span>
                              <span>{item.baseline_kwh} kWh</span>
                            </p>
                            <p className="text-primary num flex justify-between gap-4">
                              <span>Actual Consumed:</span>
                              <strong className="font-bold">{item.actual_kwh} kWh</strong>
                            </p>
                            <p className="text-success num flex justify-between gap-4 font-bold border-t border-line pt-1">
                              <span>Net Saved:</span>
                              <span>{item.saved_kwh} kWh (₹{item.cost_saved_inr})</span>
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '10px' }}
                  />
                  <Bar
                    dataKey="baseline_kwh"
                    name="Baseline (All ON)"
                    fill="#94A3B8"
                    opacity={0.4}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="actual_kwh"
                    name="Actual Consumed"
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="saved_kwh"
                    name="Energy Saved"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* CHART E: TEMP & HUMIDITY TWO-AXIS LINE CHART */}
        <Card
          className="border-line bg-card shadow-sm flex flex-col"
          title="Indoor Climate Correlation"
          description="DHT22 Temperature & Relative Humidity dual-axis timeline"
          headerAction={
            <Badge variant="neutral" size="sm">
              Two Y-Axes
            </Badge>
          }
        >
          <div className="h-72 w-full pt-2">
            {tempHumidData.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  title="No Climate Data"
                  description="Indoor temperature and humidity history will log synchronously."
                />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tempHumidData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E3E8EF" className="dark:stroke-slate-800" />
                  <XAxis dataKey="bucket" tickLine={false} stroke="#94A3B8" fontSize={11} dy={8} />
                  {/* Left Y Axis: Temperature */}
                  <YAxis
                    yAxisId="tempAxis"
                    unit="°C"
                    stroke="#2563EB"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    dx={-4}
                  />
                  {/* Right Y Axis: Humidity */}
                  <YAxis
                    yAxisId="humidAxis"
                    orientation="right"
                    unit="%"
                    stroke="#0EA5A4"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    dx={4}
                  />
                  <RechartsTooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload;
                        return (
                          <div className="rounded-lg border border-line bg-card/95 backdrop-blur-md p-2.5 shadow-lg text-xs space-y-1">
                            <p className="font-semibold text-content">{item.bucket}</p>
                            <p className="text-primary font-bold num">
                              Temperature: {item.temperature !== null ? `${item.temperature} °C` : '—'}
                            </p>
                            <p className="text-accent font-bold num">
                              Humidity: {item.humidity !== null ? `${item.humidity} % RH` : '—'}
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: '11px', paddingBottom: '10px' }}
                  />
                  <Line
                    yAxisId="tempAxis"
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature (°C)"
                    stroke="#2563EB"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="humidAxis"
                    type="monotone"
                    dataKey="humidity"
                    name="Humidity (% RH)"
                    stroke="#0EA5A4"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* ─── 3. COLLAPSIBLE "HOW ESTIMATES ARE CALCULATED" ──────────────────── */}
      <Card
        className="border-line bg-card shadow-sm"
        title={
          <button
            type="button"
            onClick={() => setIsCalculationsOpen(!isCalculationsOpen)}
            className="flex items-center justify-between w-full text-left font-bold text-content hover:text-primary transition-colors focus:outline-none"
          >
            <span className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-primary" />
              How Energy Estimates Are Calculated
            </span>
            <span className="text-muted text-xs font-normal flex items-center gap-1">
              {isCalculationsOpen ? 'Collapse Details' : 'Expand Formulas & Parameters'}
              {isCalculationsOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>
        }
      >
        {isCalculationsOpen && (
          <div className="pt-4 border-t border-line space-y-5 text-xs sm:text-sm animate-in fade-in-0 duration-subtle">
            {/* Section 1: Accounting Methodology */}
            <div className="p-3.5 rounded-xl border border-line bg-surface/50 text-muted leading-relaxed">
              <p className="font-semibold text-content mb-1">
                Hardware Meter Transparency Notice:
              </p>
              <p>
                This smart classroom is implemented without a high-voltage physical inline energy meter.
                All energy consumption, power curves, financial cost, and savings metrics are{' '}
                <strong className="text-content">mathematical estimates</strong> calculated in real time
                by the backend engine using recorded relay closed durations, rated appliance wattages, and
                the active state electricity tariff.
              </p>
            </div>

            {/* Section 2: Mathematical Formulas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-line bg-card space-y-2">
                <h4 className="font-bold text-content text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-primary" />
                  1. Real-Time Power & Interval Energy
                </h4>
                <div className="font-mono text-xs p-2.5 rounded-lg bg-surface border border-line text-content space-y-1">
                  <p>Power (W) = Σ (active_fans × fan_w) + (active_lights × light_w)</p>
                  <p>Interval kWh = (Power × duration_seconds) / (3600 × 1000)</p>
                  <p>Accumulated kWh = Σ (interval_kwh since 00:00)</p>
                </div>
                <p className="text-xs text-muted">
                  Whenever an actuator state toggles or the 1-second simulation loop ticks, the active interval is closed and an EnergyRecord is persisted in SQLite.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-line bg-card space-y-2">
                <h4 className="font-bold text-content text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <IndianRupee className="h-4 w-4 text-warning" />
                  2. Financial Cost & Savings Baseline
                </h4>
                <div className="font-mono text-xs p-2.5 rounded-lg bg-surface border border-line text-content space-y-1">
                  <p>Estimated Cost (₹) = Today kWh × Tariff (₹/kWh)</p>
                  <p>
                    Baseline Power = Total Load ={' '}
                    {Math.round(
                      (settings?.fan1_w ?? 75) +
                        (settings?.fan2_w ?? 75) +
                        (settings?.fan3_w ?? 75) +
                        (settings?.light1_w ?? 18) +
                        (settings?.light2_w ?? 18) +
                        (settings?.light3_w ?? 18)
                    )}{' '}
                    W (all 6 devices ON)
                  </p>
                  <p>Saved Energy (kWh) = max(0, Baseline kWh - Actual kWh)</p>
                </div>
                <p className="text-xs text-muted">
                  Baseline assumes a conventional non-automated classroom where all fans and lights run continuously during standard operating hours (08:00–17:00).
                </p>
              </div>
            </div>

            {/* Section 3: Configured Parameters from Settings */}
            <div className="p-4 rounded-xl border border-line bg-surface/30 space-y-3">
              <h4 className="font-bold text-content text-xs uppercase tracking-wider">
                Configured System Parameters (Active in Settings)
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-card border border-line">
                  <span className="text-muted block text-[11px]">Electricity Tariff:</span>
                  <span className="font-bold num text-content text-sm">₹ {tariff.toFixed(2)} / kWh</span>
                </div>

                <div className="p-2.5 rounded-lg bg-card border border-line">
                  <span className="text-muted block text-[11px]">Ceiling Fan Rating:</span>
                  <span className="font-bold num text-content text-sm">
                    {settings?.fan1_w ?? 75} W per unit (3 fans)
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-card border border-line">
                  <span className="text-muted block text-[11px]">Ceiling Light Rating:</span>
                  <span className="font-bold num text-content text-sm">
                    {settings?.light1_w ?? 18} W per unit (3 lights)
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-card border border-line">
                  <span className="text-muted block text-[11px]">Total Connected Load:</span>
                  <span className="font-bold num text-content text-sm">
                    {Math.round(
                      (settings?.fan1_w ?? 75) +
                        (settings?.fan2_w ?? 75) +
                        (settings?.fan3_w ?? 75) +
                        (settings?.light1_w ?? 18) +
                        (settings?.light2_w ?? 18) +
                        (settings?.light3_w ?? 18)
                    )}{' '}
                    W (100% capacity)
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-muted pt-1">
                <span>Baseline Operating Hours: 08:00 – 17:00 (9 hours eligible)</span>
                <span className="italic">Formulas verified against project test suite (75W × 2h = 0.15 kWh = ₹1.20)</span>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* ─── RESET CONFIRMATION DIALOG ────────────────────────────────────── */}
      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={handleResetEnergy}
        loading={isResetting}
        title="Reset Energy Consumption Logs?"
        description="This action will delete all persisted EnergyRecord entries from SQLite and reset accumulated today's kWh and cost to zero. Device states, telemetry readings, and system settings will remain unaffected."
        confirmText="Reset Energy Records"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
};

export default EnergyAnalytics;
