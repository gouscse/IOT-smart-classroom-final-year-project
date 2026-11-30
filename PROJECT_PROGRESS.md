# Project Progress — Smart Classroom IoT Energy Monitoring & Automatic Control

**Project Title:** Smart Classroom — IoT Energy Monitoring & Automatic Control  
**Academic Degree:** Bachelor of Technology (B.Tech) in Computer Science & Engineering (Final-Year Capstone Project)  
**Status:** **100% Completed (32 of 32 Prompts Done)**  
**Verification Date:** November 2, 2026  
**Repository Location:** `C:\Users\gous6\Desktop\major final sofware`

---

## 1. Executive Summary

The **Smart Classroom** platform is an industrial-grade, full-stack IoT solution that dynamically tracks classroom occupancy across 3 independent student seating rows, automates ventilation and illumination based on real-time infrared motion and ambient daylight lux thresholds, and delivers live energy accounting and savings projections without requiring high-voltage physical inline power meters.

All **32 sequential implementation prompts** have been completed, verified, and audited. The system includes:
- An asynchronous **FastAPI (Python 3.14)** backend with 18 REST API endpoints, full LAN subnet accessibility (`0.0.0.0:8000`), and zero-config dynamic client origin detection.
- A **Zero-Configuration Wi-Fi Auto-Discovery Daemon**: A background UDP responder listening on port `4210` responds to `SC_DISCOVER` broadcasts with the PC host LAN IP and API port 8000, eliminating manual IP configuration on the microcontroller.
- A persistent **ESP32 Microcontroller Registry**: SQLite table `esp32_devices` tracking device MAC address/ID, client IP, firmware version, Wi-Fi RSSI, and SSID, with automatic audit logging for discovery and IP changes.
- Automatic **Simulation Pausing & Resumption**: When physical ESP32 telemetry arrives, simulation automatically pauses; when hardware telemetry is lost for $>60\,\text{s}$, the system automatically resumes simulation mode.
- A **SQLAlchemy 2.0 + SQLite** relational database architecture with automatic, idempotent runtime schema migrations for backwards-compatible database upgrades.
- **Unauthenticated Remote Control & Temporary Per-Device Overrides**: In Automatic mode, operators can engage timed overrides (15 min, 30 min, 1 hr, or until cancelled) to bypass misbehaving or faulty sensors without taking the entire classroom offline. Expired overrides automatically return to autonomous sensor control.
- **Classroom Visualizer Row Details Actuator Controls**: The interactive Row Details drawer (accessible by clicking any row on the 2D Classroom Map from `/classroom` or the Dashboard) features independent, accessible toggle switches for each row's ceiling fan and ceiling light, with live state badges, in-flight spinners, visible inline error alerts, and seamless reconciliation with backend overrides.
- **Instant Auto-Off Delay Quick Control**: Rapid switching between 10 s demonstration timeout and realistic 5–10 min classroom holding periods directly from Dashboard and Device Control pages; synchronized via `useSettings` with audit logging of source IP and user-agent.
- **Global Safety "All OFF" Shutdown**: One-click override of all 6 classroom appliances to OFF with confirmation dialog and chosen duration.
- **Comprehensive Audit Trail**: Non-authenticated activity logging recording command action, duration, client source IP address (`X-Forwarded-For` / `client.host`), and `User-Agent`.
- **Sensor Fault Detection**: Proactive UI warnings alerting users to use manual overrides if hardware telemetry becomes stale, disconnected, or exhibits sensor errors.
- **React 18 + Vite + TypeScript + Tailwind CSS 3.4** Single-Page Application (SPA) with 8 production pages, responsive from 360px mobile to 1920px desktop.
- An interactive **2D architectural top-down SVG Classroom Map** with hardware CSS fan blade rotation and lighting glow.
- An **ESP32 microcontroller C++ firmware** with UDP auto-discovery, Preferences flash caching, dynamic re-discovery upon failures, and local autonomous failsafe rules.
- **78 of 78 automated backend pytest tests passing** (100% pass rate).
- **0 errors** across 63 frontend files checked with Oxlint and zero TypeScript compilation errors (`tsc -b && vite build` clean in 3.03s).

---

## 2. Complete Prompt-by-Prompt Implementation Audit

