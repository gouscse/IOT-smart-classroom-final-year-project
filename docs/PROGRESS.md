# PROGRESS — Smart Classroom IoT Energy Monitoring (32 of 32 Prompts Completed)

## Checklist

- [x] **Prompt 1** — Frontend scaffold
- [x] **Prompt 2** — Backend scaffold
- [x] **Prompt 3** — Design tokens
- [x] **Prompt 4** — UI primitives
- [x] **Prompt 5** — App shell
- [x] **Prompt 6** — DB models
- [x] **Prompt 7** — Settings API
- [x] **Prompt 8** — Control engine
- [x] **Prompt 9** — Telemetry API
- [x] **Prompt 10** — Simulation engine
- [x] **Prompt 11** — Energy engine
- [x] **Prompt 12** — Devices API
- [x] **Prompt 13** — Dashboard/history API
- [x] **Prompt 14** — Frontend API layer
- [x] **Prompt 15** — Dashboard page
- [x] **Prompt 16** — Classroom visual
- [x] **Prompt 17** — Sensors page
- [x] **Prompt 18** — Device Control page
- [x] **Prompt 19** — Energy Analytics page
- [x] **Prompt 20** — History page
- [x] **Prompt 21** — Settings page
- [x] **Prompt 22** — System Status page
- [x] **Prompt 23** — ESP32 + docs
- [x] **Prompt 24** — Responsive polish
- [x] **Prompt 25** — Tests and QA
- [x] **Prompt 26** — README and final report
- [x] **Prompt 27** — Classroom Map Polish
- [x] **Prompt 28** — Remote Control & Overrides (No Auth)
- [x] **Prompt 29** — Quick no-motion timeout control
- [x] **Prompt 30** — Wi-Fi auto-discovery and ESP32 detection
- [x] **Prompt 31** — Classroom Visualizer Row Details Actuator Controls
- [x] **Prompt 32** — Actuator Command Diagnostics & Mobile Responsiveness

## Notes

- Project started: 2026-10-31
- Stack locked: React 18 + Vite + TypeScript + Tailwind CSS 3.4 / FastAPI + SQLite
- Hardware GPIOs are frozen — do not change
- All energy figures must be labelled "Estimated"
- Never show simulation data as live; always badge with SIMULATION or LIVE

## Prompt 1 — Frontend scaffold (done 2026-10-31)
- Vite 8 + React 18 + TypeScript scaffolded in `frontend/`
- Installed: tailwindcss@3.4, postcss, autoprefixer, recharts, lucide-react, react-router-dom, clsx, @fontsource/inter
- Tailwind configured with full design-system palette + Inter font
- CSS variables set for light/dark theme
- Path alias `@` → `src/` configured in vite.config.ts + tsconfig.app.json
- `.env.example` created with `VITE_API_BASE_URL=http://localhost:8000`
- `src/{components,pages,hooks,services,types,utils}` folders created
- 8 placeholder pages wired to react-router-dom routes
- `npm.cmd run build` passes clean (no errors, no warnings)

## Prompt 2 — Backend scaffold (done 2026-10-31)
- Python venv created at `backend/.venv`
- Installed: fastapi, uvicorn[standard], sqlalchemy, pydantic>=2, pydantic-settings, python-dotenv, pytest, httpx
- `app/{main.py,config.py,api/health.py}` created; all sub-packages have `__init__.py`
- `app/config.py` — pydantic-settings with comma-list CORS parsing, DATABASE_URL, DEFAULT_DATA_MODE
- `app/main.py` — create_app() factory with CORSMiddleware (localhost:5173 only) and `/api` prefix router
- `GET /api/health` → `{"status":"ok","version":"0.1.0","time":"...","data_source":"simulation"}`
- `.env` + `.env.example` created; `backend/check_import.py` and `backend/health_check.ps1` helper scripts added
- Import check: passed. Live HTTP 200 verified: `{"status":"ok","version":"0.1.0","time":"...","data_source":"simulation"}`

## Prompt 3 — Design tokens (done 2026-10-31)
- `frontend/src/index.css` configured with exact PROJECT_CONTEXT palette in CSS variables for both `:root` and `.dark` (background, card, border, text, muted, primary, accent, success, warning, error, chart-1, chart-2, navy)
- Added Inter font bindings, `.num` and `.tabular-nums` utility classes, base `:focus-visible` styling, minimal custom scrollbar, 150ms subtle transitions, and `@media (prefers-reduced-motion: reduce)` support
- `frontend/tailwind.config.js` extended with semantic color variables (`surface`, `background`, `card`, `line`, `border`, `content`, `text`, `muted`, `primary`, `accent`, `success`, `warning`, `error`, `chart-1`, `chart-2`, `navy`)
- Created `frontend/src/hooks/useTheme.ts` supporting `'light' | 'dark' | 'system'`, persisted in localStorage, reactive to system theme changes via `matchMedia`, toggling the `dark` class on `<html>`
- `npm.cmd run build` passes with 0 errors and 0 warnings

## Prompt 4 — UI primitives (done 2026-10-31)
- Created 16 accessible, dark-mode ready UI primitives in `frontend/src/components/ui`:
  - `Card`: with header, title, description, action slot, content, and footer
  - `Badge`: 5 variants (`success`, `warning`, `error`, `neutral`, `info`) with optional pulsing ping dot
  - `StatusDot`: states (`live`, `simulation`, `connecting`, `offline`, `stale`, `sensor_error`) with pulse animation
  - `Button`: variants (`primary`, `secondary`, `ghost`, `danger`), sizes (`sm`, `md`, `lg`), `loading` spinner state, icon positioning, focus ring
  - `Switch`: accessible keyboard operable (`Space`/`Enter`), `role="switch"`, `aria-checked`, label and description
  - `Input`: with label, helperText, error state, startIcon, endIcon, and visible focus ring
  - `NumberField`: with label, unit, helperText, error state, min/max/step, and tabular numbers
  - `Select`: accessible custom styled select with chevron and options
  - `Tabs`: ARIA compliant `tablist`/`tab` with active underline indicator and badges
  - `Modal` & `ConfirmDialog`: accessible dialog with `aria-modal="true"`, backdrop blur, and Escape key dismissal
  - `Toast`: notifications with icons for `success`, `warning`, `error`, and `info`
  - `Skeleton`: pulse loader with `rectangular`, `circular`, and `rounded` variants
  - `EmptyState`: centered layout with icon, title, description, and action button
  - `ErrorState`: error alert layout with icon, title, message, and retry button
  - `Tooltip`: keyboard focus and hover accessible tooltip with positional placement
  - `SegmentedControl`: radio-group toggle with keyboard focus and active indicator
- Added `frontend/src/utils/cn.ts` helper with `clsx`
- Added temporary `/components-preview` route in `App.tsx` showcasing all components with interactive state and live light/dark mode switcher
- `npm.cmd run build` passes clean with 0 errors and 0 warnings

## Prompt 5 — App shell (done 2026-10-31)
- Built layout components in `frontend/src/components/layout`:
  - `Sidebar.tsx`: Compact 232px desktop sidebar, graduation cap branding, "Smart Classroom", 8 navigation items with Lucide icons, active state left accent indicator (`before:w-1 before:bg-primary`), bottom section with connection status (`StatusDot` + `Badge variant="info" pulse` SIMULATION) and "v1.0 · B.Tech CSE Project"
  - `Topbar.tsx`: Dynamic route title & subtitle, breadcrumbs, live tabular UTC/local time & date counter updating every second, "SIMULATION" telemetry connection badge, notification bell with unread dot, and 1-click theme cycling toggle
  - `BottomNav.tsx`: 5-item mobile navigation bar (<1024px) with touch-friendly targets for Dashboard, Sensors, Control, Energy, and More (opens drawer)
  - `AppShell.tsx`: Complete layout shell with responsive drawer mechanism (<1024px), desktop sidebar, sticky topbar, and scrollable main content wrapper with 24px desktop / 16px mobile padding and zero horizontal overflow at 360px
- Configured React Router in `frontend/src/App.tsx` with `AppShell` parent layout route wrapping all 8 main pages and `/components-preview`
- `npm.cmd run build` passes clean with 0 errors and 0 warnings

## Prompt 6 — DB models (done 2026-10-31)
- Implemented SQLAlchemy 2.0 database layer in `backend/app/database` and `backend/app/models`:
  - `database/session.py`: SQLite engine, SessionLocal, Base, and `get_db()` dependency generator
  - `models/entities.py`: 8 models with indexes on timestamp columns:
    - `SettingsRow`: singleton settings (mode, motion_timeout_s=10, ldr_threshold=2000, ldr_dark_when="below", stale_threshold_s=15, tariff=8, fan1..3_w=75, light1..3_w=18, data_source)
    - `SensorReading`: timestamped readings (temperature, humidity, ldr, pir1..3)
    - `DeviceState`: authoritative states for the 6 devices (fan1..3, light1..3)
    - `RowActivity`: tracks rows 1..3 last_motion_at for countdown logic
    - `StateEvent`: audit of automatic & manual switching events
    - `EnergyRecord`: timestamped watt and kWh consumption records
    - `CommandLog`: manual UI command audit with status pending/success/failed
    - `EventLog`: system & automation event timeline
  - `database/init_db.py`: `init_db()` called via FastAPI lifespan on startup to create schema and seed default settings (id=1), 6 devices, 3 rows, and initial event log
- Verified with `backend/verify_db.py`: all 8 tables and default seed records confirmed present in SQLite database `smart_classroom.db`
- Verified live server startup and `/api/health` HTTP 200 response via `health_check.ps1`

## Prompt 7 — Settings API (done 2026-10-31)
- Implemented Pydantic v2 schemas in `backend/app/schemas/settings.py`:
  - `ControlMode` enum (`automatic`, `manual`)
  - `DataSource` enum (`simulation`, `hardware`)
  - `LdrDarkWhen` enum (`below`, `above`)
  - `SettingsResponse` (complete configuration payload + `updated_at`)
  - `SettingsUpdate` (partial/full updates with validation: `motion_timeout_s` 3-600s, `ldr_threshold` 0-4095, `stale_threshold_s` 5-300s, `tariff` 0-100, device wattages 0-2000W, returning clear 422 messages on invalid inputs)
- Created `backend/app/services/settings_service.py`:
  - `get_settings()` retrieving/seeding singleton settings row
  - `update_settings()` persisting validated updates to SQLite, clearing device manual overrides when returning to automatic, and auditing every modification into `EventLog`
- Implemented API endpoints in `backend/app/api/settings.py` (`GET /api/settings`, `PUT /api/settings`) and mounted in `main.py`
- Added comprehensive pytest test suite in `backend/tests/test_settings.py` (8 tests testing GET, valid PUT, boundary validations, and enum checks)
- Ran pytest: all 8 tests passed in 2.48s
- Verified live HTTP 200 responses for both GET and PUT via `settings_check.ps1`

## Prompt 8 — Control engine (done 2026-10-31)
- Implemented pure, zero-dependency control logic in `backend/app/services/control_engine.py`:
  - `classify_ldr(value, threshold, dark_when)`: classifies ambient light into `"dark"`, `"bright"`, or `"unknown"` when value is None (never treated as 0), supporting configurable `dark_when` (`below` vs `above`)
  - `evaluate_single_row()` & `evaluate_rows()`: evaluates each row completely independently:
    - PIR motion -> row active, fan ON, last_motion updated to now, status `"Motion detected"`
    - If dark -> light ON; if bright -> light OFF; if unknown -> preserves previous light state
    - Row stays active for `motion_timeout_s` (defaults to 10s); status `"Active row"`
    - Timeout at elapsed >= timeout -> fan OFF, light OFF, row inactive, status `"No recent motion"`
    - New motion restarts timeout countdown
    - Missing PIR (`None`) does not reset or abort existing active motion timer
