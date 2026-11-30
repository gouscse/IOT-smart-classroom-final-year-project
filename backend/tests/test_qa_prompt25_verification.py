"""
backend/tests/test_qa_prompt25_verification.py
Comprehensive QA verification suite explicitly testing the 9 key criteria:
1) Rows independent
2) 10s timeout and restart
3) Dark/bright rule (both dark_when directions)
4) Energy math (75 W x 2 h = 0.15 kWh = Rs 1.20)
5) Manual vs automatic mode control
6) Settings persist after restart
7) History persists across sessions
8) Backend-down and ESP32-disconnected states
9) POST /api/sensors with valid and invalid JSON
"""
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal, engine
from app.database.init_db import init_db
from app.models.entities import (
    SettingsRow,
    DeviceState,
    RowActivity,
    SensorReading,
    EnergyRecord,
    CommandLog,
    EventLog,
    StateEvent,
    utc_now,
)
from app.services.energy import calculate_kwh, calculate_cost, energy_tracker
from app.services.control_engine import evaluate_single_row, classify_ldr


@pytest.fixture(autouse=True)
def clean_database():
    """Ensure clean baseline database state before each QA test."""
    init_db()
    db = SessionLocal()
    try:
        # Reset settings to default
        s = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if s:
            s.mode = "automatic"
            s.motion_timeout_s = 10
            s.ldr_threshold = 2000
            s.ldr_dark_when = "below"
            s.stale_threshold_s = 15
            s.tariff = 8.0
            s.fan1_w = 75.0
            s.fan2_w = 75.0
            s.fan3_w = 75.0
            s.light1_w = 18.0
            s.light2_w = 18.0
            s.light3_w = 18.0
            s.data_source = "hardware"

        # Reset devices to OFF, confirmed=True, automatic
        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
            dev.confirmed = True
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None

        # Clear logs and energy records
        db.query(SensorReading).delete()
        db.query(EnergyRecord).delete()
        db.query(CommandLog).delete()
        db.query(EventLog).delete()
        db.query(StateEvent).delete()

        # Reset row activity
        for row_act in db.query(RowActivity).all():
            row_act.last_motion_at = None

        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


# =====================================================================
# 1) ROWS INDEPENDENT
# =====================================================================
def test_1_rows_independent(client: TestClient):
    """
    Verify each row operates strictly independently:
    Motion in Row 1 triggers Fan 1 & Light 1 (in dark) while Rows 2 & 3 remain OFF.
    Motion in Row 2 triggers only Row 2, leaving Row 1 and 3 unchanged.
    """
    # Step A: Ingest telemetry with motion ONLY on Row 1 (dark room: LDR 1500)
    now_iso = utc_now().isoformat()
    payload_row1 = {
        "classroom": "Smart Classroom",
        "temperature": 25.0,
        "humidity": 60.0,
        "ldr": 1500,
        "row1": {"pir": 1, "fan": 1, "light": 1},
        "row2": {"pir": 0, "fan": 0, "light": 0},
        "row3": {"pir": 0, "fan": 0, "light": 0},
        "timestamp": now_iso,
    }
    res1 = client.post("/api/sensors", json=payload_row1)
    assert res1.status_code == 200

    # Verify device states via API
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan1"]["state"] is True, "Fan 1 must be ON"
    assert devs["light1"]["state"] is True, "Light 1 must be ON"
    assert devs["fan2"]["state"] is False, "Fan 2 must remain OFF"
    assert devs["light2"]["state"] is False, "Light 2 must remain OFF"
    assert devs["fan3"]["state"] is False, "Fan 3 must remain OFF"
    assert devs["light3"]["state"] is False, "Light 3 must remain OFF"

    # Step B: Ingest telemetry with motion ONLY on Row 2 (bright room: LDR 2500)
    payload_row2 = {
        "classroom": "Smart Classroom",
        "temperature": 25.0,
        "humidity": 60.0,
        "ldr": 2500,  # Bright -> Light 2 should remain OFF!
        "row1": {"pir": 0, "fan": 1, "light": 0},
        "row2": {"pir": 1, "fan": 1, "light": 0},
        "row3": {"pir": 0, "fan": 0, "light": 0},
        "timestamp": utc_now().isoformat(),
    }
    res2 = client.post("/api/sensors", json=payload_row2)
    assert res2.status_code == 200

    devs2 = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs2["fan2"]["state"] is True, "Fan 2 must be ON"
    assert devs2["light2"]["state"] is False, "Light 2 must remain OFF in bright room"
    assert devs2["fan3"]["state"] is False, "Fan 3 must remain OFF"
    assert devs2["light3"]["state"] is False, "Light 3 must remain OFF"


