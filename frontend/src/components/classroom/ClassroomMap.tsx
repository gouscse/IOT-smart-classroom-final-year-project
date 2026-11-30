/**
 * frontend/src/components/classroom/ClassroomMap.tsx
 * Interactive 2D Top-down SVG bird's-eye visualization of the Smart Classroom.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 16 requirements:
 * - 3 row bands with desks as rounded rects
 * - PIR sensor icon with animated detection waves
 * - Ceiling fan with CSS rotation ONLY when ON
 * - Ceiling light with soft warm glow ONLY when ON
 * - Highlight ONLY the active row
 * - Displays "Motion detected / Active row / No recent motion" + last motion time
 * - Clicking a row opens side panel (drawer on mobile) with complete sensor/relay state
 * - Supports variant="full" (/classroom) and variant="compact" (Dashboard)
 * - Keyboard accessible (Tab, Enter, Space, Arrow keys) + respects prefers-reduced-motion
 */

import React, { useState } from 'react';
import { cn } from '@/utils/cn';
import { useConnection } from '@/hooks/useConnection';
import { RowDetailDrawer } from './RowDetailDrawer';
import type { DashboardRowStatus } from '@/types';

export interface ClassroomMapProps {
  /** 'full' for the dedicated /classroom page, 'compact' for dashboard widgets */
  variant?: 'full' | 'compact';
  /** Optional custom CSS classes */
  className?: string;
  /** Optional external row selection handler */
  onSelectRow?: (rowNumber: 1 | 2 | 3) => void;
}