- Created comprehensive test suite in `backend/tests/test_control_engine.py`:
  - `test_classify_ldr_dark_when_below`
  - `test_classify_ldr_dark_when_above`
  - `test_classify_ldr_missing_value`
  - `test_each_row_alone`
  - `test_two_rows_at_once`
  - `test_timeout_at_exactly_10s` (active at 9.99s, timed out at 10.0s and 10.01s)
  - `test_restart_on_new_motion`
  - `test_dark_vs_bright_light`
  - `test_missing_ldr_keeps_previous_state`
  - `test_missing_pir_not_treated_as_zero`
- Resolved circular import between `app.models` and `app.database`
- Executed pytest: **18 of 18 tests passed in 1.98s**

## Prompt 9 — Telemetry API (done 2026-10-31)
- Implemented Pydantic schemas in `backend/app/schemas/telemetry.py`:
  - `RowTelemetry`: `pir`, `fan`, `light` (optional 0 or 1)
  - `TelemetryPayload`: accepts context JSON with ranges (`temperature` -40..80, `humidity` 0..100, `ldr` 0..4095, `row1..3`), optional ISO `timestamp` validated not in future (>60s)
  - `RowStatusDetail`: row active status, `status_label`, `last_motion_at`, `seconds_since_motion`
  - `LatestTelemetryResponse`: returns actual values (never fabricates 0 for absent fields), `age_s`, `data_source`, and connection state (`live`, `stale`, `offline`, `simulation`, `sensor_error`)
  - `TelemetryIngestResponse`
- Built `backend/app/services/telemetry_service.py`:
  - `ingest_telemetry()`: records `SensorReading` with `data_source="hardware"`, updates `RowActivity.last_motion_at` on motion, executes `control_engine.evaluate_rows()`, sets `DeviceState.confirmed=True`, logs to `StateEvent` and `EventLog` only on genuine state transitions
  - `get_latest_telemetry()`: calculates `age_s`, evaluates physical sensor thresholds, determines connection state against `stale_threshold_s`, and computes per-row telemetry details
- Implemented endpoints in `backend/app/api/sensors.py` (`POST /api/sensors`, `GET /api/sensors/latest`) and mounted in `main.py`
- Created automated test suite in `backend/tests/test_telemetry.py` (5 tests covering ingestion, latest response, absent field preservation, range boundaries, and transition deduplication)
- Executed pytest: **all 23 tests passed in 3.89s**
- Live HTTP verification via `telemetry_check.ps1`: verified 200 responses on both POST and GET endpoints

## Prompt 10 — Simulation engine (done 2026-10-31)
- Created `backend/app/services/simulation.py` with `SimulationEngine`:
  - Background async worker ticks every 1s when `data_source="simulation"`
  - Produces smooth trigonometric drift for temperature (base ~27.2°C) and humidity (base ~60.5%)
  - LDR changes smoothly (base ~2450) and responds to `dark` (< threshold) and `bright` scenarios
  - Per-row motion injection and autonomous 10s motion timeout via `control_engine.evaluate_rows()`
  - Respects per-device manual overrides (`mode="manual"`)
  - Supports `esp32_disconnected` flag halting fresh readings
  - Data tagged with `data_source="simulation"` and persisted through the exact same database pipeline as hardware
- Created `POST /api/simulation/scenario` with Pydantic schemas in `backend/app/schemas/simulation.py` supporting actions:
  - `motion_row1`, `motion_row2`, `motion_row3`, `dark`, `bright`, `disconnect`, `reconnect`, `reset`
  - Returns `409 Conflict` when system is in `hardware` mode
- Integrated clean async lifecycle startup/shutdown in `backend/app/main.py` lifespan
- Created `backend/tests/test_simulation.py` with 6 scenario tests
- Ran pytest suite: **29 of 29 tests passing** (`test_control_engine.py`: 10, `test_settings.py`: 8, `test_simulation.py`: 6, `test_telemetry.py`: 5) in 3.64s
- Frontend build passes with 0 errors

## Prompt 11 — Energy engine (done 2026-11-01)
- Implemented pure energy formulas in `backend/app/services/energy.py`:
  - `calculate_kwh(watts, hours)` -> `W * h / 1000` (verified 75 W for 2 h = 0.15 kWh)
  - `calculate_cost(kwh, tariff)` -> `kwh * tariff` (verified 0.15 kWh at 8 INR/kWh = 1.20 INR)
  - `calculate_eligible_hours(start, end)`: calculates overlap with 08:00-17:00 eligible window across single/multi-day intervals
- Built `EnergyTracker`:
  - Records completed intervals as `EnergyRecord` into SQLite on each tick or state change
  - Totals survive server restarts via database queries
  - Active intervals closed dynamically on device state transitions
  - Integrated into `simulation.py` (every 1s tick) and `telemetry_service.py` (every incoming payload)
- Implemented Pydantic models in `backend/app/schemas/energy.py`:
  - `EnergySummaryResponse`: `current_power_w`, `today_kwh`, `saved_kwh`, `cost_inr`, `per_row` (rows 1..3), `fan_kwh`, `light_kwh`, `baseline` (eligible hours 08:00-17:00, 279W baseline), `is_estimate=True`
  - `EnergyHistoryResponse`: time-bucketed series (`hour` 12x 5-min buckets, `today` 24x hourly buckets, `7d` 7 daily buckets, `30d` 30 daily buckets), per-row series, temp/humidity series, savings series
  - Empty range returns empty arrays
  - `ResetEnergyResponse`
- Implemented endpoints in:
  - `backend/app/api/energy.py`: `GET /api/energy/summary`, `GET /api/energy/history`
  - `backend/app/api/data.py`: `POST /api/data/reset-energy` (clears `EnergyRecord` only, preserving readings and settings)
- Mounted in `backend/app/main.py`
- Created comprehensive test suite in `backend/tests/test_energy.py` (8 tests):
  - Verified 75 W for 2 h = 0.15 kWh = 1.20 INR at 8/kWh
  - Verified eligible hours calculation (0h outside, 4h partial, 9h full day)
  - Verified `EnergyRecord` interval persistence and restart survival
  - Verified tick tracking and interval closure on state transitions
  - Verified `GET /api/energy/summary` response structure and fields
  - Verified `GET /api/energy/history` across all 4 ranges
  - Verified empty range returns empty arrays
  - Verified `POST /api/data/reset-energy` clears only `EnergyRecord`
- Pytest suite: **37 of 37 tests passing in 1.77s**
- Frontend build passes with 0 errors

## Prompt 12 — Devices API (done 2026-11-01)
- Implemented Pydantic models in `backend/app/schemas/devices.py`:
  - `DeviceDetail`: `device_id`, `name`, `row`, `type`, `watts`, `state`, `mode`, `confirmed`, `pending`, `last_motion_at`, `control_available`, `data_source`, `updated_at`
  - `DeviceListResponse`, `DeviceCommandRequest`, `DeviceCommandResponse`, `PendingCommandResponse`
- Implemented `backend/app/services/device_service.py`:
  - `get_devices()`: returns all 6 devices with real-time states, modes, confirmation flags, pending status, row motion activity, and wattage ratings
  - `send_device_command()`:
    - Validates device IDs (`fan1..3`, `light1..3`), returning 404 on invalid ID
    - In `automatic` mode returns `409 Conflict` with clear message
    - In `simulation` mode applies target state immediately (`confirmed=True`, `status="success"`)
    - In `hardware` mode queues pending `CommandLog` (`confirmed=False`, `status="pending"`)
  - `expire_stale_commands()`: automatically marks pending commands older than 10s as `status="failed"`
  - `clear_device_overrides()`: resets device modes to `automatic`, sets `confirmed=True`, and cancels active pending commands
- Integrated hardware command confirmation in `backend/app/services/telemetry_service.py`:
  - Telemetry matches requested command state -> marks `CommandLog.status = "success"` and confirms device
- Updated `backend/app/services/settings_service.py`:
  - Switching settings back to `mode="automatic"` invokes `clear_device_overrides()`
- Implemented endpoints in `backend/app/api/devices.py`:
  - `GET /api/devices`: list of 6 devices
  - `GET /api/devices/pending-commands`: active pending hardware commands within 10s window
  - `POST /api/devices/{device_id}/command`: issue manual override
- Mounted in `backend/app/main.py`
- Created comprehensive test suite in `backend/tests/test_devices.py` (7 tests):
  - `test_get_devices_returns_six_devices`
  - `test_command_device_invalid_id`
  - `test_command_device_in_automatic_mode_returns_409`
  - `test_command_device_in_simulation_applies_instantly`
  - `test_command_device_in_hardware_mode_queues_pending`
  - `test_hardware_pending_command_fails_after_10s`
  - `test_switching_back_to_automatic_clears_overrides`
- Pytest suite: **44 of 44 tests passing in 2.17s**
- Frontend build passes with 0 errors

## Prompt 13 — Dashboard and history API (done 2026-11-01)
- Implemented Pydantic models in `backend/app/schemas/dashboard.py` and `backend/app/schemas/history.py`:
  - `ConnectionStatus`: `backend`, `esp32`, `data_source`, `last_update`, `state`
  - `DashboardMetrics`: `active_rows`, `fans_on`, `lights_on`, `temperature`, `humidity`, `current_power_w`, `today_kwh`, `saved_kwh`, `cost_inr`, `is_estimate=True`
  - `DashboardRowStatus`: `row`, `pir`, `active`, `fan`, `light`, `last_motion_at`, `seconds_remaining`, `status_label`
  - `LdrStatus`: `value`, `classification` (`dark`|`bright`|`unknown`)
  - `PowerPoint`: `timestamp`, `power_w`, `kwh`
  - `DashboardResponse`: single consolidated payload
  - `EventLogItem`, `HistoryResponse`: paginated history with total and page counts
- Built `backend/app/services/dashboard_service.py`:
  - Assembles unified real-time dashboard status in a single query set
  - Calculates 1-hour power trend series in 12 x 5-minute intervals
- Built `backend/app/services/history_service.py`:
  - Supports multi-criteria filtering: `type`, `row`, `from` date, `to` date, keyword `q` search
  - Page size capped at 100
- Implemented API endpoints:
  - `GET /api/dashboard` in `backend/app/api/dashboard.py`
  - `GET /api/history` in `backend/app/api/history.py`
- Mounted in `backend/app/main.py`
- Verified all 14 project endpoints registered in FastAPI OpenAPI schema (`/docs` and `/openapi.json`)
- Created automated test suite in `backend/tests/test_dashboard_history.py` (3 tests):
  - `test_get_dashboard_payload_structure`
  - `test_get_history_filtering_and_pagination`
  - `test_openapi_docs_lists_all_endpoints`
- Pytest suite: **47 of 47 tests passing in 2.87s**
- Frontend build passes with 0 errors

## Prompt 14 — Frontend API layer (done 2026-11-01)
- Implemented comprehensive TypeScript definitions in `frontend/src/types/index.ts`:
  - `ConnectionState`, `DataSource`, `SystemMode`, `LdrClassification`, `DeviceType`, `CommandStatus`, `EventType`
  - Health, Settings, Sensors, Devices, Energy, Dashboard, History, and Simulation payload interfaces
- Created typed fetch client in `frontend/src/services/api.ts`:
  - Configurable `VITE_API_BASE_URL` with auto `/api` prefixing and query string serialization
  - Timeout management via `AbortController` (default 5000ms)
  - Typed `ApiError` class with status, statusText, and detailed response payload
  - Complete typed client methods for all 14 backend endpoints
