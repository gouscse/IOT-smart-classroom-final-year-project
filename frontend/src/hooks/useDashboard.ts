/**
 * frontend/src/hooks/useDashboard.ts
 * Real-time dashboard polling hook (default interval 2s).
 * Re-uses usePolling and flags stale data on error.
 */

import { useCallback } from 'react';
import type { DashboardResponse } from '@/types';
import { usePolling, UsePollingResult } from './usePolling';
import { api } from '@/services/api';

export function useDashboard(intervalMs: number = 2000): UsePollingResult<DashboardResponse> {
  const fetcher = useCallback(() => api.getDashboard(), []);
  return usePolling<DashboardResponse>(fetcher, { intervalMs });
}