| Prompt # | Milestone Name | Status | Key Deliverables & Accomplishments |
|:---:|---|:---:|---|
| **01** | **Frontend Scaffold** | ✅ Complete | Vite 8 + React 18 + TypeScript SPA, Tailwind CSS 3.4, Lucide React, Recharts, Inter font bindings, 8 placeholder pages with React Router 7. Clean build with 0 errors. |
| **02** | **Backend Scaffold** | ✅ Complete | FastAPI application factory, Pydantic-settings config, CORS middleware, `/api/health` endpoint, Python venv at `backend/.venv`, health check scripts. |
| **03** | **Design Tokens** | ✅ Complete | Complete CSS variables design tokens palette in `frontend/src/index.css` for light and dark themes, tabular numerals (`.num`), smooth transitions, and reactive `useTheme` hook with system preference support. |
| **04** | **UI Primitives** | ✅ Complete | 16 accessible, dark-mode ready primitives in `frontend/src/components/ui/` (`Card`, `Badge`, `StatusDot`, `Button`, `Switch`, `Input`, `NumberField`, `Select`, `Tabs`, `Modal`, `ConfirmDialog`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`, `Tooltip`, `SegmentedControl`). |
| **05** | **App Shell** | ✅ Complete | Full layout shell in `frontend/src/components/layout/` (`Sidebar`, `Topbar`, `BottomNav`, `AppShell`), live tabular clock, data mode indicator badge, theme toggle, and mobile responsive drawer (<1024px). |
| **06** | **Database Models** | ✅ Complete | SQLAlchemy 2.0 ORM schemas in `backend/app/models/entities.py` (8 relational tables: `sensor_readings`, `device_states`, `row_activities`, `energy_records`, `settings`, `command_logs`, `event_logs`, `state_events`). |
| **07** | **Settings API** | ✅ Complete | `GET` and `PUT /api/settings`, Pydantic validation, settings change event logging, dynamic configuration for mode, timeout, thresholds, and tariffs. |
| **08** | **Control Engine** | ✅ Complete | Pure, testable control engine in `backend/app/services/control_engine.py` (0 web/DB dependencies): independent row evaluation, 10s countdown timer, timer restart on fresh motion, and dual-direction LDR daylight gating. |
| **09** | **Telemetry API** | ✅ Complete | `POST /api/sensors` ingestion, `GET /api/sensors/latest`, raw sensor storage, row activity updating, state event logging, missing value preservation (never fabricated as 0). |
| **10** | **Simulation Engine** | ✅ Complete | 1s async background drift loop in `backend/app/services/simulation_engine.py` generating smooth micro-climate curves, stochastic PIR movement, and `POST /api/simulation/scenario` manual injection. |
| **11** | **Energy Engine** | ✅ Complete | Interval energy integration in `backend/app/services/energy.py`: $P = \sum (\text{Fans} \times 75\,\text{W}) + (\text{Lights} \times 18\,\text{W})$, interval kWh, INR costs, 9-hour continuous baseline savings ($279\,\text{W}$ constant load from 08:00 to 17:00), `POST /api/data/reset-energy`. |
| **12** | **Devices API** | ✅ Complete | `GET /api/devices`, `GET /api/devices/pending-commands`, `POST /api/devices/{id}/command`. Strict mode safety: manual toggles blocked with `409 Conflict` in `automatic` mode. |
| **13** | **Dashboard & History API** | ✅ Complete | `GET /api/dashboard` consolidated real-time payload (metrics, row occupancy, micro-climate, power series); `GET /api/history` with debounced search, event categories, and pagination. |
| **14** | **Frontend API Layer** | ✅ Complete | Typed API client in `frontend/src/services/api.ts` with timeout handling and `ApiError` mapping; custom polling hooks (`usePolling`, `useDashboard`, `useSensors`, `useDevices`, `useEnergy`, `useHistory`, `useSettings`). |
| **15** | **Dashboard Page** | ✅ Complete | `frontend/src/pages/Dashboard.tsx`: 9 KPI summary cards, compact 2D classroom visualizer with row inspection drawer, 1-hour Recharts power consumption curve, quick action toggles. |
| **16** | **Classroom Visualizer** | ✅ Complete | Architectural top-down SVG map in `frontend/src/components/classroom/ClassroomMap.tsx`: 3 student row bands, spinning fan blades (CSS rotation active ONLY when ON), light with radial glow, PIR radiation waves, slide-over diagnostics drawer. Full `@media (prefers-reduced-motion)` compliance. |
| **17** | **Sensors Page** | ✅ Complete | `frontend/src/pages/Sensors.tsx`: Temperature & Humidity gauge cards, 12-bit ADC LDR card (raw count, Bright/Dark chip, threshold), 3 PIR row status cards, 6-state connection indicator (`live`, `simulation`, `connecting`, `stale`, `offline`, `sensor_error`). Missing values show `"—"` with context. |
| **18** | **Device Control Page** | ✅ Complete | `frontend/src/pages/DeviceControl.tsx`: Segmented Automatic/Manual switch with confirmation modal, 3 row actuator panels with pending spinners, `Confirmed` vs `Awaiting confirmation` badges, simulation toolbar (inject motion, toggle light, disconnect). |
| **19** | **Energy Analytics Page** | ✅ Complete | `frontend/src/pages/EnergyAnalytics.tsx`: Interactive range controls (`Last hour`, `Today`, `7 days`, `30 days`), 4 estimated KPI cards, row-wise grouped bars, fan vs light split donut, temperature/humidity dual-axis line, collapsible calculation formula guide. |
| **20** | **History Page** | ✅ Complete | `frontend/src/pages/History.tsx`: Filter bar (date range, category, row, debounced search), desktop dense data table, mobile stacked card view, source badges (`SIMULATION` / `HARDWARE`). |
| **21** | **Settings Page** | ✅ Complete | `frontend/src/pages/Settings.tsx`: Grouped configuration cards (Control, Energy, Connectivity, Data Management), floating sticky save bar docked above mobile navigation, client validation matching backend bounds, reset energy confirmation dialog. |
| **22** | **System Status Page** | ✅ Complete | `frontend/src/pages/SystemStatus.tsx`: 4 component health cards (API, DB, ESP32, Simulation), stream freshness timeline, copyable LAN endpoint block with `ipconfig` guide, complete 11-GPIO hardware allocation table with mobile card fallback. |
| **23** | **ESP32 Firmware & Docs** | ✅ Complete | Synthesizable Arduino C++ firmware in `esp32/example_firmware.ino` (Wi-Fi, 11 GPIO allocations, local autonomous failsafe loop, 2s telemetry reporting, command polling). Canonical JSON schema in `docs/telemetry-example.json` and comprehensive API guide in `docs/api-guide.md`. |
| **24** | **Responsive Polish** | ✅ Complete | Enforced 44px minimum tap targets across all interactive controls (buttons, switches, segmented controls), visible focus rings, toast docking offsets, table-to-card fallbacks at 360px viewport width, zero horizontal overflow. |
| **25** | **Tests and QA** | ✅ Complete | Pytest test suite expanded to 58 tests (100% passing). Frontend build clean (0 errors, 0 warnings in 1.98s). Oxlint clean (0 errors across 61 files). Live verification of all 9 core operational requirements via `scripts/verify_system_qa.py`. |
| **26** | **README & Final Report** | ✅ Complete | Comprehensive master documentation in `README.md` and academic report in `docs/FINAL_PROJECT_REPORT.md` with architecture diagrams, screenshot placeholders, PowerShell setup, troubleshooting, and viva defense Q&A. |
| **27** | **Classroom Map Polish** | ✅ Complete | Fixed PIR icon hover drift (SVG transform-box/transform-origin, separated translate from animation), applied the same fix to fan blades and light glow, and corrected the row motion badge so it reflects active motion vs. timer running vs. no recent motion. |
| **28** | **Remote Control & Overrides (No Auth)** | ✅ Complete | Added temporary per-device overrides (15m, 30m, 1h, until cancelled) in Automatic mode without 409 conflict, pure control engine override layer, All-OFF emergency shutdown button, audit logging with source IP / user-agent, sensor fault warning banner on Dashboard and Device Control, LAN API host resolution, and 8 dedicated remote override pytest tests. |
| **29** | **Quick No-Motion Timeout Control** | ✅ Complete | Added instant "Auto-off delay" tool with presets (10s Demo, 30s, 1m, 5m Classroom, 10m Lecture) and custom seconds input (3–600s) on Dashboard and Device Control; synchronized across views via `useSettings`; backend audit logging with source IP & user-agent; control engine dynamic timeout evaluation; unaffected active overrides; 5 new pytest tests (72 total passing). |
| **30** | **Wi-Fi Auto-Discovery & ESP32 Detection** | ✅ Complete | UDP discovery responder (port 4210, `SC_DISCOVER` -> host LAN IP + port 8000), persistent `esp32_devices` registry table, discovery & IP change audit logs, `GET /api/esp32/status` (searching/connected/stale/offline), backward-compatible telemetry schema, auto-pausing & auto-resuming simulation, updated ESP32 C++ firmware with Preferences flash caching and dynamic re-discovery, System Status real-time ESP32 Wi-Fi card, Topbar and Sidebar ESP32 status indicators, and 6 new pytest tests (78 total passing). |
| **31** | **Classroom Visualizer Row Details Actuator Controls** | ✅ Complete | Upgraded `RowDetailDrawer.tsx` (accessible from `/classroom` top-down map and Dashboard widget) with independent, accessible `Switch` toggle controls for each row's ceiling fan (`fan1..3`) and ceiling light (`light1..3`), live actual state badges (`ON`/`OFF`), in-flight spinners, visible inline error alerts, rapid click protection, and seamless backend API synchronization across both Automatic (30m override) and Manual modes. |
| **32** | **Actuator Command Diagnostics & Mobile Responsiveness** | ✅ Complete | Diagnosed shared root cause of actuator toggle timeouts (`fan1..3`, `light1..3`) relating to backend lifecycle status and Vite `/api` proxy routing; verified backend `0.0.0.0:8000` response times (<40ms) and independent execution of all 6 appliances in simulation and hardware paths; hardened toggle state rollback on failure with inline error alerts and toasts in both `DeviceControl.tsx` and `RowDetailDrawer.tsx`; audited and polished complete mobile responsiveness across 320px–430px viewports for all 8 pages. |

---

## 3. System Architecture & Tech Stack

```
                          +------------------------------------------------+
                          |            PHYSICAL SENSORS & RELAYS           |
                          |                                                |
                          |  PIR 1: GPIO 13   PIR 2: GPIO 12   PIR 3: 14   |
                          |  DHT22: GPIO 4    LDR:   GPIO 34 (ADC1_CH6)    |
                          |  Fans:  15, 2, 16 (75W)   Lights: 17, 5, 18    |
                          +-----------------------+------------------------+
                                                  |
                                           HTTP POST (2s)
                                      Wi-Fi / LAN Subnet
                                                  v
+----------------------------------------------------------------------------------+
|                           FASTAPI PYTHON BACKEND ENGINE                          |
|                                                                                  |
|  Endpoints:                                                                      |
|  - /api/health       - /api/sensors     - /api/devices     - /api/history        |
|  - /api/dashboard    - /api/energy      - /api/settings    - /api/simulation     |
|                                                                                  |
|  Engines:                                                                        |
|  1. Control Engine: Pure rules (10s timeout, LDR dark/bright, independent rows)  |
|  2. Energy Engine: Mathematical interval kWh, cost (INR), baseline comparisons   |
|  3. Simulation Engine: 1s background drift loop (Temp/Humidity/LDR/PIR)          |
|  4. Database: SQLAlchemy 2.0 ORM with SQLite (smart_classroom.db)               |
+-----------------------------------------+----------------------------------------+
                                          |
                                   REST API / Polling (2s)
                                          v
+----------------------------------------------------------------------------------+
|                            REACT 18 + VITE FRONTEND SPA                          |
|                                                                                  |
|  - Tailwind CSS 3.4 Design Tokens (Light/Dark theme, CSS variables)              |
|  - Topbar & Responsive 232px Sidebar Navigation                                  |
|  - 2D Architectural SVG Classroom Map (CSS blade rotation & light glow)         |
|  - Recharts Visualizations (Area curves, Grouped row bars, Split donuts)         |
|  - Accessible Primitives: 44px tap targets, focus rings, prefers-reduced-motion  |
+----------------------------------------------------------------------------------+
```

### Technology Breakdown
- **Frontend SPA**: React 18, Vite 8, TypeScript 5, Tailwind CSS 3.4, Recharts, Lucide React, React Router 7.
- **Backend API**: Python 3.14, FastAPI, Starlette, Pydantic v2, SQLAlchemy 2.0, Uvicorn.
- **Database**: SQLite 3 (`backend/smart_classroom.db`).
- **Firmware**: Arduino C++ (ESP32 Dev Module), Adafruit DHT, ArduinoJson v6/v7.
- **Verification Tools**: Pytest 9, AnyIO, Oxlint, PowerShell.

---

## 4. Frozen Hardware Pinouts (ESP32)

All 11 GPIO pins are strictly invariant across firmware, backend models, and user interfaces:

| Component | ESP32 GPIO | Direction | Type | Target Zone / Appliance | Rating |
|---|:---:|:---:|:---:|---|:---:|
| **PIR Motion Sensor 1** | `GPIO 13` | Input | Digital | Row 1 Seating Zone | 3.3V Logic |
| **PIR Motion Sensor 2** | `GPIO 12` | Input | Digital | Row 2 Seating Zone | 3.3V Logic |
| **PIR Motion Sensor 3** | `GPIO 14` | Input | Digital | Row 3 Seating Zone | 3.3V Logic |
| **DHT22 Climate Sensor** | `GPIO 4` | Input | Digital | Classroom Center Wall | Micro-climate |
| **LDR Photoresistor** | `GPIO 34` | Input | Analog (`ADC1_CH6`) | Natural Window Illuminance | 0–4095 ADC |
| **Ceiling Fan Relay 1** | `GPIO 15` | Output | Digital Relay | Row 1 Ceiling Fan | 75 W |
| **Ceiling Fan Relay 2** | `GPIO 2` | Output | Digital Relay | Row 2 Ceiling Fan | 75 W |
| **Ceiling Fan Relay 3** | `GPIO 16` | Output | Digital Relay | Row 3 Ceiling Fan | 75 W |
| **Ceiling Light Relay 1** | `GPIO 17` | Output | Digital Relay | Row 1 Ceiling Light | 18 W |
| **Ceiling Light Relay 2** | `GPIO 5` | Output | Digital Relay | Row 2 Ceiling Light | 18 W |
| **Ceiling Light Relay 3** | `GPIO 18` | Output | Digital Relay | Row 3 Ceiling Light | 18 W |

---

## 5. Live QA Verification Results (Prompt 25)

All 9 critical operational requirements were validated live using [`scripts/verify_system_qa.py`](scripts/verify_system_qa.py):

| # | Verification Requirement | Result | Verified Operational Finding |
|---|--------------------------|:------:|------------------------------|
| 1 | **Rows Independent** | **PASS** | Motion on Row 1 (`pir1=1`, `ldr=1500`) activates Fan 1 and Light 1 while Row 2 and 3 remain OFF. Row 2 operates independently without actuating Rows 1 or 3. |
| 2 | **10s Timeout & Restart** | **PASS** | Active at $t=9.0\,\text{s}$ (1.0s remaining); deactivates at $t=10.1\,\text{s}$. Fresh motion at $t=8.0\,\text{s}$ resets countdown to 10s (row remains active at $t=14.0\,\text{s}$). |
| 3 | **Dark/Bright Rule** | **PASS** | LDR $< 2000$ (dark) turns Light 1 ON with motion. LDR $\ge 2000$ (bright) keeps Light 1 OFF for daylight harvesting. Inverted wiring mode (`ldr_dark_when="above"`) validated. |
| 4 | **Energy Mathematics** | **PASS** | Verified formula: $75.0\,\text{W} \times 2.0\,\text{h} = 0.150\,\text{kWh} = ₹1.20$ at $₹8.00/\text{kWh}$. Verified `calculate_kwh(75.0, 2.0) == 0.15` and `calculate_cost(0.15, 8.0) == 1.20`. Summary API tags all metrics as `is_estimate: true`. |
| 5 | **Manual vs Automatic & Overrides** | **PASS** | In `automatic` mode, manual device toggle commands apply a temporary override with duration (default 30m, 200 OK). In `manual` mode, commands apply permanently (`200 OK`). Switching back to `automatic` clears overrides. |
| 6 | **Settings Persistence** | **PASS** | Updated settings (`timeout=22s`, `ldr=1850`, `tariff=9.25`, `fan1=85W`) persisted across database engine connection pool disposal and cold re-queries in SQLite. |
| 7 | **History Persistence** | **PASS** | `EventLog` and `CommandLog` records generated from configuration updates and state changes persist across engine restarts and are retrievable via `GET /api/history`. |
| 8 | **Backend-Down & Offline States** | **PASS** | Telemetry with age 25s marked as `stale` (`age_s >= 20.0`). Telemetry with age 75s marked as `offline`. Completely empty database yields `offline`. Client handles network disconnects gracefully. |
| 9 | **POST /api/sensors Validation** | **PASS** | Valid full and partial payloads accepted (`200 OK`). Out-of-bounds temperature ($-60^\circ\text{C}$, $120^\circ\text{C}$), humidity ($120\%$), LDR ($5000$), PIR ($9$), and future timestamps ($>60\,\text{s}$) rejected with `422 Unprocessable Entity`. |

---

## 6. Project Directory & Deliverables Inventory

| Path | Purpose |
|---|---|
| [`README.md`](README.md) | Master user guide, architecture diagrams, screenshots, PowerShell setup, troubleshooting. |
| [`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md) | This document — high-level completion status and milestone summary. |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Sequential 30-prompt chronological audit log with technical implementation details. |
| [`docs/FINAL_PROJECT_REPORT.md`](docs/FINAL_PROJECT_REPORT.md) | Formal 8-chapter academic capstone project report and Viva Voce defense guide. |
| [`docs/api-guide.md`](docs/api-guide.md) | REST API reference guide with request/response schemas and curl examples for all 18 endpoints. |
| [`docs/esp32-setup.md`](docs/esp32-setup.md) | Microcontroller hardware wiring, flashing, and UDP auto-discovery network guide. |
| [`docs/telemetry-example.json`](docs/telemetry-example.json) | Canonical JSON payload schema for ESP32 HTTP POST ingestion. |
| [`esp32/example_firmware.ino`](esp32/example_firmware.ino) | Microcontroller firmware in Arduino C++ with UDP auto-discovery, flash caching, local rules, and Wi-Fi transmission. |
| [`backend/`](backend/) | Python FastAPI application, UDP discovery responder, database schemas, services, and 78 pytest tests. |
| [`backend/smart_classroom.db`](backend/smart_classroom.db) | Active SQLite relational database file where all system state and history persist. |
| [`backend/app/services/discovery_responder.py`](backend/app/services/discovery_responder.py) | Standalone background UDP broadcast responder listening on port 4210. |
| [`backend/app/services/esp32_service.py`](backend/app/services/esp32_service.py) | ESP32 registry management, state transitions (searching/connected/stale/offline), and audit events. |
| [`backend/tests/test_wifi_discovery.py`](backend/tests/test_wifi_discovery.py) | Comprehensive pytest test suite for UDP auto-discovery, registry, state transitions, and auto-resumption. |
| [`frontend/`](frontend/) | React 18 + Vite SPA, UI primitives, Recharts charts, 2D Classroom visualizer, and compiled build. |
| [`frontend/src/components/classroom/RowDetailDrawer.tsx`](frontend/src/components/classroom/RowDetailDrawer.tsx) | Interactive row details drawer with independent manual actuator switch controls, state badges, spinners, and error alerts. |
| [`frontend/src/components/controls/TimeoutQuickControl.tsx`](frontend/src/components/controls/TimeoutQuickControl.tsx) | Instant Auto-Off Delay quick control component with presets, custom input, and error fallback. |
| [`frontend/src/utils/timeout.ts`](frontend/src/utils/timeout.ts) | Shared validation constants and formatting utilities for no-motion delay timeouts. |
| [`scripts/verify_system_qa.py`](scripts/verify_system_qa.py) | Standalone automated QA verification script for live test execution. |