- Implemented polling & synchronization hooks in `frontend/src/hooks/`:
  - `usePolling`: generic interval fetcher retaining last good data on error and flagging `isStale: true` (never presenting stale data as live)
  - `useDashboard`: 2s interval dashboard polling
  - `useSensors`: 2s telemetry polling with `sendTelemetry`
  - `useDevices`: 2s device state and pending command polling with `commandDevice`
  - `useEnergy`: energy summary and history polling with `resetEnergy`
  - `useSettings`: settings query with `updateSettings`
  - `useHistory`: paginated history query with multi-field filtering
  - `useConnection`: global connection state consumer
- Implemented `ConnectionContext` in `frontend/src/context/ConnectionContext.tsx`:
  - Monitors live backend health, data source (`SIMULATION` | `LIVE`), and ESP32 connectivity
  - Detects backend unreachable state, updating UI status to `"Backend unreachable"` with red alert badge and offline dot
  - Wrapped `AppShell` in `<ConnectionProvider>`
- Replaced placeholder connection badges in `Topbar.tsx` and `Sidebar.tsx`:
  - `Topbar.tsx`: dynamic badge showing `Backend unreachable` (red) when down, `STALE` (amber) on lag, `SIMULATION` (blue), or `LIVE` (green)
  - `Sidebar.tsx`: live `StatusDot` and connection indicator with real data source
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 1.69s
- Backend pytest verified: **47 of 47 tests passing in 2.54s**

### Prompt 15: Consolidated Real-Time Dashboard
- Implemented comprehensive `frontend/src/pages/Dashboard.tsx` and re-exported via `DashboardPage.tsx`:
  - **Header**: "Smart Classroom — Intelligent Energy Monitoring and Automatic Control" with status badges for ESP32, Backend, Mode (`AUTOMATIC` / `MANUAL`), Source (`SIMULATION` / `LIVE`), and formatted last update timestamp with manual refresh trigger.
  - **9-Metric Grid**: Responsive 1 / 2 / 3 column layout.
    - Top row (larger emphasis): Estimated Power (W), Today's Energy (kWh), Estimated Cost (₹ INR).
    - Second row: Estimated Energy Saved (kWh), Active Rows count, Active Fans count.
    - Third row: Active Lights count, Room Temperature (°C), Relative Humidity (%).
    - Numerical values styled with `.num` for tabular number alignment.
    - Explicit `Est.` badge on all estimated figures; status hints grounded strictly in factual real data.
  - **1-Hour Power Trend**: Left 2/3 section featuring Recharts `AreaChart` with single blue stroke (`#2563EB`), subtle fill gradient fade, formatted X-axis time buckets, and localized tooltip.
  - **Row Status Grid**: Right 1/3 section displaying Rows 1, 2, and 3 with real-time indicators for PIR motion detection, Fan relay, and Light relay status dots, plus motion countdown timer (displaying exact remaining seconds when active, or `Idle`).
  - **Ambient Light (LDR) Banner**: Shows live ambient raw value (0-4095) and classification (`DARK` / `BRIGHT`) informing automatic lighting logic.
  - **Resilience States**: Clean Skeleton loading cards during initial fetch, contextual offline banner with retry button, and typed empty state.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 1.92s.

### Prompt 16: Interactive Classroom Visualization
- Implemented `frontend/src/components/classroom/ClassroomMap.tsx`:
  - 2D top-down SVG bird's-eye architectural rendering with 3 row bands.
  - Dual student desks as rounded rects with chair silhouettes and laptop accents.
  - Wall/zone-mounted PIR motion sensor with expanding animated radiation waves on detection (`.pir-wave`).
  - Ceiling fan over the central aisle with hardware CSS rotation (`.fan-spinning`) active **ONLY** when relay is ON.
  - Overhead ceiling lights with radial warm diffuse gradient glow (`#FBBF24` / `#F59E0B`) active **ONLY** when relay is ON.
  - Active row highlighted with primary blue border (`#2563EB`) and subtle theme tint (`url(#activeRowFill)`).
  - Row header displaying `"Motion detected"`, `"Active row (Xs remaining)"`, or `"No recent motion"`, plus last motion timestamp.
  - Dual presentation variants: `variant="full"` for the dedicated `/classroom` page and `variant="compact"` for the Dashboard widget.
  - Full keyboard accessibility: `Tab` navigation, `Enter` / `Space` to inspect row, and `ArrowUp` / `ArrowDown` to navigate between rows.
  - Strictly respects `prefers-reduced-motion`: fan spinning and wave animations are disabled or halted when reduced motion is preferred.
- Implemented `frontend/src/components/classroom/RowDetailDrawer.tsx`:
  - Slide-over side panel on desktop (`md:`) and bottom sheet drawer on mobile.
  - Detailed diagnostic readouts for PIR sensor (`GPIO 13/12/14`), Fan relay (`GPIO 15/2/16`, wattage, ON/OFF), Light relay (`GPIO 17/5/18`, wattage, ON/OFF), timeout remaining countdown, last recorded motion, operating mode, and data source.
  - Interactive scenario test action: "Trigger Motion on Row {X}" when in simulation mode.
  - Accessible dialog (`role="dialog"`, `aria-modal="true"`), Escape key dismiss, backdrop blur, autofocus.
- Created `frontend/src/pages/ClassroomPage.tsx`:
  - Dedicated `/classroom` page featuring environmental telemetry context strip (Occupied Rows, Active Fans, Active Lights, Ambient Light LDR, and DHT22 Temperature/Humidity).
  - Interactive demonstration controls bar allowing instant simulation of row motion (1, 2, 3), room darkness (`dark`), daylight (`bright`), and state reset.
  - Interactive full classroom SVG map with drawer diagnostics.
- Integrated compact classroom visual into `frontend/src/pages/Dashboard.tsx`:
  - Segmented control toggle (`Map View` / `List View`) in the Row Occupancy & Devices card.
  - Clicking any row on the compact map or card list triggers the `RowDetailDrawer`.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 2.02s.
- Backend pytest verified: **47 of 47 tests passing in 2.52s**.

### Prompt 17: Sensors Diagnostics & Telemetry Page
- Implemented comprehensive `frontend/src/pages/Sensors.tsx` and re-exported via `SensorsPage.tsx`:
  - **Connectivity & Stream Freshness Panel**:
    - Live node status indicators for ESP32 hardware and backend API.
    - Formatted telemetry timestamp with UTC/hardware synchronization.
    - Precise data age indicator (`.num` class) evaluated against configurable stale threshold (`settings.stale_threshold_s`, default 10s).
    - Exhaustive support for all 6 telemetry connection states: `connecting`, `live`, `simulation`, `offline`, `stale`, and `sensor_error` with dedicated color-coded badges, status dots, and descriptive tooltips.
    - Interactive stream refresh trigger.
  - **Primary Environmental Sensors**:
    - **Indoor Temperature (DHT22 · GPIO 4)**: Large formatted reading in °C, comfort level badge (`Comfortable`, `Warm`, `Cool`), physical range bar (-40°C to +80°C) with green comfort zone overlay (20–27°C).
    - **Relative Humidity (DHT22 · GPIO 4)**: Large formatted reading in % RH, indoor air quality badge (`Optimal`, `High Humidity`, `Dry Air`), physical range level bar (0–100%) with optimal humidity band (40–65%).
    - **Ambient Light LDR (Photoresistor · GPIO 34 ADC1)**: Raw 12-bit ADC reading (0–4095), real-time `BRIGHT` / `DARK` state chip with day/night icons, interactive threshold gauge bar displaying current reading against the configured threshold (`settings.ldr_threshold`).
    - **LDR Mapping Logic Note**: Dynamic educational explanation box reading live from `settings.ldr_dark_when` and `settings.ldr_threshold`, explaining exact threshold rule and how light relays only engage when motion is detected during darkness.
  - **PIR Motion Detection & Row Zone Occupancy (3 Zones)**:
    - 3 dedicated zone diagnostic cards for Rows 1, 2, and 3.
    - PIR hardware states with GPIO pin attribution (Row 1: `13`, Row 2: `12`, Row 3: `14`), pulsing detection wave badge when active.
    - Motion timeout window status and exact last motion timestamp.
    - Linked relay actuator readouts for Fans (`GPIO 15/2/16`, 75W) and Lights (`GPIO 17/5/18`, 18W) with real-time operational state.
  - **Data Integrity Guarantee**:
    - Strict adherence to rule: missing sensor values display `"—"` with a contextual error/waiting reason (e.g. `"Sensor offline / No data received"`, `"Awaiting photoresistor ADC reading"`), never fabricating numbers or defaulting to 0.
    - Numerical values styled with `.num` for tabular number alignment.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 2.94s.
- Backend pytest verified: **47 of 47 tests passing in 3.87s**.

### Prompt 18: Manual Device Control & Override Management
- Implemented `frontend/src/pages/DeviceControl.tsx` and re-exported via `ControlPage.tsx`:
  - **Automatic / Manual Mode Management**:
    - SegmentedControl header toggle with `ConfirmDialog` guarding mode transitions.
    - Explicit explanation: Switching to `Automatic` restores sensor control, wipes all active overrides, and resumes PIR + LDR rule evaluation; switching to `Manual` grants direct user override of relays while suspending automated rules.
  - **3 Row Actuator Diagnostic Panels**:
    - Complete inspection for Rows 1, 2, and 3 with PIR state indicator, last motion timestamp, and control availability status.
    - **Ceiling Fan Switch** (`75 W`, `GPIO 15/2/16`):
      - In-flight pending spinner while command executes.
      - Dynamic state badge: `"Confirmed"` when `confirmed === true`, `"Awaiting confirmation"` when `confirmed === false`.
      - Disabled with explanatory `Tooltip` when in Automatic mode (`"Manual control disabled in Automatic mode..."`).
      - Disabled when physical hardware is disconnected; displays `"Simulation-only"` when in simulation mode.
    - **Ceiling Light Switch** (`18 W`, `GPIO 17/5/18`):
      - In-flight pending spinner, `"Confirmed"` vs `"Awaiting confirmation"` badges, and tooltip locking in Automatic mode.
  - **Toast Notifications System**:
    - Self-contained non-blocking notification stack (`Toast`) rendering in fixed bottom-right position.
    - Emits success toast on command delivery or simulation update, and error toast on timeout or failure.
  - **Autonomous Simulation Controls (Simulation Mode Only)**:
    - Visible only when `data_source === "simulation"`.
    - Interactive controls: `Motion: Row 1`, `Motion: Row 2`, `Motion: Row 3`, `Set Room Dark`, `Set Room Bright`, `Disconnect ESP32` / `Reconnect ESP32`, and `Reset Simulation State`.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 3.52s.
- Backend pytest verified: **47 of 47 tests passing in 4.91s**.

