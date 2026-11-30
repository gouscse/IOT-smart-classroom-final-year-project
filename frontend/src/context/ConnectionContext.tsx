/**
 * frontend/src/context/ConnectionContext.tsx
 * Global connection provider monitoring backend and ESP32 connectivity.
 * Detects 'Backend unreachable' on API failure and labels stale data accordingly.
 */

import React, { useMemo } from 'react';
import type { ConnectionState, DataSource, DashboardResponse } from '@/types';
import { usePolling } from '@/hooks/usePolling';
import { api } from '@/services/api';
import { ConnectionContext, type ConnectionContextValue } from './connectionStore';

export interface ConnectionProviderProps {
  children: React.ReactNode;
  pollingIntervalMs?: number;
}

export const ConnectionProvider: React.FC<ConnectionProviderProps> = ({
  children,
  pollingIntervalMs = 2000,
}) => {
  const {
    data,
    error,
    isLoading,
    isStale,
    lastUpdated,
    refetch,
  } = usePolling<DashboardResponse>(api.getDashboard, {
    intervalMs: pollingIntervalMs,
    enabled: true,
  });

  const value = useMemo<ConnectionContextValue>(() => {
    const isBackendUnreachable = !!error;
    const backendStatus: 'ok' | 'unreachable' = isBackendUnreachable ? 'unreachable' : 'ok';

    // Determine effective connection state
    let effectiveState: ConnectionState = 'connecting';
    if (isBackendUnreachable) {
      effectiveState = 'offline';
    } else if (isStale) {
      effectiveState = 'stale';
    } else if (data) {
      effectiveState = data.connection.state;
    }

    const dataSource: DataSource = data?.connection?.data_source || 'simulation';
    const esp32Status = isBackendUnreachable
      ? 'disconnected'
      : (data?.connection?.esp32 || 'connected');

    return {
      state: effectiveState,
      dataSource,
      backend: backendStatus,
      esp32: esp32Status,
      isBackendUnreachable,
      isStale,
      isLoading,
      error,
      lastUpdate: lastUpdated,
      dashboardData: data,
      refetch,
    };
  }, [data, error, isLoading, isStale, lastUpdated, refetch]);

  return (
    <ConnectionContext.Provider value={value}>
      {children}
    </ConnectionContext.Provider>
  );
};
