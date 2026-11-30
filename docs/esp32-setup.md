# ESP32 Hardware Setup & Firmware Deployment Guide

Comprehensive hardware wiring, circuit schematics, microcontroller flashing procedures, and network configuration for the **Smart Classroom — IoT Energy Monitoring & Automatic Control** system.

> [!IMPORTANT]
> **Security & Network Note**: This system has **no authentication** (no login page, no users table, no roles, no JWT, no device API key). The ESP32 communicates over standard HTTP without authentication keys or tokens. Both `POST /api/sensors` and `GET /api/devices/pending-commands` are open on the local private network. Anyone who can reach the web interface or API on the local network can view telemetry and control devices. This system is designed exclusively for deployment on a trusted, private institutional or lab subnet (LAN / Wi-Fi). Never expose port 8000, port 5173, or the ESP32 to the public internet.

---

## 1. System Hardware Architecture

The physical classroom implementation uses an **ESP32-WROOM-32** microcontroller as the edge edge-computing and telemetry gateway. The microcontroller gathers environmental telemetry, detects real-time row occupancy via infrared motion sensing, executes local autonomous actuation rules, and streams structured JSON telemetry over Wi-Fi to the FastAPI server every 2.0 seconds.

```
   +------------------------+        +---------------------------+
   | External 5V DC Supply  |        | External 12V DC Supply    |
   | (HW-316 Relay Coils)   |        | (Fans ONLY via COM/NO)    |
   +-----------+------------+        +-------------+-------------+
               | (Common GND + 5V)                 | (Switched 12V)
               v                                   v
+------------------+   +----------+       +-----------------+       +------------------+
| 3x HC-SR501 PIR  |-->| ESP32    |GPIO   | HW-316 4-Ch     |------>| 3x 12V DC Fans   |
| (GPIO 13,27,14)  |   | DevKit   |25,26, | 5V Relay Module |       | (IN1-IN3; IN4    |
+------------------+   | V1 (USB) |33     | (IN4 Spare)     |       |  kept spare)     |
| DHT22 (GPIO 4)   |-->|          |       +-----------------+       +------------------+
| LDR+10k (GPIO 34)|   |          |GPIO 17, 18, 19 (Active HIGH) -> | 3x LED Outputs   |
+------------------+   +-----+----+                                 +------------------+
                             |
                     Wi-Fi (HTTP REST)
                             v
                +-------------------------+
                | FastAPI Backend Server  |
                | (http://<PC_IP>:8000)   |
                +-------------------------+
```

---

## 2. Bill of Materials (BOM)

| # | Component | Model / Part No. | Quantity | Purpose | Operating Voltage |
|---|---|---|---|---|---|
| 1 | Microcontroller | ESP32 DevKit V1 (38-pin ESP-WROOM-32) | 1 | Edge MCU & Wi-Fi Gateway (USB powered) | 3.3V Logic (USB 5V) |
| 2 | Motion Sensors | HC-SR501 PIR Sensor | 3 | Row 1, 2, 3 Occupancy Detection | 5V Supply (3.3V OUT) |
| 3 | Climate Sensor | DHT22 (AM2302) | 1 | Classroom Temp (-40..80°C) & Humidity (0..100%) | 3.3V – 5.5V |
| 4 | Ambient Light Sensor | Photoresistor (LDR) + 10 kΩ Resistor | 1 | Ambient Daylight Voltage Divider (ADC1) | 3.3V (GPIO 34) |
| 5 | Relay Module | HW-316 4-Channel 5V Relay Module | 1 | 3 channels switch 12V DC Fans (`IN1`–`IN3`), `IN4` spare | 5V Coil, Active-LOW |
| 6 | Fans & Lighting | 3 × 12V DC Cooling Fans + 3 × LEDs | 3 + 3 | Row ventilation via relays; LEDs on GPIO 17/18/19 | 12V DC Fans; 3.3V LEDs |
| 7 | Power Supplies | External 12V DC Supply + 5V Relay Supply | 1 each | 12V exclusively for fan contacts; 5V for HW-316 | Common GND as required |
| 8 | Interconnects | Breadboard power distribution & jumper wires | 1 set | Signal & DC power routing | Never put 12V on GPIO |

---

## 3. Strict Frozen GPIO Allocation Table

All GPIO assignments are **hardware-frozen** across the entire full-stack platform:

