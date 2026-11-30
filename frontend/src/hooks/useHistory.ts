/**
 * frontend/src/hooks/useHistory.ts
 * Hook for paginated event log history with dynamic filters.
 */

import { useState, useCallback, useEffect } from 'react';
import type { HistoryResponse, HistoryFilters } from '@/types';
import { api } from '@/services/api';

export interface UseHistoryResult {
  history: HistoryResponse | null;
  isLoading: boolean;
  error: Error | null;
  filters: HistoryFilters;
  setFilters: React.Dispatch<React.SetStateAction<HistoryFilters>>;
  refetch: () => Promise<void>;
}

export function useHistory(initialFilters: HistoryFilters = {}): UseHistoryResult {
  const [filters, setFilters] = useState<HistoryFilters>(initialFilters);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api.getHistory(filters);
      setHistory(data);
      setError(null);
    } catch (err: any) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await api.getHistory(filters);
        if (active) {
          setHistory(data);
          setError(null);
        }
      } catch (err: any) {
        if (active) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [filters]);

  return {
    history,
    isLoading,
    error,
    filters,
    setFilters,
    refetch,
  };
}
