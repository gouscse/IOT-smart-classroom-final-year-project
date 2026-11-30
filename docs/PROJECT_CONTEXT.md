# Smart Classroom — IoT Energy Monitoring & Automatic Control (B.Tech CSE final-year project)

## Stack (do not change)
Frontend: React 18 + Vite + TypeScript + Tailwind CSS 3.4 + Recharts + lucide-react + react-router-dom. Font: Inter.
Backend: Python FastAPI + Pydantic v2 + SQLAlchemy + SQLite. REST + polling every 2s (WebSocket optional later).
OS: Windows, PowerShell, separate terminals. No chained shell commands.

## Folders
smart-classroom/
  frontend/src/{components,pages,hooks,services,types,utils}
  backend/app/{main.py,api,models,schemas,services,database}
  esp32/example_firmware.ino
  docs/{PROJECT_CONTEXT.md,PROGRESS.md,api-guide.md,telemetry-example.json}
  README.md

## Hardware (Slide 9 approved GPIO pinout — never change GPIOs)
PIR1=13, PIR2=27, PIR3=14, DHT22=4, LDR=34,
Fan1=25, Fan2=26, Fan3=33, Light1=17, Light2=18, Light3=19.
3 rows, 3 fans (active-LOW HW-316 relay), 3 LED/light outputs. No TV, no extra relays.

## Naming (use everywhere)
Row ids: 1,2,3. Device ids: fan1,fan2,fan3,light1,light2,light3.
data_source: "simulation" | "hardware". Mode: "automatic" | "manual".
Connection states: connecting | live | simulation | offline | stale | sensor_error.
Row status labels: "Motion detected", "Active row", "No recent motion". Never claim a student count.

## Defaults
motion_timeout_s=10 (simulation / /api/sensors hold delay; hardware slide firmware uses 10s HIGH confirm -> immediate OFF on LOW),
fan_temp_threshold=18.0 °C, ldr_threshold=2000, ldr_dark_when="below" (configurable: below|above),
stale_threshold_s=15, tariff=8 INR/kWh, fan watts=75 each, light watts=18 each.

## Control rules
Each row is independent. PIR n motion -> row n active, fan n ON; if dark -> light n ON.
Row stays active motion_timeout_s after last motion; new motion restarts timer. Timeout -> fan n and light n OFF.
Quick Auto-off delay: Dashboard and Device Control allow instant adjustment of motion_timeout_s (10s Demo, 30s, 1m, 5m Classroom, 10m Lecture).
Manual mode: user commands change devices permanently; hardware state is only "confirmed" after ack/authoritative state.
Automatic mode with Overrides: user commands apply as temporary per-device overrides (default 30 min, options: 15m, 30m, 1h, until cancelled) so an operator can bypass a faulty sensor without disabling automation for other rows. Overrides sit as a pure layer on top of sensor evaluation (override wins while active). When expired or cancelled, the device returns to automatic sensor control.
All OFF: emergency room shutdown overrides all 6 appliances to OFF for a chosen duration.
Switching back to Automatic clears all active overrides and sensor rules resume immediately.

## Security & Network Architecture
No authentication: no login page, no users table, no roles, no JWT, no device API key.
Designed exclusively for deployment on a trusted private local network (LAN / Wi-Fi subnet).
Never expose port 8000 or port 5173 to the public internet.
Audit trail: logs event type, device, duration, client source IP (X-Forwarded-For or client.host), and User-Agent.

## Energy
kWh = W x hours / 1000. Cost = kWh x tariff.
Savings = baseline (all 6 devices ON during eligible hours 08:00-17:00) minus actual.
All power/energy/cost/savings are ESTIMATES because there is no inline physical current sensor (CT coil / INA219). All values must be labeled "Estimated" (Est.).

## Telemetry JSON (POST /api/sensors)
{"classroom":"Smart Classroom","row1":{"pir":1,"fan":1,"light":1},"row2":{...},"row3":{...},"temperature":27.4,"humidity":62.5,"ldr":2450,"device_id":"24:6F:28:01:02:03","fw_version":"1.1.0","wifi_rssi":-62,"wifi_ssid":"Classroom-WiFi"}
Optional fields may be absent; never treat absent as 0.

## API (18 Endpoints)
GET /api/health, GET /api/dashboard, GET /api/sensors/latest, POST /api/sensors,
GET /api/devices, GET /api/devices/pending-commands, POST /api/devices/{device_id}/command,
POST /api/devices/{device_id}/override, POST /api/devices/{device_id}/cancel-override, POST /api/devices/all-off,
GET /api/esp32/status, GET /api/energy/summary, GET /api/energy/history, POST /api/data/reset-energy,
GET /api/settings, PUT /api/settings, GET /api/history, POST /api/simulation/scenario.

## Design system (strict)
Premium, clean, minimal. Light + dark theme via CSS variables.
Navy #0B1F3A, blue #2563EB, teal accent #0EA5A4 (sparingly), bg #F6F8FB, card white, border #E3E8EF,
text #111827, muted #6B7280, success #16A34A, warning #D97706, error #DC2626.
Dark: bg #0B1220, card #111A2B, border #1F2A3D, text #E5E7EB, muted #94A3B8.
8px spacing grid, card radius 12px, 1px borders, very light shadows, page padding 24px desktop / 16px mobile.
Tabular numerals for all metrics. Lucide icons only, no emoji icons. No rainbow charts, no neon, no heavy gradients.
Charts: max 2 colors per chart (blue + teal). Subtle transitions (150ms). Visible focus rings.
Never show simulated data as live. Always show a SIMULATION or LIVE badge.

## Rules for the AI agent
- Read this file before every task. Make small, focused changes. Do not rewrite unrelated files.
- Reuse existing components/types/services. Do not rename folders, ids or API routes.
- After each task: run build/lint (frontend: npm.cmd run build, backend: pytest), fix errors, then update docs/PROGRESS.md.
- Never claim a test passed unless it was actually run.