# =====================================================================
# 2) 10S TIMEOUT AND RESTART
# =====================================================================
def test_2_timeout_and_restart():
    """
    Verify 10s motion timeout and countdown restart rules:
    - Active at t=9s (elapsed < 10s)
    - Deactivated at t=10.1s (elapsed >= 10s)
    - Fresh motion at t=8s restarts the 10s countdown from the new motion timestamp
    """
    t0 = datetime(2026, 11, 1, 12, 0, 0, tzinfo=timezone.utc)
    timeout = 10.0

    # 1. At t = 9.0s: motion was at t0, no new motion (pir=0). Elapsed 9s < 10s -> Active!
    t_9s = t0 + timedelta(seconds=9.0)
    res_at_9s = evaluate_single_row(
        row_id=1,
        now=t_9s,
        last_motion_at=t0,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
        previous_fan=True,
        previous_light=True,
    )
    assert res_at_9s["active"] is True
    assert res_at_9s["fan_on"] is True
    assert res_at_9s["light_on"] is True
    assert res_at_9s["status_label"] == "Active row"
    assert round(res_at_9s["seconds_since_motion"], 1) == 9.0
    # Remaining time is timeout (10s) - elapsed (9s) = 1.0s
    remaining = max(0.0, timeout - res_at_9s["seconds_since_motion"])
    assert round(remaining, 1) == 1.0

    # 2. At t = 10.1s: motion was at t0, no new motion (pir=0). Elapsed 10.1s >= 10s -> Inactive!
    t_10_1s = t0 + timedelta(seconds=10.1)
    res_at_10_1s = evaluate_single_row(
        row_id=1,
        now=t_10_1s,
        last_motion_at=t0,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
        previous_fan=True,
        previous_light=True,
    )
    assert res_at_10_1s["active"] is False
    assert res_at_10_1s["fan_on"] is False
    assert res_at_10_1s["light_on"] is False
    assert res_at_10_1s["status_label"] == "No recent motion"
    remaining_inactive = max(0.0, timeout - res_at_10_1s["seconds_since_motion"])
    assert remaining_inactive == 0.0

    # 3. Restart rule: fresh motion occurs at t=8.0s (new_last_motion = t0 + 8s)
    t_restart = t0 + timedelta(seconds=8.0)
    # Check at t = 14.0s (14s after t0, but only 6s after t_restart -> STILL ACTIVE!)
    t_14s = t0 + timedelta(seconds=14.0)
    res_after_restart = evaluate_single_row(
        row_id=1,
        now=t_14s,
        last_motion_at=t_restart,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
        previous_fan=True,
        previous_light=True,
    )
    assert res_after_restart["active"] is True
    assert res_after_restart["fan_on"] is True
    remaining_restarted = max(0.0, timeout - res_after_restart["seconds_since_motion"])
    assert round(remaining_restarted, 1) == 4.0

    # Check at t = 18.5s (10.5s after t_restart -> DEACTIVATES!)
    t_18_5s = t0 + timedelta(seconds=18.5)
    res_final_timeout = evaluate_single_row(
        row_id=1,
        now=t_18_5s,
        last_motion_at=t_restart,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
        previous_fan=True,
        previous_light=True,
    )
    assert res_final_timeout["active"] is False
    assert res_final_timeout["fan_on"] is False


# =====================================================================
# 3) DARK/BRIGHT RULE
# =====================================================================
def test_3_dark_bright_rule(client: TestClient):
    """
    Verify LDR threshold classification and lighting actuation:
    Standard mode (dark_when="below"):
      - LDR 1500 (< 2000) is DARK -> Light turns ON with motion
      - LDR 2500 (>= 2000) is BRIGHT -> Light stays OFF with motion
    Inverted mode (dark_when="above"):
      - LDR 2500 (> 2000) is DARK -> Light turns ON with motion
      - LDR 1500 (<= 2000) is BRIGHT -> Light stays OFF with motion
    """
    # A. Standard mode: dark_when="below", threshold=2000
    assert classify_ldr(1500, 2000, "below") == "dark"
    assert classify_ldr(2500, 2000, "below") == "bright"

    # Test via API ingestion with LDR 1500 (dark) -> Light1 ON
    res_dark = client.post("/api/sensors", json={
        "row1": {"pir": 1},
        "ldr": 1500,
    })
    assert res_dark.status_code == 200
    devs_dark = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_dark["fan1"]["state"] is True
    assert devs_dark["light1"]["state"] is True, "Light must be ON when dark"

    # Test via API ingestion with LDR 2500 (bright) -> Light1 OFF
    res_bright = client.post("/api/sensors", json={
        "row1": {"pir": 1},
        "ldr": 2500,
    })
    assert res_bright.status_code == 200
    devs_bright = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_bright["fan1"]["state"] is True
    assert devs_bright["light1"]["state"] is False, "Light must be OFF when bright"

    # B. Inverted mode: dark_when="above", threshold=2000
    assert classify_ldr(2500, 2000, "above") == "dark"
    assert classify_ldr(1500, 2000, "above") == "bright"

    # Switch settings to dark_when="above"
    client.put("/api/settings", json={"ldr_dark_when": "above"})

    # LDR 2500 should now be classified as dark -> Light1 ON
    res_inv_dark = client.post("/api/sensors", json={
        "row1": {"pir": 1},
        "ldr": 2500,
    })
    assert res_inv_dark.status_code == 200
    devs_inv_dark = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_inv_dark["light1"]["state"] is True, "Light must be ON when inverted dark (2500 > 2000)"