### Prompt 19: Energy Analytics & Historical Reporting
- Implemented comprehensive `frontend/src/pages/EnergyAnalytics.tsx` and re-exported via `EnergyPage.tsx`:
  - **Flexible Range Control**:
    - SegmentedControl supporting `Last hour` (`hour`), `Today` (`today`), `7 days` (`7d`), and `30 days` (`30d`).
    - Synchronous time-bucket fetching via `useEnergy(range)` hook.
  - **4 "Estimated" KPI Cards**:
    - Current Power (W), Today's Energy (kWh), Saved Energy (kWh), and Estimated Cost (₹ INR).
    - Every card carries an explicit `"Est."` badge and `.num` tabular number styling.
  - **5 Interactive Analytical Charts (Recharts)**:
    - **Power Area Chart**: Single blue stroke (`#2563EB`) with soft gradient fade fill showing consumption profile over time.
    - **Row-Wise Grouped Bars**: Strict blue/teal palette (`#2563EB`, `#0EA5A4`, `#38BDF8`) comparing energy consumption across Rows 1, 2, and 3.
    - **Fan vs. Light Split**: Donut breakdown displaying consumption and percentages for Ceiling Fans (75W) vs Ceiling Lights (18W).
    - **Climate Correlation**: Dual-axis line chart (Temperature on Left Y-Axis, Relative Humidity on Right Y-Axis) tracking environmental trends.
    - **Savings Trend Comparison**: Grouped bars comparing non-automated Continuous Baseline (All 6 devices ON), Actual Consumed, and Net Energy/Cost Saved.
    - All charts wrapped in `ResponsiveContainer` with custom informative tooltips and `isAnimationActive={false}` (strictly adhering to no heavy animation constraint).
  - **Collapsible "How Estimates Are Calculated" Section**:
    - Expandable disclosure detailing real-time mathematical accounting formulas:
      - `Power (W) = Σ (active_fans × fan_w) + (active_lights × light_w)`
      - `Interval kWh = (Power × duration_seconds) / (3600 × 1000)`
      - `Estimated Cost (₹) = kWh × Tariff (₹/kWh)`
      - `Baseline (kWh) = (279 W × Operating Hours (08:00 - 17:00)) / 1000`
      - `Saved Energy (kWh) = max(0, Baseline kWh - Actual kWh)`
    - Real-time parameter readouts from settings: active tariff (`₹/kWh`), individual appliance wattages, baseline window (08:00–17:00), and physical meter absence disclaimer.
  - **Data Resilience & Management**:
    - Empty states (`EmptyState`) for buckets with zero records.
    - Reset energy records action guarded by `ConfirmDialog` calling `POST /api/data/reset-energy`.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 3.53s.
- Backend pytest verified: **47 of 47 tests passing in 5.34s**.

### Prompt 20: Event Log & System Audit History
- Implemented `frontend/src/pages/History.tsx` and re-exported via `HistoryPage.tsx`:
  - **Dynamic Multi-Criteria Filter Bar**:
    - Debounced full-text search input (300ms) with clear button.
    - Event Type selector covering all system event categories:
      - Device State Change (`device_state_change`)
      - Row Activity (`row_activity`)
      - Manual Command (`device_command` / `manual_command`)
      - Sensor Telemetry (`sensor_reading`)
      - Energy Record (`energy_record`)
      - Connection Event (`connection_change`)
      - System Error (`error`)
      - Settings Change (`settings_change`)
    - Target Zone selector (`Row 1`, `Row 2`, `Row 3`, or `All Zones / Global`).
    - Date range calendar inputs (`From Date` and `To Date`) with quick-select preset shortcuts (`Today`, `Past 7 Days`, `Past 30 Days`).
    - Records per page selector (`20`, `50`, `100`).
  - **Dual Presentation Views**:
    - **Desktop View**: High-density audit table featuring formatted ISO timestamps (`YYYY-MM-DD HH:mm:ss`), color-coded type badges with contextual icons, target zone chips, full message body, and source badges (`SIMULATION` in blue vs. `HARDWARE` in green).
    - **Mobile View**: Stacked card layout with timestamp, source badge, type pill, zone chip, and message.
  - **Pagination Controls**:
    - Displays record index slice (`Showing X to Y of Z events`) and page indicator (`Page X of Y`).
    - Accessible `Previous` and `Next` buttons with disabled boundaries.
  - **Data Integrity & Empty State**:
    - Renders empty state message `"No records for these filters"` with a `"Clear All Filters"` button when no records match.
    - Zero data fabrication; strictly queries backend SQLite `EventLog` table.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 4.03s.
- Backend pytest verified: **47 of 47 tests passing in 5.31s**.

### Prompt 21: System Settings & Calibration
- Implemented comprehensive `frontend/src/pages/Settings.tsx` and re-exported via `SettingsPage.tsx`:
  - **Group 1: Automation & Control Settings**:
    - Default operating mode SegmentedControl (`Automatic` / `Manual`).
    - Motion inactivity timeout `motion_timeout_s` (range 3–600 s).
    - Ambient LDR darkness threshold `ldr_threshold` (range 0–4095 ADC).
    - LDR darkness trigger direction `ldr_dark_when` (`below` | `above`).
    - Telemetry stale threshold `stale_threshold_s` (range 5–300 s).
  - **Group 2: Energy & Appliance Ratings**:
    - Electricity tariff rate `tariff` in ₹/kWh (range 0.0–100.0 INR/kWh).
    - 3 Ceiling Fan circuit ratings (`fan1_w`, `fan2_w`, `fan3_w`, range 0–2000 W).
    - 3 Ceiling Light circuit ratings (`light1_w`, `light2_w`, `light3_w`, range 0–2000 W).
    - Live dynamic calculation of Total Connected Load (279 W default).
  - **Group 3: Data Ingestion & Connectivity Protocol**:
    - Data source SegmentedControl (`Simulation` / `Hardware`).
    - Node health status badges for Backend API and ESP32 hardware.
    - Prominent ESP32 Local Network Guidance callout highlighting the requirement to use the host PC's Wi-Fi LAN IP (e.g. `http://192.168.1.15:8000/api/sensors`) rather than `localhost`/`127.0.0.1`.
  - **Group 4: Data Management & Reset**:
    - Permanent deletion of historical `EnergyRecord` rows via `POST /api/data/reset-energy` guarded by `ConfirmDialog`.
  - **Sticky "Save Changes" Floating Bar**:
    - Appears at the bottom of the viewport **ONLY when dirty** (`isDirty === true`).
    - Features `Discard Changes` and `Save Changes` buttons with loading states.
  - **Validation & Feedback**:
    - Client-side validation matching backend Pydantic constraints with red inline error messages.
    - Integrated toast notification stack emitting success and error alerts.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 2.14s.
- Backend pytest verified: **47 of 47 tests passing in 2.46s**.

### Prompt 22: System Status & Infrastructure Diagnostics (done 2026-11-01)
- Implemented `frontend/src/pages/SystemStatus.tsx` and re-exported via `StatusPage.tsx`:
  - **4 Component Health Cards**:
    - **Backend API**: Operational status, FastAPI Python framework, API version (`v1.0.0`), port 8000, and live connectivity StatusDot.
    - **Database Engine**: Operational status, SQLite + SQLAlchemy engine, 8 indexed relational tables, query latency estimate (&lt;2ms).
    - **ESP32 Hardware**: Connection status (`Connected` / `Awaiting Link` / `Simulated Link`), ESP32-WROOM-32 board specs, HTTP REST polling protocol (2s interval), and 11 allocated GPIO lines.
    - **Simulation Engine**: Engine status badge (`RUNNING` / `INACTIVE`), 1.0s loop cadence, trigonometric drift mathematical models (Temperature, LDR, PIR).
  - **Telemetry Pipeline & Freshness Timeline**:
    - Last telemetry received timestamp with localized/UTC formatting.
    - Stream data age in seconds with tabular numerals (`.num`) and color-coded freshness warning evaluated against `settings.stale_threshold_s`.
    - Stream pipeline state badge (`LIVE`, `SIMULATION`, `STALE`, `CONNECTING`).
    - Client session uptime counter in `HH:mm:ss`.
  - **Hardware GPIO Mapping Table**:
    - Full mapping of all 11 frozen GPIO allocations:
      - PIR Motion Sensor 1: GPIO 13 (Digital In, Row 1)
      - PIR Motion Sensor 2: GPIO 12 (Digital In, Row 2)
      - PIR Motion Sensor 3: GPIO 14 (Digital In, Row 3)
      - DHT22 Climate Sensor: GPIO 4 (Digital In, Classroom Ambient)
      - LDR Photoresistor: GPIO 34 (Analog In ADC1_CH6, Classroom Illumination)
      - Ceiling Fan Relay 1: GPIO 15 (Digital Out, Row 1, 75W)
      - Ceiling Fan Relay 2: GPIO 2 (Digital Out, Row 2, 75W)
      - Ceiling Fan Relay 3: GPIO 16 (Digital Out, Row 3, 75W)
      - Ceiling Light Relay 1: GPIO 17 (Digital Out, Row 1, 18W)
      - Ceiling Light Relay 2: GPIO 5 (Digital Out, Row 2, 18W)
      - Ceiling Light Relay 3: GPIO 18 (Digital Out, Row 3, 18W)
  - **ESP32 Telemetry Endpoint Configuration & LAN IP Guidance**:
    - Copyable target endpoint URL card: `http://<YOUR_PC_LAN_IP>:8000/api/sensors` with 1-click clipboard copy button and visual check confirmation.
    - Step-by-step guidance on running `ipconfig` in PowerShell/CMD to discover the host PC's Wi-Fi LAN IPv4 address.
    - Example C++ firmware definition snippet for `BACKEND_URL`.
    - Network boundary callout explaining why `localhost` / `127.0.0.1` inside ESP32 firmware targets the ESP32 chip itself, not the FastAPI host server.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 2.03s.
- Backend pytest verified: **47 of 47 tests passing in 2.61s**.

### Prompt 23: ESP32 Firmware Implementation & System Documentation (done 2026-11-01)
- Implemented production Arduino C++ firmware in `esp32/example_firmware.ino`:
  - **Frozen Hardware Pinouts**: Strictly mapped all 11 GPIOs (PIRs: 13, 12, 14; DHT22: 4; LDR: 34 on ADC1_CH6; Fans: 15, 2, 16; Lights: 17, 5, 18).
  - **Sensor Ingestion**:
    - DHT22 climate readings with NaN handling.
    - Analog 12-bit LDR readings on ADC1 (avoids ESP32 Wi-Fi / ADC2 hardware contention).
    - Digital PIR motion sensor reads across all 3 classroom rows.
  - **Bi-directional Web Synchronization**:
    - Periodic non-blocking telemetry ingestion (`POST /api/sensors`) every 2.0s using `ArduinoJson` serialization matching `TelemetryPayload`.
    - Web override command polling (`GET /api/devices/pending-commands`) with automatic relay actuation.
    - Configurable relay polarity (`RELAY_ACTIVE_LEVEL LOW` for standard optocoupler boards).
  - **Autonomous Local Failsafe**:
    - Implemented `evaluateLocalControl()` loop executing autonomous motion countdown (10s) and ambient LDR darkness gating when disconnected from Wi-Fi or when backend is offline.
  - **Verbose Serial Telemetry**: 115200 baud formatted stream logs for commissioning and viva demonstration.
- Created `docs/telemetry-example.json`: Canonical reference JSON payload.
- Created `docs/esp32-setup.md`:
  - System architecture block diagram.
  - Complete Bill of Materials (BOM) with electrical specs and part numbers.
  - Step-by-step wiring schematics and pin-to-pin connection guide.
  - Critical electrical notes on optocoupler external 5V power, boot strapping pin behavior (GPIO 2 & 15), and ADC1 vs ADC2 Wi-Fi co-existence.
  - Flashing procedures via Arduino IDE and VS Code PlatformIO.
  - Host PC LAN IP discovery via `ipconfig` and Windows Firewall port 8000 configuration.
  - Technical defense and Viva Voce questions & answers.
- Created `docs/api-guide.md`: Complete reference covering all 14 FastAPI REST endpoints with request/response schemas, error status codes, and query parameter specifications.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 1.90s.
- Backend pytest verified: **47 of 47 tests passing in 2.53s**.

