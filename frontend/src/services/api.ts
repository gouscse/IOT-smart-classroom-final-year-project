/**
 * frontend/src/services/api.ts
 * Robust, typed HTTP client for Smart Classroom REST API.
 * Adheres strictly to docs/PROJECT_CONTEXT.md.
 */

import type {
  HealthResponse,
  ESP32Status,
  SettingsResponse,
  SettingsUpdate,
  LatestTelemetryResponse,
  TelemetryIngestPayload,
  DeviceDetail,
  PendingCommand,
  DeviceCommandResponse,
  EnergySummaryResponse,
  EnergyHistoryResponse,
  ResetEnergyResponse,
  DashboardResponse,
  HistoryResponse,
  HistoryFilters,
  ScenarioAction,
  ScenarioResponse,
  DeviceOverrideResponse,
  AllOffResponse,
} from '@/types';

function getDefaultApiBase(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const protocol = window.location.protocol || 'http:';
    const hostname = window.location.hostname;
    return `${protocol}//${hostname}:8000`;
  }
  return 'http://localhost:8000';
}

const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL || getDefaultApiBase();
// Strip trailing slash
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  statusText: string;
  data: any;

  constructor(status: number, statusText: string, data: any, message?: string) {
    const detail = data?.detail || data?.message || message || statusText || 'API Request Failed';
    super(typeof detail === 'string' ? detail : JSON.stringify(detail));
    this.name = 'ApiError';
    this.status = status;
    this.statusText = statusText;
    this.data = data;
  }
}

export interface RequestOptions extends RequestInit {
  timeout?: number;
  params?: Record<string, string | number | boolean | null | undefined>;
}

function buildUrl(path: string, params?: Record<string, any>): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const normalizedPath = cleanPath.startsWith('/api') ? cleanPath : `/api${cleanPath}`;

  let url: URL;
  if (API_BASE_URL && (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://'))) {
    url = new URL(`${API_BASE_URL}${normalizedPath}`);
  } else {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000';
    const base = API_BASE_URL ? `${origin}${API_BASE_URL}` : origin;
    url = new URL(`${base}${normalizedPath}`);
  }

  if (params) {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.append(key, String(val));
      }
    });
  }

  return url.toString();
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeout = 5000, params, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  const url = buildUrl(path, params);

  const headers: HeadersInit = {
    Accept: 'application/json',
    ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
    ...fetchOptions.headers,
  };

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // Parse JSON or text
    let data: any = null;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = text ? { message: text } : null;
    }

    if (!response.ok) {
      throw new ApiError(response.status, response.statusText, data);
    }

    return data as T;
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new ApiError(408, 'Request Timeout', null, `Request to ${path} timed out after ${timeout}ms`);
    }
    if (error instanceof ApiError) {
      throw error;
    }
    // Network failure / connection refused / CORS error
    throw new ApiError(0, 'Network Error', null, error.message || 'Network request failed. Backend may be unreachable.');
  }
}

export const api = {
  // ── Health & ESP32 Status ────────────────────────────────────────────────
  getHealth: () => request<HealthResponse>('/health'),
  getEsp32Status: () => request<ESP32Status>('/esp32/status'),

  // ── Settings ─────────────────────────────────────────────────────────────
  getSettings: () => request<SettingsResponse>('/settings'),
  updateSettings: (updates: SettingsUpdate) =>
    request<SettingsResponse>('/settings', {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),

  // ── Telemetry & Sensors ──────────────────────────────────────────────────
  getSensorsLatest: () => request<LatestTelemetryResponse>('/sensors/latest'),
  postSensors: (payload: TelemetryIngestPayload) =>
    request<{ status: string; reading_id: number; data_source: string }>('/sensors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ── Devices ──────────────────────────────────────────────────────────────
  getDevices: () => request<DeviceDetail[]>('/devices'),
  getPendingCommands: () => request<PendingCommand[]>('/devices/pending-commands'),
  commandDevice: (deviceId: string, state: boolean, durationMinutes?: number | null) =>
    request<DeviceCommandResponse>(`/devices/${encodeURIComponent(deviceId)}/command`, {
      method: 'POST',
      body: JSON.stringify({ state, duration_minutes: durationMinutes }),
    }),
  overrideDevice: (deviceId: string, state: boolean, durationMinutes?: number | null) =>
    request<DeviceOverrideResponse>(`/devices/${encodeURIComponent(deviceId)}/override`, {
      method: 'POST',
      body: JSON.stringify({ state, duration_minutes: durationMinutes }),
    }),
  cancelOverride: (deviceId: string) =>
    request<DeviceOverrideResponse>(`/devices/${encodeURIComponent(deviceId)}/cancel-override`, {
      method: 'POST',
    }),
  allOff: (durationMinutes?: number | null) =>
    request<AllOffResponse>('/devices/all-off', {
      method: 'POST',
      body: JSON.stringify({ duration_minutes: durationMinutes }),
    }),

  // ── Energy ───────────────────────────────────────────────────────────────
  getEnergySummary: () => request<EnergySummaryResponse>('/energy/summary'),
  getEnergyHistory: (range: string = 'today') =>
    request<EnergyHistoryResponse>('/energy/history', {
      params: { range },
    }),
  resetEnergy: () =>
    request<ResetEnergyResponse>('/data/reset-energy', {
      method: 'POST',
    }),

  // ── Dashboard ────────────────────────────────────────────────────────────
  getDashboard: () => request<DashboardResponse>('/dashboard'),

  // ── History ──────────────────────────────────────────────────────────────
  getHistory: (filters: HistoryFilters = {}) =>
    request<HistoryResponse>('/history', {
      params: filters as Record<string, any>,
    }),

  // ── Simulation ───────────────────────────────────────────────────────────
  triggerScenario: (action: ScenarioAction) =>
    request<ScenarioResponse>('/simulation/scenario', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
};

