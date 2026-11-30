/**
 * frontend/src/hooks/useEnergy.ts
 * Real-time energy analytics polling hook supporting range filtering and reset.
 */

import { useState, useCallback, useEffect } from 'react';
import type { EnergySummaryResponse, EnergyHistoryResponse, ResetEnergyResponse } from '@/types';
import { usePolling } from './usePolling';
import { api } from '@/services/api';

export interface UseEnergyResult {
  summary: EnergySummaryResponse | null;
  history: EnergyHistoryResponse | null;
  isLoading: boolean;
  isStale: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  resetEnergy: () => Promise<ResetEnergyResponse>;
  isResetting: boolean;
}

export function useEnergy(range: string = 'today', intervalMs: number = 5000): UseEnergyResult {
  const [history, setHistory] = useState<EnergyHistoryResponse | null>(null);
  const [historyError, setHistoryError] = useState<Error | null>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  // Poll summary
  const summaryFetcher = useCallback(() => api.getEnergySummary(), []);
  const {
    data: summary,
    error: summaryError,
    isLoading: isSummaryLoading,
    isStale,
    refetch: refetchSummary,
  } = usePolling<EnergySummaryResponse>(summaryFetcher, { intervalMs });

  const refreshHistory = useCallback(async () => {
    try {
      const data = await api.getEnergyHistory(range);
      setHistory(data);
      setHistoryError(null);
    } catch (err: any) {
      setHistoryError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [range]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const data = await api.getEnergyHistory(range);
        if (active) {
          setHistory(data);
          setHistoryError(null);
        }
      } catch (err: any) {
        if (active) {
          setHistoryError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };
    void poll();
    const timer = setInterval(() => {
      void poll();
    }, intervalMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [range, intervalMs]);

  const resetEnergy = useCallback(async (): Promise<ResetEnergyResponse> => {
    setIsResetting(true);
    try {
      const res = await api.resetEnergy();
      await Promise.all([refetchSummary(), refreshHistory()]);
      return res;
    } finally {
      setIsResetting(false);
    }
  }, [refetchSummary, refreshHistory]);

  const refetchAll = useCallback(async () => {
    await Promise.all([refetchSummary(), refreshHistory()]);
  }, [refetchSummary, refreshHistory]);

  return {
    summary,
    history,
    isLoading: isSummaryLoading && !summary,
    isStale,
    error: summaryError || historyError,
    refetch: refetchAll,
    resetEnergy,
    isResetting,
  };
}
