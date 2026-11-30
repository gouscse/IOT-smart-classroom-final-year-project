# Smart Classroom — IoT Energy Monitoring & Automatic Control

[![Full-Stack Architecture](https://img.shields.io/badge/Architecture-React_18_+_FastAPI_+_ESP32-blue.svg)](#system-architecture)
[![Backend Tests](https://img.shields.io/badge/Pytest-78%2F78%20Passed-success.svg)](#testing--verification)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict%20Passed-blue.svg)](#tech-stack)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4_Design_Tokens-38bdf8.svg)](#tech-stack)
[![Degree Project](https://img.shields.io/badge/Project-B.Tech_CSE_Final_Year-orange.svg)](#project-overview)

> **B.Tech Computer Science & Engineering Final-Year Capstone Project**  
> An automated, edge-to-cloud IoT energy monitoring and control system designed for institutional classrooms. The platform divides the classroom into 3 independent seating rows, dynamically controls ventilation and lighting using Passive Infrared (PIR) motion sensing and ambient daylight (LDR) gating, tracks energy savings against a standard 9-hour continuous baseline, and provides both real hardware connectivity (ESP32) and high-fidelity mathematical simulation.

> [!IMPORTANT]
> **Security Note**: This system has **no authentication** (no login page, no users table, no roles, no JWT, no device API key). It is designed to run exclusively on a trusted private local network (LAN / Wi-Fi subnet). Anyone with access to the local network can view telemetry and control devices. Do not expose port 8000 or 5173 to the public internet or set up external port-forwarding on your router.

---

## Table of Contents
1. [Project Overview](#project-overview)
2. [User Interface Screenshots](#user-interface-screenshots)
3. [System Architecture](#system-architecture)
4. [Key Features](#key-features)
5. [Windows PowerShell Setup](#windows-powershell-setup)
6. [Application URLs & Endpoints](#application-urls--endpoints)
7. [ESP32 Microcontroller Setup & Pinouts](#esp32-microcontroller-setup--pinouts)
8. [Simulation Mode vs Hardware Mode](#simulation-mode-vs-hardware-mode)
9. [Troubleshooting Guide](#troubleshooting-guide)
10. [Final Capstone Verification Report](#final-capstone-verification-report)

---

## Project Overview

In standard schools and colleges, electrical appliances (ceiling fans and fluorescent/LED lighting) frequently remain turned on in empty rows or during broad daylight, wasting significant institutional electricity.

The **Smart Classroom** platform resolves this by:
- **Zonal Occupancy Tracking**: Partitioning the classroom into 3 physical rows, each monitored by its own PIR sensor.
- **Micro-Climate & Daylight Harvesting**: Tracking ambient temperature and humidity via DHT22, and checking ambient light via an LDR sensor so lighting only turns ON when natural illumination is insufficient.
- **Independent Automated Actuation**: Fans and lights activate immediately upon student arrival and remain on for a configurable window (default: 10s) after the last detected motion.
- **Software Energy Accounting**: Calculating instantaneous power draw ($\text{W}$), interval energy consumption ($\text{kWh}$), and electricity cost ($\text{INR}$) using device power ratings without requiring physical high-voltage inline power meter ICs. All energy numbers are prominently labeled as `"Estimated"` (`Est.`).
- **Safety-First Remote Control & Temporary Overrides**: Anyone on the local network can control appliances from their browser or mobile device. In Automatic mode, operators can engage temporary per-device overrides (15m, 30m, 1h, until cancelled) to bypass faulty sensors without disabling automation for other rows. All overrides expire safely and automatically clear when switched back to Automatic. An 'All OFF' button provides instantaneous room shutdown.

---

## User Interface Screenshots

> *Tip: Place high-resolution application screenshots in `docs/screenshots/` to display them here.*

### 1. Operational Dashboard & 2D Architectural Visualizer
```
+---------------------------------------------------------------------------------------+
|  [SCREENSHOT PLACEHOLDER: Dashboard Page]                                            |
|  - Real-time KPI cards: Est. Power (W), Active Rows, Climate (Temp/Humidity/LDR)     |
|  - Live 2D Architectural SVG Top-down Classroom Map (spinning fans, radiant lights)   |
|  - Real-time 1-hour Recharts power consumption curve & quick row diagnostic drawers  |
|  - Interactive Row Details drawer with independent manual actuator switches & status |
+---------------------------------------------------------------------------------------+
```
*Screenshot: `docs/screenshots/01_dashboard_visualizer.png` — Real-time classroom layout and energy telemetry.*

### 2. Live Sensors Monitor & Stream Diagnostics
```
+---------------------------------------------------------------------------------------+
|  [SCREENSHOT PLACEHOLDER: Sensors Page]                                               |
|  - Micro-climate cards: DHT22 Temperature & Humidity gauge charts                     |
|  - LDR ambient lux card: Raw 12-bit ADC count (0–4095), Bright/Dark chip, threshold  |
|  - 3 Independent PIR row status cards & 6-state connection indicator                  |
+---------------------------------------------------------------------------------------+
```
*Screenshot: `docs/screenshots/02_sensors_diagnostics.png` — Live hardware stream freshness, data age, and raw telemetry.*

### 3. Device Actuator Control & Simulation Toolbar
```
+---------------------------------------------------------------------------------------+
|  [SCREENSHOT PLACEHOLDER: Device Control Page]                                        |
|  - Segmented Automatic/Manual mode switch with safety dialog                          |
|  - 3 Row appliance panels (Fans & Lights) with pending spinners & confirmed badges    |
|  - Interactive Simulation Tools card (inject motion, toggle day/night, disconnect)    |
+---------------------------------------------------------------------------------------+
```
*Screenshot: `docs/screenshots/03_device_control.png` — Two-way relay control and virtual hardware manipulation tools.*

### 4. Historical Energy Analytics & Baseline Savings
```
+---------------------------------------------------------------------------------------+
|  [SCREENSHOT PLACEHOLDER: Energy Analytics Page]                                      |
|  - Estimated KPI summary cards: Today's kWh, Saved kWh, Money Saved (INR)             |
|  - Row-wise energy consumption grouped bar charts & Fan vs Light consumption split   |
|  - Mathematical formula walkthrough: 9-hour continuous baseline (08:00–17:00)         |
+---------------------------------------------------------------------------------------+
```
*Screenshot: `docs/screenshots/04_energy_analytics.png` — Energy conservation analysis and historical time-bucket trends.*

### 5. System Status, Hardware Map & Settings
```
+---------------------------------------------------------------------------------------+
|  [SCREENSHOT PLACEHOLDER: System Status & Settings Pages]                             |
|  - 4 Component health cards (Backend API, SQLite DB, ESP32, Simulation Engine)        |
|  - Copyable ESP32 LAN HTTP endpoint block with `ipconfig` instructions                |
|  - Complete 11-GPIO frozen hardware mapping table (desktop table & mobile cards)     |
+---------------------------------------------------------------------------------------+
```
*Screenshot: `docs/screenshots/05_system_status.png` — Infrastructure diagnostics and GPIO allocation reference.*

---

## System Architecture

```
                          +------------------------------------------------+
                          |            PHYSICAL SENSORS & RELAYS           |
                          |                                                |
                          |  PIR 1: GPIO 13   PIR 2: GPIO 27   PIR 3: 14   |
                          |  DHT22: GPIO 4    LDR:   GPIO 34 (ADC1_CH6)    |
                          |  Fans:  25, 26, 33 (75W)  Lights: 17, 18, 19   |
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
|  Subsystems:                                                                     |
|  1. Control Engine: Pure rules (10s timeout, LDR dark/bright, independent rows)  |
|  2. Energy Engine: Mathematical interval kWh, cost (INR), baseline comparisons   |
|  3. Simulation Engine: 1s background drift loop (Temp/Humidity/LDR/PIR)          |
|  4. Relational Database: SQLAlchemy 2.0 ORM with SQLite (smart_classroom.db)     |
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

---

## Key Features

1. **Strict Zonal Row Independence**: Motion in Row 1 triggers Row 1 appliances without altering Rows 2 or 3.
2. **Deterministic 10-Second Countdown**: Rows stay active for 10 seconds following motion; new motion immediately resets the timer to 10 seconds.
3. **Dual-Direction Ambient Daylight Gating**: Photoresistor logic supports both `below` (standard voltage divider) and `above` (inverted wiring) thresholds so lighting is automatically conserved when sunlight is sufficient.
4. **Estimated Mathematical Energy Accounting**:
   - $\text{Power (W)} = \sum (\text{Active Fans} \times 75\,\text{W}) + (\text{Active Lights} \times 18\,\text{W})$
   - $\text{Interval Energy (kWh)} = \frac{\text{Power (W)} \times \Delta t\,(\text{s})}{3600 \times 1000}$
   - $\text{Electricity Cost (INR)} = \text{Energy (kWh)} \times \text{Tariff (₹8.00/kWh)}$
   - Institutional 9-hour continuous baseline comparison ($279\,\text{W}$ constant load from 08:00 to 17:00).
5. **Remote Control & Temporary Overrides (Zero Auth)**:
   - In `automatic` mode, manual device commands apply a temporary override with duration (15m, 30m, 1h, until cancelled) instead of returning 409 Conflict.
   - In `manual` mode, commands apply permanently and dispatch to the ESP32 hardware relay queue.
   - Reverting to `automatic` mode immediately wipes all active overrides to restore autonomous sensor rules.
   - Emergency "All OFF" global shutdown button overrides all 6 appliances to OFF for a chosen duration.
   - Proactive "Sensor fault: use manual override" banner on Dashboard and Device Control if telemetry is stale or offline.
   - Comprehensive audit logging recording action, duration, client source IP, and user-agent.
6. **Robust Dual Data Modes**: Seamlessly toggles between real ESP32 hardware streaming and virtual simulation mode.
7. **Production Accessibility & Responsive Design**: 44px touch targets on mobile, full keyboard navigation, `@media (prefers-reduced-motion)` compliance, and table-to-card fallbacks at 360px viewport widths.

---

## Windows PowerShell Setup

Run the backend and frontend in **two separate Windows PowerShell terminal windows**.

### Terminal 1: Backend API (FastAPI + SQLite)

```powershell
# Navigate to the backend directory
cd backend

# Create Python virtual environment (if not already created)
python -m venv .venv

# Activate the virtual environment
.\.venv\Scripts\Activate.ps1

# Install required Python dependencies
pip install -r requirements.txt

# Start FastAPI server on port 8000 (accessible on LAN)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
> **Backend is running at:** `http://localhost:8000` (or `http://<YOUR_PC_LAN_IP>:8000`)  
> **Interactive Swagger Documentation:** `http://localhost:8000/docs`

---

### Terminal 2: Frontend SPA (React + Vite)

```powershell
# Navigate to the frontend directory
cd frontend

# Install Node.js packages
npm.cmd install

# Start Vite development server (accessible on LAN)
npm.cmd run dev -- --host
```
> **Frontend is running at:** `http://localhost:5173`

---

## Application URLs & Endpoints

| Resource | URL | Description |
|---|---|---|
| **Frontend Web App** | `http://localhost:5173` | Interactive Single-Page Application |
| **Interactive API Docs (Swagger)** | `http://localhost:8000/docs` | OpenAPI specification & test sandbox |
| **Alternative API Docs (ReDoc)** | `http://localhost:8000/redoc` | Clean hierarchical API reference |
| **System Health Endpoint** | `http://localhost:8000/api/health` | Service uptime and connection state |
| **ESP32 Microcontroller Status** | `http://localhost:8000/api/esp32/status` | Real-time Wi-Fi connectivity and telemetry state |
| **Telemetry Ingestion Endpoint** | `http://localhost:8000/api/sensors` | ESP32 POST destination |
| **Latest Telemetry Endpoint** | `http://localhost:8000/api/sensors/latest` | Real-time sensor stream |
| **Device States & Control** | `http://localhost:8000/api/devices` | Actuator statuses, overrides, and pending commands |
| **Consolidated Dashboard** | `http://localhost:8000/api/dashboard` | Aggregated metrics and power series |
| **Energy Summary** | `http://localhost:8000/api/energy/summary` | Live kWh and baseline comparison |
| **System Configuration** | `http://localhost:8000/api/settings` | Mode, timeouts, tariffs, thresholds |
| **Audit History** | `http://localhost:8000/api/history` | Paginated system event logs |

---

## ESP32 Microcontroller Setup & Pinouts

### 1. Invariant Hardware Pinout Allocation Table

All GPIO pin numbers are strictly invariant across firmware, backend models, and UI mapping tables:

| Component | ESP32 GPIO | Direction | Type | Function |
|---|:---:|:---:|:---:|---|
| **PIR Motion Sensor 1** | `GPIO 13` | Input | Digital | Row 1 Occupancy Tracking |
| **PIR Motion Sensor 2** | `GPIO 27` | Input | Digital | Row 2 Occupancy Tracking |
| **PIR Motion Sensor 3** | `GPIO 14` | Input | Digital | Row 3 Occupancy Tracking |
| **DHT22 Climate Sensor** | `GPIO 4` | Input | Digital | Temp (`>= 18.0 °C` Fan Gate) & Humidity |
| **LDR Photoresistor** | `GPIO 34` | Input | Analog (`ADC1_CH6`) | Natural Daylight Measurement (0–4095) |
| **Ceiling Fan Relay 1** | `GPIO 25` | Output | Active-LOW Relay | Row 1 Fan Control (75 W) |
| **Ceiling Fan Relay 2** | `GPIO 26` | Output | Active-LOW Relay | Row 2 Fan Control (75 W) |
| **Ceiling Fan Relay 3** | `GPIO 33` | Output | Active-LOW Relay | Row 3 Fan Control (75 W) |
| **Ceiling Light Output 1** | `GPIO 17` | Output | Digital Output | Row 1 Light Control (18 W) |
| **Ceiling Light Output 2** | `GPIO 18` | Output | Digital Output | Row 2 Light Control (18 W) |
| **Ceiling Light Output 3** | `GPIO 19` | Output | Digital Output | Row 3 Light Control (18 W) |

### 2. Flashing the ESP32 Firmware (Zero-Config Wi-Fi Auto-Discovery)

The firmware includes **automatic Wi-Fi auto-discovery over UDP** with **zero manual IP configuration needed**:

1. Open `esp32/example_firmware.ino` in **Arduino IDE 2.x**.
2. Install required libraries using the Arduino Library Manager:
   - `DHT sensor library` by Adafruit
   - `Adafruit Unified Sensor` by Adafruit
   - `ArduinoJson` (v6 or v7) by Benoit Blanchon
3. Update Wi-Fi credentials in the firmware file (manual IP configuration is optional; auto-discovery locates the PC automatically via UDP 4210):
   ```cpp
   // Set your 2.4 GHz Wi-Fi credentials
   const char* WIFI_SSID     = "YOUR_WIFI_SSID";
   const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

   // Optional fallback IP if UDP broadcast is isolated on the router
   #define FALLBACK_SERVER_IP "192.168.1.100"
   ```
4. Connect the ESP32 via micro-USB, choose **ESP32 Dev Module**, and click **Upload**.
5. Once booted:
   - The ESP32 connects to Wi-Fi and broadcasts `SC_DISCOVER` on UDP port `4210`.
   - The FastAPI backend responds with the host LAN IP and API port `8000`.
   - The ESP32 validates `/api/health`, caches the server IP in flash (`Preferences`), and transmits sensor telemetry every 2 seconds.
   - If 5 consecutive POST requests fail, the ESP32 automatically clears the cache and restarts UDP discovery.

> [!NOTE]
> *Hardware Disclaimer:* The firmware in `esp32/example_firmware.ino` is provided as a complete, synthesizable reference implementation for physical deployment, but physical hardware execution depends on external board wiring and power delivery.

---

## Simulation Mode vs Hardware Mode

The application provides a seamless transition between virtual demonstrations and physical hardware deployments:

| Attribute | Simulation Mode (`SIMULATION`) | Hardware Mode (`HARDWARE` / `LIVE`) |
|---|---|---|
| **Data Source** | Internal 1s async background task generating micro-climate drift and stochastic motion | Physical ESP32 microcontroller streaming over Wi-Fi every 2s |
| **Status Badges** | Blue `SIMULATION` badge with subtle pulse indicator | Green `LIVE` badge when telemetry age $\le 15\,\text{s}$ |
| **Stale Detection** | Never goes stale (runs continuously inside backend) | Transitions to `stale` at $>15\,\text{s}$ and `offline` at $>60\,\text{s}$ |
| **Interactive Controls** | Interactive "Simulation Tools" card available on Device Control page | Relies on physical classroom sensors and relay state confirmation |
| **Missing Readings** | Simulated sensors always provide realistic continuous values | Absent fields remain `null` and render as `"—"` (never fake numbers) |
| **Automatic Switching** | Activated automatically on clean startup or via Settings | Automatically engages the moment valid HTTP telemetry arrives from ESP32 |

### Demo Mode vs Deployment Mode (Auto-Off Delay)

The application provides an instant **Auto-Off Delay** quick control directly on the **Dashboard** and **Device Control** pages, allowing operators to switch vacancy shutoff timings instantly without entering the Settings menu:

- **Demo Mode (`10 s`)**: The default 10-second timeout allows evaluators, examiners, and students to observe active row detection, real-time countdown progress, and automatic fan/light shutoff in seconds.
- **Deployment Mode (`5 min` / `10 min`)**: Real-world institutional classrooms require 5–15 minutes because standard Passive Infrared (PIR) sensors detect *motion*, not static *presence*. Students quietly listening, reading, or taking notes produce little body movement; a 10 s delay would cause annoying light and fan cycling. Setting a 5-minute (Classroom) or 10-minute (Lecture) holding period prevents false shutoffs while reliably cutting power after the class departs.
- **Independence from Overrides**: The Auto-Off Delay only affects autonomous sensor shutoff. Temporary manual overrides (15 min, 30 min, 1 hr, or until cancelled) run on their own countdown clocks and are unaffected by changes to this setting.

---

## Troubleshooting Guide

### 1. PowerShell Script Execution Policy Error
**Symptom:** Running `.\.venv\Scripts\Activate.ps1` produces `File cannot be loaded because running scripts is disabled on this system.`  
**Solution:** Enable local script execution in PowerShell:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### 2. Port Already in Use (Port 8000 or Port 5173)
**Symptom:** `[Errno 10048] error while attempting to bind on address ('0.0.0.0', 8000)` or Vite port 5173 conflict.  
**Solution:** Find and terminate the process occupying the port:
```powershell
# For Port 8000 (Backend)
Get-Process -Id (Get-NetTCPConnection -LocalPort 8000).OwningProcess | Stop-Process -Force

# For Port 5173 (Frontend)
Get-Process -Id (Get-NetTCPConnection -LocalPort 5173).OwningProcess | Stop-Process -Force
```

### 3. Cross-Origin Resource Sharing (CORS) Issues
**Symptom:** Browser console reports `Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at http://localhost:8000`.  
**Solution:** Verify `backend/.env` has `CORS_ORIGINS` configured:
```env
CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"
```

### 4. Node.js & Python Version Compatibility
**Requirements:**
- **Node.js**: v18.0+ or v20.0+ (check via `node -v`)
- **Python**: v3.10 through v3.14 (check via `python --version`)
- If using `npm` inside Windows PowerShell and encountering command interception, use `npm.cmd` explicitly (e.g., `npm.cmd run dev`).

### 5. ESP32 Cannot Reach Server / Windows Defender Firewall
**Symptom:** ESP32 Serial Monitor reports `HTTP connection failed` or `Error code: -1`.  
**Causes & Solutions:**
- **Localhost Mistake:** The ESP32 is a separate physical device on your Wi-Fi network. **Never use `localhost` or `127.0.0.1` in the ESP32 code.** Use your PC's local network IPv4 address (e.g., `http://192.168.1.50:8000/api/sensors`).
- **Find Your LAN IP:** Open PowerShell and run:
  ```powershell
  ipconfig
  ```
  Look for `IPv4 Address` under your active Wi-Fi adapter (e.g., `192.168.1.X`).
- **Windows Firewall Block:** Windows Defender Firewall often blocks incoming UDP discovery broadcasts and TCP traffic from local network devices. Add inbound rules (run PowerShell as Administrator):
  ```powershell
  # 1. UDP Auto-Discovery (Port 4210 UDP)
  New-NetFirewallRule -DisplayName "Smart Classroom UDP Discovery" -Direction Inbound -LocalPort 4210 -Protocol UDP -Action Allow -Profile Private

  # 2. FastAPI Backend API (Port 8000 TCP)
  New-NetFirewallRule -DisplayName "Smart Classroom API" -Direction Inbound -LocalPort 8000 -Protocol TCP -Action Allow -Profile Private

  # 3. Vite Frontend Dashboard (Port 5173 TCP)
  New-NetFirewallRule -DisplayName "Smart Classroom UI" -Direction Inbound -LocalPort 5173 -Protocol TCP -Action Allow -Profile Private
  ```
- **Wi-Fi Subnet Isolation:** Ensure your PC and the ESP32 are connected to the same Wi-Fi router on a 2.4 GHz band with "AP Isolation" disabled.

---

## Final Capstone Verification Report

### 1. Completed Features Summary
- **Full-Stack Application**: 8 interactive pages (Dashboard, Classroom Visualizer, Sensors, Device Control, Energy Analytics, Audit History, System Settings, System Status).
- **Wi-Fi Auto-Discovery & ESP32 Detection**: UDP broadcast auto-discovery (port 4210) eliminating manual IP setup, non-volatile flash caching (`Preferences`), dynamic re-discovery upon consecutive failures, and real-time connectivity status (`searching`, `connected`, `stale`, `offline`).
- **Remote Control & Overrides (Zero Auth)**: LAN browser remote control, temporary per-device overrides (15m, 30m, 1h, until cancelled) in automatic mode for sensor failure bypass, All-OFF emergency room shutdown, and source IP audit trail.
- **Quick Auto-Off Delay**: Segmented delay selector (10s Demo, 5m Classroom, 10m Lecture) on Dashboard and Device Control for instant timeout adjustment without opening Settings.
- **Control Engine**: 3-row independent motion rules, 10s countdown timer with restart, daylight harvesting gating, and pure override evaluation layer.
- **Energy Engine**: Dynamic wattage accumulation, interval kWh tracking, electricity cost calculation, and 9-hour continuous baseline savings.
- **Simulation Engine**: Async 1-second drift loop with realistic micro-climate models, auto-pause on hardware connect, and auto-resume on hardware offline (>60s).
- **Microcontroller Integration**: Synthesizable ESP32 C++ firmware with UDP auto-discovery, local fallback rules, 2s telemetry reporting, and command polling.

### 2. Tests Actually Executed
| Test Suite / Tool | Count | Status | Notes |
|---|:---:|:---:|---|
| **Backend Pytest** | 78 tests | **78 / 78 PASS** | UDP auto-discovery, ESP32 registry & IP change audit, timeout quick control, unit algorithms, API routes, E2E lifecycle, validation boundaries, remote overrides |
| **Frontend Production Build** | TypeScript + Vite | **PASS** | 0 errors, 0 warnings (`tsc -b && vite build` in 2.83s) |
| **Frontend Linter** | Oxlint (63 files) | **PASS** | 0 errors across entire React codebase |
| **System QA Verification** | 9 Core Criteria | **ALL 9 PASS** | Row independence, 10s timeout, LDR gating, energy math, mode safety, persistence, offline handling |

### 3. Primary Execution Commands
- Run backend test suite:
  ```powershell
  cd backend; .\.venv\Scripts\python.exe -m pytest backend/tests
  ```
- Run live system QA verification:
  ```powershell
  backend\.venv\Scripts\python.exe scripts/verify_system_qa.py
  ```
- Build frontend for production:
  ```powershell
  cd frontend; npm.cmd run build
  ```
- Lint frontend codebase:
  ```powershell
  cd frontend; npm.cmd run lint
  ```

### 4. API Documentation Location
- Interactive Swagger UI: `http://localhost:8000/docs`
- Static Markdown API Guide: [`docs/api-guide.md`](docs/api-guide.md)
- Telemetry JSON Specification: [`docs/telemetry-example.json`](docs/telemetry-example.json)

### 5. Simulation-Only Features
- **Trigonometric Ambient Drift**: Generates smooth temperature ($24\text{–}31^\circ\text{C}$), humidity ($45\text{–}75\%$), and LDR lux curves.
- **Simulation Tools Toolbar**: Quick action buttons on the Device Control page to inject motion on Row 1, Row 2, or Row 3, force day/night conditions, or simulate network disconnections.
- **Stochastic PIR Noise**: Simulates natural classroom movement patterns when left in hands-free simulation mode.

### 6. Hardware Needed for Physical Deployment
- 1 × **ESP32 Dev Module** (30-pin or 38-pin NodeMCU form factor with 2.4 GHz Wi-Fi)
- 3 × **HC-SR501** (or AM312) Passive Infrared (PIR) Motion Sensors
- 1 × **DHT22** (AM2302) Temperature and Relative Humidity Sensor
- 1 × **LDR Photoresistor** with 10kΩ pull-down resistor (Voltage divider to `ADC1_CH6` / GPIO 34)
- 1 × **HW-316 4-Channel 5V Relay Module** (`IN1`–`IN3` drive Fans 1–3 with active-LOW logic; `IN4` kept spare)
- 3 × **12V DC Cooling Fans** (powered via external 12V DC supply switched across relay `COM`/`NO` dry contacts)
- 3 × **LED Outputs / Luminaires** (driven directly from `GPIO 17, 18, 19`)
- 1 × **External 12V DC Supply (fans) + 5V Relay Supply** (common GND with ESP32; never connect 12V to GPIO pins)