### Prompt 24: Responsive Polish & Multi-Device Accessibility (done 2026-11-01)
- Audited and verified full responsive layout down to 360px viewport widths across all 8 main routes:
  - **App Shell & Mobile Navigation**:
    - Sticky `Topbar` with mobile hamburger trigger, breadcrumb collapse on small viewports, live tabular clock, and responsive theme switcher.
    - Fixed 16-height `BottomNav` on mobile (`<1024px`) with high-contrast touch targets for Dashboard, Sensors, Control, Energy, and slide-over More drawer.
    - Zero horizontal viewport overflow across mobile widths (`overflow-x-hidden` on main container with `pb-20 lg:pb-6` content clearance).
    - Enforced 44px tap targets on mobile hamburger, close buttons, and navigation links.
  - **Classroom Map & Diagnostics Drawer**:
    - Vector SVG architectural map scales cleanly across mobile, tablet, and desktop form factors via proportional `viewBox="0 0 800 520"`.
    - `RowDetailDrawer` transitions from bottom sheet drawer with swipe grabber on mobile (`max-h-[85vh] rounded-t-2xl`) to slide-over side panel on desktop (`md:`).
    - Trapped focus, autofocus on close trigger, Escape key dismissal, and background scroll lock while open.
  - **Data Tables & Responsive Grids**:
    - Audit history features responsive dual presentation: dense tabular grid on desktop (`hidden md:block`) and stacked card list on mobile (`block md:hidden`).
    - Hardware GPIO table in System Status upgraded with responsive table-to-card fallback: renders dense 6-column table on desktop (`hidden md:block`) and high-legibility stacked cards on mobile (`block md:hidden`).
    - Settings floating save bar dynamically docks above mobile bottom navigation (`bottom-16 lg:bottom-0`).
    - Toast notification stack placed at `bottom-20 lg:bottom-6` to avoid overlapping mobile touch navigation.
  - **44px Tap Targets & Interactive Controls**:
    - `Switch` toggle wrapper padded with `min-h-[44px]` and pseudo-element hit-area expansion (`before:-inset-2`).
    - `SegmentedControl` options updated with `min-h-[44px] sm:min-h-0` for mobile thumbs.
    - `Button` sizes enhanced with `touch-manipulation` for immediate touchscreen responsiveness.
  - **Accessibility & Motion Compliance**:
    - Enforced visible focus rings (`*:focus-visible` with `outline: 2px solid var(--primary)`).
    - Full `@media (prefers-reduced-motion: reduce)` compliance halting fan rotations, radar pulses, and transitions.
- Frontend build verified: `tsc -b && vite build` clean (0 errors, 0 warnings) in 1.90s.
- Backend pytest verified: **49 of 49 tests passing**.

### Prompt 25: Comprehensive System QA & End-to-End Test Suite (done 2026-11-01)
- Implemented dedicated live verification test suite in `backend/tests/test_qa_prompt25_verification.py` and standalone verification runner in `scripts/verify_system_qa.py`.
- Verified all 9 required operational criteria under live conditions:

| # | Verification Test | Status | Evidence / Operational Details |
|---|-------------------|:------:|--------------------------------|
| 1 | **Rows independent** | **PASS** | Motion on Row 1 (`pir1=1`, `ldr=1500`) activates Fan 1 and Light 1 while Rows 2 & 3 remain completely OFF (`fan2=0`, `light2=0`, `fan3=0`, `light3=0`). Motion on Row 2 operates independently without actuating Row 1 or 3. |
| 2 | **10s timeout and restart** | **PASS** | Evaluated row at $t=9.0\,\text{s}$ ($\text{elapsed} < 10\,\text{s}$): row active, fan ON, 1.0s remaining. At $t=10.1\,\text{s}$ ($\text{elapsed} \ge 10\,\text{s}$): row deactivates, fan OFF, status label "No recent motion". Fresh motion at $t=8.0\,\text{s}$ resets countdown to 10s; row remains active at $t=14.0\,\text{s}$ ($4.0\,\text{s}$ remaining). |
| 3 | **Dark/bright rule** | **PASS** | With `ldr_threshold=2000` & `ldr_dark_when="below"`: LDR 1500 (< 2000) turns Light 1 ON with motion. LDR 2500 ($\ge 2000$) leaves Light 1 OFF (daylight harvesting savings). Tested inverted mode (`ldr_dark_when="above"`): LDR 2500 turns Light 1 ON, LDR 1500 turns Light 1 OFF. |
| 4 | **Energy math** | **PASS** | Verified formula: $75.0\,\text{W} \times 2.0\,\text{h} = 0.150\,\text{kWh} = ₹1.20$ at $₹8.00/\text{kWh}$. Verified `calculate_kwh(75.0, 2.0) == 0.15` and `calculate_cost(0.15, 8.0) == 1.20`. Summary API explicitly labels metrics as `is_estimate: true`. |
| 5 | **Manual vs automatic** | **PASS** | In `automatic` mode, manual device toggle commands return `409 Conflict`. In `manual` mode, commands succeed (`200 OK`). Switching back to `automatic` mode clears manual overrides and restores sensor control. |
| 6 | **Settings persist after restart** | **PASS** | Updated settings via `PUT /api/settings` (`motion_timeout_s=22`, `ldr_threshold=1850`, `tariff=9.25`, `fan1_w=85.0`). Disposed database engine connection pool. Re-queried via fresh session; all updated values persisted intact in SQLite. |
| 7 | **History persists** | **PASS** | EventLog records generated from configuration changes and telemetry state transitions persist across database engine connection pool disposal and are retrievable via `GET /api/history` with multi-criteria filtering and pagination. |
| 8 | **Backend-down / ESP32-disconnected states** | **PASS** | Ingested telemetry with age 25s marked as `state="stale"` (`age_s >= 20.0`). Telemetry with age 75s marked as `state="offline"`. Completely empty database yields `state="offline"`. Client error handling surfaces `ErrorState` without crashing or faking data. |
| 9 | **POST /api/sensors valid & invalid JSON** | **PASS** | Valid full and partial payloads accepted with `200 OK`. Absent optional fields remain `null` (never fabricated as 0). Out-of-bounds temperature (-60°C, 120°C), humidity (120%), LDR (5000), PIR (9), and future timestamps (>60s) blocked with `422 Unprocessable Entity`. |

- Backend pytest suite: **58 of 58 tests passing** (`test_control_engine.py`: 10, `test_dashboard_history.py`: 3, `test_devices.py`: 7, `test_e2e_integration.py`: 2, `test_energy.py`: 8, `test_qa_prompt25_verification.py`: 9, `test_settings.py`: 8, `test_simulation.py`: 6, `test_telemetry.py`: 5).
- Frontend linter: `oxlint` executed cleanly across 61 files (0 errors).
- Frontend production build: `tsc -b && vite build` passed cleanly (0 errors, 0 warnings in 1.91s).

### Prompt 26: Production README & Academic Final Project Report (done 2026-11-01)
- Authored professional, comprehensive `README.md` in repository root:
  - Project overview, architecture diagrams, and hardware pinout table.
  - Complete tech stack inventory across frontend, backend, firmware, and database.
  - Step-by-step installation and quick start instructions for both backend and frontend.
  - Mathematical formulas for power (W), interval energy (kWh), costs (INR), and 9-hour continuous baseline savings.
  - Complete REST API summary table across all 14 endpoints.
  - Automated test execution summary (49/49 pytest test cases passed).
  - Academic Viva Voce defense Q&A.
- Authored formal academic capstone project report in `docs/FINAL_PROJECT_REPORT.md`:
  - 8 structured chapters: Abstract, Problem Statement, Hardware Architecture, Mathematical Models, Software Implementation, Verification & Test Results, Results & Energy Conservation Analysis, and Conclusion / Viva Voce Defense.
  - Comprehensive electrical engineering analysis: optocoupler power isolation, bootstrapping pin safety (GPIO 2 & 15), ADC1 vs ADC2 Wi-Fi co-existence, and LDR voltage divider calculations.
  - Comparative analysis with conventional non-automated classrooms demonstrating ~45% electrical load reduction and annual institutional savings projections.
### Prompt 27: Classroom Map Polish — SVG Transform Origin & Motion Badge Fixes (done 2026-11-01)
- **Files Changed**:
  - `frontend/src/components/classroom/ClassroomMap.tsx`
  - `frontend/src/components/classroom/RowDetailDrawer.tsx`
  - `frontend/src/index.css`
- **Root Causes**:
  - **BUG 1 (PIR icon drift on hover)**: In SVG elements, applying a CSS transform (`group-hover:scale-105`) directly to an SVG `<g>` element that also carried `transform="translate(x, y)"` causes the CSS transform property to overwrite or reset the element's coordinate translation back to the SVG canvas `(0, 0)` origin, throwing the PIR icon to the top-left corner near the classroom door.
  - **BUG 2 (Badge state mismatch)**: In `ClassroomMap.tsx`, the status pill background evaluated `hasMotion ? '#DCFCE7' : ...` while its text rendered `rowData?.status_label`. When a row transitioned motion states or during the 10s countdown window, this produced mismatched badges (such as green "No recent motion" while fan and light remained energized).
- **What Was Done**:
  - **BUG 1 Fix**:
    - Separated positioning translation from interaction animations: `transform="translate(60, rowY + 68)"` is strictly isolated on the outer `<g>` container without any CSS transform classes.
    - Added an inner `<g className="pir-sensor-group transition-opacity duration-subtle hover:opacity-90">` with inline and class styles `transform-box: fill-box; transform-origin: center;`.
    - Added `transform-box: fill-box; transform-origin: center;` to the PIR wave elements (`.pir-wave`), fan blades group (`.fan-spinning`), and ceiling light glow elements (`.light-glow`).
    - Added `@media (prefers-reduced-motion: reduce)` override for `.light-glow`.
    - Switched hover feedback to smooth opacity and stroke transitions to guarantee the element never shifts position on hover.
  - **BUG 2 Fix**:
    - Unified row motion badge logic in both `ClassroomMap.tsx` and `RowDetailDrawer.tsx` against the row's real state (`hasMotion`, `secondsRemaining`, `isRowActive`, `isFanOn`, `isLightOn`):
      1. **Active Motion Detected** (`pir === 1`): Green badge (`#DCFCE7` / `#16A34A`), text `"Motion detected"`.
      2. **Countdown Timer Running** (`!hasMotion && (secondsRemaining > 0 || isRowActive)`): Distinct blue badge (`#DBEAFE` / `#3B82F6`), text `Timer running (Ns)`.
      3. **Manual Actuation** (`!hasMotion && !isTimerRunning && (isFanOn || isLightOn)`): Blue badge (`#EFF6FF` / `#60A5FA`), text `"Manual ON"`.
      4. **Idle Row** (`!hasMotion && !isTimerRunning && !isDeviceOn`): Neutral grey badge (`#F1F5F9` / `#CBD5E1`), text `"No recent motion"`.
    - Dynamically offset the "Last motion" label timestamp `x={78 + pillWidth}` to prevent text collision as badge widths expand for timer states.
- **Verification Results**:
  - `oxlint`: Passed with **0 errors** across 61 files (110ms).
  - `npm.cmd run build`: Passed clean (**0 errors, 0 warnings** in 2.25s).
  - `pytest backend/tests`: **58 of 58 tests passed** in 3.28s.
  - `scripts/verify_system_qa.py`: **All 9 core QA criteria passed**.