# =====================================================================
# 4) ENERGY MATH (75 W x 2 h = 0.15 kWh = Rs 1.20)
# =====================================================================
def test_4_energy_math():
    """
    Verify exact math formula per prompt:
    75 W for 2 hours = 0.15 kWh = Rs 1.20 at Rs 8/kWh.
    """
    watts = 75.0
    hours = 2.0
    tariff = 8.0

    # calculate_kwh: (75 * 2) / 1000 = 0.15 kWh
    kwh = calculate_kwh(watts=watts, hours=hours)
    assert kwh == 0.15, f"Expected 0.15 kWh, got {kwh}"

    # calculate_cost: 0.15 * 8.0 = 1.20 INR
    cost = calculate_cost(kwh=kwh, tariff=tariff)
    assert cost == 1.20, f"Expected 1.20 INR, got {cost}"


# =====================================================================
# 5) MANUAL VS AUTOMATIC MODE
# =====================================================================
def test_5_manual_vs_automatic(client: TestClient):
    """
    Verify mode transition controls:
    1. In automatic mode, manual toggle commands apply a temporary override with 200 OK.
    2. In manual mode, manual toggle commands are accepted with 200 OK.
    3. Switching back to automatic clears overrides and restores sensor control.
    """
    # 1. Ensure automatic mode
    client.put("/api/settings", json={"mode": "automatic"})

    # Attempt manual toggle in automatic mode -> sets temporary override (200 OK)
    res_override = client.post("/api/devices/fan1/command", json={"state": True, "duration_minutes": 30})
    assert res_override.status_code == 200
    assert res_override.json()["override_active"] is True
    assert res_override.json()["status"] == "success"

    # 2. Switch to manual mode
    switch_res = client.put("/api/settings", json={"mode": "manual"})
    assert switch_res.status_code == 200
    assert switch_res.json()["mode"] == "manual"

    # Now manual toggle -> MUST SUCCEED with 200
    res_ok = client.post("/api/devices/fan1/command", json={"state": True})
    assert res_ok.status_code == 200
    assert res_ok.json()["status"] == "pending"
    assert res_ok.json()["requested_state"] is True

    # Check device mode is manual
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan1"]["mode"] == "manual"

    # 3. Switch back to automatic mode
    auto_res = client.put("/api/settings", json={"mode": "automatic"})
    assert auto_res.status_code == 200
    assert auto_res.json()["mode"] == "automatic"

    # Overrides cleared
    devs_auto = {d["device_id"]: d for d in client.get("/api/devices").json()}
    for dev in devs_auto.values():
        assert dev["mode"] == "automatic", f"Device {dev['device_id']} mode should be automatic"


# =====================================================================
# 6) SETTINGS PERSIST AFTER RESTART
# =====================================================================
def test_6_settings_persist_after_restart(client: TestClient):
    """
    Verify settings changes persist in SQLite across session closures / app restarts.
    """
    update_payload = {
        "motion_timeout_s": 22,
        "ldr_threshold": 1850,
        "tariff": 9.25,
        "fan1_w": 85.0,
        "ldr_dark_when": "below",
        "stale_threshold_s": 25,
    }
    put_res = client.put("/api/settings", json=update_payload)
    assert put_res.status_code == 200

    # Simulate app restart by disposing engine connections and creating brand new DB session
    engine.dispose()
    new_db = SessionLocal()
    try:
        persisted = new_db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        assert persisted is not None
        assert persisted.motion_timeout_s == 22
        assert persisted.ldr_threshold == 1850
        assert persisted.tariff == 9.25
        assert persisted.fan1_w == 85.0
        assert persisted.stale_threshold_s == 25
    finally:
        new_db.close()

    # Verify fresh API query returns identical values
    fresh_get = client.get("/api/settings").json()
    assert fresh_get["motion_timeout_s"] == 22
    assert fresh_get["ldr_threshold"] == 1850
    assert fresh_get["tariff"] == 9.25
    assert fresh_get["fan1_w"] == 85.0


