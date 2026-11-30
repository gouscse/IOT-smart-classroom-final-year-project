/**
 * frontend/src/hooks/useSensors.ts
 * Real-time sensor and telemetry polling hook (default interval 2s).
 */

import { useCallback } from 'react';
import type { LatestTelemetryResponse, TelemetryIngestPayload } from '@/types';
import { usePolling, UsePollingResult } from './usePolling';
import { api } from '@/services/api';

export interface UseSensorsResult extends UsePollingResult<LatestTelemetryResponse> {
  sendTelemetry: (payload: TelemetryIngestPayload) => Promise<void>;
}

export function useSensors(intervalMs: number = 2000): UseSensorsResult {
  const fetcher = useCallback(() => api.getSensorsLatest(), []);
  const polling = usePolling<LatestTelemetryResponse>(fetcher, { intervalMs });

  const sendTelemetry = useCallback(
    async (payload: TelemetryIngestPayload) => {
      await api.postSensors(payload);
      await polling.refetch();
    },
    [polling]
  );

  return {
    ...polling,
    sendTelemetry,
  };
}

