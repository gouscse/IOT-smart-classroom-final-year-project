# Smart Classroom REST API Reference Guide

Comprehensive developer reference for all 18 REST API endpoints provided by the **FastAPI** backend (`http://localhost:8000` or `http://<YOUR_PC_LAN_IP>:8000`).

> [!IMPORTANT]
> **Security Note**: This system has **no authentication** (no login page, no users table, no roles, no JWT, no device API key). It is designed to run exclusively on a trusted private local network (LAN / Wi-Fi subnet). Anyone with access to the local network can view telemetry and control devices. Do not expose port 8000 or 5173 to the public internet or configure external port-forwarding on your router.

> [!WARNING]
> **Firmware Status Notice**: The ESP32 firmware in `esp32/example_firmware.ino` is reference implementation code. **It is untested without physical hardware.** It is written and verified against the backend Pydantic models, JSON schema contracts, and frozen GPIO pinout specifications, but requires deployment onto physical hardware with sensors connected for field validation.

Interactive documentation is also available live in your browser:
- **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **OpenAPI Schema**: [http://localhost:8000/openapi.json](http://localhost:8000/openapi.json)

---

## 1. System Health & Infrastructure

### `GET /api/health`
Returns microservice health, version, system timestamp, current active data source, and ESP32 hardware connection status.

#### Response `200 OK`
```json
{
  "status": "ok",
  "version": "1.0.0",
  "time": "2026-11-01T09:30:00.000000Z",
  "data_source": "simulation",
  "esp32_status": "connected",
  "esp32_ip": "192.168.1.42"
}
```

---

## 2. Real-Time Dashboard Aggregation

### `GET /api/dashboard`
High-performance consolidated payload containing connection telemetry (including ESP32 Wi-Fi metrics), 9 primary dashboard metrics, per-row status details, LDR classification, and a 1-hour power trend series.

#### Response `200 OK`
```json
{
  "connection": {
    "backend": "connected",
    "esp32": "connected",
    "data_source": "simulation",
    "last_update": "2026-11-01T09:30:00.000000Z",
    "state": "simulation",
    "esp32_details": {
      "state": "connected",
      "device_id": "24:6F:28:01:02:03",
      "ip": "192.168.1.42",
      "rssi": -62,
      "ssid": "Classroom-WiFi",
      "fw_version": "1.1.0",
      "first_seen": "2026-11-01T09:00:00.000000Z",
      "last_seen": "2026-11-01T09:30:00.000000Z",
      "age_s": 0.8
    }
  },
  "mode": "automatic",
  "metrics": {
    "active_rows": 1,
    "fans_on": 1,
    "lights_on": 1,
    "temperature": 27.2,
    "humidity": 61.4,
    "current_power_w": 93.0,
    "today_kwh": 0.465,
    "saved_kwh": 0.930,
    "cost_inr": 3.72,
    "is_estimate": true
  },
  "rows": [
    {
      "row": 1,
      "pir": 1,
      "active": true,
      "fan": 1,
      "light": 1,
      "last_motion_at": "2026-11-01T09:29:55.000000Z",
      "seconds_remaining": 5.0,
      "status_label": "Active row"
    },
    {
      "row": 2,
      "pir": 0,
      "active": false,
      "fan": 0,
      "light": 0,
      "last_motion_at": null,
      "seconds_remaining": 0.0,
      "status_label": "No recent motion"
    },
    {
      "row": 3,
      "pir": 0,
      "active": false,
      "fan": 0,
      "light": 0,
      "last_motion_at": null,
      "seconds_remaining": 0.0,
      "status_label": "No recent motion"
    }
  ],
  "ldr": {
    "value": 1850,
    "classification": "dark"
  },
  "power_series": [
    {
      "timestamp": "2026-11-01T08:35:00Z",
      "power_w": 0.0,
      "kwh": 0.0
    },
    {
      "timestamp": "2026-11-01T09:30:00Z",
      "power_w": 93.0,
      "kwh": 0.0078
    }
  ]
}
```

---

## 3. Sensor Telemetry & Ingestion

### `POST /api/sensors`
Ingests real-time telemetry from physical ESP32 hardware or simulation. Updates sensor readings, tracks row activity, evaluates the control engine, registers the microcontroller, and acknowledges pending commands.

#### Request Body
```json
{
  "classroom": "Smart Classroom",
  "temperature": 27.4,
  "humidity": 62.5,
  "ldr": 2450,
  "row1": {
    "pir": 1,
    "fan": 1,
    "light": 1
  },
  "row2": {
    "pir": 0,
    "fan": 0,
    "light": 0
  },
  "row3": {
    "pir": 0,
    "fan": 0,
    "light": 0
  },
  "device_id": "24:6F:28:01:02:03",
  "fw_version": "1.1.0",
  "wifi_rssi": -62,
  "wifi_ssid": "Classroom-WiFi"
}
```
*Note: `device_id`, `fw_version`, `wifi_rssi`, and `wifi_ssid` are optional for backwards compatibility.*

#### Response `200 OK`
```json
{
  "status": "ok",
  "message": "Telemetry processed successfully",
  "reading_id": 1420,
  "data_source": "hardware",
  "timestamp": "2026-11-01T09:30:00.000000Z"
}
```

### `GET /api/sensors/latest`
Returns the most recent sensor telemetry, row occupancy states, data age in seconds, and connection health classification (`live`, `simulation`, `stale`, `offline`, `sensor_error`).

#### Response `200 OK`
```json
{
  "classroom": "Smart Classroom",
  "timestamp": "2026-11-01T09:30:00.000000Z",
  "age_s": 0.8,
  "state": "live",
  "data_source": "hardware",
  "temperature": 27.4,
  "humidity": 62.5,
  "ldr": 2450,
  "row1": {
    "pir": 1,
    "fan": 1,
    "light": 1,
    "active": true,
    "status_label": "Motion detected",
    "last_motion_at": "2026-11-01T09:30:00.000000Z",
    "seconds_since_motion": 0.8
  },
  "row2": {
    "pir": 0,
    "fan": 0,
    "light": 0,
    "active": false,
    "status_label": "No recent motion",
    "last_motion_at": null,
    "seconds_since_motion": null
  },
  "row3": {
    "pir": 0,
    "fan": 0,
    "light": 0,
    "active": false,
    "status_label": "No recent motion",
    "last_motion_at": null,
    "seconds_since_motion": null
  }
}
```

---

## 4. ESP32 Wi-Fi Auto-Discovery & Hardware Status

### `GET /api/esp32/status`
Returns real-time connection state, network telemetry, and identity metrics for the ESP32 microcontroller.

#### Response `200 OK`
```json
{
  "state": "connected",
  "device_id": "24:6F:28:01:02:03",
  "ip": "192.168.1.42",
  "rssi": -62,
  "ssid": "Classroom-WiFi",
  "fw_version": "1.1.0",
  "first_seen": "2026-11-01T09:00:00.000000Z",
  "last_seen": "2026-11-01T09:30:00.000000Z",
  "age_s": 0.8
}
```

#### Connectivity States:
- **`searching`**: No ESP32 hardware device has communicated with the backend yet.
- **`connected`**: Telemetry received within `stale_threshold_s` (default 15s).
- **`stale`**: Telemetry age is between `stale_threshold_s` and 60.0s.
- **`offline`**: Telemetry age exceeds 60.0s (simulation mode auto-resumes if enabled).

#### UDP Broadcast Auto-Discovery (Port 4210)
The backend runs a background UDP daemon on `0.0.0.0:4210`. When an ESP32 broadcasts ASCII `SC_DISCOVER`, the server immediately responds with:
```json
{
  "service": "smart-classroom",
  "host_ip": "<PC_LAN_IP>",
  "port": 8000
}
```
This enables zero-configuration Wi-Fi setup without hardcoding IP addresses.

---

## 5. Device Status & Manual Actuator Control

### `GET /api/devices`
Lists all 6 classroom appliances (`fan1..3`, `light1..3`) with current operational state, confirmation flag, wattage, and control availability.

#### Response `200 OK`
```json
[
  {
    "device_id": "fan1",
    "name": "Row 1 Fan",
    "row": 1,
    "type": "fan",
    "watts": 75.0,
    "state": true,
    "mode": "automatic",
    "confirmed": true,
    "pending": false,
    "last_motion_at": "2026-11-01T09:30:00.000000Z",
    "control_available": false,
    "data_source": "simulation",
    "updated_at": "2026-11-01T09:30:00.000000Z"
  }
]
```

### `GET /api/devices/pending-commands`
Returns all manual override commands awaiting hardware confirmation within the 10-second acknowledgment window.

#### Response `200 OK`
```json
[
  {
    "id": 12,
    "ts": "2026-11-01T09:30:00.000000Z",
    "device_id": "fan1",
    "requested_state": true,
    "status": "pending",
    "age_s": 1.2,
    "message": "Command queued for hardware confirmation"
  }
]
```

### `POST /api/devices/{device_id}/command`
Sends a remote control command to an appliance.
- **In Automatic Mode**: Engages a temporary per-device override for `duration_minutes` (default: 30, options: 15, 30, 60, or `null` for until cancelled) instead of returning 409 Conflict.
- **In Manual Mode**: Applies a permanent manual command (no expiry).
- **In Simulation Mode**: Applies immediately (`confirmed: true`, `status: "success"`).
- **In Hardware Mode**: Queues a pending command for the ESP32 relay to confirm via telemetry.

#### Constraints
- Allowed `device_id`: `fan1`, `fan2`, `fan3`, `light1`, `light2`, `light3`.

#### Request Body
```json
{
  "state": true,
  "duration_minutes": 30
}
```

#### Response `200 OK`
```json
{
  "status": "success",
  "device_id": "fan1",
  "requested_state": true,
  "confirmed": true,
  "pending": false,
  "data_source": "simulation",
  "message": "Override engaged: Row 1 Fan set to ON for 30 min.",
  "override_active": true,
  "override_until": "2026-11-02T10:00:00Z",
  "override_remaining_s": 1800.0
}
```

### `POST /api/devices/{device_id}/override`
Explicitly sets or updates a temporary override on a single device with a chosen duration.

#### Request Body
```json
{
  "state": true,
  "duration_minutes": 30
}
```

#### Response `200 OK`
```json
{
  "status": "success",
  "device_id": "fan1",
  "override_active": true,
  "override_state": true,
  "override_until": "2026-11-02T10:00:00Z",
  "override_remaining_s": 1800.0,
  "message": "Override engaged: Row 1 Fan set to ON for 30 min."
}
```

### `POST /api/devices/{device_id}/cancel-override`
Cancels an active override on a single device, immediately returning it to automatic sensor control.

#### Response `200 OK`
```json
{
  "status": "cancelled",
  "device_id": "fan1",
  "override_active": false,
  "override_state": null,
  "override_until": null,
  "override_remaining_s": null,
  "message": "Override cancelled for Row 1 Fan; returned to automatic control."
}
```

### `POST /api/devices/all-off`
Emergency safety control that overrides all 6 fans and lights to OFF for a chosen duration.

#### Request Body
```json
{
  "duration_minutes": 30
}
```

#### Response `200 OK`
```json
{
  "status": "success",
  "affected_devices": ["fan1", "fan2", "fan3", "light1", "light2", "light3"],
  "duration_minutes": 30,
  "message": "All 6 fans and lights successfully overridden to OFF for 30 min."
}
```

---

## 6. Energy Analytics & Accounting

### `GET /api/energy/summary`
Returns live energy accounting metrics, row-wise consumption, fan vs light split, and baseline comparison.

#### Response `200 OK`
```json
{
  "current_power_w": 93.0,
  "today_kwh": 0.465,
  "saved_kwh": 0.930,
  "cost_inr": 3.72,
  "tariff": 8.0,
  "is_estimate": true,
  "per_row": {
    "row1_kwh": 0.465,
    "row2_kwh": 0.0,
    "row3_kwh": 0.0
  },
  "fan_kwh": 0.375,
  "light_kwh": 0.090,
  "baseline": {
    "baseline_power_w": 279.0,
    "eligible_hours": 9.0,
    "baseline_kwh": 2.511
  }
}
```

### `GET /api/energy/history?range={hour|today|7d|30d}`
Returns time-bucketed historical data for analytical charts.

#### Query Parameters
- `range` (string, optional): One of `hour` (12 x 5-min intervals), `today` (24 hourly intervals), `7d` (7 daily intervals), or `30d` (30 daily intervals). Defaults to `today`.

### `POST /api/data/reset-energy`
Resets the `EnergyRecord` historical table back to zero. Preserves sensor readings, device configurations, and system settings.

#### Response `200 OK`
```json
{
  "status": "ok",
  "message": "Energy records cleared successfully",
  "deleted_records": 864
}
```

---

## 7. System Settings & Calibration

### `GET /api/settings`
Retrieves system operating parameters, calibration thresholds, and electricity tariff rates.

#### Response `200 OK`
```json
{
  "mode": "automatic",
  "motion_timeout_s": 10,
  "ldr_threshold": 2000,
  "ldr_dark_when": "below",
  "stale_threshold_s": 15,
  "tariff": 8.0,
  "fan1_w": 75.0,
  "fan2_w": 75.0,
  "fan3_w": 75.0,
  "light1_w": 18.0,
  "light2_w": 18.0,
  "light3_w": 18.0,
  "data_source": "simulation",
  "updated_at": "2026-11-01T09:30:00.000000Z"
}
```

### `PUT /api/settings`
Updates system settings. Validates parameter ranges with explicit HTTP 422 errors on out-of-range inputs.

#### Valid Ranges:
- `motion_timeout_s`: 3 to 600 seconds
- `ldr_threshold`: 0 to 4095 ADC counts
- `ldr_dark_when`: `"below"` or `"above"`
- `stale_threshold_s`: 5 to 300 seconds
- `tariff`: 0.0 to 100.0 INR/kWh
- Device wattages: 0.0 to 2000.0 W

---

## 8. Audit History & Event Logs

### `GET /api/history`
Multi-filter paginated query over the system audit trail.

#### Query Parameters
| Parameter | Type | Description |
|---|---|---|
| `type` | string | Event category (e.g. `device_state_change`, `row_activity`, `device_command`, `settings_change`) |
| `row` | integer | Filter by target classroom row (1, 2, or 3) |
| `from` | ISO date | Start timestamp filter |
| `to` | ISO date | End timestamp filter |
| `q` | string | Substring search within log message |
| `page` | integer | Page number (1-based, default 1) |
| `page_size` | integer | Page size (1 to 100, default 20) |

---

## 9. Simulation Scenarios

### `POST /api/simulation/scenario`
Injects interactive test events into the simulation engine. Only accepted when `data_source === "simulation"`; returns **`409 Conflict`** if running in hardware mode.

#### Supported Actions:
- `motion_row1`: Injects motion on Row 1
- `motion_row2`: Injects motion on Row 2
- `motion_row3`: Injects motion on Row 3
- `dark`: Forces ambient LDR below threshold
- `bright`: Forces ambient LDR above threshold
- `disconnect`: Halts simulated telemetry stream (simulates ESP32 offline)
- `reconnect`: Resumes simulated telemetry stream
- `reset`: Restores all default baseline conditions

---

## 10. Network Addressing & Zero-Configuration Auto-Discovery

The Smart Classroom IoT system features zero-configuration UDP auto-discovery, eliminating the need to hardcode IP addresses on either the ESP32 microcontroller or the backend server.

### 10.1 Zero-Config Wi-Fi Discovery Architecture
1. **UDP Broadcast**: The ESP32 boots and broadcasts `SC_DISCOVER` on UDP port `4210` to `255.255.255.255`.
2. **Dynamic Host Resolution**: The FastAPI background discovery responder detects the broadcast and replies directly with the PC's LAN IP and port 8000.
3. **Health Validation & Flash Caching**: The microcontroller validates `GET /api/health`, caches the server IP in flash memory (`Preferences` library), and starts transmitting sensor telemetry.
4. **Resilient Failover**: If 5 consecutive HTTP POSTs fail, the ESP32 automatically clears the cached IP and initiates UDP re-discovery.

### 10.2 Why `localhost` Fails on Embedded Devices
- Inside a web browser running on the same PC as the backend, `localhost` or `127.0.0.1` refers to the loopback network interface of that PC.
- Inside the ESP32 microcontroller firmware, `localhost` or `127.0.0.1` refers to **the ESP32 board itself**, not the host computer running FastAPI.
- If the ESP32 firmware attempts to issue `POST http://localhost:8000/api/sensors`, the microcontroller attempts to connect to port 8000 on its own chip, causing instant connection failures (`HTTP Error: connection refused`).

### 10.3 Windows Firewall Configuration
Ensure that Windows Firewall permits inbound traffic on ports **4210 (UDP)**, **8000 (TCP)**, and **5173 (TCP)**:
```powershell
New-NetFirewallRule -DisplayName "Smart Classroom UDP Discovery" -Direction Inbound -LocalPort 4210 -Protocol UDP -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "Smart Classroom API" -Direction Inbound -LocalPort 8000 -Protocol TCP -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "Smart Classroom UI" -Direction Inbound -LocalPort 5173 -Protocol TCP -Action Allow -Profile Private
```

---

## 11. HTTP Status & Error Codes Reference

The FastAPI backend uses standard HTTP status codes with structured JSON error bodies:

| Status Code | Meaning | Trigger Conditions & API Responses |
|---|---|---|
| **`200 OK`** | Success | Request succeeded and response payload is returned. |
| **`201 Created`** | Created | Resource was created successfully. |
| **`400 Bad Request`** | Malformed Request | Invalid query parameters or malformed JSON syntax. |
| **`404 Not Found`** | Resource Missing | Invalid `device_id` in `POST /api/devices/{device_id}/command` (must be `fan1..3` or `light1..3`). |
| **`409 Conflict`** | State Conflict | Simulation scenario trigger attempted via `POST /api/simulation/scenario` while `data_source` is set to `hardware`. *(Note: Manual device commands in Automatic mode do not return 409; they engage a temporary per-device override).* |
| **`422 Unprocessable Entity`** | Validation Failure | Pydantic validation rejected request body payload:<ul><li>Timestamp in future (>60s)</li><li>Temperature outside physical range (-40°C to 80°C)</li><li>Humidity outside 0% to 100%</li><li>LDR value outside 12-bit ADC range (0 to 4095)</li><li>Negative tariff or out-of-range timeout (<3s or >600s)</li></ul> |
| **`500 Internal Error`** | Server Exception | Unhandled backend exception or database lock. |

### Example 409 Conflict Response
```json
{
  "detail": "Simulation scenarios are disabled when system is running in hardware mode."
}
```

### Example 422 Validation Error Response
```json
{
  "detail": [
    {
      "loc": ["body", "temperature"],
      "msg": "Input should be less than or equal to 80",
      "type": "less_than_equal"
    }
  ]
}
```


