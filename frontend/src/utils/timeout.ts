/**
 * frontend/src/utils/timeout.ts
 * Shared constants and helper functions for auto-off delay (no-motion timeout).
 * Validation boundaries strictly mirror backend/app/schemas/settings.py.
 */

// Shared validation bounds matching backend/app/schemas/settings.py
export const TIMEOUT_MIN_SECONDS = 3;
export const TIMEOUT_MAX_SECONDS = 600;

export interface TimeoutPreset {
  label: string;
  value: number; // in seconds
  description: string;
}

export const TIMEOUT_PRESETS: TimeoutPreset[] = [
  { label: '10 s (Demo)', value: 10, description: 'Rapid demonstration & evaluation' },
  { label: '30 s', value: 30, description: 'Brief transition delay' },
  { label: '1 min', value: 60, description: 'Short vacancy auto-off' },
  { label: '5 min (Classroom)', value: 300, description: 'Recommended standard for active classrooms' },
  { label: '10 min (Lecture)', value: 600, description: 'Extended holding for low-motion lectures' },
];

/**
 * Format raw seconds into readable display text (e.g. "10 s", "1 min 30 s", "5 min")
 */
export function formatTimeoutHuman(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} s`;
  }
  const mins = Math.floor(seconds / 60);
  const remSecs = seconds % 60;
  if (remSecs === 0) {
    return `${mins} min`;
  }
  return `${mins} min ${remSecs} s`;
}