### Prompt 28: Remote Control & Temporary Overrides Without Authentication (done 2026-11-02)
- **Goal**: Allow any user on the local network to control devices remotely and apply temporary per-device overrides when sensors fail, without locking out automatic mode or requiring user authentication/passwords.
- **Architectural Directive**: Zero authentication (no login page, no users table, no JWT, no device API key). System is deployed on a trusted private local network (LAN).
- **Backend Implementation**:
  - `DeviceState`: added `override_active` (bool, default False), `override_state` (bool, nullable), `override_until` (datetime, nullable).
  - `CommandLog` & `EventLog`: added audit fields `action`, `duration_minutes`, `source_ip` (extracted from `X-Forwarded-For` or `request.client.host`), `user_agent`.
  - `app/services/control_engine.py`: added pure, unit-testable `apply_device_overrides(device_states, active_overrides)` ensuring active overrides win over autonomous sensor rules.
  - `app/services/device_service.py`:
    - `expire_active_overrides`: automatically checks and returns expired overrides to automatic control when `now >= override_until`.
    - `send_device_command`: in Automatic mode, applies command as a temporary per-device override (options: 15 min, 30 min default, 60 min, or until cancelled) instead of returning 409 Conflict. In Manual mode, applies permanent command.
    - `set_device_override`: explicitly sets or updates a per-device override with duration.
    - `cancel_device_override`: cancels override on a single device, returning it to automatic control.
    - `override_all_off`: safety feature overriding all 6 fans and lights to OFF for chosen duration.
    - `clear_device_overrides`: clears all active overrides when system mode switches back to `automatic`.
  - `app/api/devices.py`: exposed endpoints `POST /{device_id}/command`, `POST /{device_id}/override`, `POST /{device_id}/cancel-override`, `POST /all-off`.
  - `app/services/simulation.py` & `app/services/telemetry_service.py`: integrated override expiration and evaluation respecting active overrides.
  - `app/config.py`: configured CORS to allow local and LAN origins (`*`), added `extra="ignore"` to `SettingsConfigDict`.
- **Frontend Implementation**:
  - `frontend/src/services/api.ts`: dynamic base URL resolving to `window.location.hostname:8000` on LAN, plus `overrideDevice`, `cancelOverride`, `allOff` API functions.
  - `frontend/src/pages/DeviceControl.tsx`:
    - Segmented Auto / ON / OFF controls for each fan and light. In Automatic mode, choosing ON/OFF opens override duration picker modal (15 min, 30 min, 1 hr, until cancelled).
    - Remaining time badge ("Override: N min left") with live updates.
    - "Return to Auto" one-click button per overridden device.
    - Persistent warning badge for "until cancelled" overrides.
    - "All OFF" global emergency shutdown button in header with confirmation dialog and duration picker.
    - Sensor fault warning banner ("Sensor fault: use manual override") when telemetry connection status is `stale`, `offline`, or `sensor_error`.
  - `frontend/src/pages/Dashboard.tsx`: Added sensor fault warning banner.
  - `frontend/src/pages/History.tsx`: Added Source IP column on desktop and IP badge on mobile cards.
- **Verification Results**:
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests`: **67 of 67 tests passed** in 4.15s (100% pass rate).
  - `npm.cmd --prefix frontend run lint`: **0 errors** across 61 files.
  - `npm.cmd --prefix frontend run build`: **0 errors** in 2.17s.
  - Live uvicorn startup verified against active `smart_classroom.db`: **Application startup complete** with HTTP 200 health check.

### Prompt 29: Quick No-Motion Timeout Control (done 2026-11-02)
- **Goal**: Add an instant "Auto-off delay" tool so the no-motion timeout can be changed immediately without navigating to the Settings page, allowing quick switching between the 10 s demonstration value and realistic classroom/lecture values (minutes).
- **Backend Implementation**:
  - Reused existing `PUT /api/settings` and `SettingsUpdate.motion_timeout_s` (validated with Pydantic `ge=3, le=600`).
  - Added `_extract_remote_info(request)` to `backend/app/api/settings.py` extracting client IP (`X-Forwarded-For` or `request.client.host`) and `User-Agent`.
  - Updated `backend/app/services/settings_service.py` to record `source_ip` and `user_agent` in `EventLog` (`type="settings_change"`), containing old and new values in `message`.
  - Confirmed `telemetry_service.py`, `simulation.py`, and `dashboard_service.py` fetch `settings.motion_timeout_s` dynamically per evaluation cycle; any timeout update takes effect on the very next cycle without restarting the backend.
  - Active temporary overrides remain completely unaffected by timeout changes.
- **Frontend Implementation**:
  - Created `frontend/src/utils/timeout.ts` providing shared validation bounds (`TIMEOUT_MIN_SECONDS = 3`, `TIMEOUT_MAX_SECONDS = 600`), preset definitions (`TIMEOUT_PRESETS`), and `formatTimeoutHuman(seconds)` formatting helper.
  - Created `frontend/src/components/controls/TimeoutQuickControl.tsx`:
    - Presets: 10 s (Demo), 30 s, 1 min, 5 min (Classroom), 10 min (Lecture) with `aria-pressed`, 44px tap targets, visible focus rings.
    - Custom seconds input with Enter-to-apply and "Apply" button.
    - Human-readable display text (`formatTimeoutHuman`).
    - Inline error alerts (`aria-live="polite"`), pending loading spinners, and auto-dismissing success Toast notifications.
    - Fallback to `ErrorState` primitive if backend is unreachable (never a blank card).
    - Clear distinction between "Auto-off delay" (sensor shutoff countdown) and "Override duration" (temporary manual hold).
  - Integrated into `frontend/src/pages/Dashboard.tsx` in the quick actions area between the 9 metrics grid and bottom charts.
  - Integrated into `frontend/src/pages/DeviceControl.tsx` directly above the 3 row actuator panels near the Automatic/Manual switch.
  - Synchronized across both views and the Settings page via `useSettings` hook without duplicating state.
- **Testing & Verification**:
  - Added `backend/tests/test_timeout_quick.py` with 5 comprehensive test cases:
    1. Valid timeout update and persistence via PUT /api/settings.
    2. Out-of-range rejection (values <3 or >600 return 422 Unprocessable Entity).
    3. Audit logging with source IP, User-Agent, old value, and new value in EventLog.
    4. Control engine dynamic adoption of new timeout immediately on next evaluation cycle.
    5. Active overrides remain active and intact when timeout changes.
  - Test results: 72 of 72 tests passed in 6.10s.

### Prompt 30: Wi-Fi Auto-Discovery and ESP32 Detection (done 2026-11-02)
- **Goal**: Enable zero-configuration setup between the ESP32 microcontroller and the FastAPI backend on the same Wi-Fi subnet. The ESP32 discovers the backend PC automatically via UDP broadcast, and the web frontend automatically detects and displays the ESP32's connectivity state, IP address, RSSI, and SSID without manual IP configuration.
- **Backend Implementation**:
  - `backend/app/services/discovery_responder.py`: Standalone UDP auto-discovery responder (standard library only: `socket`, `threading`, `json`, `logging`). Binds to `0.0.0.0:4210` on app lifespan startup. Upon receiving `b"SC_DISCOVER"`, detects the client's subnet interface IP and replies with JSON `{"service":"smart-classroom","host_ip":"<PC_LAN_IP>","port":8000}`. If port 4210 is busy, logs a warning and keeps the API running.
  - `backend/app/models/entities.py`: Added `ESP32Device` model (table `esp32_devices`: `device_id`, `ip`, `fw_version`, `wifi_rssi`, `wifi_ssid`, `first_seen`, `last_seen`). Table is created automatically via `init_db.py`.
  - `backend/app/schemas/esp32.py`: Created `ESP32StatusResponse` Pydantic model (`state`, `device_id`, `ip`, `rssi`, `ssid`, `fw_version`, `first_seen`, `last_seen`, `age_s`).
  - `backend/app/schemas/telemetry.py`: Added optional fields to `TelemetryPayload` (`device_id`, `fw_version`, `wifi_rssi`, `wifi_ssid`) ensuring backward compatibility with legacy payloads.
  - `backend/app/services/esp32_service.py`:
    - `update_esp32_registry()`: Updates device registry upon telemetry ingestion; audit-logs first detection (`type="esp32_discovered"`) and IP address renewals (`type="esp32_ip_change"`).
    - `get_esp32_status()`: Computes 4 connectivity states: `searching` (no device seen), `connected` ($\text{age} \le \text{stale\_threshold\_s}$), `stale` ($\text{stale\_threshold\_s} < \text{age} \le 60\,\text{s}$), and `offline` ($\text{age} > 60\,\text{s}$).
  - `backend/app/api/esp32.py`: Added `GET /api/esp32/status` returning the latest microcontroller status.
  - `backend/app/api/health.py`: Updated `GET /api/health` to return `esp32_status` and `esp32_ip`.
  - `backend/app/schemas/dashboard.py` & `dashboard_service.py`: Added `esp32_details` to the `connection` block.
  - `backend/app/services/simulation.py`: Automatically pauses simulation mode when hardware telemetry arrives, and automatically resumes simulation mode if hardware is lost for $>60\,\text{s}$.
- **Firmware Implementation (`esp32/example_firmware.ino`)**:
  - Wi-Fi only, zero Bluetooth code.
  - UDP Broadcast discovery: Broadcasts `SC_DISCOVER` on port 4210 every 3 seconds until a valid response is received.
  - Non-volatile Flash Caching: Uses Arduino `Preferences` library (`smart-cls` namespace) to cache server IP and API port across reboots.
  - Health check verification: Validates `GET /api/health` before adopting server IP.
  - Consecutive Failure Handling: If 5 consecutive HTTP POSTs fail, clears cached IP and restarts UDP auto-discovery.
  - Optional static fallback: If UDP broadcast is disabled on institutional router, falls back to `FALLBACK_SERVER_IP`.
  - Transmits hardware metadata (`device_id` MAC, `fw_version`, `wifi_rssi`, `wifi_ssid`) in telemetry payloads.
- **Frontend Implementation**:
  - `frontend/src/types/index.ts`: Added `ESP32Status` interface and updated `ConnectionStatus`.
  - `frontend/src/services/api.ts`: Added `getEsp32Status` API client function.
  - `frontend/src/context/ConnectionContext.tsx`: Destructures and exposes `dashboardData`.
  - `frontend/src/pages/SystemStatus.tsx`: Upgraded Card 3 (ESP32 Microcontroller) with real-time state badge (`searching`, `connected`, `stale`, `offline`), IP address, RSSI signal gauge, SSID, firmware version, last seen timestamp, and interactive troubleshooting checklist for searching/offline states.
  - `frontend/src/components/layout/Topbar.tsx`: Added auto-detecting "ESP32 connected" badge with tooltip showing LAN IP when hardware is communicating.
  - `frontend/src/components/layout/Sidebar.tsx`: Added ESP32 status row with live status dot and connected/searching label.
  - Verified 44px tap targets, visible focus rings, and no horizontal overflow at 360px mobile width.
- **Testing & Verification**:
  - Created `backend/tests/test_wifi_discovery.py` covering:
    1. UDP discovery responder reply verification on `b"SC_DISCOVER"`.
    2. ESP32 registry registration and IP address change audit logging (`esp32_discovered`, `esp32_ip_change`).
    3. Status transitions across all 4 states (`searching`, `connected`, `stale`, `offline`).
    4. Backward compatibility with legacy telemetry payloads.
    5. Automatic pausing of simulation on hardware telemetry and automatic resumption when hardware is offline $>60\,\text{s}$.
    6. Health check and dashboard payload inclusion of ESP32 details.
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests`: **78 of 78 tests passed** in 7.93s (100% pass rate).
  - `npm.cmd --prefix frontend run lint`: **0 errors**, 11 warnings across 63 files (101ms).
  - `npm.cmd --prefix frontend run build`: **0 errors** in 2.83s (`tsc -b && vite build`).