export const ClassroomMap: React.FC<ClassroomMapProps> = ({
  variant = 'full',
  className,
  onSelectRow,
}) => {
  const { dashboardData } = useConnection();
  const [selectedRow, setSelectedRow] = useState<1 | 2 | 3 | null>(null);
  const [focusedRow, setFocusedRow] = useState<1 | 2 | 3 | null>(null);

  const perRow = dashboardData?.per_row ?? {};
  const mode = dashboardData?.mode ?? 'automatic';
  const dataSource = dashboardData?.connection.data_source ?? 'simulation';

  const handleRowClick = (rowNumber: 1 | 2 | 3) => {
    setSelectedRow(rowNumber);
    if (onSelectRow) {
      onSelectRow(rowNumber);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, rowNumber: 1 | 2 | 3) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleRowClick(rowNumber);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextRow = rowNumber < 3 ? ((rowNumber + 1) as 1 | 2 | 3) : 1;
      const el = document.getElementById(`classroom-row-band-${nextRow}`);
      el?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevRow = rowNumber > 1 ? ((rowNumber - 1) as 1 | 2 | 3) : 3;
      const el = document.getElementById(`classroom-row-band-${prevRow}`);
      el?.focus();
    }
  };

  const formatLastMotion = (iso: string | null | undefined) => {
    if (!iso) return 'None';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return 'Recent';
    }
  };

  const isCompact = variant === 'compact';
  const viewBoxWidth = 840;
  const viewBoxHeight = isCompact ? 530 : 570;

  return (
    <div className={cn('relative w-full flex flex-col items-center select-none', className)}>
      <svg
        viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
        className="w-full h-auto max-h-[640px] drop-shadow-sm rounded-xl overflow-hidden bg-card border border-line"
        role="region"
        aria-label="Smart Classroom Interactive Visual Map"
      >
        <defs>
          {/* Active Row Highlight Gradient */}
          <linearGradient id="activeRowFill" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#0EA5A4" stopOpacity="0.05" />
          </linearGradient>

          {/* Inactive Row Fill */}
          <linearGradient id="inactiveRowFill" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#64748B" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#64748B" stopOpacity="0.01" />
          </linearGradient>

          {/* Soft Glow Radial Gradient for Ceiling Lights */}
          <radialGradient id="lightSoftGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.55" />
            <stop offset="40%" stopColor="#F59E0B" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>

          {/* Chalkboard Slate Gradient */}
          <linearGradient id="blackboardGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>

          {/* Desk Wood / Surface Finish */}
          <linearGradient id="deskSurface" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* ─── CLASSROOM ROOM PERIMETER ────────────────────────────────────── */}
        <rect
          x="12"
          y="12"
          width="816"
          height={viewBoxHeight - 24}
          rx="12"
          fill="transparent"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          className="dark:stroke-slate-700"
        />

        {/* ─── FRONT OF CLASSROOM: BOARD & PODIUM ─────────────────────────── */}
        <g id="classroom-front">
          {/* Smart Interactive Board */}
          <rect
            x="270"
            y="24"
            width="300"
            height="26"
            rx="5"
            fill="url(#blackboardGrad)"
            stroke="#475569"
            strokeWidth="1.5"
          />
          <text
            x="420"
            y="41"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="11"
            fontWeight="600"
            letterSpacing="0.05em"
          >
            SMART INTERACTIVE BOARD
          </text>

          {/* Teacher's Podium / Desk */}
          <rect
            x="130"
            y="26"
            width="75"
            height="24"
            rx="4"
            fill="url(#deskSurface)"
            stroke="#94A3B8"
            strokeWidth="1"
          />
          <text
            x="167"
            y="42"
            textAnchor="middle"
            fill="#475569"
            fontSize="10"
            fontWeight="500"
          >
            Podium
          </text>

          {/* Entrance Door */}
          <path
            d="M 30 20 L 30 50 A 30 30 0 0 1 60 50"
            fill="none"
            stroke="#64748B"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <text x="35" y="44" fill="#64748B" fontSize="9" fontWeight="600">
            Door
          </text>

          {/* Window lines on Right Wall */}
          <line x1="828" y1="120" x2="828" y2="180" stroke="#38BDF8" strokeWidth="4" />
          <line x1="828" y1="270" x2="828" y2="330" stroke="#38BDF8" strokeWidth="4" />
          <line x1="828" y1="420" x2="828" y2="480" stroke="#38BDF8" strokeWidth="4" />
        </g>

        {/* ─── THREE ROW BANDS (ROW 1, ROW 2, ROW 3) ───────────────────────── */}
        {[1, 2, 3].map((r) => {
          const rowData = perRow[`row${r}`] as DashboardRowStatus | undefined;
          const isRowActive = Boolean(rowData?.active);
          const hasMotion = rowData?.pir === 1;
          const isFanOn = Boolean(rowData?.fan);
          const isLightOn = Boolean(rowData?.light);
          const secondsRemaining = rowData?.seconds_remaining ?? 0;

          // Vertical band positioning
          const rowY = 70 + (r - 1) * 145;
          const rowHeight = 130;
          const isFocused = focusedRow === r;

          // Distinct row status determination matching real state:
          // 1. Motion actively detected (PIR == 1) -> Green
          // 2. Timer running during countdown after last motion -> Blue ("Timer running (Ns)")
          // 3. Devices ON without motion/timer (e.g. manual mode) -> Blue ("Manual ON")
          // 4. Inactive row -> Grey ("No recent motion")
          const isTimerRunning = !hasMotion && (secondsRemaining > 0 || isRowActive);
          const isDeviceOnNoMotion = !hasMotion && !isTimerRunning && (isFanOn || isLightOn);

          let badgeText = 'No recent motion';
          let badgeFill = '#F1F5F9';
          let badgeStroke = '#CBD5E1';
          let badgeDot = '#94A3B8';
          let badgeTextColor = '#64748B';
          let pillWidth = 125;

          if (hasMotion) {
            badgeText = 'Motion detected';
            badgeFill = '#DCFCE7';
            badgeStroke = '#16A34A';
            badgeDot = '#16A34A';
            badgeTextColor = '#15803D';
            pillWidth = 122;
          } else if (isTimerRunning) {
            const secs = Math.max(0, Math.ceil(secondsRemaining));
            badgeText = `Timer running (${secs}s)`;
            badgeFill = '#DBEAFE';
            badgeStroke = '#3B82F6';
            badgeDot = '#2563EB';
            badgeTextColor = '#1D4ED8';
            pillWidth = 142;
          } else if (isDeviceOnNoMotion) {
            badgeText = 'Manual ON';
            badgeFill = '#EFF6FF';
            badgeStroke = '#60A5FA';
            badgeDot = '#3B82F6';
            badgeTextColor = '#1D4ED8';
            pillWidth = 100;
          } else {
            badgeText = 'No recent motion';
            badgeFill = '#F1F5F9';
            badgeStroke = '#CBD5E1';
            badgeDot = '#94A3B8';
            badgeTextColor = '#64748B';
            pillWidth = 125;
          }

          return (
            <g
              key={`row-band-${r}`}
              id={`classroom-row-band-${r}`}
              tabIndex={0}
              role="button"
              aria-label={`Row ${r}: ${badgeText}. Fan is ${
                isFanOn ? 'ON' : 'OFF'
              }, Light is ${isLightOn ? 'ON' : 'OFF'}. Click or press Enter to inspect.`}
              onClick={() => handleRowClick(r as 1 | 2 | 3)}
              onKeyDown={(e) => handleKeyDown(e, r as 1 | 2 | 3)}
              onFocus={() => setFocusedRow(r as 1 | 2 | 3)}
              onBlur={() => setFocusedRow(null)}
              className="cursor-pointer group transition-all duration-subtle focus:outline-none"
            >
              {/* Row Band Background */}
              <rect
                x="40"
                y={rowY}
                width="760"
                height={rowHeight}
                rx="14"
                fill={hasMotion || isTimerRunning ? 'url(#activeRowFill)' : 'url(#inactiveRowFill)'}
                stroke={
                  isFocused
                    ? '#2563EB'
                    : hasMotion || isTimerRunning
                    ? '#2563EB'
                    : '#E2E8F0'
                }
                strokeWidth={isFocused ? 3 : hasMotion || isTimerRunning ? 2.5 : 1.2}
                className={cn(
                  'transition-all duration-subtle',
                  !hasMotion && !isTimerRunning && 'dark:stroke-slate-800'
                )}
              />

              {/* Row Identifier & Motion Status Header */}
              <g transform={`translate(56, ${rowY + 22})`}>
                {/* Row Badge Label */}
                <text
                  x="0"
                  y="0"
                  fill={hasMotion || isTimerRunning ? '#2563EB' : '#1E293B'}
                  fontSize="14"
                  fontWeight="700"
                  className="dark:fill-slate-100"
                >
                  Row {r}
                </text>

                {/* Status Indicator Pill */}
                <g transform="translate(68, -12)">
                  <rect
                    x="0"
                    y="0"
                    width={pillWidth}
                    height="20"
                    rx="10"
                    fill={badgeFill}
                    stroke={badgeStroke}
                    strokeWidth="1"
                    className={cn(
                      hasMotion && 'dark:fill-emerald-950/40 dark:stroke-emerald-600',
                      isTimerRunning && 'dark:fill-blue-950/40 dark:stroke-blue-500',
                      isDeviceOnNoMotion && 'dark:fill-blue-950/40 dark:stroke-blue-500',
                      !hasMotion && !isTimerRunning && !isDeviceOnNoMotion && 'dark:fill-slate-800 dark:stroke-slate-700'
                    )}
                  />
                  {/* Status dot */}
                  <circle
                    cx="10"
                    cy="10"
                    r="4"
                    fill={badgeDot}
                  />
                  <text
                    x="20"
                    y="14"
                    fontSize="10"
                    fontWeight="600"
                    fill={badgeTextColor}
                    className={cn(
                      hasMotion && 'dark:fill-emerald-300',
                      isTimerRunning && 'dark:fill-blue-300',
                      isDeviceOnNoMotion && 'dark:fill-blue-300',
                      !hasMotion && !isTimerRunning && !isDeviceOnNoMotion && 'dark:fill-slate-300'
                    )}
                  >
                    {badgeText}
                  </text>
                </g>

                {/* Last Motion Timestamp */}
                <text
                  x={78 + pillWidth}
                  y="1"
                  fill="#64748B"
                  fontSize="10.5"
                  fontWeight="500"
                  className="dark:fill-slate-400"
                >
                  Last motion: {formatLastMotion(rowData?.last_motion_at)}
                </text>
              </g>

              {/* ── PIR MOTION SENSOR (Wall/Zone Mounted) ──────────────────── */}
              <g transform={`translate(60, ${rowY + 68})`}>
                <g
                  className="pir-sensor-group transition-opacity duration-subtle hover:opacity-90"
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                >
                  {/* Motion Radiation Waves when motion is detected */}
                  {hasMotion && (
                    <g style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                      <circle
                        cx="14"
                        cy="14"
                        r="6"
                        fill="none"
                        stroke="#16A34A"
                        strokeWidth="2"
                        className="pir-wave"
                        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                      />
                      <circle
                        cx="14"
                        cy="14"
                        r="12"
                        fill="none"
                        stroke="#16A34A"
                        strokeWidth="1.5"
                        strokeOpacity="0.5"
                        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                      />
                    </g>
                  )}

                  {/* Sensor Housing */}
                  <rect
                    x="2"
                    y="2"
                    width="24"
                    height="24"
                    rx="6"
                    fill="#F8FAFC"
                    stroke={hasMotion ? '#16A34A' : '#94A3B8'}
                    strokeWidth={hasMotion ? '2' : '1.5'}
                    className="dark:fill-slate-800 transition-colors"
                  />
                  {/* Sensor Lens */}
                  <circle
                    cx="14"
                    cy="14"
                    r="5"
                    fill={hasMotion ? '#16A34A' : '#94A3B8'}
                    className="transition-colors"
                  />
                  <text
                    x="14"
                    y="38"
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="9"
                    fontWeight="600"
                    className="dark:fill-slate-400"
                  >
                    PIR {r}
                  </text>
                </g>
              </g>

              {/* ── LEFT DESK BENCH (Dual Student Table) ───────────────────── */}
              <g transform={`translate(125, ${rowY + 45})`}>
                {/* Desk Surface */}
                <rect
                  x="0"
                  y="0"
                  width="190"
                  height="44"
                  rx="6"
                  fill="url(#deskSurface)"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                  className="dark:stroke-slate-700"
                />
                {/* 2 Chair Seats Tucked Under Desk */}
                <rect
                  x="20"
                  y="50"
                  width="45"
                  height="12"
                  rx="3"
                  fill="#94A3B8"
                  opacity="0.75"
                />
                <rect
                  x="125"
                  y="50"
                  width="45"
                  height="12"
                  rx="3"
                  fill="#94A3B8"
                  opacity="0.75"
                />

                {/* Soft Notebook / Laptop Stencil on Desk */}
                <rect
                  x="26"
                  y="10"
                  width="32"
                  height="22"
                  rx="2"
                  fill="#FFFFFF"
                  opacity="0.7"
                />
                <rect
                  x="132"
                  y="10"
                  width="32"
                  height="22"
                  rx="2"
                  fill="#FFFFFF"
                  opacity="0.7"
                />

                {/* Desk Label */}
                <text
                  x="95"
                  y="26"
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="9.5"
                  fontWeight="500"
                >
                  Desks 1–2
                </text>
              </g>

              {/* ── CEILING LIGHT 1 (Over Left Desks) ──────────────────────── */}
              <g transform={`translate(220, ${rowY + 67})`}>
                {/* Soft Diffuse Warm Glow when Light is ON */}
                {isLightOn && (
                  <circle
                    cx="0"
                    cy="0"
                    r="46"
                    fill="url(#lightSoftGlow)"
                    className="pointer-events-none light-glow"
                    style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  />
                )}

                {/* Light Fixture Body */}
                <circle
                  cx="0"
                  cy="0"
                  r="13"
                  fill={isLightOn ? '#FEF08A' : '#F1F5F9'}
                  stroke={isLightOn ? '#F59E0B' : '#94A3B8'}
                  strokeWidth="1.8"
                  className={cn(
                    'transition-colors duration-subtle',
                    isLightOn && 'shadow-lg'
                  )}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                />
                <circle
                  cx="0"
                  cy="0"
                  r="5"
                  fill={isLightOn ? '#F59E0B' : '#CBD5E1'}
                />

                <text
                  x="0"
                  y="26"
                  textAnchor="middle"
                  fill={isLightOn ? '#D97706' : '#64748B'}
                  fontSize="8.5"
                  fontWeight="600"
                >
                  {isLightOn ? 'Light ON (18W)' : 'Light OFF'}
                </text>
              </g>

              {/* ── CEILING FAN (Central Aisle Over Row) ────────────────────── */}
              <g transform={`translate(420, ${rowY + 68})`}>
                {/* Fan Sweep Radius Guide */}
                <circle
                  cx="0"
                  cy="0"
                  r="34"
                  fill="none"
                  stroke={isFanOn ? '#0EA5A4' : '#E2E8F0'}
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  strokeOpacity={isFanOn ? 0.7 : 0.4}
                />

                {/* Spinning Blade Group (Rotates ONLY when Fan is ON) */}
                <g
                  className={cn(isFanOn && 'fan-spinning')}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                >
                  {/* Blade 1 (0 deg) */}
                  <path
                    d="M 0 -7 C 5 -18, 5 -30, 0 -34 C -5 -30, -5 -18, 0 -7 Z"
                    fill={isFanOn ? '#0EA5A4' : '#94A3B8'}
                    opacity={isFanOn ? 0.95 : 0.6}
                  />
                  {/* Blade 2 (120 deg) */}
                  <g transform="rotate(120)">
                    <path
                      d="M 0 -7 C 5 -18, 5 -30, 0 -34 C -5 -30, -5 -18, 0 -7 Z"
                      fill={isFanOn ? '#0EA5A4' : '#94A3B8'}
                      opacity={isFanOn ? 0.95 : 0.6}
                    />
                  </g>
                  {/* Blade 3 (240 deg) */}
                  <g transform="rotate(240)">
                    <path
                      d="M 0 -7 C 5 -18, 5 -30, 0 -34 C -5 -30, -5 -18, 0 -7 Z"
                      fill={isFanOn ? '#0EA5A4' : '#94A3B8'}
                      opacity={isFanOn ? 0.95 : 0.6}
                    />
                  </g>
                </g>

                {/* Central Motor Hub (Static) */}
                <circle
                  cx="0"
                  cy="0"
                  r="9"
                  fill={isFanOn ? '#0F766E' : '#64748B'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="3"
                  fill="#FFFFFF"
                />

                {/* Fan State Label */}
                <text
                  x="0"
                  y="46"
                  textAnchor="middle"
                  fill={isFanOn ? '#0F766E' : '#64748B'}
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {isFanOn ? `Fan ${r} ON · 75W` : `Fan ${r} OFF`}
                </text>
              </g>

              {/* ── CEILING LIGHT 2 (Over Right Desks) ─────────────────────── */}
              <g transform={`translate(620, ${rowY + 67})`}>
                {/* Soft Diffuse Warm Glow when Light is ON */}
                {isLightOn && (
                  <circle
                    cx="0"
                    cy="0"
                    r="46"
                    fill="url(#lightSoftGlow)"
                    className="pointer-events-none light-glow"
                    style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  />
                )}

                {/* Light Fixture Body */}
                <circle
                  cx="0"
                  cy="0"
                  r="13"
                  fill={isLightOn ? '#FEF08A' : '#F1F5F9'}
                  stroke={isLightOn ? '#F59E0B' : '#94A3B8'}
                  strokeWidth="1.8"
                  className={cn(
                    'transition-colors duration-subtle',
                    isLightOn && 'shadow-lg'
                  )}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                />
                <circle
                  cx="0"
                  cy="0"
                  r="5"
                  fill={isLightOn ? '#F59E0B' : '#CBD5E1'}
                />

                <text
                  x="0"
                  y="26"
                  textAnchor="middle"
                  fill={isLightOn ? '#D97706' : '#64748B'}
                  fontSize="8.5"
                  fontWeight="600"
                >
                  {isLightOn ? 'Light ON (18W)' : 'Light OFF'}
                </text>
              </g>

              {/* ── RIGHT DESK BENCH (Dual Student Table) ──────────────────── */}
              <g transform={`translate(525, ${rowY + 45})`}>
                {/* Desk Surface */}
                <rect
                  x="0"
                  y="0"
                  width="190"
                  height="44"
                  rx="6"
                  fill="url(#deskSurface)"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                  className="dark:stroke-slate-700"
                />
                {/* 2 Chair Seats Tucked Under Desk */}
                <rect
                  x="20"
                  y="50"
                  width="45"
                  height="12"
                  rx="3"
                  fill="#94A3B8"
                  opacity="0.75"
                />
                <rect
                  x="125"
                  y="50"
                  width="45"
                  height="12"
                  rx="3"
                  fill="#94A3B8"
                  opacity="0.75"
                />

                {/* Soft Notebook / Laptop Stencil */}
                <rect
                  x="26"
                  y="10"
                  width="32"
                  height="22"
                  rx="2"
                  fill="#FFFFFF"
                  opacity="0.7"
                />
                <rect
                  x="132"
                  y="10"
                  width="32"
                  height="22"
                  rx="2"
                  fill="#FFFFFF"
                  opacity="0.7"
                />

                {/* Desk Label */}
                <text
                  x="95"
                  y="26"
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="9.5"
                  fontWeight="500"
                >
                  Desks 3–4
                </text>
              </g>

              {/* Interactive Inspect Arrow on right edge */}
              <g transform={`translate(770, ${rowY + 68})`} opacity="0.6">
                <circle cx="0" cy="0" r="12" fill="none" stroke="#94A3B8" strokeWidth="1" />
                <path
                  d="M -3 -4 L 3 0 L -3 4"
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </g>
            </g>
          );
        })}

        {/* ─── LEGEND & FOOTER BAR ─────────────────────────────────────────── */}
        {!isCompact && (
          <g id="classroom-map-legend" transform={`translate(40, ${viewBoxHeight - 42})`}>
            <rect
              x="0"
              y="0"
              width="760"
              height="30"
              rx="8"
              fill="#F8FAFC"
              stroke="#E2E8F0"
              strokeWidth="1"
              className="dark:fill-slate-900/60 dark:stroke-slate-800"
            />

            {/* Active Row Legend */}
            <g transform="translate(18, 15)">
              <rect
                x="0"
                y="-6"
                width="16"
                height="12"
                rx="3"
                fill="#2563EB"
                fillOpacity="0.2"
                stroke="#2563EB"
                strokeWidth="1.5"
              />
              <text x="22" y="3" fontSize="10" fill="#475569" fontWeight="500">
                Active Zone
              </text>
            </g>

            {/* Fan Legend */}
            <g transform="translate(145, 15)">
              <circle cx="6" cy="0" r="6" fill="#0EA5A4" />
              <text x="18" y="3" fontSize="10" fill="#475569" fontWeight="500">
                Fan (CSS spin on ON)
              </text>
            </g>

            {/* Light Legend */}
            <g transform="translate(305, 15)">
              <circle cx="6" cy="0" r="6" fill="#F59E0B" />
              <text x="18" y="3" fontSize="10" fill="#475569" fontWeight="500">
                Light (Warm glow on ON)
              </text>
            </g>

            {/* PIR Legend */}
            <g transform="translate(485, 15)">
              <circle cx="6" cy="0" r="6" fill="#16A34A" />
              <text x="18" y="3" fontSize="10" fill="#475569" fontWeight="500">
                PIR Wave (Motion)
              </text>
            </g>

            {/* Click Hint */}
            <text
              x="745"
              y="18"
              textAnchor="end"
              fontSize="9.5"
              fill="#94A3B8"
              fontStyle="italic"
            >
              Click row to inspect diagnostics
            </text>
          </g>
        )}
      </svg>

      {/* Side Panel / Mobile Drawer for Selected Row */}
      <RowDetailDrawer
        key={selectedRow ?? 'drawer-closed'}
        isOpen={selectedRow !== null}
        onClose={() => setSelectedRow(null)}
        rowNumber={selectedRow}
        rowData={selectedRow ? perRow[`row${selectedRow}`] ?? null : null}
        mode={mode}
        dataSource={dataSource}
      />
    </div>
  );
};
export default ClassroomMap;
