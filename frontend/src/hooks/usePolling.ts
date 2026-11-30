/**
 * frontend/src/hooks/usePolling.ts
 * Generic polling hook for periodic REST synchronization with stale-state preservation.
 * On failure, retains last good data and flags isStale=true, never presenting stale data as live.
 */

import { useState, useEffect, useRef, useCallback } from 'react';

export interface UsePollingOptions<T> {
  intervalMs?: number;
  enabled?: boolean;
  initialData?: T | null;
  onSuccess?: (data: T) => void;
  onError?: (err: Error) => void;
}

export interface UsePollingResult<T> {
  data: T | null;
  error: Error | null;
  isLoading: boolean;
  isStale: boolean;
  lastUpdated: Date | null;
  refetch: () => Promise<void>;
}

export function usePolling<T>(
  fetcher: () => Promise<T>,
  options: UsePollingOptions<T> = {}
): UsePollingResult<T> {
  const {
    intervalMs = 2000,
    enabled = true,
    initialData = null,
    onSuccess,
    onError,
  } = options;

  const [data, setData] = useState<T | null>(initialData);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(!initialData);
  const [isStale, setIsStale] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Keep latest fetcher and callbacks in ref without mutating refs during render
  const fetcherRef = useRef(fetcher);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const isMountedRef = useRef(true);

  useEffect(() => {
    fetcherRef.current = fetcher;
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  }, [fetcher, onSuccess, onError]);

  const executeFetch = useCallback(async () => {
    try {
      const result = await fetcherRef.current();
      if (!isMountedRef.current) return;

      setData(result);
      setError(null);
      setIsStale(false);
      setIsLoading(false);
      setLastUpdated(new Date());

      onSuccessRef.current?.(result);
    } catch (err: any) {
      if (!isMountedRef.current) return;

      const errorObj = err instanceof Error ? err : new Error(String(err));
      setError(errorObj);
      // Keep last good data, but explicitly flag as stale
      setIsStale(true);
      setIsLoading(false);

      onErrorRef.current?.(errorObj);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    if (!enabled) {
      return;
    }

    // Initial fetch
    executeFetch();

    // Set polling interval
    const timer = setInterval(() => {
      executeFetch();
    }, intervalMs);

    return () => {
      isMountedRef.current = false;
      clearInterval(timer);
    };
  }, [enabled, intervalMs, executeFetch]);

  return {
    data,
    error,
    isLoading,
    isStale,
    lastUpdated,
    refetch: executeFetch,
  };
}

