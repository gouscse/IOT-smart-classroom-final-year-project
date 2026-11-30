"""
Unit and integration tests for Simulation Engine & Scenarios (Prompt 10).
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    SensorReading,
    DeviceState,
    SettingsRow,
)
from app.services.simulation import simulation_engine


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and seeded before tests run."""
    init_db()


@pytest.fixture(autouse=True)
def reset_engine_state():
    """Ensure simulation engine is clean before each test."""
    simulation_engine.reset()
    db = SessionLocal()
    try:
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.data_source = "simulation"
            settings.mode = "automatic"
            settings.motion_timeout_s = 10
            settings.ldr_threshold = 2000
            settings.ldr_dark_when = "below"
            db.commit()

        # Reset devices to automatic & off
        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
            dev.confirmed = True
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_simulation_tick_generates_reading():
    """Verify single step_simulation produces a valid SensorReading with data_source='simulation'."""
    db = SessionLocal()
    try:
        now = datetime(2026, 10, 31, 15, 0, 0, tzinfo=timezone.utc)
        reading = simulation_engine.step_simulation(db, now=now)

        assert reading is not None
        assert reading.data_source == "simulation"
        assert -40.0 <= reading.temperature <= 80.0
        assert 0.0 <= reading.humidity <= 100.0
        assert 0 <= reading.ldr <= 4095
        assert reading.pir1 == 0
        assert reading.pir2 == 0
        assert reading.pir3 == 0
    finally:
        db.close()


def test_simulation_scenario_motion(client: TestClient):
    """Verify scenario action 'motion_row1' triggers motion and turns fan1 ON."""
    response = client.post("/api/simulation/scenario", json={"action": "motion_row1"})
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["action"] == "motion_row1"

    db = SessionLocal()
    try:
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        assert fan1.state is True
        assert fan1.confirmed is True

        fan2 = db.query(DeviceState).filter(DeviceState.device_id == "fan2").first()
        assert fan2.state is False
    finally:
        db.close()


def test_simulation_scenario_dark_and_bright(client: TestClient):
    """Verify dark scenario turns light ON on motion; bright scenario turns light OFF."""
    # 1. Force dark scenario
    res_dark = client.post("/api/simulation/scenario", json={"action": "dark"})
    assert res_dark.status_code == 200

    # 2. Inject motion in Row 2
    res_motion = client.post("/api/simulation/scenario", json={"action": "motion_row2"})
    assert res_motion.status_code == 200

    db = SessionLocal()
    try:
        # Fan2 and Light2 should both be ON in dark scenario
        fan2 = db.query(DeviceState).filter(DeviceState.device_id == "fan2").first()
        light2 = db.query(DeviceState).filter(DeviceState.device_id == "light2").first()
        assert fan2.state is True
        assert light2.state is True
    finally:
        db.close()

    # 3. Force bright scenario
    res_bright = client.post("/api/simulation/scenario", json={"action": "bright"})
    assert res_bright.status_code == 200

    db = SessionLocal()
    try:
        # Fan2 stays ON, Light2 turns OFF in bright light
        fan2 = db.query(DeviceState).filter(DeviceState.device_id == "fan2").first()
        light2 = db.query(DeviceState).filter(DeviceState.device_id == "light2").first()
        assert fan2.state is True
        assert light2.state is False
    finally:
        db.close()


def test_simulation_scenario_disconnect_and_reconnect(client: TestClient):
    """Verify disconnect stops fresh readings and reconnect resumes them."""
    # Disconnect
    res_disc = client.post("/api/simulation/scenario", json={"action": "disconnect"})
    assert res_disc.status_code == 200
    assert res_disc.json()["esp32_disconnected"] is True

    db = SessionLocal()
    try:
        count_before = db.query(SensorReading).count()
        # step_simulation should return None while disconnected
        res = simulation_engine.step_simulation(db)
        assert res is None
        count_after = db.query(SensorReading).count()
        assert count_after == count_before
    finally:
        db.close()

    # Reconnect
    res_rec = client.post("/api/simulation/scenario", json={"action": "reconnect"})
    assert res_rec.status_code == 200
    assert res_rec.json()["esp32_disconnected"] is False

    db = SessionLocal()
    try:
        res = simulation_engine.step_simulation(db)
        assert res is not None
        assert res.data_source == "simulation"
    finally:
        db.close()


def test_simulation_scenario_409_in_hardware_mode(client: TestClient):
    """Verify POST /api/simulation/scenario returns 409 Conflict if system is in hardware mode."""
    db = SessionLocal()
    try:
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        settings.data_source = "hardware"
        db.commit()
    finally:
        db.close()

    res = client.post("/api/simulation/scenario", json={"action": "motion_row1"})
    assert res.status_code == 409
    assert "hardware" in res.json()["detail"]


def test_manual_overrides_respected_in_simulation():
    """Verify manual device override is not overridden by automatic simulation ticks."""
    db = SessionLocal()
    try:
        # Set fan3 to manual mode with state=False
        fan3 = db.query(DeviceState).filter(DeviceState.device_id == "fan3").first()
        fan3.mode = "manual"
        fan3.state = False
        db.commit()

        # Inject motion into Row 3
        simulation_engine.motion_triggers.add(3)
        simulation_engine.step_simulation(db)

        # fan3 should remain False because its mode is manual
        fan3 = db.query(DeviceState).filter(DeviceState.device_id == "fan3").first()
        assert fan3.state is False
        assert fan3.mode == "manual"
    finally:
        db.close()

