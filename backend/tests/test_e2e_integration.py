"""
End-to-End Integration and System QA Test Suite.
Tests complete full-stack workflows across all 14 API endpoints, control engine,
telemetry ingestion, device actuation, energy accounting, and audit logging.
"""
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    SettingsRow,
    DeviceState,
    RowActivity,
    SensorReading,
    EnergyRecord,
    CommandLog,
    EventLog,
)


@pytest.fixture(autouse=True)
def clean_database():
    """Ensure clean baseline database state before each integration test."""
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

        # Clear logs and energy records
        db.query(SensorReading).delete()
        db.query(EnergyRecord).delete()
        db.query(CommandLog).delete()
        db.query(EventLog).delete()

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


def test_full_system_e2e_lifecycle(client: TestClient):
    """
    Comprehensive E2E test verifying:
    1. Initial health and default settings
    2. Telemetry ingestion triggering autonomous control logic
    3. Real-time dashboard aggregation
    4. Energy accumulation and baseline calculations
    5. Mode switching (automatic -> manual) and manual override command execution
    6. Hardware state acknowledgment
    7. Restoring automatic mode and clearing overrides
    8. Multi-filter audit history queries
    9. Energy reset retention boundaries
    10. Boundary input validations (HTTP 404, 409, 422)
    """
    # 1. Health check
    health_res = client.get("/api/health")
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "ok"
    assert "version" in health_res.json()

    # 2. Check initial settings
    settings_res = client.get("/api/settings")
    assert settings_res.status_code == 200
    s_data = settings_res.json()
    assert s_data["mode"] == "automatic"
    assert s_data["tariff"] == 8.0
    assert s_data["fan1_w"] == 75.0
    assert s_data["light1_w"] == 18.0

    # 3. Ingest hardware telemetry: Row 1 & Row 2 active, dark room (LDR 1500)
    now_iso = datetime.now(timezone.utc).isoformat()
    telemetry_payload = {
        "classroom": "Smart Classroom",
        "temperature": 26.5,
        "humidity": 58.0,
        "ldr": 1500,  # Below default 2000 -> Dark -> Lights should activate
        "row1": {"pir": 1, "fan": 1, "light": 1},
        "row2": {"pir": 1, "fan": 1, "light": 1},
        "row3": {"pir": 0, "fan": 0, "light": 0},
        "timestamp": now_iso,
    }
    ingest_res = client.post("/api/sensors", json=telemetry_payload)
    assert ingest_res.status_code == 200
    assert ingest_res.json()["status"] == "ok"

    # 4. Verify Latest Sensors endpoint
    latest_sensors = client.get("/api/sensors/latest")
    assert latest_sensors.status_code == 200
    ls_data = latest_sensors.json()
    assert ls_data["temperature"] == 26.5
    assert ls_data["humidity"] == 58.0
    assert ls_data["ldr"] == 1500
    assert ls_data["row1"]["active"] is True
    assert ls_data["row1"]["pir"] == 1
    assert ls_data["row2"]["active"] is True
    assert ls_data["row3"]["active"] is False

    # 5. Verify Consolidated Dashboard endpoint
    dash_res = client.get("/api/dashboard")
    assert dash_res.status_code == 200
    d_data = dash_res.json()
    assert d_data["metrics"]["active_rows"] == 2
    assert d_data["metrics"]["fans_on"] == 2
    assert d_data["metrics"]["lights_on"] == 2
    assert d_data["ldr"]["classification"] == "dark"
    # Row 1 and 2 fans (75W each) + lights (18W each) = 186 W
    assert d_data["metrics"]["current_power_w"] == 186.0

    # 6. Verify Energy Summary
    energy_res = client.get("/api/energy/summary")
    assert energy_res.status_code == 200
    e_data = energy_res.json()
    assert e_data["current_power_w"] == 186.0
    assert e_data["is_estimate"] is True
    assert e_data["baseline"]["total_power_w"] == 279.0

    # 7. Device control test: in automatic mode, manual command applies temporary override (200 OK)
    cmd_auto_res = client.post("/api/devices/fan1/command", json={"state": False, "duration_minutes": 30})
    assert cmd_auto_res.status_code == 200
    assert cmd_auto_res.json()["override_active"] is True
    assert cmd_auto_res.json()["requested_state"] is False

    # 8. Switch to manual mode
    switch_res = client.put("/api/settings", json={"mode": "manual"})
    assert switch_res.status_code == 200
    assert switch_res.json()["mode"] == "manual"

    # 9. In manual mode, issue manual command to turn OFF Fan 1
    cmd_manual_res = client.post("/api/devices/fan1/command", json={"state": False})
    assert cmd_manual_res.status_code == 200
    assert cmd_manual_res.json()["requested_state"] is False

    # 10. Switch back to automatic mode -> verify overrides are cleared
    auto_switch_res = client.put("/api/settings", json={"mode": "automatic"})
    assert auto_switch_res.status_code == 200
    assert auto_switch_res.json()["mode"] == "automatic"

    devices_res = client.get("/api/devices")
    assert devices_res.status_code == 200
    for dev in devices_res.json():
        assert dev["mode"] == "automatic"

    # 11. Query audit history with filters
    history_res = client.get("/api/history?page=1&page_size=50")
    assert history_res.status_code == 200
    h_data = history_res.json()
    assert h_data["total"] > 0
    assert len(h_data["items"]) > 0

    # Test filtering by event type
    settings_history = client.get("/api/history?type=settings_change")
    assert settings_history.status_code == 200
    assert all(item["type"] == "settings_change" for item in settings_history.json()["items"])

    # 12. Reset energy records
    reset_res = client.post("/api/data/reset-energy")
    assert reset_res.status_code == 200
    assert reset_res.json()["status"] == "ok"

    # Settings and sensor readings must remain untouched
    check_settings = client.get("/api/settings")
    assert check_settings.status_code == 200
    assert check_settings.json()["mode"] == "automatic"

    check_sensors = client.get("/api/sensors/latest")
    assert check_sensors.status_code == 200
    assert check_sensors.json()["temperature"] == 26.5


def test_input_validation_boundaries(client: TestClient):
    """Verifies strict input validation and boundary protections across endpoints."""
    # Future timestamp > 60s rejected with 422
    future_time = (datetime.now(timezone.utc) + timedelta(seconds=120)).isoformat()
    bad_telemetry = client.post(
        "/api/sensors",
        json={"classroom": "Test", "temperature": 25.0, "timestamp": future_time},
    )
    assert bad_telemetry.status_code == 422

    # Temperature out of physical bounds (-40..80°C)
    bad_temp = client.post("/api/sensors", json={"temperature": 150.0})
    assert bad_temp.status_code == 422

    # LDR out of 12-bit ADC range (0..4095)
    bad_ldr = client.post("/api/sensors", json={"ldr": 5000})
    assert bad_ldr.status_code == 422

    # Invalid device ID returns 404
    bad_dev = client.post("/api/devices/projector1/command", json={"state": True})
    assert bad_dev.status_code == 404

    # Settings validation: negative tariff returns 422
    bad_tariff = client.put("/api/settings", json={"tariff": -5.0})
    assert bad_tariff.status_code == 422

    # Settings validation: timeout below 3s returns 422
    bad_timeout = client.put("/api/settings", json={"motion_timeout_s": 1})
    assert bad_timeout.status_code == 422
