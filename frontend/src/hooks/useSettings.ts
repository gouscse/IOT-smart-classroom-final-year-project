/**
 * frontend/src/hooks/useSettings.ts
 * Hook for retrieving and mutating system settings.
 */

import { useState, useCallback } from 'react';
import type { SettingsResponse, SettingsUpdate } from '@/types';
import { usePolling } from './usePolling';
import { api } from '@/services/api';

export interface UseSettingsResult {
  settings: SettingsResponse | null;
  isLoading: boolean;
  isStale: boolean;
  error: Error | null;
  isSaving: boolean;
  refetch: () => Promise<void>;
  updateSettings: (updates: SettingsUpdate) => Promise<SettingsResponse>;
}

export function useSettings(): UseSettingsResult {
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Poll settings every 5s so multi-client changes stay in sync
  const fetcher = useCallback(() => api.getSettings(), []);
  const {
    data: settings,
    error,
    isLoading,
    isStale,
    refetch,
  } = usePolling<SettingsResponse>(fetcher, { intervalMs: 5000 });

  const updateSettings = useCallback(
    async (updates: SettingsUpdate): Promise<SettingsResponse> => {
      setIsSaving(true);
      try {
        const updated = await api.updateSettings(updates);
        await refetch();
        return updated;
      } finally {
        setIsSaving(false);
      }
    },
    [refetch]
  );

  return {
    settings,
    isLoading,
    isStale,
    error,
    isSaving,
    refetch,
    updateSettings,
  };
}