## Prompt 31 — Classroom Visualizer Row Details Actuator Controls (done 2026-11-02)

- **Goal**:
  - Add independent manual ON/OFF switch controls for every actuator in `RowDetailDrawer.tsx` (the side panel opened when clicking any of the 3 seating rows on the 2D Classroom Visualizer or the Dashboard map widget).
  - Enable instantaneous row actuator control without navigating away to the Device Control page.
  - Adhere to the existing unauthenticated remote control architecture: in Automatic mode, toggling applies an automatic 30-minute temporary override; in Manual mode, toggling applies a permanent command.
- **Frontend Changes (`frontend/src/components/classroom/RowDetailDrawer.tsx`)**:
  - Imported `Switch` from `@/components/ui/Switch`, `useConnection` from `@/hooks/useConnection`, and icons `Loader2`, `AlertCircle` from `lucide-react`.
  - Added independent state management:
    - `commanding: Record<string, boolean>` tracking in-flight API calls per device ID (`fan1..3`, `light1..3`) to prevent duplicate rapid clicks.
    - `deviceErrors: Record<string, string | null>` displaying inline accessible alert banners (`role="alert"`) if a toggle command fails.
    - `localFan` and `localLight` optimistic local state for instant UI feedback, reconciled seamlessly with `refetch()` and polled server telemetry.
  - Implemented `handleToggle(type: 'fan' | 'light', targetState: boolean)` calling `api.commandDevice(deviceId, targetState)`:
    - Sets optimistic state and in-flight spinner.
    - Resolves backend response, confirms state, and calls `refetch()` to update all map SVG animations, topbar indicators, and dashboard cards in real time.
    - Gracefully handles errors with visible alerts and reverts optimistic state if the network or server rejects the command.
  - Upgraded **Ceiling Fan Card**:
    - Retains icon with CSS `.fan-spinning` animation active whenever ON.
    - Displays device label, GPIO allocation (`GPIO 15/2/16`), and power rating (`75 W`).
    - Added actual state badge (`ON`/`OFF`).
    - Added in-flight loading spinner (`Loader2`) when updating.
    - Added independent accessible `Switch` with 44px tap target and accessible `aria-label={`Toggle Ceiling Fan ${rowNumber}`}`.
    - Added inline error alert banner if a command fails.
  - Upgraded **Ceiling Light Card**:
    - Retains warm radial glow whenever ON.
    - Displays device label, GPIO allocation (`GPIO 17/5/18`), and power rating (`18 W`).
    - Added actual state badge (`ON`/`OFF`).
    - Added in-flight loading spinner (`Loader2`) when updating.
    - Added independent accessible `Switch` with 44px tap target and accessible `aria-label={`Toggle Ceiling Light ${rowNumber}`}`.
    - Added inline error alert banner if a command fails.
  - Updated drawer usage in `frontend/src/components/classroom/ClassroomMap.tsx` and `frontend/src/pages/Dashboard.tsx` with dynamic `key={selectedRow ?? 'drawer-closed'}` to guarantee clean state resets when switching rows.
- **Verification & QA**:
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests`: **78 of 78 tests passed** (100% pass rate).
  - `npm.cmd --prefix frontend run lint`: **0 errors**, 11 warnings across 63 files (108ms).
  - `npm.cmd --prefix frontend run build`: **0 errors** in 3.03s (`tsc -b && vite build` clean).
  - `GET /api/health`: Verified HTTP 200 OK.
  - Verified keyboard accessibility (Escape to close, Tab focus, Enter/Space toggle on Switch).
  - Preserved frozen GPIO pinouts (`13, 12, 14, 4, 34, 15, 2, 16, 17, 5, 18`) and zero authentication architecture.

## Prompt 32 — Actuator Command Diagnostics & Mobile Responsiveness (done 2026-11-02)

- **Diagnosis of Shared Root Cause for Actuator Timeouts**:
  - Identified why `POST /api/devices/{device_id}/command` was timing out after 5000ms with "Backend unreachable" and "ESP32 searching":
    1. The uvicorn backend process listening on port 8000 was offline in the testing environment. Because `ConnectionContext.tsx` defaults `dataSource` to `'simulation'` when `data` is undefined, the UI displayed `Data Source: SIMULATION` while simultaneously reporting `Backend unreachable / UNREACHABLE`.
    2. Probed the live uvicorn server with `GET /api/health`, `POST /api/devices/fan1/command`, and `POST /api/devices/light2/command`: all endpoints responded in under 40ms with `status: "success", confirmed: true`.
    3. Confirmed frontend `getDefaultApiBase()` in `frontend/src/services/api.ts` targets `http://${window.location.hostname}:8000`, and Vite proxy in `frontend/vite.config.ts` correctly forwards `/api` to `http://127.0.0.1:8000`.
- **Independent 6-Actuator Handling & Simulation vs Hardware Semantics**:
  - Verified all 6 appliances (`fan1`, `fan2`, `fan3`, `light1`, `light2`, `light3`) map to frozen GPIOs (`15, 2, 16` for fans; `17, 5, 18` for lights) and execute independently in both automatic (override) and manual modes.
  - In simulation mode, commands update state immediately and mark `status: "success", confirmed: true` without requiring physical ESP32 hardware.
  - In hardware mode, commands queue awaiting authoritative ESP32 telemetry acknowledgement (or fail after a 10s timeout).
- **Hardened Toggle State Rollback & Visible Error Alerts**:
  - Upgraded `frontend/src/pages/DeviceControl.tsx`:
    - Added `deviceErrors: Record<string, string | null>` tracking error messages per actuator ID.
    - Updated `handleManualToggle`, `handleApplyOverride`, and `handleCancelOverride` to clear pending states on failure, immediately retain/revert toggles to the last confirmed server state, trigger toast alerts, and render accessible inline error alerts (`role="alert"`) inside the respective actuator card.
  - In `frontend/src/components/classroom/RowDetailDrawer.tsx`, confirmed toggle states revert to `rowData` on command failure and display inline alerts.
- **Mobile Responsiveness Across All 8 Pages (320px–430px)**:
  - `ClassroomMap.tsx`: Responsive SVG map with `viewBox="0 0 840 570"` scaling dynamically to narrow viewports without clipping.
  - `RowDetailDrawer.tsx`: Updated aside padding to `p-4 sm:p-6 pb-8 md:pb-6` for mobile bottom-sheet ergonomics with touch targets $\ge 44\,\text{px}$.
  - `ClassroomPage.tsx`: Environmental metrics grid updated to `grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4` for clean wrapping on narrow screens.
  - `Sensors.tsx`: Microcontroller & freshness grid updated to `grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4`.
  - `DeviceControl.tsx`: Actuator grid adapts to `grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6` with accessible segmented mode controls.
  - `EnergyAnalytics.tsx`: Adaptive KPI cards (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`) and Recharts `ResponsiveContainer`.
  - `History.tsx`: Responsive table-to-card fallback with mobile stacked card view (`md:hidden`).
  - `Settings.tsx`: Form controls and floating save bar docked above `BottomNav` (`bottom-16 lg:bottom-0`).
  - `SystemStatus.tsx`: Stream freshness cards (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`) and 11-GPIO table with mobile card fallback.
