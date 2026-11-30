import { createContext } from 'react';
import type { ConnectionState, DataSource, DashboardResponse } from '@/types';

export interface ConnectionContextValue {
  state: ConnectionState;
  dataSource: DataSource;
  backend: 'ok' | 'unreachable';
  esp32: 'connected' | 'disconnected' | string;
  isBackendUnreachable: boolean;
  isStale: boolean;
  isLoading: boolean;
  error: Error | null;
  lastUpdate: Date | null;
  dashboardData: DashboardResponse | null;
  refetch: () => Promise<void>;
}

export const ConnectionContext = createContext<ConnectionContextValue | null>(null);
