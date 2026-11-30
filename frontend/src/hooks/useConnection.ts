/**
 * frontend/src/hooks/useConnection.ts
 * Hook for reading connection state and backend status from ConnectionContext.
 */
import { useContext } from 'react';
import { ConnectionContext, type ConnectionContextValue } from '@/context/connectionStore';

export type { ConnectionContextValue };

export function useConnection(): ConnectionContextValue {
  const ctx = useContext(ConnectionContext);
  if (!ctx) {
    throw new Error('useConnection must be used within a ConnectionProvider');
  }
  return ctx;
}
