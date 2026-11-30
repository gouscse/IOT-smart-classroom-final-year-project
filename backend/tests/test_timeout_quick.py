"""
backend/tests/test_timeout_quick.py
Integration and unit tests for quick no-motion timeout (Auto-off delay) control.

Verifies Prompt 29 requirements:
- Valid timeout updates and persists via PUT /api/settings.
- Out-of-range timeouts return 422 (min 3 s, max 600 s).
- Audit entry in EventLog logs old value, new value, source IP, and User-Agent.
- Control engine uses the new timeout immediately on evaluation without server restart.
- Active per-device overrides are completely unaffected by timeout changes.
"""
from __future__ import annotations

from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import EventLog, SettingsRow, DeviceState, RowActivity, SensorReading, utc_now
from app.services.control_engine import evaluate_single_row, evaluate_rows
from app.services.telemetry_service import ingest_telemetry
from app.schemas.telemetry import TelemetryPayload, RowTelemetry


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and baseline defaults restored."""
    init_db()
    db = SessionLocal()
    try:
        row = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if row:
            row.mode = "automatic"
            row.motion_timeout_s = 10
            row.ldr_threshold = 2000
            row.ldr_dark_when = "below"
            row.stale_threshold_s = 15
            row.tariff = 8.0
            row.fan1_w = 75.0
            row.fan2_w = 75.0
            row.fan3_w = 75.0
            row.light1_w = 18.0
            row.light2_w = 18.0
            row.light3_w = 18.0
            row.data_source = "simulation"
            db.commit()

        # Reset device states and overrides
        for dev in db.query(DeviceState).all():
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None
            dev.state = False
            dev.confirmed = True
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_valid_timeout_update_persists(client: TestClient):
    """
    Verify valid motion_timeout_s updates via PUT /api/settings and persists
    for subsequent GET /api/settings requests.
    """
    db = SessionLocal()
    try:
        # 1. Update to 300 seconds (5 min preset)
        put_res = client.put("/api/settings", json={"motion_timeout_s": 300})
        assert put_res.status_code == 200
        data = put_res.json()
        assert data["motion_timeout_s"] == 300

        # 2. GET /api/settings must return 300
        get_res = client.get("/api/settings")
        assert get_res.status_code == 200
        assert get_res.json()["motion_timeout_s"] == 300

        # 3. Update to 60 seconds (1 min preset)
        put_res2 = client.put("/api/settings", json={"motion_timeout_s": 60})
        assert put_res2.status_code == 200
        assert put_res2.json()["motion_timeout_s"] == 60

        # Verify DB directly
        row = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        assert row is not None
        assert row.motion_timeout_s == 60
    finally:
        # Restore default 10s demo timeout
        client.put("/api/settings", json={"motion_timeout_s": 10})
        db.close()


def test_out_of_range_timeout_returns_422(client: TestClient):
    """
    Verify motion_timeout_s outside bounds (min 3, max 600) returns 422 Unprocessable Entity.
    """
    # Lower than minimum (< 3)
    res_low = client.put("/api/settings", json={"motion_timeout_s": 2})
    assert res_low.status_code == 422
    assert any("greater than or equal to 3" in err["msg"] for err in res_low.json()["detail"])

    res_zero = client.put("/api/settings", json={"motion_timeout_s": 0})
    assert res_zero.status_code == 422

    res_neg = client.put("/api/settings", json={"motion_timeout_s": -5})
    assert res_neg.status_code == 422

    # Higher than maximum (> 600)
    res_high = client.put("/api/settings", json={"motion_timeout_s": 601})
    assert res_high.status_code == 422
    assert any("less than or equal to 600" in err["msg"] for err in res_high.json()["detail"])

    res_700 = client.put("/api/settings", json={"motion_timeout_s": 700})
    assert res_700.status_code == 422

    # Boundary edge cases (3 and 600 must succeed)
    res_min = client.put("/api/settings", json={"motion_timeout_s": 3})
    assert res_min.status_code == 200
    assert res_min.json()["motion_timeout_s"] == 3

    res_max = client.put("/api/settings", json={"motion_timeout_s": 600})
    assert res_max.status_code == 200
    assert res_max.json()["motion_timeout_s"] == 600

    # Restore default 10
    client.put("/api/settings", json={"motion_timeout_s": 10})


def test_timeout_change_audit_entry_with_source_ip(client: TestClient):
    """
    Verify changing the timeout writes an audit entry in EventLog with:
    - old value and new value in the change summary
    - client source IP (via X-Forwarded-For or direct client)
    - user-agent
    """
    db = SessionLocal()
    try:
        # Set initial baseline
        client.put("/api/settings", json={"motion_timeout_s": 10})

        test_ip = "192.168.1.188"
        test_ua = "SmartClassroom-QuickControl/1.0 (TestRunner)"

        # Perform timeout update with remote IP headers
        response = client.put(
            "/api/settings",
            json={"motion_timeout_s": 120},
            headers={
                "X-Forwarded-For": test_ip,
                "User-Agent": test_ua,
            },
        )
        assert response.status_code == 200
        assert response.json()["motion_timeout_s"] == 120

        # Query latest EventLog
        log_entry = (
            db.query(EventLog)
            .filter(EventLog.type == "settings_change")
            .order_by(EventLog.id.desc())
            .first()
        )
        assert log_entry is not None
        assert log_entry.source_ip == test_ip
        assert log_entry.user_agent == test_ua
        assert "motion_timeout_s: 10 -> 120" in log_entry.message
    finally:
        client.put("/api/settings", json={"motion_timeout_s": 10})
        db.close()


def test_engine_uses_new_timeout_immediately():
    """
    Verify the control engine pure rules and evaluation cycle use the new timeout immediately.
    If motion occurred at t0 and now is t0 + 15 s:
    - with timeout = 10 s: row is inactive (elapsed 15 >= 10).
    - with timeout = 30 s: row is active (elapsed 15 < 30).
    """
    t_now = utc_now()
    t0 = t_now - timedelta(seconds=15)

    # 1. Pure unit test of evaluate_single_row with 10s demo timeout
    eval_10 = evaluate_single_row(
        row_id=1,
        now=t_now,
        last_motion_at=t0,
        pir=0,
        ldr_state="bright",
        timeout_s=10.0,
    )
    assert eval_10["active"] is False
    assert eval_10["fan_on"] is False
    assert eval_10["status_label"] == "No recent motion"

    # 2. Pure unit test of evaluate_single_row with 30s timeout
    eval_30 = evaluate_single_row(
        row_id=1,
        now=t_now,
        last_motion_at=t0,
        pir=0,
        ldr_state="bright",
        timeout_s=30.0,
    )
    assert eval_30["active"] is True
    assert eval_30["fan_on"] is True
    assert eval_30["status_label"] == "Active row"

    # 3. Integration test with database telemetry ingest
    db = SessionLocal()
    try:
        # Set settings to 10s
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        settings.motion_timeout_s = 10
        settings.mode = "automatic"
        db.commit()

        # Row 1 reported motion at t0
        row1_act = db.query(RowActivity).filter(RowActivity.row == 1).first()
        if not row1_act:
            row1_act = RowActivity(row=1, last_motion_at=t0)
            db.add(row1_act)
        else:
            row1_act.last_motion_at = t0
        db.commit()

        # Ingest telemetry at t0 + 15s with 10s timeout -> fan1 turns OFF
        payload_10 = TelemetryPayload(
            timestamp=t_now,
            temperature=24.0,
            humidity=50.0,
            ldr=3000,
            row1=RowTelemetry(pir=0),
            row2=RowTelemetry(pir=0),
            row3=RowTelemetry(pir=0),
        )
        ingest_telemetry(db, payload_10)

        fan1_dev = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        assert fan1_dev.state is False

        # Now change timeout to 30s in settings
        settings.motion_timeout_s = 30
        db.commit()

        # Ingest telemetry again at same timestamp t0 + 15s with 30s timeout -> fan1 becomes active (True)
        ingest_telemetry(db, payload_10)
        db.refresh(fan1_dev)
        assert fan1_dev.state is True
    finally:
        # Clean up
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        settings.motion_timeout_s = 10
        db.commit()
        db.close()


def test_active_override_unaffected_by_timeout_change(client: TestClient):
    """
    Verify that active temporary overrides remain active and intact when the
    no-motion timeout is updated.
    """
    db = SessionLocal()
    try:
        # Ensure automatic mode and default timeout 10
        client.put("/api/settings", json={"mode": "automatic", "motion_timeout_s": 10})

        # Set fan2 to override ON for 30 minutes
        override_res = client.post(
            "/api/devices/fan2/override",
            json={"state": True, "duration_minutes": 30},
        )
        assert override_res.status_code == 200

        # Verify fan2 override is active
        fan2_dev = db.query(DeviceState).filter(DeviceState.device_id == "fan2").first()
        assert fan2_dev.override_active is True
        assert fan2_dev.override_state is True
        assert fan2_dev.override_until is not None

        # Change timeout from 10 to 600 (10 min)
        timeout_res = client.put("/api/settings", json={"motion_timeout_s": 600})
        assert timeout_res.status_code == 200
        assert timeout_res.json()["motion_timeout_s"] == 600

        # Verify fan2 override is completely intact and unaffected
        db.refresh(fan2_dev)
        assert fan2_dev.override_active is True
        assert fan2_dev.override_state is True
        assert fan2_dev.state is True
        assert fan2_dev.override_until is not None

        # GET /api/devices should also reflect intact override
        devices_res = client.get("/api/devices")
        assert devices_res.status_code == 200
        fan2_detail = next(d for d in devices_res.json() if d["device_id"] == "fan2")
        assert fan2_detail["override_active"] is True
        assert fan2_detail["state"] is True
        assert fan2_detail["override_remaining_s"] is not None
        assert fan2_detail["override_remaining_s"] > 1700  # ~30 min

        # Cancel override
        cancel_res = client.post("/api/devices/fan2/cancel-override")
        assert cancel_res.status_code == 200
    finally:
        client.put("/api/settings", json={"mode": "automatic", "motion_timeout_s": 10})
        db.close()