| Pin Name | ESP32 GPIO | Direction | Signal Type | Target Appliance / Zone | Functional Purpose |
|---|---|---|---|---|---|
| `PIR_ROW1` | **GPIO 13** | Input | Digital (Active HIGH: 3.3V) | Row 1 Desk Zone | Student occupancy detection for Row 1 |
| `PIR_ROW2` | **GPIO 27** | Input | Digital (Active HIGH: 3.3V) | Row 2 Desk Zone | Student occupancy detection for Row 2 |
| `PIR_ROW3` | **GPIO 14** | Input | Digital (Active HIGH: 3.3V) | Row 3 Desk Zone | Student occupancy detection for Row 3 |
| `DHT_PIN` | **GPIO 4** | Input | Single-Bus Digital | Center Classroom | Indoor ambient temperature & RH; gates Fan ON (`>= 18.0 °C`) |
| `LDR_PIN` | **GPIO 34** | Input | Analog (ADC1_CH6) | Window / Center Wall | Ambient illuminance (0–4095 counts; input-only pin) |
| `FAN_ROW1` | **GPIO 25** | Output | Active-LOW Relay (HW-316) | Row 1 Ceiling Fan | 75W Fan circuit actuation (`IN1`) |
| `FAN_ROW2` | **GPIO 26** | Output | Active-LOW Relay (HW-316) | Row 2 Ceiling Fan | 75W Fan circuit actuation (`IN2`) |
| `FAN_ROW3` | **GPIO 33** | Output | Active-LOW Relay (HW-316) | Row 3 Ceiling Fan | 75W Fan circuit actuation (`IN3`) |
| `LIGHT_ROW1`| **GPIO 17** | Output | Digital Output (Active HIGH) | Row 1 Ceiling Light | 18W LED lighting actuation |
| `LIGHT_ROW2`| **GPIO 18** | Output | Digital Output (Active HIGH) | Row 2 Ceiling Light | 18W LED lighting actuation |
| `LIGHT_ROW3`| **GPIO 19** | Output | Digital Output (Active HIGH) | Row 3 Ceiling Light | 18W LED lighting actuation |

---

## 4. Electrical Wiring & Circuit Details

### 4.1 LDR Voltage Divider Circuit (GPIO 34)
Because the photoresistor (LDR) changes its electrical resistance based on ambient lux, it must be wired as a voltage divider with a 10 kΩ pull-down resistor:
```
           +3.3V (ESP32)
             |
            [ ] Photoresistor (LDR)
             |
             +-----> GPIO 34 (ESP32 ADC1_CH6)
             |
            [ ] 10 kΩ Resistor
             |
            GND (ESP32)
```
- **Dark Condition**: LDR resistance increases (>50 kΩ). Voltage at GPIO 34 drops below 1.6V (< 2000 ADC counts).
- **Bright Condition**: LDR resistance drops (<5 kΩ). Voltage at GPIO 34 rises above 2.0V (> 2400 ADC counts).

### 4.2 Critical Hardware Design Rules
1. **ADC1 vs ADC2 Selection**:
   - `GPIO 34` belongs to **ADC1** (`ADC1_CH6`).
   - *Why this matters*: On the ESP32, ADC2 cannot be used simultaneously with the Wi-Fi transceiver because the Wi-Fi driver claims the ADC2 SAR controller. By strictly assigning the LDR to ADC1 (GPIO 34), analog light sampling never crashes or halts Wi-Fi communication.
2. **HW-316 Relay Powering, 12V Fan Isolation & Spare Channel**:
   - The HW-316 4-channel 5V relay module uses **3 channels (`IN1` = GPIO 25, `IN2` = GPIO 26, `IN3` = GPIO 33)** for the 3 × 12V DC fans; **Channel 4 (`IN4`) remains spare/available**.
   - **NEVER** connect the external **12V DC supply** directly to any ESP32 GPIO or 3.3V/5V logic rail. Route the 12V fan circuit **exclusively** through the relay module's isolated `COM` / `NO` dry screw terminals.
   - Power the HW-316 relay coils from a clean 5V supply (`VCC` / `JD-VCC`) and share a **common ground (`GND`)** between ESP32 GND and the 5V relay control GND so active-LOW logic (`IN = LOW` ON, `IN = HIGH` OFF) triggers reliably without brownouts.
   - `LED 1..3` (`GPIO 17, 18, 19`) are driven directly as 3.3V digital active-HIGH outputs (with appropriate series current-limiting resistors).
3. **Avoiding ESP32 Boot Strapping Pins**:
   - The Slide 9 pinout deliberately avoids ESP32 boot-strapping pins (`GPIO 0`, `GPIO 2`, `GPIO 5`, `GPIO 12`, `GPIO 15`).
   - Instead, `PIR` uses `13, 27, 14`, `Fans` use `25, 26, 33`, and `Lights` use `17, 18, 19`, preventing flash-voltage or bootloader hangs on reset.
   - `setup()` also writes safe `OFF` logic levels (`HIGH` for active-LOW relays) **before** calling `pinMode(..., OUTPUT)` so relays never click briefly on boot.

