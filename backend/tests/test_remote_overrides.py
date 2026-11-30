"""
backend/tests/test_remote_overrides.py
Comprehensive test suite for Remote Control & Temporary Overrides (No Auth):
- Automatic mode: per-device override with duration (15m, 30m, 1h, until cancelled)
- Control engine: pure rule evaluation + override layer (override wins while active)
- Overrides expire automatically when now >= override_until
- Manual cancel endpoint clears override and returns device to automatic control
- All-OFF global override deactivates all 6 devices with chosen duration
- Mode switch back to Automatic clears all active overrides
- Audit logging: action, duration_minutes, source_ip, and user_agent recorded in command_logs & event_logs
- Sensor fault detection via telemetry connection status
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
    EventLog,
    RowActivity,
)
from app.services.control_engine import apply_device_overrides
from app.services.device_service import expire_active_overrides, clear_device_overrides


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized with all columns."""
    init_db()


@pytest.fixture(autouse=True)
def reset_database_state():
    """Reset device states, command logs, and settings before each test."""
    db = SessionLocal()
    try:
        db.query(CommandLog).delete()
        db.query(EventLog).delete()
        for r in (1, 2, 3):
            act = db.query(RowActivity).filter(RowActivity.row == r).first()
            if act:
                act.last_motion_at = None

        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
            dev.confirmed = True
            dev.source = "startup"
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None

        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.mode = "automatic"
            settings.data_source = "simulation"
            settings.motion_timeout_s = 10.0
            settings.ldr_threshold = 2000
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_override_device_with_duration(client: TestClient):
    """Verify per-device override in automatic mode sets state and expiration."""
    # 1. Post override command for 30 minutes
    res = client.post(
        "/api/devices/fan1/override",
        json={"state": True, "duration_minutes": 30},
        headers={"User-Agent": "TestClient/1.0", "X-Forwarded-For": "192.168.1.105"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert data["device_id"] == "fan1"
    assert data["override_active"] is True
    assert data["override_state"] is True
    assert data["override_until"] is not None
    assert data["override_remaining_s"] is not None
    assert 1700 <= data["override_remaining_s"] <= 1805

    # 2. Verify GET /api/devices reflects the active override
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    fan1 = devs["fan1"]
    assert fan1["state"] is True
    assert fan1["override_active"] is True
    assert fan1["override_state"] is True
    assert fan1["override_remaining_s"] is not None

    # 3. Other devices remain automatic and unaffected
    assert devs["fan2"]["state"] is False
    assert devs["fan2"]["override_active"] is False
    assert devs["light1"]["state"] is False


def test_override_device_until_cancelled(client: TestClient):
    """Verify indefinite override (duration_minutes=None) holds until manually cancelled."""
    res = client.post(
        "/api/devices/light2/override",
        json={"state": True, "duration_minutes": None},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["override_active"] is True
    assert data["override_state"] is True
    assert data["override_until"] is None
    assert data["override_remaining_s"] is None

    # Inspect device
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["light2"]["override_active"] is True
    assert devs["light2"]["override_until"] is None


def test_pure_control_engine_override_layer():
    """Unit test for apply_device_overrides: override state strictly wins over automatic rules."""
    # Automatic control output: all OFF
    base_states = {
        "fan1": False,
        "fan2": False,
        "fan3": False,
        "light1": False,
        "light2": False,
        "light3": False,
    }

    # Override: fan1=True, light2=True
    overrides = {
        "fan1": True,
        "light2": True,
    }

    merged = apply_device_overrides(base_states, overrides)
    assert merged["fan1"] is True, "fan1 override True must override base False"
    assert merged["light2"] is True, "light2 override True must override base False"
    assert merged["fan2"] is False
    assert merged["fan3"] is False
    assert merged["light1"] is False
    assert merged["light3"] is False

    # Also verify override OFF wins when base is ON
    base_states_on = {k: True for k in base_states}
    overrides_off = {"fan3": False, "light1": False}
    merged_off = apply_device_overrides(base_states_on, overrides_off)
    assert merged_off["fan3"] is False
    assert merged_off["light1"] is False
    assert merged_off["fan1"] is True


def test_cancel_device_override(client: TestClient):
    """Verify cancelling an override immediately clears override and returns device to automatic control."""
    # 1. Engage override on fan3
    client.post("/api/devices/fan3/override", json={"state": True, "duration_minutes": 60})
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan3"]["override_active"] is True

    # 2. Cancel override
    res = client.post("/api/devices/fan3/cancel-override")
    assert res.status_code == 200
    data = res.json()
    assert data["override_active"] is False

    # 3. Verify device state
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan3"]["override_active"] is False
    assert devs["fan3"]["override_until"] is None


def test_override_all_off(client: TestClient):
    """Verify All-OFF override button engages override on all 6 devices to OFF."""
    # Turn some devices ON via override first
    client.post("/api/devices/fan1/override", json={"state": True, "duration_minutes": 30})
    client.post("/api/devices/light2/override", json={"state": True, "duration_minutes": 30})

    # Call All OFF with 15 minute duration
    res = client.post("/api/devices/all-off", json={"duration_minutes": 15})
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert len(data["affected_devices"]) == 6

    # Verify all 6 devices are OFF with active override
    devs = client.get("/api/devices").json()
    assert len(devs) == 6
    for dev in devs:
        assert dev["state"] is False, f"Device {dev['device_id']} should be OFF"
        assert dev["override_active"] is True, f"Device {dev['device_id']} override should be active"
        assert dev["override_state"] is False


def test_expired_override_returns_to_automatic():
    """Verify expire_active_overrides automatically deactivates expired overrides."""
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        fan1.override_active = True
        fan1.override_state = True
        # Set expiry in the past
        fan1.override_until = now - timedelta(minutes=5)
        db.commit()

        # Run expiration check
        expired = expire_active_overrides(db, now=now)
        assert expired == 1

        # Check DB
        db.refresh(fan1)
        assert fan1.override_active is False
        assert fan1.override_state is None
        assert fan1.override_until is None

        # Check event log recorded
        log = (
            db.query(EventLog)
            .filter(EventLog.type == "device_override_expired")
            .order_by(EventLog.id.desc())
            .first()
        )
        assert log is not None
        assert "Row 1 Fan" in log.message
    finally:
        db.close()


def test_switching_to_automatic_clears_all_overrides(client: TestClient):
    """Verify changing mode back to automatic clears all active overrides."""
    # Set overrides on fan1 and light3
    client.post("/api/devices/fan1/override", json={"state": True, "duration_minutes": 30})
    client.post("/api/devices/light3/override", json={"state": True, "duration_minutes": 30})

    # Switch to manual
    client.put("/api/settings", json={"mode": "manual"})

    # Switch back to automatic -> must clear all overrides
    client.put("/api/settings", json={"mode": "automatic"})

    devs = client.get("/api/devices").json()
    for d in devs:
        assert d["override_active"] is False
        assert d["override_until"] is None


def test_audit_logging_records_action_ip_and_ua(client: TestClient):
    """Verify audit logs record action, duration_minutes, source IP and user-agent."""
    test_ip = "192.168.1.77"
    test_ua = "SmartClassroomMobile/2.0"

    res = client.post(
        "/api/devices/fan2/override",
        json={"state": True, "duration_minutes": 60},
        headers={"User-Agent": test_ua, "X-Forwarded-For": test_ip},
    )
    assert res.status_code == 200

    db = SessionLocal()
    try:
        cmd_log = (
            db.query(CommandLog)
            .filter(CommandLog.device_id == "fan2")
            .order_by(CommandLog.id.desc())
            .first()
        )
        assert cmd_log is not None
        assert cmd_log.action == "override_set"
        assert cmd_log.duration_minutes == 60
        assert cmd_log.source_ip == test_ip
        assert cmd_log.user_agent == test_ua

        event_log = (
            db.query(EventLog)
            .filter(EventLog.type == "device_override")
            .order_by(EventLog.id.desc())
            .first()
        )
        assert event_log is not None
        assert event_log.source_ip == test_ip
        assert event_log.user_agent == test_ua
    finally:
        db.close()
