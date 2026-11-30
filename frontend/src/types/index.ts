/**
 * TypeScript type definitions mirroring all backend schemas and API responses.
 * Adheres strictly to docs/PROJECT_CONTEXT.md.
 */

export type ConnectionState =
  | 'connecting'
  | 'live'
  | 'simulation'
  | 'offline'
  | 'stale'
  | 'sensor_error';

export type DataSource = 'simulation' | 'hardware';

export type SystemMode = 'automatic' | 'manual';

export type LdrClassification = 'dark' | 'bright' | 'unknown';

export type DeviceType = 'fan' | 'light';

export type CommandStatus = 'pending' | 'success' | 'failed';

export type EventType =
  | 'device_state_change'
  | 'settings_change'
  | 'device_command'
  | 'system';

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

export interface HealthResponse {
  status: string;
  version: string;
  time: string;
  data_source: DataSource;
  esp32_status?: string;
  esp32_ip?: string | null;
  server_ip?: string | null;
}

export interface ESP32Status {
  state: 'searching' | 'connected' | 'stale' | 'offline';
  device_id: string | null;
  ip: string | null;
  rssi: number | null;
  ssid: string | null;
  fw_version: string | null;
  first_seen: string | null;
  last_seen: string | null;
  age_s: number | null;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface SettingsResponse {
  mode: SystemMode;
  motion_timeout_s: number;
  ldr_threshold: number;
  ldr_dark_when: 'below' | 'above';
  fan_temp_threshold: number;
  stale_threshold_s: number;
  tariff: number;
  fan1_w: number;
  fan2_w: number;
  fan3_w: number;
  light1_w: number;
  light2_w: number;
  light3_w: number;
  data_source: DataSource;
  updated_at?: string;
}

export type SettingsUpdate = Partial<
  Omit<SettingsResponse, 'updated_at'>
>;

// ---------------------------------------------------------------------------
// Sensors & Telemetry
// ---------------------------------------------------------------------------

export interface RowTelemetryItem {
  pir?: number | null;
  fan?: number | null;
  light?: number | null;
}

export interface TelemetryIngestPayload {
  classroom?: string;
  timestamp?: string;
  temperature?: number | null;
  humidity?: number | null;
  ldr?: number | null;
  row1?: RowTelemetryItem;
  row2?: RowTelemetryItem;
  row3?: RowTelemetryItem;
}

export interface RowStatusDetail {
  pir?: number | null;
  fan?: number | null;
  light?: number | null;
  active: boolean;
  status_label: string;
  last_motion_at?: string | null;
  seconds_since_motion?: number | null;
}

export interface LatestTelemetryResponse {
  classroom: string;
  timestamp: string | null;
  age_s: number | null;
  state: ConnectionState;
  data_source: DataSource;
  temperature: number | null;
  humidity: number | null;
  ldr: number | null;
  row1: RowStatusDetail;
  row2: RowStatusDetail;
  row3: RowStatusDetail;
}

// ---------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------

export interface DeviceDetail {
  device_id: string;
  name: string;
  row: number;
  type: DeviceType;
  watts: number;
  state: boolean;
  mode: SystemMode;
  confirmed: boolean;
  pending: boolean;
  last_motion_at: string | null;
  control_available: boolean;
  data_source: DataSource;
  updated_at: string | null;
  override_active?: boolean;
  override_state?: boolean | null;
  override_until?: string | null;
  override_remaining_s?: number | null;
}

export interface DeviceCommandRequest {
  state: boolean;
  duration_minutes?: number | null;
}

export interface DeviceCommandResponse {
  status: CommandStatus;
  device_id: string;
  requested_state: boolean;
  confirmed: boolean;
  pending: boolean;
  data_source: DataSource;
  message: string;
  override_active?: boolean;
  override_until?: string | null;
  override_remaining_s?: number | null;
}

export interface DeviceOverrideResponse {
  status: string;
  device_id: string;
  override_active: boolean;
  override_state?: boolean | null;
  override_until?: string | null;
  override_remaining_s?: number | null;
  message: string;
}

export interface AllOffResponse {
  status: string;
  affected_devices: string[];
  duration_minutes?: number | null;
  message: string;
}

export interface PendingCommand {
  id: number;
  ts: string;
  device_id: string;
  requested_state: boolean;
  status: CommandStatus;
  age_s: number;
  message: string | null;
}

// ---------------------------------------------------------------------------
// Energy
// ---------------------------------------------------------------------------

export interface BaselineInfo {
  definition: string;
  eligible_hours: string;
  total_power_w: number;
  today_baseline_kwh: number;
}

export interface RowEnergySummary {
  row: number;
  power_w: number;
  today_kwh: number;
  cost_inr: number;
  fan_kwh: number;
  light_kwh: number;
}

export interface EnergySummaryResponse {
  current_power_w: number;
  today_kwh: number;
  saved_kwh: number;
  cost_inr: number;
  fan_kwh: number;
  light_kwh: number;
  per_row: Record<string, RowEnergySummary>;
  baseline: BaselineInfo;
  is_estimate: boolean;
}

export interface TempHumidityPoint {
  bucket: string;
  temperature: number | null;
  humidity: number | null;
}

export interface SavingsPoint {
  bucket: string;
  actual_kwh: number;
  baseline_kwh: number;
  saved_kwh: number;
}

export interface EnergyHistoryResponse {
  range: string;
  buckets: string[];
  per_row_series: Record<string, number[]>;
  temp_humidity_series: TempHumidityPoint[];
  savings_series: SavingsPoint[];
}

export interface ResetEnergyResponse {
  status: string;
  message: string;
  deleted_records: number;
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface ConnectionStatus {
  backend: string;
  esp32: 'connected' | 'disconnected' | string;
  data_source: DataSource;
  last_update: string | null;
  state: ConnectionState;
  esp32_details?: ESP32Status;
}

export interface DashboardMetrics {
  active_rows: number;
  fans_on: number;
  lights_on: number;
  temperature: number | null;
  humidity: number | null;
  current_power_w: number;
  today_kwh: number;
  saved_kwh: number;
  cost_inr: number;
  is_estimate: boolean;
}

export interface DashboardRowStatus {
  row: number;
  pir: number | null;
  active: boolean;
  fan: boolean;
  light: boolean;
  last_motion_at: string | null;
  seconds_remaining: number;
  status_label: string;
}

export interface LdrStatus {
  value: number | null;
  classification: LdrClassification;
}

export interface PowerPoint {
  timestamp: string;
  power_w: number;
  kwh: number;
}

export interface DashboardResponse {
  connection: ConnectionStatus;
  mode: SystemMode;
  metrics: DashboardMetrics;
  per_row: Record<string, DashboardRowStatus>;
  ldr: LdrStatus;
  power_series_1h: PowerPoint[];
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export interface EventLogItem {
  id: number;
  ts: string;
  type: EventType | string;
  row: number | null;
  message: string;
  data_source: DataSource;
  source_ip?: string | null;
}

export interface HistoryResponse {
  items: EventLogItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface HistoryFilters {
  type?: string;
  row?: number;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  page_size?: number;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

export type ScenarioAction =
  | 'motion_row1'
  | 'motion_row2'
  | 'motion_row3'
  | 'dark'
  | 'bright'
  | 'disconnect'
  | 'reconnect'
  | 'reset';

export interface ScenarioRequest {
  action: ScenarioAction;
}

export interface ScenarioResponse {
  status: string;
  action: string;
  message: string;
  esp32_disconnected: boolean;
  ldr_state: string;
}

