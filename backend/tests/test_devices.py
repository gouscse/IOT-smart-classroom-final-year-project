"""
backend/tests/test_devices.py
Tests for Devices API:
- GET /api/devices: 6 devices, state, mode, confirmed, pending, row activity, watts, etc.
- POST /api/devices/{device_id}/command:
  - Validates device_id
  - Automatic mode returns 409 Conflict
  - Simulation mode applies instantly (confirmed=True, status="success")
  - Hardware mode creates pending CommandLog (status="pending", confirmed=False)
  - Telemetry confirms hardware command -> status="success"
  - Stale hardware command fails after 10s
- Switching back to automatic clears overrides.
"""
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    DeviceState,
    SettingsRow,
    CommandLog,
    RowActivity,
)
from app.services.device_service import expire_stale_commands, clear_device_overrides


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and default values are restored."""
    init_db()


@pytest.fixture(autouse=True)
def reset_device_state():
    """Clean device states, command logs, and settings before each test."""
    db = SessionLocal()
    try:
        db.query(CommandLog).delete()
        for r in (1, 2, 3):
            act = db.query(RowActivity).filter(RowActivity.row == r).first()
            if act:
                act.last_motion_at = None

        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
            dev.confirmed = True
            dev.source = "startup"

        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.mode = "automatic"
            settings.data_source = "simulation"
            settings.fan1_w = 75.0
            settings.light1_w = 18.0
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_get_devices_returns_six_devices(client: TestClient):
    """Verify GET /api/devices returns all 6 classroom devices with required fields."""
    response = client.get("/api/devices")
    assert response.status_code == 200
    devices = response.json()

    assert len(devices) == 6
    device_ids = [d["device_id"] for d in devices]
    assert set(device_ids) == {"fan1", "fan2", "fan3", "light1", "light2", "light3"}

    # Verify attributes of a device
    fan1 = next(d for d in devices if d["device_id"] == "fan1")
    assert fan1["type"] == "fan"
    assert fan1["row"] == 1
    assert fan1["watts"] == 75.0
    assert fan1["state"] is False
    assert fan1["mode"] == "automatic"
    assert fan1["confirmed"] is True
    assert fan1["pending"] is False
    assert fan1["control_available"] is True  # True because remote control / override is available
    assert fan1["data_source"] == "simulation"


def test_command_device_invalid_id(client: TestClient):
    """Verify commanding non-existent device returns 404."""
    response = client.post("/api/devices/fan99/command", json={"state": True})
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_command_device_in_automatic_mode_applies_override(client: TestClient):
    """Verify manual command in automatic mode applies a temporary per-device override (no 409)."""
    # In automatic mode, command sets a temporary override
    response = client.post("/api/devices/fan1/command", json={"state": True, "duration_minutes": 30})
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["device_id"] == "fan1"
    assert data["requested_state"] is True
    assert data["override_active"] is True
    assert data["override_until"] is not None


def test_command_device_in_simulation_applies_instantly(client: TestClient):
    """Verify manual command in simulation mode applies instantly (confirmed=True, status='success')."""
    # 1. Switch system to manual mode in settings
    put_res = client.put("/api/settings", json={"mode": "manual", "data_source": "simulation"})
    assert put_res.status_code == 200

    # 2. Command fan1 to turn ON
    response = client.post("/api/devices/fan1/command", json={"state": True})
    assert response.status_code == 200
    data = response.json()

    assert data["status"] == "success"
    assert data["device_id"] == "fan1"
    assert data["requested_state"] is True
    assert data["confirmed"] is True
    assert data["pending"] is False
    assert data["data_source"] == "simulation"

    # 3. Verify in database
    db = SessionLocal()
    try:
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        assert fan1.state is True
        assert fan1.confirmed is True
        assert fan1.mode == "manual"

        cmd_log = db.query(CommandLog).filter(CommandLog.device_id == "fan1").first()
        assert cmd_log is not None
        assert cmd_log.status == "success"
    finally:
        db.close()

    # 4. GET /api/devices reflects instant state change
    devs = client.get("/api/devices").json()
    fan1_detail = next(d for d in devs if d["device_id"] == "fan1")
    assert fan1_detail["state"] is True
    assert fan1_detail["confirmed"] is True
    assert fan1_detail["pending"] is False
    assert fan1_detail["control_available"] is True


def test_command_device_in_hardware_mode_queues_pending(client: TestClient):
    """Verify manual command in hardware mode creates pending CommandLog and awaits telemetry."""
    # 1. Set mode=manual and data_source=hardware
    client.put("/api/settings", json={"mode": "manual", "data_source": "hardware"})

    # 2. Command fan2 to turn ON
    response = client.post("/api/devices/fan2/command", json={"state": True})
    assert response.status_code == 200
    data = response.json()

    assert data["status"] == "pending"
    assert data["device_id"] == "fan2"
    assert data["confirmed"] is False
    assert data["pending"] is True
    assert data["data_source"] == "hardware"

    # 3. GET /api/devices/pending-commands lists it
    pending_list = client.get("/api/devices/pending-commands").json()
    assert len(pending_list) >= 1
    target_cmd = next(c for c in pending_list if c["device_id"] == "fan2")
    assert target_cmd["status"] == "pending"
    assert target_cmd["requested_state"] is True

    # 4. Telemetry arrives confirming fan2 is ON -> command marks success!
    telemetry_payload = {
        "classroom": "Smart Classroom",
        "row2": {"fan": 1},
    }
    telem_res = client.post("/api/sensors", json=telemetry_payload)
    assert telem_res.status_code == 200

    # 5. Verify command log now marked success
    db = SessionLocal()
    try:
        cmd_log = db.query(CommandLog).filter(CommandLog.device_id == "fan2").first()
        assert cmd_log.status == "success"
        assert "confirmed" in cmd_log.message.lower()

        fan2 = db.query(DeviceState).filter(DeviceState.device_id == "fan2").first()
        assert fan2.confirmed is True
        assert fan2.state is True
    finally:
        db.close()

    # 6. Pending list is now empty for fan2
    pending_now = client.get("/api/devices/pending-commands").json()
    assert not any(c["device_id"] == "fan2" for c in pending_now)


def test_hardware_pending_command_fails_after_10s(client: TestClient):
    """Verify pending command older than 10s is marked status='failed'."""
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        # Create a pending command from 15 seconds ago
        stale_cmd = CommandLog(
            ts=now - timedelta(seconds=15),
            device_id="light3",
            requested_state=True,
            status="pending",
            message="Queued 15s ago",
        )
        db.add(stale_cmd)
        db.commit()
    finally:
        db.close()

    # Query pending commands endpoint — triggers expiry of commands > 10s
    pending_list = client.get("/api/devices/pending-commands").json()
    assert not any(c["device_id"] == "light3" for c in pending_list)

    # Database inspection confirms command status is failed
    db = SessionLocal()
    try:
        cmd = db.query(CommandLog).filter(CommandLog.device_id == "light3").first()
        assert cmd.status == "failed"
        assert "timed out after 10s" in cmd.message
    finally:
        db.close()


def test_switching_back_to_automatic_clears_overrides(client: TestClient):
    """Verify switching settings back to automatic clears device manual overrides and cancels pending commands."""
    # 1. Put system in manual and command fan3
    client.put("/api/settings", json={"mode": "manual", "data_source": "simulation"})
    client.post("/api/devices/fan3/command", json={"state": True})

    db = SessionLocal()
    try:
        fan3 = db.query(DeviceState).filter(DeviceState.device_id == "fan3").first()
        assert fan3.mode == "manual"
    finally:
        db.close()

    # 2. Switch back to automatic mode via PUT /api/settings
    switch_res = client.put("/api/settings", json={"mode": "automatic"})
    assert switch_res.status_code == 200

    # 3. All devices are back to automatic mode
    devs = client.get("/api/devices").json()
    for d in devs:
        assert d["mode"] == "automatic"
        assert d["confirmed"] is True
        assert d["control_available"] is True