---

## 5. Firmware Flashing Guide

### 5.1 Prerequisites & Tooling
You can flash `esp32/example_firmware.ino` using either **Arduino IDE 2.x** or **VS Code + PlatformIO**.

#### Option A: Arduino IDE Setup
1. Download and install **Arduino IDE 2.x** from [arduino.cc](https://www.arduino.cc/en/software).
2. Open **File > Preferences** and add the following URL into **Additional Board Manager URLs**:
   ```
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
3. Open **Tools > Board > Boards Manager**, search for `esp32` by Espressif Systems, and click **Install**.
4. Install Required Libraries via **Tools > Manage Libraries**:
   - `DHT sensor library` by Adafruit
   - `Adafruit Unified Sensor` by Adafruit
   - `ArduinoJson` by Benoit Blanchon (version 6.21.x or 7.x)

### 5.2 Network Configuration & Zero-Config Auto-Discovery

The firmware supports **automatic Wi-Fi server discovery over UDP** with **zero manual IP configuration**. You only need to set your Wi-Fi SSID and password in `esp32/example_firmware.ino`:

```cpp
// --------------------------------------------------------------------------
// Wi-Fi Network Credentials (REQUIRED)
// --------------------------------------------------------------------------
const char* WIFI_SSID     = "Your_Campus_Or_Home_WiFi";
const char* WIFI_PASSWORD = "Your_Secure_Password";

// --------------------------------------------------------------------------
// UDP Auto-Discovery & Server Configuration
// --------------------------------------------------------------------------
#define DISCOVERY_PORT    4210
#define SERVER_PORT_DEF   8000

// Optional fallback IP if UDP discovery fails or broadcast is blocked
#define FALLBACK_SERVER_IP "192.168.1.100"
```

#### How Auto-Discovery Works:
1. **UDP Broadcast (`255.255.255.255:4210`)**: On boot, the ESP32 broadcasts the magic ASCII payload `SC_DISCOVER` every 3.0 seconds.
2. **Backend Response**: The FastAPI server's UDP responder daemon listens on port `4210` and immediately replies with:
   ```json
   {"service": "smart-classroom", "host_ip": "192.168.1.15", "port": 8000}
   ```
3. **Health Validation**: The firmware issues an HTTP GET to `http://<host_ip>:8000/api/health` to confirm the server is responsive.
4. **Non-Volatile Caching**: Once verified, the server IP is stored in ESP32 flash memory using the `Preferences` library. On subsequent reboots, the cached IP is validated instantly without broadcasting.
5. **Dynamic Re-Discovery**: If 5 consecutive HTTP telemetry POST requests fail, the ESP32 automatically clears the cached IP and returns to UDP auto-discovery mode.
6. **Fallback Mode**: If auto-discovery times out after 15 seconds, the firmware automatically falls back to `FALLBACK_SERVER_IP`.

### 5.3 Windows Firewall Configuration (Crucial for Wi-Fi Discovery)

For the ESP32 to communicate with the PC, Windows Firewall must allow inbound traffic on ports **4210 (UDP)**, **8000 (TCP)**, and optionally **5173 (TCP)**.

Open **PowerShell as Administrator** and execute:

```powershell
# 1. Allow UDP Auto-Discovery (Port 4210 UDP)
New-NetFirewallRule -DisplayName "Smart Classroom UDP Discovery" -Direction Inbound -LocalPort 4210 -Protocol UDP -Action Allow -Profile Private

# 2. Allow FastAPI Backend API (Port 8000 TCP)
New-NetFirewallRule -DisplayName "Smart Classroom API" -Direction Inbound -LocalPort 8000 -Protocol TCP -Action Allow -Profile Private

# 3. Allow Vite Frontend Dashboard (Port 5173 TCP)
New-NetFirewallRule -DisplayName "Smart Classroom UI" -Direction Inbound -LocalPort 5173 -Protocol TCP -Action Allow -Profile Private
```

> [!TIP]
> Ensure your PC's network profile is set to **Private** (`Settings > Network & Internet > Wi-Fi > Private Network`), as institutional Windows policies frequently block broadcast UDP on "Public" profiles.

### 5.5 Flashing the Microcontroller
1. Connect the ESP32 board to your PC via a high-quality Micro-USB or USB-C data cable.
2. In Arduino IDE, select:
   - **Board**: `ESP32 Dev Module`
   - **Port**: Select the active COM port (e.g., `COM3`, `COM4`).
   - **Upload Speed**: `921600` (or `115200` if upload fails).
3. Click **Upload** (Ctrl + U).
   - If the console displays `Connecting........_____.....`, press and hold the **BOOT** button on the ESP32 board for 2 seconds until the flashing percentage begins.

---

## 6. Serial Monitor Verification & Testing

Open **Tools > Serial Monitor** and set baud rate to `115200`.

### Expected Startup Output
```text
========================================================
  Smart Classroom IoT Energy Controller — Initializing  
========================================================
[Setup] 11 GPIO pins initialized (3 PIR, 1 DHT22, 1 LDR, 6 Relays).

[WiFi] Connecting to SSID: Campus_WiFi
......
[WiFi] Connected successfully!
[WiFi] Local ESP32 IP: 192.168.1.42
[WiFi] RSSI Signal: -58 dBm
[Setup] Initialization complete. Entering control loop.

[HTTP 200] Telemetry ingested. Temp: 27.2C | Hum: 61.4% | LDR: 2380 | R1(P:1,F:1,L:0) R2(P:0,F:0,L:0) R3(P:0,F:0,L:0)
[HTTP 200] Telemetry ingested. Temp: 27.3C | Hum: 61.2% | LDR: 2375 | R1(P:1,F:1,L:0) R2(P:0,F:0,L:0) R3(P:0,F:0,L:0)
```

### Remote Control & Hardware Override Execution
1. When an operator triggers a device toggle or temporary override from the web dashboard on the local network, the backend queues a pending command.
2. The ESP32 polls `GET /api/v1/devices/classroom-esp32-01/commands` every 1.0 second (synchronized with `fan_temp_min_c`, `ldr_threshold`, and per-device overrides).
3. Upon receiving a command or override (e.g., `fan1` ON), the ESP32 drives the active-LOW relay pin (`GPIO 25` LOW = ON / HIGH = OFF).
4. The ESP32's next telemetry packet (`POST /api/v1/devices/classroom-esp32-01/telemetry`) reports `fans[0]: true`, confirming the command in the backend and updating the web UI badge from `Queued · Awaiting ESP32` to `Confirmed`.

### Standalone Autonomous Fallback Testing
1. Disconnect the host PC from the Wi-Fi network or terminate the backend server.
2. The ESP32 logs: `[HTTP] Backend unreachable — running autonomous local sensor failsafe`.
3. After the 60 s PIR warm-up completes, hold **PIR 1** (`GPIO 13`) HIGH continuously for 10 seconds:
   - Fan 1 relay (`GPIO 25`) clicks ON when DHT22 (`GPIO 4`) reports valid temperature `>= 18.0 °C`.
   - If the room is dark (cover LDR on `GPIO 34` so ADC `< 2000`), Light 1 (`GPIO 17`) turns ON.
4. Once PIR 1 goes LOW:
   - Fan 1 and Light 1 turn OFF immediately, preventing wasted idle energy.
   - **Demonstrates dual-core edge failsafe resilience!**

---

## 7. Viva Voce & Technical Defense Q&A

**Q1: Why did you choose HTTP REST with 2-second polling instead of MQTT or WebSockets?**
> *Answer:* For this classroom scenario, a 2.0-second telemetry polling cadence produces only 30 requests per minute, which requires minimal overhead for both the ESP32 HTTPClient and FastAPI ASGI worker. REST guarantees strict HTTP response verification (status codes 200/409/422), eliminates the need for an external MQTT broker daemon, and simplifies deployment across institutional firewalls where arbitrary WebSocket or MQTT ports (1883/8883) are frequently blocked.

**Q2: What happens if the Wi-Fi network drops or the server crashes?**
> *Answer:* The firmware implements an autonomous local failsafe loop (`evaluateLocalControl()`). The microcontroller reads its PIR sensors and LDR directly and manages the 10-second inactivity countdown timers locally in RAM. Classroom occupants are never left in the dark or without ventilation due to a network disruption.

**Q3: Why is GPIO 34 used for the LDR rather than GPIO 25 or 26?**
> *Answer:* GPIO 34 connects to the ESP32's ADC1 block (`ADC1_CH6`). The ESP32's ADC2 channels conflict directly with the internal Wi-Fi radio subsystem. Using ADC1 guarantees that analog illuminance measurements can be read simultaneously while Wi-Fi packets are transmitted.

**Q4: How does the ESP32 process remote overrides issued from the web interface?**
> *Answer:* The ESP32 polls `GET /api/v1/devices/{device_id}/commands` every 1.0 second on Core 0. When an operator issues a manual toggle or temporary override from the web interface, the backend queues the instruction. The ESP32 switches the corresponding output pin (e.g., active-LOW `GPIO 25` for Fan 1) and reports the physical state in its next `POST /api/v1/devices/{device_id}/telemetry` payload, marking the command confirmed.