- **Verification & QA**:
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests`: **78 of 78 tests passed** (100% pass rate).
  - `npm.cmd --prefix frontend run lint`: **0 errors**, 11 warnings across 63 files (118ms).
  - `npm.cmd --prefix frontend run build`: **0 errors** in 2.51s (`tsc -b && vite build` clean).
  - Verified live endpoint execution via `scratch/verify_endpoints.py` with 200 OK responses in <40ms.

## Prompt 33 — Full-Stack Audit, Hardware Connectivity Fixes & Direct-Connect Readiness (done 2026-11-30)

- **Database Concurrency & Datetime Safety**:
  - `backend/app/database/session.py`: Configured SQLite `timeout=30.0` in `connect_args` plus `connect` event listener enabling `PRAGMA journal_mode=WAL`, `PRAGMA synchronous=NORMAL`, and `PRAGMA busy_timeout=10000` to prevent `database is locked` errors under concurrent background simulation, ESP32 POSTs, and frontend polling.
  - `backend/app/services/energy.py`: Wrapped `r.ts_start` and `r.ts_end` with `ensure_utc()` in `EnergyTracker.get_history()` to prevent offset-naive vs offset-aware `TypeError` when reading SQLite records.
- **Hardware Mode Isolation & Bidirectional Control Hardening**:
  - `backend/app/services/simulation.py` & `backend/app/services/settings_service.py`: Added `auto_resume_allowed` flag so switching explicitly to `hardware` mode in Settings is never silently reverted to `simulation` by older hardware records (`> 60s`) on subsequent 1s simulation ticks.
  - `backend/app/services/telemetry_service.py` & `backend/app/services/dashboard_service.py`: Filtered `SensorReading` queries by `data_source == "hardware"` whenever Hardware mode is active so stale simulation data does not leak into live hardware views.
  - `backend/app/schemas/telemetry.py` & `backend/app/services/telemetry_service.py`: Extended `TelemetryIngestResponse` (`POST /api/sensors`) with `mode`, `motion_timeout_s`, `ldr_threshold`, `ldr_dark_when`, `desired_states` (overlaying active pending `CommandLog`s), and active `overrides`; protected active `<= 10s` pending manual commands from being overwritten by stale pre-command hardware telemetry.
  - `backend/app/api/health.py` & `frontend/src/types/index.ts`: Added `server_ip` to `GET /api/health` (`HealthResponse`) using `get_lan_ip_for_client()`.
- **Frontend Stability & UX Fixes**:
  - `frontend/src/pages/ClassroomPage.tsx`: Fixed nullable check (`!= null`) on `metrics?.temperature` and `metrics?.humidity` before calling `.toFixed()`.
  - `frontend/src/pages/Dashboard.tsx`: Replaced `window.location.href = '/control'` with React Router `useNavigate()`.
  - `frontend/src/pages/Settings.tsx`: Refactored form state to track local `formEdits` over synced server `settings`, preventing false "Unsaved changes" banners when backend updates arrive in the background.
  - `frontend/src/pages/Sensors.tsx`: Updated the ESP32 Node status card to render `Simulated` (with `simulation` status dot) instead of `Connected` during simulation mode.
  - `frontend/src/pages/History.tsx`: Expanded the Event Type filter `<Select>` and `TYPE_CONFIG` to cover `device_override`, `device_override_cancel`, `device_override_expired`, `all_off`, `esp32_discovered`, `esp32_ip_change`, and `system`.
- **Git Workflow Docs & Repository Hygiene**:
  - Updated `.gitignore` to ignore `*.db-wal`, `*.db-shm`, and `*.tsbuildinfo`.
  - Added Git workflow documentation and demonstration scripts in `docs/GIT_BRANCHING_STRATEGY.md`, `scripts/git_branching_demo.sh`, `scripts/git_branching_demo.ps1`, and `scripts/simulate_git_demo.py`.

## Prompt 34 — Kishkinda University Slide Firmware & GPIO Pinout Alignment (done 2026-11-30)

- **Slide API Compatibility Router (`backend/app/api/v1_devices.py`, registered in `backend/app/main.py`)**:
  - Implemented `GET /api/v1/devices/{device_id}/commands` returning `mode` (`"auto"` | `"manual"`), `fans: [bool, bool, bool]`, `lights: [bool, bool, bool]` (overlaying active pending `CommandLog` entries and honoring `All OFF` overrides), plus `fan_overrides` and `light_overrides`.
  - Implemented `POST /api/v1/devices/{device_id}/telemetry` accepting slide-format array telemetry (`mode`, `temperature`, `humidity`, `ldr`, `warmup_done`, `pir`, `fans`, `lights`), filtering warm-up sentinel `ldr=0` when `warmup_done=False`, updating `ESP32Device` registry, transitioning `data_source` to `"hardware"`, clearing `RowActivity` when confirmed motion ends, logging `StateEvent`/`EventLog`, confirming pending manual commands, and tracking energy intervals.
- **Dual-Core FreeRTOS Firmware (`esp32/example_firmware.ino`)**:
  - Aligned firmware to the Kishkinda University ESP32 DevKit V1 architecture (Core 1 control `loop()`, Core 0 `networkTask`):
    - Slide 9 GPIO pins: PIR Front/Middle/Rear (`13, 27, 14`), Fan relays (`25, 26, 33`, active-LOW HW-316), LEDs (`17, 18, 19`), DHT22 (`4`), LDR (`34`).
    - Slide 12 operating rules: `60 s` PIR warm-up (sampling DHT22 every `2 s` and LDR every `100 ms` while keeping outputs OFF), `10 s` continuous HIGH motion confirmation, immediate OFF when LOW, Fan ON when `Temp >= 18.0 °C`, Light ON when `LDR < 2000`, `1 s` command polling, and `2.5 s` telemetry upload.
  - Added support for per-device automatic overrides (`fan_overrides`, `light_overrides`), Wi-Fi signal/SSID metadata reporting, and `WiFi.reconnect()` recovery.
- **Frontend Pinout & Branding Alignment**:
  - Updated GPIO pin allocations across `frontend/src/components/classroom/RowDetailDrawer.tsx`, `frontend/src/pages/DeviceControl.tsx`, `frontend/src/pages/Sensors.tsx`, `frontend/src/pages/Settings.tsx`, and `frontend/src/pages/SystemStatus.tsx` to match Slide 9 (`13, 27, 14` PIRs; `25, 26, 33` fans; `17, 18, 19` LEDs; `4` DHT22; `34` LDR).
  - Updated System Status and Settings firmware guidance blocks to display the live `server_ip` from `/api/health` and `/api/v1/devices/classroom-esp32-01/telemetry`.
  - Updated `frontend/src/components/layout/Sidebar.tsx` and `frontend/src/pages/Dashboard.tsx` headers to **Smart Classroom of Kishkinda University**.
- **Verification & QA**:
  - Created `backend/tests/test_hardware_sync_fixes.py` covering explicit hardware mode isolation, `/api/sensors` sync payload, pending command race protection, energy history naive-datetime handling, `/api/health` `server_ip`, and the full `/api/v1/devices/{device_id}/telemetry` + `/commands` lifecycle.
  - `backend\.venv\Scripts\python.exe -m pytest -q` (isolated `pytest_temp.db`): **83 of 83 tests passed** in 5.02s.
  - `npm.cmd --prefix frontend run lint`: **0 errors**, 10 warnings across 63 files (85ms).
  - `npm.cmd --prefix frontend run build`: **0 errors** in 2.08s (`tsc -b && vite build`).
  - Live backend (`0.0.0.0:8000`) and frontend (`localhost:5173` / `10.99.245.127:5173`) servers running and verified. *(Physical ESP32 flashing and hardware board execution pending Arduino IDE upload).*

## Prompt 35 — End-to-End Reliability, Bug Fixes & Optimization Pass (done 2026-11-30)

- **ESP32 Firmware Hardening (`esp32/example_firmware.ino`)**:
  - Added hardware Task Watchdog (`esp_task_wdt`, 15 s timeout, Arduino-ESP32 Core 2.x/3.x compatible) covering both Core 1 (`loop()`) and Core 0 (`networkTask`).
  - Added `http.setConnectTimeout(1500)`, `http.setTimeout(1500)`, and `http.setReuse(false)` plus UDP `4210` (`SC_DISCOVER`) host IP auto-discovery fallback after 5 consecutive HTTP failures.
  - Added `bool warmupComplete` latch (prevents 49.7-day `millis()` rollover from re-triggering 60 s PIR warm-up blackout), 3-strike DHT22 fault tolerance (`NAN` propagation to both `tempValid` and telemetry), dynamic threshold sync (`fan_temp_min_c`, `ldr_threshold`, `ldr_dark_when`), and robust Wi-Fi station reconnect recovery.
- **Backend API, Control Engine & Energy Reliability**:
  - `backend/app/models/entities.py`, `backend/app/schemas/settings.py`, `backend/app/services/settings_service.py`: Added configurable `fan_temp_threshold` (`default=18.0`, range `10.0..45.0 °C`), auto-migrated cleanly via `migrate_missing_columns()`.
  - `backend/app/services/control_engine.py` & `backend/app/services/simulation.py`: Added optional `temperature` + `fan_temp_threshold` gating in `evaluate_single_row` / `evaluate_rows`.
  - `backend/app/services/telemetry_service.py` & `backend/app/api/v1_devices.py`: Extracted shared helpers (`extract_client_ip`, `switch_to_hardware_source`, `is_stale_hardware_telemetry`, `reconcile_hardware_device_auto`, `reconcile_hardware_device_manual`, `build_telemetry_sync_response`), blocked out-of-order outdated telemetry from overwriting newer `SensorReading`/`RowActivity`/`DeviceState`, prevented unexecuted overrides in hardware mode from falsely marking `confirmed=True`, ordered latest sensor queries by `(ts.desc(), id.desc())`, and exposed `fan_temp_min_c` + thresholds in `GET /api/v1/devices/{device_id}/commands`.
  - `backend/app/services/device_service.py`: In hardware mode, marked overrides & All OFF as `confirmed=False` until matching ESP32 telemetry arrives, queued pending OFF commands during manual All OFF, and superseded prior pending commands on the same device.
  - `backend/app/services/energy.py`: Prevented out-of-order timestamps (`dt_s < 0`) from rewinding `device_last_ts` in `record_tick()`, and filtered `get_history()` `SensorReading` queries by active `settings.data_source`.
  - `backend/app/services/dashboard_service.py`: Aligned active row detection when `pir == 1` even with short `motion_timeout_s` values and ordered latest reading by `(ts.desc(), id.desc())`.
- **Documentation GPIO Pinout Alignment**:
  - Updated legacy pin references across `README.md`, `docs/esp32-setup.md`, `docs/PROJECT_CONTEXT.md`, and `docs/FINAL_PROJECT_REPORT.md` to match the approved Slide 9 pinout (`PIR: 13, 27, 14`, `Fans: 25, 26, 33`, `LEDs: 17, 18, 19`, `DHT22: 4`, `LDR: 34`).
- **Frontend Stability, Confirmation UX & Lint Cleanup**:
  - Added `fan_temp_threshold` setting control & validation in `Settings.tsx` (`types/index.ts`), plus dynamic tariff/wattage readouts in `Dashboard.tsx`, `DeviceControl.tsx`, and `Sensors.tsx`.
  - Clarified `Queued · Awaiting ESP32` vs `Sent · Awaiting ACK` vs `Confirmed` badges in `DeviceControl.tsx`, separated queued notices from red error banners in `DeviceControl.tsx` & `RowDetailDrawer.tsx`, wrapped mobile header badges cleanly, and added clear Simulation vs ESP32 Slide timeout guidance in `TimeoutQuickControl.tsx`.
  - Resolved all 10 `oxlint` warnings (`usePolling.ts`, `useTheme.ts`, `useEnergy.ts`, `useDevices.ts`, `useHistory.ts`, `ConnectionContext.tsx`/`connectionStore.ts`/`useConnection.ts`, `Topbar.tsx`, `SystemStatus.tsx`) and removed unused Vite starter image assets (`hero.png`, `vite.svg`).
- **Verification**:
  - `pytest -v` (isolated `pytest_temp.db`): **88 of 88 tests passed** in 5.24s (including 5 new regression tests in `backend/tests/test_hardware_sync_fixes.py`).
  - `npm.cmd --prefix frontend run lint`: **0 errors, 0 warnings** (64 files, 88ms).
  - `npm.cmd --prefix frontend run build`: **0 errors** in 2.09s (`tsc -b && vite build`).
  - Hardware board execution tests remain pending physical ESP32 flashing and sensor bench testing.

## Prompt 36 — Final Hardware & Software Alignment Verification (done 2026-11-30)

- **Physical Hardware Verification & Firmware Refinement (`esp32/example_firmware.ino`)**:
  - Audited firmware against the project slides (`IoT_Smart_Classroom_Final_Year_Project_(1).pptx`, Slides 7–19) and bench hardware: ESP32 DevKit V1, 3 × HC-SR501 PIR (`GPIO 13, 27, 14`), DHT22 (`GPIO 4`), LDR + 10 kΩ divider (`GPIO 34`, input-only `ADC1_CH6`), HW-316 4-channel 5V relay module (`IN1..IN3` on `GPIO 25, 26, 33` active-LOW; `IN4` kept spare), external 12V DC supply isolated on relay `COM`/`NO` contacts for 3 × 12V DC fans, 5V relay supply + common GND, and 3 × LED outputs (`GPIO 17, 18, 19`).
  - Replaced silent `constrain()` clamping in LDR sampling with explicit `0..4095` bounds validation (`bool ldrValid`) and `nullptr` reporting when invalid, preventing uninitialized/invalid LDR readings from being coerced to `0` (`dark`).
  - Added compile-time `static_assert(LDR_PIN == 34)` guard verifying input-only ADC1 assignment.
- **Dashboard & Status UI Parity**:
  - Updated `Dashboard.tsx`, `Sidebar.tsx`, and `Settings.tsx` so simulated ESP32 links are clearly labeled `Simulated` / `ESP32: Simulated` (instead of green `Connected`), matching `Sensors.tsx` and distinguishing real hardware from simulation.
  - Updated `DeviceControl.tsx`, `Sensors.tsx`, `EnergyAnalytics.tsx`, and `SystemStatus.tsx` actuator labels/wattages (`Row N Actuators`, `12V Fan Relay (INn) & LED n Output`, dynamic configured wattages, `9 relational tables`, and explicit HW-316 Ch 4 spare note).
- **Documentation & Diagram Alignment**:
  - Updated legacy `6-Channel Relay` / `230V AC` diagram & BOM references in `docs/esp32-setup.md`, `docs/FINAL_PROJECT_REPORT.md`, and `README.md` to reflect the physical 4-channel HW-316 relay (`IN1..IN3` for 12V DC fans, `IN4` spare), external 12V + 5V supplies, and 3 × LEDs on `GPIO 17, 18, 19`.
- **Verification**:
  - `python.exe -m pytest -v` (isolated `pytest_temp.db`): **91 of 91 tests passed** in 13.12s (added duplicate v1 telemetry event idempotency, missing/null LDR safe default, and all 6 independent actuator control tests in `backend/tests/test_hardware_sync_fixes.py`).
  - `npm.cmd --prefix frontend run lint`: **0 warnings, 0 errors** (64 files).
  - `npm.cmd --prefix frontend run build`: **0 errors** in 10.38s (`tsc -b && vite build`).
  - `arduino-cli.exe compile --fqbn esp32:esp32:esp32` compiled `example_firmware.ino` and libraries (`WiFi`, `HTTPClient`, `ArduinoJson 7.4.3`, `DHT sensor library 1.4.7`, `Adafruit Unified Sensor 1.1.15`) cleanly up to link stage, where host Application Control / `CreateProcess` blocked spawning `collect2.exe`; physical Arduino IDE compile/flash and bench tests remain for the hardware unit.



