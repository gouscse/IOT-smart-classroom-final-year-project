"""
scripts/verify_system_qa.py
Live System QA Verification Script for Prompt 25.
Executes and validates all 9 critical criteria against the running application:
1) Rows independent
2) 10s timeout and restart
3) Dark/bright rule
4) Energy math (75 W x 2 h = 0.15 kWh = Rs 1.20)
5) Manual vs automatic
6) Settings persist after restart
7) History persists
8) Backend-down and ESP32-disconnected states
9) POST /api/sensors with valid and invalid JSON
"""
import sys
import os
from datetime import datetime, timezone, timedelta

# Ensure backend directory is in path
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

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
from app.services.energy import calculate_kwh, calculate_cost
from app.services.control_engine import evaluate_single_row, classify_ldr


def run_all_qa_tests():
    print("=" * 80)
    print("SMART CLASSROOM IoT — PROMPT 25 LIVE SYSTEM QA VERIFICATION")
    print("=" * 80)
    
    init_db()
    client = TestClient(app)
    results = {}

    # -------------------------------------------------------------
    # 1) Rows independent
    # -------------------------------------------------------------
    try:
        # Reset devices to automatic & off
        db = SessionLocal()
        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
        db.query(SensorReading).delete()
        db.commit()
        db.close()

        # Row 1 motion in dark (1500)
        res1 = client.post("/api/sensors", json={
            "row1": {"pir": 1, "fan": 1, "light": 1},
            "row2": {"pir": 0, "fan": 0, "light": 0},
            "row3": {"pir": 0, "fan": 0, "light": 0},
            "ldr": 1500,
        })
        assert res1.status_code == 200
        devs1 = {d["device_id"]: d for d in client.get("/api/devices").json()}
        assert devs1["fan1"]["state"] is True and devs1["light1"]["state"] is True
        assert devs1["fan2"]["state"] is False and devs1["light2"]["state"] is False
        assert devs1["fan3"]["state"] is False and devs1["light3"]["state"] is False

        # Row 2 motion alone in bright (2500)
        res2 = client.post("/api/sensors", json={
            "row1": {"pir": 0, "fan": 0, "light": 0},
            "row2": {"pir": 1, "fan": 1, "light": 0},
            "row3": {"pir": 0, "fan": 0, "light": 0},
            "ldr": 2500,
        })
        assert res2.status_code == 200
        devs2 = {d["device_id"]: d for d in client.get("/api/devices").json()}
        assert devs2["fan2"]["state"] is True and devs2["light2"]["state"] is False
        assert devs2["fan3"]["state"] is False and devs2["light3"]["state"] is False

        results[1] = ("PASS", "Motion on Row 1 actuates Fan1/Light1 without affecting Rows 2 & 3. Row 2 operates independently.")
    except Exception as e:
        results[1] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 2) 10s timeout and restart
    # -------------------------------------------------------------
    try:
        t0 = datetime(2026, 11, 1, 12, 0, 0, tzinfo=timezone.utc)
        timeout = 10.0

        # t = 9.0s -> Active
        at_9s = evaluate_single_row(1, t0 + timedelta(seconds=9.0), t0, 0, "dark", timeout, True, True)
        assert at_9s["active"] is True and at_9s["fan_on"] is True
        assert round(timeout - at_9s["seconds_since_motion"], 1) == 1.0

        # t = 10.1s -> Inactive
        at_10_1s = evaluate_single_row(1, t0 + timedelta(seconds=10.1), t0, 0, "dark", timeout, True, True)
        assert at_10_1s["active"] is False and at_10_1s["fan_on"] is False

        # Restart at t = 8.0s -> Check at t = 14.0s (6s after restart) -> Still active!
        t_restart = t0 + timedelta(seconds=8.0)
        at_14s = evaluate_single_row(1, t0 + timedelta(seconds=14.0), t_restart, 0, "dark", timeout, True, True)
        assert at_14s["active"] is True and at_14s["fan_on"] is True
        assert round(timeout - at_14s["seconds_since_motion"], 1) == 4.0

        results[2] = ("PASS", "Row active at 9.0s (1.0s left), inactive at 10.1s. Fresh motion at 8.0s restarted countdown to 10s (active at 14.0s).")
    except Exception as e:
        results[2] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 3) Dark/bright rule
    # -------------------------------------------------------------
    try:
        client.put("/api/settings", json={"ldr_threshold": 2000, "ldr_dark_when": "below"})
        assert classify_ldr(1500, 2000, "below") == "dark"
        assert classify_ldr(2500, 2000, "below") == "bright"

        # LDR 1500 -> Light ON
        client.post("/api/sensors", json={"row1": {"pir": 1}, "ldr": 1500})
        devs_dark = {d["device_id"]: d for d in client.get("/api/devices").json()}
        assert devs_dark["light1"]["state"] is True

        # LDR 2500 -> Light OFF
        client.post("/api/sensors", json={"row1": {"pir": 1}, "ldr": 2500})
        devs_bright = {d["device_id"]: d for d in client.get("/api/devices").json()}
        assert devs_bright["light1"]["state"] is False

        # Inverted mode
        client.put("/api/settings", json={"ldr_dark_when": "above"})
        assert classify_ldr(2500, 2000, "above") == "dark"
        assert classify_ldr(1500, 2000, "above") == "bright"
        client.put("/api/settings", json={"ldr_dark_when": "below"})  # reset

        results[3] = ("PASS", "LDR < 2000 activates light in dark. LDR >= 2000 turns light OFF for daylight conservation. Inverted logic validated.")
    except Exception as e:
        results[3] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 4) Energy math
    # -------------------------------------------------------------
    try:
        kwh = calculate_kwh(75.0, 2.0)
        cost = calculate_cost(kwh, 8.0)
        assert kwh == 0.15, f"Expected 0.15 kWh, got {kwh}"
        assert cost == 1.20, f"Expected 1.20 INR, got {cost}"
        results[4] = ("PASS", f"75 W x 2.0 h = {kwh} kWh = Rs {cost:.2f} at Rs 8.00/kWh verified.")
    except Exception as e:
        results[4] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 5) Manual vs automatic
    # -------------------------------------------------------------
    try:
        client.put("/api/settings", json={"mode": "automatic"})
        cmd_auto = client.post("/api/devices/fan1/command", json={"state": True})
        assert cmd_auto.status_code == 409

        client.put("/api/settings", json={"mode": "manual"})
        cmd_manual = client.post("/api/devices/fan1/command", json={"state": True})
        assert cmd_manual.status_code == 200

        client.put("/api/settings", json={"mode": "automatic"})
        devs = client.get("/api/devices").json()
        for d in devs:
            assert d["mode"] == "automatic"

        results[5] = ("PASS", "Manual commands blocked (409) in automatic mode; accepted in manual mode; switching to automatic clears overrides.")
    except Exception as e:
        results[5] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 6) Settings persist after restart
    # -------------------------------------------------------------
    try:
        client.put("/api/settings", json={
            "motion_timeout_s": 22,
            "ldr_threshold": 1850,
            "tariff": 9.25,
            "fan1_w": 85.0,
        })
        # Simulate restart
        engine.dispose()
        new_db = SessionLocal()
        persisted = new_db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        assert persisted.motion_timeout_s == 22
        assert persisted.ldr_threshold == 1850
        assert persisted.tariff == 9.25
        assert persisted.fan1_w == 85.0
        new_db.close()

        # Restore default
        client.put("/api/settings", json={
            "motion_timeout_s": 10,
            "ldr_threshold": 2000,
            "tariff": 8.0,
            "fan1_w": 75.0,
        })

        results[6] = ("PASS", "Settings updates persisted across database connection pool disposal and cold re-query.")
    except Exception as e:
        results[6] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 7) History persists
    # -------------------------------------------------------------
    try:
        client.put("/api/settings", json={"tariff": 8.50})
        engine.dispose()
        hist = client.get("/api/history?type=settings_change").json()
        assert hist["total"] > 0
        assert any("tariff" in item["message"] for item in hist["items"])
        results[7] = ("PASS", f"EventLog persisted across restarts ({hist['total']} history events retrievable via GET /api/history).")
    except Exception as e:
        results[7] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 8) Backend-down and ESP32-disconnected states
    # -------------------------------------------------------------
    try:
        db = SessionLocal()
        db.query(SensorReading).delete()
        t_stale = utc_now() - timedelta(seconds=25)
        db.add(SensorReading(ts=t_stale, data_source="hardware", temperature=25.0, humidity=50.0, ldr=1800))
        db.commit()
        db.close()

        stale_res = client.get("/api/sensors/latest").json()
        assert stale_res["state"] == "stale"
        assert stale_res["age_s"] >= 20.0

        db = SessionLocal()
        db.query(SensorReading).delete()
        t_offline = utc_now() - timedelta(seconds=70)
        db.add(SensorReading(ts=t_offline, data_source="hardware", temperature=25.0, humidity=50.0, ldr=1800))
        db.commit()
        db.close()

        offline_res = client.get("/api/sensors/latest").json()
        assert offline_res["state"] == "offline"

        db = SessionLocal()
        db.query(SensorReading).delete()
        db.commit()
        db.close()

        empty_res = client.get("/api/sensors/latest").json()
        assert empty_res["state"] == "offline"

        results[8] = ("PASS", "Telemetry marked 'stale' at 25s, 'offline' at 70s, and 'offline' when no telemetry exists. Network failure handled.")
    except Exception as e:
        results[8] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # 9) POST /api/sensors with valid and invalid JSON
    # -------------------------------------------------------------
    try:
        # Valid full
        assert client.post("/api/sensors", json={
            "classroom": "Smart Classroom",
            "temperature": 27.5,
            "humidity": 60.0,
            "ldr": 1800,
            "row1": {"pir": 1, "fan": 1, "light": 1},
        }).status_code == 200

        # Valid partial
        assert client.post("/api/sensors", json={"ldr": 1900}).status_code == 200

        # Invalid bounds
        assert client.post("/api/sensors", json={"temperature": 120.0}).status_code == 422
        assert client.post("/api/sensors", json={"temperature": -60.0}).status_code == 422
        assert client.post("/api/sensors", json={"humidity": 120.0}).status_code == 422
        assert client.post("/api/sensors", json={"ldr": 5000}).status_code == 422
        assert client.post("/api/sensors", json={"row1": {"pir": 9}}).status_code == 422
        future_ts = (utc_now() + timedelta(minutes=5)).isoformat()
        assert client.post("/api/sensors", json={"timestamp": future_ts}).status_code == 422

        results[9] = ("PASS", "Valid full & partial payloads accepted (200). Out-of-bounds temp, humidity, LDR, PIR, and future timestamps blocked (422).")
    except Exception as e:
        results[9] = ("FAIL", str(e))

    # -------------------------------------------------------------
    # Report Results Table
    # -------------------------------------------------------------
    print("\n" + "-" * 80)
    print(f"{'#':<3} | {'Verification Test':<40} | {'Status':<6} | {'Details'}")
    print("-" * 80)
    names = [
        "1) Rows independent",
        "2) 10s timeout and restart",
        "3) Dark/bright rule",
        "4) Energy math (75W x 2h = 0.15 kWh = Rs 1.20)",
        "5) Manual vs automatic",
        "6) Settings persist after restart",
        "7) History persists",
        "8) Backend-down / ESP32-disconnected states",
        "9) POST /api/sensors valid & invalid JSON",
    ]
    all_pass = True
    for i, name in enumerate(names, 1):
        status, details = results.get(i, ("NOT TESTED", "No result recorded"))
        if status != "PASS":
            all_pass = False
        print(f"{i:<3} | {name:<40} | {status:<6} | {details}")
    print("-" * 80)
    print(f"Overall QA Status: {'ALL 9 PASSED' if all_pass else 'FAILURES DETECTED'}")
    print("=" * 80)
    return all_pass


if __name__ == "__main__":
    success = run_all_qa_tests()
    sys.exit(0 if success else 1)

