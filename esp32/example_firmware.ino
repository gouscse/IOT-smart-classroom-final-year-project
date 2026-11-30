/*
 * IoT-Based Smart Classroom Energy Monitoring and Automatic Control System
 * Kishkinda University, Ballari - ESP32 DevKit V1 Firmware (v1.2.0-hardened)
 *
 * Libraries (Arduino Library Manager):
 *   - "DHT sensor library" by Adafruit  (+ "Adafruit Unified Sensor")
 *   - "ArduinoJson" by Benoit Blanchon, version 7.x
 * Board: "ESP32 Dev Module" (supports both Arduino-ESP32 Core 2.x and 3.x)
 *
 * Physical Hardware (Kishkinda University Bench Setup):
 *   - Controller : ESP32 DevKit V1 (38-pin ESP-WROOM-32, USB powered/programmed)
 *   - Motion     : 3 x HC-SR501 PIR sensors (GPIO 13, 27, 14)
 *   - Climate    : 1 x DHT22 sensor (GPIO 4)
 *   - Daylight   : 1 x LDR + 10 kOhm voltage divider (GPIO 34, input-only ADC1_CH6)
 *   - Fan Relays : 1 x HW-316 4-channel 5V relay module (IN1=25, IN2=26, IN3=33; IN4 spare)
 *                  External 12V DC fan supply wired ONLY across relay COM/NO contacts;
 *                  NEVER connect 12V to any ESP32 GPIO. Share common GND between ESP32 & 5V relay supply.
 *   - Lights     : 3 x LED indicators / outputs (GPIO 17, 18, 19)
 *
 * Behaviour (Slide 9 / Slide 12 Hardware Specification):
 *   - All six outputs pre-driven OFF before pinMode(OUTPUT) to avoid boot chatter
 *   - Mandatory 60 s PIR warm-up period with all outputs OFF (latched once at boot)
 *   - Per row: PIR must stay HIGH 10 s continuously -> motion confirmed (resets on LOW)
 *   - Fan ON  : motion confirmed AND valid DHT22 temp >= fan_temp_min_c (default 18.0 C)
 *   - Light ON: motion confirmed AND LDR crosses threshold (default < 2000 ADC)
 *   - Confirmed motion goes LOW -> that row's fan and light turn OFF immediately
 *   - DHT22 sampled every 2 s (3 consecutive NaN reads -> fail-safe fan OFF & NAN report)
 *   - Commands polled every 1 s, telemetry pushed every 2.5 s with strict connect timeouts
 *   - Manual mode or per-device dashboard overrides follow server commands cleanly
 *   - Hardware Task Watchdog (15 s) monitors both Core 1 control loop and Core 0 network task
 *   - Automatic UDP 4210 ("SC_DISCOVER") LAN fallback refreshes SERVER_IP if host IP changes
 *
 * Control logic runs on Core 1 (loop). Wi-Fi/HTTP runs on Core 0 (networkTask),
 * so network retries never delay PIR timing or local relay switching.
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <esp_task_wdt.h>
#include <esp_idf_version.h>

// ===================== USER SETTINGS (EDIT THESE) =====================
const char*    WIFI_SSID        = "YOUR_WIFI_NAME";
const char*    WIFI_PASS        = "YOUR_WIFI_PASSWORD";
const char*    DEFAULT_SERVER_IP = "10.99.245.127"; // Laptop's LAN IP (UDP auto-discovery backs this up)
const uint16_t SERVER_PORT      = 8000;
const char*    DEVICE_ID        = "classroom-esp32-01";
const char*    FW_VERSION       = "1.2.0-slide";

// Most HW-316 / generic 4-channel relay boards are ACTIVE-LOW (IN pin LOW = relay ON).
// If fans behave inverted (ON when they should be OFF), change RELAY_ACTIVE_LOW to false.
const bool     RELAY_ACTIVE_LOW = true;
const bool     LIGHT_ACTIVE_LOW = false; // GPIO LEDs are active-HIGH; set true if using active-LOW relays
// ======================================================================

// ---------- Approved Slide 9 GPIO Pinout (no boot-strapping pins used) ----------
const uint8_t PIR_PINS[3] = {13, 27, 14};   // Front (Row 1), Middle (Row 2), Rear (Row 3)
const uint8_t FAN_PINS[3] = {25, 26, 33};   // HW-316 Relay IN1..IN3 (IN4 left spare/unused)
const uint8_t LED_PINS[3] = {17, 18, 19};   // LED 1..3 outputs (digital active-HIGH)
const uint8_t DHT_PIN     = 4;
const uint8_t LDR_PIN     = 34;             // ADC1_CH6 (input-only pin; never configure as OUTPUT)
static_assert(LDR_PIN == 34, "GPIO 34 is input-only ADC1 and reserved exclusively for analog LDR input");

// ---------- Default thresholds and timing ----------
const unsigned long PIR_WARMUP_MS         = 60000UL;
const unsigned long MOTION_CONFIRM_MS     = 10000UL;
const float         DEFAULT_FAN_TEMP_MIN  = 18.0f;
const int           DEFAULT_LDR_THRESHOLD = 2000;    // ADC 0-4095
const unsigned long DHT_INTERVAL_MS       = 2000UL;
const unsigned long LDR_INTERVAL_MS       = 100UL;
const unsigned long POLL_INTERVAL_MS      = 1000UL;
const unsigned long TELEMETRY_INTERVAL_MS = 2500UL;
const unsigned long RECONNECT_INTERVAL_MS = 10000UL;
const unsigned long DISCOVER_COOLDOWN_MS  = 15000UL;
const uint16_t      HTTP_TIMEOUT_MS       = 1500;
const uint16_t      UDP_DISCOVERY_PORT    = 4210;
const uint32_t      WDT_TIMEOUT_SECONDS   = 15;
const uint8_t       DHT_MAX_CONSEC_FAILS  = 3;

DHT dht(DHT_PIN, DHT22);
WiFiUDP udp;

// ---------- Shared state (protected by stateMutex) ----------
SemaphoreHandle_t stateMutex;

struct SharedState {
  // Written by network task (from backend /commands response)
  bool  manualMode          = false;
  bool  manualFan[3]        = {false, false, false};
  bool  manualLight[3]      = {false, false, false};
  bool  fanOverrideAct[3]   = {false, false, false};
  bool  fanOverrideVal[3]   = {false, false, false};
  bool  lightOverrideAct[3] = {false, false, false};
  bool  lightOverrideVal[3] = {false, false, false};
  float fanTempMinC         = DEFAULT_FAN_TEMP_MIN;
  int   ldrThreshold        = DEFAULT_LDR_THRESHOLD;
  bool  ldrDarkAbove        = false;

  // Written by control loop (reported to backend /telemetry)
  float temperature         = NAN;
  float humidity            = NAN;
  int   ldr                 = -1;     // -1 until first valid 0..4095 sample (reported as null)
  bool  ldrValid            = false;
  bool  pir[3]              = {false, false, false};
  bool  fan[3]              = {false, false, false};
  bool  light[3]            = {false, false, false};
  bool  warmupDone          = false;
} shared;

// ---------- Network task state ----------
char     runtimeServerIp[40]     = "";
uint16_t runtimeServerPort       = SERVER_PORT;
uint8_t  consecutiveHttpFailures = 0;
bool     backendReachable        = false;

// ---------- Control-loop private state (Core 1 only) ----------
unsigned long bootTime         = 0;
unsigned long lastDht          = 0;
unsigned long lastLdr          = 0;
bool          dhtInitialized   = false;
bool          ldrInitialized   = false;
bool          warmupComplete   = false;
bool          timing[3]        = {false, false, false};
bool          confirmed[3]     = {false, false, false};
unsigned long highSince[3]     = {0, 0, 0};
float         temperature      = NAN;
bool          tempValid        = false;
uint8_t       dhtFailCount     = 0;
int           ldrValue         = 4095;
bool          ldrValid         = false;

// ---------- Hardware Watchdog Helper (Arduino-ESP32 Core 2.x & 3.x safe) ----------
void initWatchdog() {
#if ESP_IDF_VERSION_MAJOR >= 5
  esp_task_wdt_config_t twdt_config = {
    .timeout_ms = WDT_TIMEOUT_SECONDS * 1000U,
    .idle_core_mask = 0,
    .trigger_panic = true
  };
  esp_err_t err = esp_task_wdt_init(&twdt_config);
  if (err == ESP_ERR_INVALID_STATE) {
    esp_task_wdt_reconfigure(&twdt_config);
  }
#else
  esp_task_wdt_init(WDT_TIMEOUT_SECONDS, true);
#endif
}

// ---------- Output helpers ----------
void writeFan(uint8_t i, bool on) {
  bool level = RELAY_ACTIVE_LOW ? !on : on;
  digitalWrite(FAN_PINS[i], level ? HIGH : LOW);
}

void writeLight(uint8_t i, bool on) {
  bool level = LIGHT_ACTIVE_LOW ? !on : on;
  digitalWrite(LED_PINS[i], level ? HIGH : LOW);
}

void allOutputsOff() {
  for (uint8_t i = 0; i < 3; i++) {
    writeFan(i, false);
    writeLight(i, false);
  }
}

// ---------- Network: UDP auto-discovery fallback if SERVER_IP unreachable ----------
bool discoverBackendViaUdp() {
  IPAddress localIp = WiFi.localIP();
  IPAddress subnet  = WiFi.subnetMask();
  if (localIp == IPAddress(0, 0, 0, 0)) return false;

  IPAddress broadcastIp(
    (uint32_t)localIp | ~((uint32_t)subnet)
  );
  if ((uint32_t)subnet == 0) {
    broadcastIp = IPAddress(255, 255, 255, 255);
  }

  udp.stop();
  if (!udp.begin(0)) return false;

  udp.beginPacket(broadcastIp, UDP_DISCOVERY_PORT);
  udp.print("SC_DISCOVER");
  udp.endPacket();

  unsigned long start = millis();
  while (millis() - start < 900UL) {
    int packetSize = udp.parsePacket();
    if (packetSize > 0) {
      char buf[256];
      int len = udp.read(buf, sizeof(buf) - 1);
      if (len > 0) {
        buf[len] = '\0';
        JsonDocument doc;
        if (!deserializeJson(doc, buf)) {
          const char* svc = doc["service"] | "";
          const char* hip = doc["host_ip"] | "";
          uint16_t    hpt = doc["port"]    | SERVER_PORT;
          if (strcmp(svc, "smart-classroom") == 0 && strlen(hip) > 0) {
            strlcpy(runtimeServerIp, hip, sizeof(runtimeServerIp));
            runtimeServerPort = hpt;
            Serial.printf("[Discovery] Found backend at %s:%u\n", runtimeServerIp, runtimeServerPort);
            udp.stop();
            return true;
          }
        }
      }
    }
    vTaskDelay(pdMS_TO_TICKS(25));
    esp_task_wdt_reset();
  }
  udp.stop();
  return false;
}

void recordHttpResult(bool ok) {
  if (ok) {
    if (!backendReachable) {
      Serial.printf("[HTTP] Backend synchronized (%s:%u)\n", runtimeServerIp, runtimeServerPort);
      backendReachable = true;
    }
    consecutiveHttpFailures = 0;
  } else {
    if (consecutiveHttpFailures < 255) consecutiveHttpFailures++;
    if (backendReachable && consecutiveHttpFailures >= 3) {
      Serial.println("[HTTP] Backend unreachable — running autonomous local sensor failsafe");
      backendReachable = false;
    }
  }
}

// ---------- Network: poll commands ----------
void pollCommands() {
  String url = String("http://") + runtimeServerIp + ":" + runtimeServerPort +
               "/api/v1/devices/" + DEVICE_ID + "/commands";
  HTTPClient http;
  http.setReuse(false);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(url)) {
    recordHttpResult(false);
    return;
  }

  int code = http.GET();
  if (code == 200) {
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, http.getString());
    if (!err) {
      const char* mode       = doc["mode"] | "auto";
      bool        manual     = (strcmp(mode, "manual") == 0);
      float       tempMinC   = doc["fan_temp_min_c"] | DEFAULT_FAN_TEMP_MIN;
      int         ldrThresh  = doc["ldr_threshold"]  | DEFAULT_LDR_THRESHOLD;
      const char* ldrDir     = doc["ldr_dark_when"]  | "below";
      bool        darkAbove  = (strcmp(ldrDir, "above") == 0);
      JsonArray   fans       = doc["fans"].as<JsonArray>();
      JsonArray   lights     = doc["lights"].as<JsonArray>();
      JsonArray   fanOv      = doc["fan_overrides"].as<JsonArray>();
      JsonArray   lightOv    = doc["light_overrides"].as<JsonArray>();

      // Clamp synchronized thresholds within physical bounds
      if (tempMinC < 10.0f || tempMinC > 45.0f) tempMinC = DEFAULT_FAN_TEMP_MIN;
      if (ldrThresh < 0 || ldrThresh > 4095)    ldrThresh = DEFAULT_LDR_THRESHOLD;

      if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
        shared.manualMode   = manual;
        shared.fanTempMinC  = tempMinC;
        shared.ldrThreshold = ldrThresh;
        shared.ldrDarkAbove = darkAbove;

        for (uint8_t i = 0; i < 3; i++) {
          if (!fans.isNull())   shared.manualFan[i]   = fans[i]   | false;
          if (!lights.isNull()) shared.manualLight[i] = lights[i] | false;

          if (!fanOv.isNull() && !fanOv[i].isNull()) {
            shared.fanOverrideAct[i] = true;
            shared.fanOverrideVal[i] = fanOv[i].as<bool>();
          } else {
            shared.fanOverrideAct[i] = false;
          }

          if (!lightOv.isNull() && !lightOv[i].isNull()) {
            shared.lightOverrideAct[i] = true;
            shared.lightOverrideVal[i] = lightOv[i].as<bool>();
          } else {
            shared.lightOverrideAct[i] = false;
          }
        }
        xSemaphoreGive(stateMutex);
      }
      recordHttpResult(true);
    } else {
      Serial.printf("[HTTP] Command JSON parse error: %s\n", err.c_str());
      recordHttpResult(false);
    }
  } else {
    if (code <= 0) {
      Serial.printf("[HTTP] GET commands error: %s\n", http.errorToString(code).c_str());
    } else {
      Serial.printf("[HTTP] GET commands unexpected HTTP %d\n", code);
    }
    recordHttpResult(false);
  }
  http.end();
}

// ---------- Network: send telemetry ----------
void postTelemetry() {
  JsonDocument doc;
  if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(50)) != pdTRUE) return;
  doc["mode"] = shared.manualMode ? "manual" : "auto";
  if (isnan(shared.temperature)) doc["temperature"] = nullptr;
  else                           doc["temperature"] = roundf(shared.temperature * 10.0f) / 10.0f;
  if (isnan(shared.humidity))    doc["humidity"] = nullptr;
  else                           doc["humidity"] = roundf(shared.humidity * 10.0f) / 10.0f;
  if (!shared.ldrValid || shared.ldr < 0 || shared.ldr > 4095) doc["ldr"] = nullptr;
  else                                                        doc["ldr"] = shared.ldr;
  doc["warmup_done"] = shared.warmupDone;
  doc["fw_version"]  = FW_VERSION;
  doc["wifi_rssi"]   = WiFi.RSSI();
  doc["wifi_ssid"]   = WiFi.SSID();

  JsonArray pir = doc["pir"].to<JsonArray>();
  JsonArray fan = doc["fans"].to<JsonArray>();
  JsonArray lig = doc["lights"].to<JsonArray>();
  for (uint8_t i = 0; i < 3; i++) {
    pir.add(shared.pir[i]);
    fan.add(shared.fan[i]);
    lig.add(shared.light[i]);
  }
  xSemaphoreGive(stateMutex);

  String body;
  serializeJson(doc, body);

  String url = String("http://") + runtimeServerIp + ":" + runtimeServerPort +
               "/api/v1/devices/" + DEVICE_ID + "/telemetry";
  HTTPClient http;
  http.setReuse(false);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(url)) {
    recordHttpResult(false);
    return;
  }
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  if (code == 200) {
    recordHttpResult(true);
  } else {
    if (code <= 0) {
      Serial.printf("[HTTP] POST telemetry failed: %s\n", http.errorToString(code).c_str());
    } else {
      Serial.printf("[HTTP] POST telemetry unexpected HTTP %d\n", code);
    }
    recordHttpResult(false);
  }
  http.end();
}

// ---------- Network task (Core 0) ----------
void networkTask(void *) {
  esp_task_wdt_add(nullptr);

  unsigned long lastPoll      = millis() - POLL_INTERVAL_MS;
  unsigned long lastTele      = millis() - TELEMETRY_INTERVAL_MS;
  unsigned long lastReconnect = millis() - RECONNECT_INTERVAL_MS;
  unsigned long lastDiscover  = millis() - DISCOVER_COOLDOWN_MS;
  uint8_t       wifiRetryCnt  = 0;
  bool          wasConnected  = (WiFi.status() == WL_CONNECTED);

  for (;;) {
    esp_task_wdt_reset();
    unsigned long now = millis();

    if (WiFi.status() != WL_CONNECTED) {
      if (wasConnected) {
        Serial.println("[WiFi] Connection lost; maintaining local autonomous control");
        wasConnected = false;
      }
      if (now - lastReconnect >= RECONNECT_INTERVAL_MS) {
        lastReconnect = now;
        wifiRetryCnt++;
        if (wifiRetryCnt % 3 == 0) {
          Serial.println("[WiFi] Resetting station link and calling WiFi.begin()...");
          WiFi.disconnect(false, false);
          WiFi.begin(WIFI_SSID, WIFI_PASS);
        } else {
          Serial.println("[WiFi] Reconnecting...");
          WiFi.reconnect();
        }
      }
      vTaskDelay(pdMS_TO_TICKS(200));
      continue;
    }

    if (!wasConnected) {
      wasConnected = true;
      wifiRetryCnt = 0;
      Serial.printf("[WiFi] Reconnected! ESP32 IP: %s (RSSI: %d dBm)\n",
                    WiFi.localIP().toString().c_str(), WiFi.RSSI());
    }

    if (consecutiveHttpFailures >= 5 && (now - lastDiscover >= DISCOVER_COOLDOWN_MS)) {
      lastDiscover = now;
      discoverBackendViaUdp();
    }

    if (now - lastPoll >= POLL_INTERVAL_MS) {
      lastPoll = now;
      pollCommands();
    }
    if (now - lastTele >= TELEMETRY_INTERVAL_MS) {
      lastTele = now;
      postTelemetry();
    }
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}

// ---------- Setup (Core 1) ----------
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== Smart Classroom IoT Controller (Kishkinda University) ===");

  // Drive safe OFF state BEFORE configuring pins as OUTPUT so relays do not chatter on boot
  for (uint8_t i = 0; i < 3; i++) {
    digitalWrite(FAN_PINS[i], RELAY_ACTIVE_LOW ? HIGH : LOW);
    digitalWrite(LED_PINS[i], LIGHT_ACTIVE_LOW ? HIGH : LOW);
    pinMode(FAN_PINS[i], OUTPUT);
    pinMode(LED_PINS[i], OUTPUT);
    pinMode(PIR_PINS[i], INPUT);
  }
  allOutputsOff();

  analogReadResolution(12);
  analogSetPinAttenuation(LDR_PIN, ADC_11db);
  dht.begin();

  strlcpy(runtimeServerIp, DEFAULT_SERVER_IP, sizeof(runtimeServerIp));
  stateMutex = xSemaphoreCreateMutex();

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("[WiFi] Connecting");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 12000UL) {
    delay(300);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[WiFi] Connected! ESP32 IP: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("\n[WiFi] Not connected yet; networkTask will keep retrying. Local auto mode active.");
  }

  bootTime = millis();
  Serial.println("[PIR] Warm-up active (60 s): all six outputs held OFF.");

  initWatchdog();
  esp_task_wdt_add(nullptr); // Supervise Core 1 loopTask

  xTaskCreatePinnedToCore(networkTask, "net", 8192, nullptr, 1, nullptr, 0);
}

// ---------- Main control loop (Core 1) ----------
void loop() {
  esp_task_wdt_reset();
  unsigned long now = millis();

  // 1. Sample DHT22 every 2 s (3 consecutive NaN reads required before invalidating temp)
  if (!dhtInitialized || (now - lastDht >= DHT_INTERVAL_MS)) {
    dhtInitialized = true;
    lastDht = now;
    float t = dht.readTemperature();
    float h = dht.readHumidity();

    if (isnan(t) || isnan(h) || t < -40.0f || t > 80.0f || h < 0.0f || h > 100.0f) {
      if (dhtFailCount < 255) dhtFailCount++;
      if (dhtFailCount >= DHT_MAX_CONSEC_FAILS) {
        if (tempValid) {
          Serial.println("[DHT22] 3 consecutive read failures -> invalidating temp (fans fail-safe OFF)");
        }
        tempValid = false;
        temperature = NAN;
        if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
          shared.temperature = NAN;
          shared.humidity = NAN;
          xSemaphoreGive(stateMutex);
        }
      }
    } else {
      dhtFailCount = 0;
      tempValid = true;
      temperature = t;
      if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
        shared.temperature = t;
        shared.humidity = h;
        xSemaphoreGive(stateMutex);
      }
    }
  }

  // 2. Sample LDR every 100 ms (average of 8 samples; validate 12-bit bounds 0..4095)
  if (!ldrInitialized || (now - lastLdr >= LDR_INTERVAL_MS)) {
    ldrInitialized = true;
    lastLdr = now;
    long sum = 0;
    for (uint8_t k = 0; k < 8; k++) sum += analogRead(LDR_PIN);
    int rawAvg = (int)(sum / 8);
    if (rawAvg >= 0 && rawAvg <= 4095) {
      ldrValue = rawAvg;
      ldrValid = true;
    } else {
      ldrValid = false;
    }
  }

  // 3. Snapshot commands, overrides, and thresholds safely under mutex
  bool  manual = false;
  bool  mFan[3], mLight[3], fOvAct[3], fOvVal[3], lOvAct[3], lOvVal[3];
  float cfgFanTempMinC  = DEFAULT_FAN_TEMP_MIN;
  int   cfgLdrThreshold = DEFAULT_LDR_THRESHOLD;
  bool  cfgLdrDarkAbove = false;

  if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
    manual          = shared.manualMode;
    cfgFanTempMinC  = shared.fanTempMinC;
    cfgLdrThreshold = shared.ldrThreshold;
    cfgLdrDarkAbove = shared.ldrDarkAbove;
    for (uint8_t i = 0; i < 3; i++) {
      mFan[i]   = shared.manualFan[i];
      mLight[i] = shared.manualLight[i];
      fOvAct[i] = shared.fanOverrideAct[i];
      fOvVal[i] = shared.fanOverrideVal[i];
      lOvAct[i] = shared.lightOverrideAct[i];
      lOvVal[i] = shared.lightOverrideVal[i];
    }
    xSemaphoreGive(stateMutex);
  } else {
    vTaskDelay(pdMS_TO_TICKS(20));
    return;
  }

  // 4. Latched 60 s PIR warm-up (immune to 49.7-day millis() rollover)
  if (!warmupComplete) {
    if (now - bootTime < PIR_WARMUP_MS) {
      allOutputsOff();
      if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
        shared.ldr        = ldrValid ? ldrValue : -1;
        shared.ldrValid   = ldrValid;
        shared.warmupDone = false;
        for (uint8_t i = 0; i < 3; i++) {
          shared.pir[i] = false;
          shared.fan[i] = false;
          shared.light[i] = false;
        }
        xSemaphoreGive(stateMutex);
      }
      vTaskDelay(pdMS_TO_TICKS(50));
      return;
    }
    warmupComplete = true;
    Serial.println("[PIR] 60 s warm-up complete. Independent row automation active.");
  }

  // 5. Evaluate per-row outputs cleanly
  bool pirNow[3], fanOut[3], lightOut[3];
  for (uint8_t i = 0; i < 3; i++) {
    pirNow[i] = (digitalRead(PIR_PINS[i]) == HIGH);

    // Motion confirmation: continuous HIGH for 10 s (resets if LOW)
    if (pirNow[i]) {
      if (!timing[i]) {
        timing[i] = true;
        highSince[i] = now;
      }
      if (!confirmed[i] && (now - highSince[i] >= MOTION_CONFIRM_MS)) {
        confirmed[i] = true;
      }
    } else {
      timing[i] = false;
      confirmed[i] = false; // Immediate OFF when PIR goes LOW
    }

    if (manual) {
      fanOut[i]   = mFan[i];
      lightOut[i] = mLight[i];
    } else {
      bool isDark    = ldrValid && (cfgLdrDarkAbove ? (ldrValue > cfgLdrThreshold) : (ldrValue < cfgLdrThreshold));
      bool autoFan   = confirmed[i] && tempValid && (temperature >= cfgFanTempMinC);
      bool autoLight = confirmed[i] && isDark;

      fanOut[i]   = fOvAct[i] ? fOvVal[i] : autoFan;
      lightOut[i] = lOvAct[i] ? lOvVal[i] : autoLight;
    }

    writeFan(i, fanOut[i]);
    writeLight(i, lightOut[i]);
  }

  // 6. Publish latest readings & physical actuator states for telemetry
  if (xSemaphoreTake(stateMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
    shared.ldr        = ldrValid ? ldrValue : -1;
    shared.ldrValid   = ldrValid;
    shared.warmupDone = true;
    for (uint8_t i = 0; i < 3; i++) {
      shared.pir[i]   = pirNow[i];
      shared.fan[i]   = fanOut[i];
      shared.light[i] = lightOut[i];
    }
    xSemaphoreGive(stateMutex);
  }

  vTaskDelay(pdMS_TO_TICKS(20));
}