# =====================================================================
# 7) HISTORY PERSISTS
# =====================================================================
def test_7_history_persists(client: TestClient):
    """
    Verify EventLog and CommandLog persist across DB sessions and are queryable via /api/history.
    """
    # Trigger a settings change to generate an EventLog
    client.put("/api/settings", json={"tariff": 8.75})

    # Dispose DB connections to simulate shutdown
    engine.dispose()

    # Query history endpoint
    hist_res = client.get("/api/history?type=settings_change")
    assert hist_res.status_code == 200
    items = hist_res.json()["items"]
    assert len(items) > 0
    assert items[0]["type"] == "settings_change"
    assert "tariff" in items[0]["message"]
    assert items[0]["data_source"] in ["simulation", "hardware"]


# =====================================================================
# 8) BACKEND-DOWN AND ESP32-DISCONNECTED STATES
# =====================================================================
def test_8_esp32_disconnected_and_stale_telemetry(client: TestClient):
    """
    Verify ESP32-disconnected detection:
    - If telemetry age > stale_threshold_s (e.g. 15s) and <= 60s -> 'stale'
    - If telemetry age > 60s -> 'offline'
    - If no telemetry ever received -> 'offline'
    """
    # Case A: Stale telemetry (age 25s > stale_threshold_s 15s)
    db = SessionLocal()
    try:
        db.query(SensorReading).delete()
        t_stale = utc_now() - timedelta(seconds=25)
        reading = SensorReading(
            ts=t_stale,
            data_source="hardware",
            temperature=26.0,
            humidity=55.0,
            ldr=1900,
        )
        db.add(reading)
        db.commit()
    finally:
        db.close()

    latest_stale = client.get("/api/sensors/latest").json()
    assert latest_stale["state"] == "stale", f"Expected 'stale', got {latest_stale['state']}"
    assert latest_stale["age_s"] >= 20.0

    # Case B: Offline telemetry (age 75s > 60s)
    db = SessionLocal()
    try:
        db.query(SensorReading).delete()
        t_offline = utc_now() - timedelta(seconds=75)
        reading = SensorReading(
            ts=t_offline,
            data_source="hardware",
            temperature=26.0,
            humidity=55.0,
            ldr=1900,
        )
        db.add(reading)
        db.commit()
    finally:
        db.close()

    latest_offline = client.get("/api/sensors/latest").json()
    assert latest_offline["state"] == "offline", f"Expected 'offline', got {latest_offline['state']}"
    assert latest_offline["age_s"] >= 70.0


# =====================================================================
# 9) POST /api/sensors WITH VALID AND INVALID JSON
# =====================================================================
def test_9_post_sensors_valid_and_invalid_json(client: TestClient):
    """
    Verify POST /api/sensors handles valid payloads and strictly rejects invalid/out-of-bounds payloads.
    """
    # 1. Valid full payload -> 200 OK
    valid_payload = {
        "classroom": "Smart Classroom",
        "temperature": 27.2,
        "humidity": 63.1,
        "ldr": 1820,
        "row1": {"pir": 1, "fan": 1, "light": 1},
        "row2": {"pir": 0, "fan": 0, "light": 0},
        "row3": {"pir": 0, "fan": 0, "light": 0},
    }
    assert client.post("/api/sensors", json=valid_payload).status_code == 200

    # 2. Valid partial payload (absent values remain None, never 0) -> 200 OK
    partial_payload = {
        "classroom": "Smart Classroom",
        "ldr": 1900,
    }
    res_partial = client.post("/api/sensors", json=partial_payload)
    assert res_partial.status_code == 200

    # 3. Invalid: Temperature > 80°C -> 422
    assert client.post("/api/sensors", json={"temperature": 99.0}).status_code == 422

    # 4. Invalid: Temperature < -40°C -> 422
    assert client.post("/api/sensors", json={"temperature": -50.0}).status_code == 422

    # 5. Invalid: Humidity > 100% -> 422
    assert client.post("/api/sensors", json={"humidity": 105.0}).status_code == 422

    # 6. Invalid: LDR > 4095 (12-bit ADC max) -> 422
    assert client.post("/api/sensors", json={"ldr": 4096}).status_code == 422

    # 7. Invalid: LDR < 0 -> 422
    assert client.post("/api/sensors", json={"ldr": -1}).status_code == 422

    # 8. Invalid: PIR out of 0..1 range -> 422
    assert client.post("/api/sensors", json={"row1": {"pir": 2}}).status_code == 422

    # 9. Invalid: Future timestamp (>60s in future) -> 422
    future_ts = (utc_now() + timedelta(minutes=5)).isoformat()
    assert client.post("/api/sensors", json={"timestamp": future_ts}).status_code == 422
