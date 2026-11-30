/**
 * frontend/src/hooks/useDevices.ts
 * Real-time classroom devices and manual control hook.
 */

import { useState, useCallback, useEffect } from 'react';
import type { DeviceDetail, PendingCommand, DeviceCommandResponse } from '@/types';
import { usePolling } from './usePolling';
import { api } from '@/services/api';

export interface UseDevicesResult {
  devices: DeviceDetail[];
  pendingCommands: PendingCommand[];
  isLoading: boolean;
  isStale: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  commandDevice: (deviceId: string, state: boolean) => Promise<DeviceCommandResponse>;
  isCommanding: boolean;
}

export function useDevices(intervalMs: number = 2000): UseDevicesResult {
  const [pendingCommands, setPendingCommands] = useState<PendingCommand[]>([]);
  const [isCommanding, setIsCommanding] = useState<boolean>(false);

  // Poll devices list
  const fetcher = useCallback(() => api.getDevices(), []);
  const {
    data,
    error,
    isLoading,
    isStale,
    refetch: refetchDevices,
  } = usePolling<DeviceDetail[]>(fetcher, { intervalMs });

  const refreshPending = useCallback(async () => {
    try {
      const cmds = await api.getPendingCommands();
      setPendingCommands(cmds);
    } catch {
      // Non-fatal, pending commands will retry on next poll
    }
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const cmds = await api.getPendingCommands();
        if (active) setPendingCommands(cmds);
      } catch {
        // Non-fatal, pending commands will retry on next poll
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
  }, [intervalMs]);

  const commandDevice = useCallback(
    async (deviceId: string, state: boolean): Promise<DeviceCommandResponse> => {
      setIsCommanding(true);
      try {
        const res = await api.commandDevice(deviceId, state);
        // Refresh devices and pending commands immediately
        await Promise.all([refetchDevices(), refreshPending()]);
        return res;
      } finally {
        setIsCommanding(false);
      }
    },
    [refetchDevices, refreshPending]
  );

  const refetchAll = useCallback(async () => {
    await Promise.all([refetchDevices(), refreshPending()]);
  }, [refetchDevices, refreshPending]);

  return {
    devices: data || [],
    pendingCommands,
    isLoading,
    isStale,
    error,
    refetch: refetchAll,
    commandDevice,
    isCommanding,
  };
}
