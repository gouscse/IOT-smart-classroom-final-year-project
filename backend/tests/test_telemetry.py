"""
Unit and integration tests for Telemetry API (POST /api/sensors and GET /api/sensors/latest).
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    SensorReading,
    DeviceState,
    RowActivity,
    StateEvent,
    EventLog,
    SettingsRow,
)


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and default values are restored."""
    init_db()


@pytest.fixture(autouse=True)
def reset_db_state():
    """Ensure clean row activities, devices, and settings before each telemetry test."""
    db = SessionLocal()
    try:
        for r in (1, 2, 3):
            row_act = db.query(RowActivity).filter(RowActivity.row == r).first()
            if row_act:
                row_act.last_motion_at = None

        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
            dev.confirmed = True
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None

        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.data_source = "hardware"
            settings.mode = "automatic"
            settings.motion_timeout_s = 10
            settings.ldr_threshold = 2000
            settings.ldr_dark_when = "below"
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_post_sensors_valid(client: TestClient):
    """Verify ingestion of valid context telemetry JSON."""
    payload = {
        "classroom": "Smart Classroom",
        "row1": {"pir": 1, "fan": 1, "light": 1},
        "row2": {"pir": 0, "fan": 0, "light": 0},
        "row3": {"pir": 0, "fan": 0, "light": 0},
        "temperature": 27.4,
        "humidity": 62.5,
        "ldr": 2450,
    }

    response = client.post("/api/sensors", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["data_source"] == "hardware"
    assert data["reading_id"] > 0

    # Verify database persistence
    db = SessionLocal()
    try:
        reading = db.query(SensorReading).filter(SensorReading.id == data["reading_id"]).first()
        assert reading is not None
        assert reading.temperature == 27.4
        assert reading.humidity == 62.5
        assert reading.ldr == 2450
        assert reading.pir1 == 1
        assert reading.pir2 == 0

        # Row 1 activity updated
        row1_act = db.query(RowActivity).filter(RowActivity.row == 1).first()
        assert row1_act is not None
        assert row1_act.last_motion_at is not None

        # Device states confirmed
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        assert fan1.confirmed is True
        assert fan1.state is True
    finally:
        db.close()


def test_get_sensors_latest(client: TestClient):
    """Verify GET /api/sensors/latest returns accurate readings and 'live' state."""
    payload = {
        "classroom": "Smart Classroom",
        "row1": {"pir": 1, "fan": 1, "light": 1},
        "row2": {"pir": 0, "fan": 0, "light": 0},
        "row3": {"pir": 0, "fan": 0, "light": 0},
        "temperature": 27.4,
        "humidity": 62.5,
        "ldr": 2450,
    }
    client.post("/api/sensors", json=payload)

    response = client.get("/api/sensors/latest")
    assert response.status_code == 200
    data = response.json()

    assert data["classroom"] == "Smart Classroom"
    assert data["state"] == "live"
    assert data["temperature"] == 27.4
    assert data["humidity"] == 62.5
    assert data["ldr"] == 2450
    assert data["age_s"] is not None
    assert data["age_s"] >= 0

    # Row 1 has motion detected
    assert data["row1"]["pir"] == 1
    assert data["row1"]["active"] is True
    assert data["row1"]["status_label"] == "Motion detected"

    # Row 2 has no motion
    assert data["row2"]["pir"] == 0
    assert data["row2"]["active"] is False


def test_absent_fields_not_treated_as_zero(client: TestClient):
    """Optional fields absent must remain null/None, never fabricated as 0."""
    payload = {
        "classroom": "Smart Classroom",
        "ldr": 1800,
        "row1": {"pir": 0},
        # temperature, humidity, row2, row3 absent
    }
    response = client.post("/api/sensors", json=payload)
    assert response.status_code == 200
    reading_id = response.json()["reading_id"]

    db = SessionLocal()
    try:
        reading = db.query(SensorReading).filter(SensorReading.id == reading_id).first()
        assert reading.temperature is None
        assert reading.humidity is None
        assert reading.pir2 is None
        assert reading.ldr == 1800
    finally:
        db.close()

    # Query latest endpoint
    latest = client.get("/api/sensors/latest").json()
    assert latest["temperature"] is None
    assert latest["humidity"] is None
    assert latest["ldr"] == 1800


def test_range_validations(client: TestClient):
    """Verify out-of-range physical telemetry returns 422."""
    # Temperature out of -40..80
    assert client.post("/api/sensors", json={"temperature": -45.0}).status_code == 422
    assert client.post("/api/sensors", json={"temperature": 85.0}).status_code == 422

    # Humidity out of 0..100
    assert client.post("/api/sensors", json={"humidity": 105.0}).status_code == 422
    assert client.post("/api/sensors", json={"humidity": -1.0}).status_code == 422

    # LDR out of 0..4095
    assert client.post("/api/sensors", json={"ldr": 4096}).status_code == 422
    assert client.post("/api/sensors", json={"ldr": -5}).status_code == 422

    # PIR / Fan / Light out of 0..1
    assert client.post("/api/sensors", json={"row1": {"pir": 2}}).status_code == 422
    assert client.post("/api/sensors", json={"row1": {"fan": -1}}).status_code == 422

    # Future timestamp (more than 60s in future)
    future_time = (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
    assert client.post("/api/sensors", json={"timestamp": future_time}).status_code == 422


def test_state_event_logging_only_on_changes(client: TestClient):
    """Verify StateEvent and EventLog are recorded only when device state actually transitions."""
    db = SessionLocal()
    try:
        initial_events_count = db.query(StateEvent).count()
    finally:
        db.close()

    # Ingest payload with Row 2 motion in dark (LDR 1500 < threshold 2000)
    # This should transition fan2 to True and light2 to True
    client.post("/api/sensors", json={
        "row2": {"pir": 1},
        "ldr": 1500,
    })

    db = SessionLocal()
    try:
        events_after_first = db.query(StateEvent).count()
        assert events_after_first > initial_events_count

        # Send identical payload again — no state transitions should occur
        client.post("/api/sensors", json={
            "row2": {"pir": 1},
            "ldr": 1500,
        })
        events_after_second = db.query(StateEvent).count()
        assert events_after_second == events_after_first  # No duplicate state events!
    finally:
        db.close()