---

## 7. How to Run the Project

> [!IMPORTANT]
> **Security Note**: This system has **no authentication** (no login page, no users table, no roles, no JWT, no device API key). It is designed to run exclusively on a trusted private local network (LAN / Wi-Fi subnet). Anyone with access to the local network can view telemetry and control devices. Do not expose port 8000 or 5173 to the public internet.

Run the application in **two separate Windows PowerShell terminal windows**:

### Terminal 1: Backend Server (Local and LAN Access)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- **Backend API:** `http://localhost:8000` (or `http://<YOUR_PC_LAN_IP>:8000`)
- **Interactive Swagger Docs:** `http://localhost:8000/docs`

### Terminal 2: Frontend Client
```powershell
cd frontend
npm.cmd install
npm.cmd run dev -- --host
```
- **Frontend SPA:** `http://localhost:5173` (or `http://<YOUR_PC_LAN_IP>:5173`)

### Verification Test Commands
```powershell
# Run the 78-test backend pytest suite:
backend\.venv\Scripts\python.exe -m pytest backend/tests

# Run the 9-point live system QA verification:
backend\.venv\Scripts\python.exe scripts/verify_system_qa.py

# Lint the frontend code:
cd frontend; npm.cmd run lint

# Compile the frontend production build:
cd frontend; npm.cmd run build
```

