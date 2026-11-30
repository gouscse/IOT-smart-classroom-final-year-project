"""
backend/tests/test_energy.py
Unit and integration tests for Energy calculation formulas, interval tracking,
summary endpoint, history bucketing, and data reset.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    EnergyRecord,
    DeviceState,
    SensorReading,
    SettingsRow,
)
from app.services.energy import (
    calculate_kwh,
    calculate_cost,
    calculate_eligible_hours,
    energy_tracker,
)


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and default values are restored."""
    init_db()


@pytest.fixture(autouse=True)
def clean_energy_state():
    """Reset energy tracker and clean energy records before each test."""
    energy_tracker.reset_state()
    db = SessionLocal()
    try:
        db.query(EnergyRecord).delete()
        # Restore default settings
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.fan1_w = 75.0
            settings.fan2_w = 75.0
            settings.fan3_w = 75.0
            settings.light1_w = 18.0
            settings.light2_w = 18.0
            settings.light3_w = 18.0
            settings.tariff = 8.0
            settings.mode = "automatic"
            settings.data_source = "simulation"

        # Restore default devices to OFF
        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.confirmed = True
            dev.mode = "automatic"
        db.commit()
    finally:
        db.close()
    yield
    energy_tracker.reset_state()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_energy_formula_75w_2h_at_8_inr():
    """
    Test explicitly requested in prompt:
    75 W for 2 h = 0.15 kWh = 1.20 INR at 8/kWh.
    """
    # 75 W for 2 hours
    kwh = calculate_kwh(watts=75.0, hours=2.0)
    assert kwh == 0.15, f"Expected 0.15 kWh, got {kwh}"

    # At 8 INR/kWh
    cost = calculate_cost(kwh=kwh, tariff=8.0)
    assert cost == 1.20, f"Expected 1.20 INR, got {cost}"


def test_eligible_hours_calculation():
    """Verify classroom eligible operating hours (08:00 to 17:00, 9 hours)."""
    # 06:00 to 08:00 (outside eligible hours)
    t1 = datetime(2026, 11, 1, 6, 0, tzinfo=timezone.utc)
    t2 = datetime(2026, 11, 1, 8, 0, tzinfo=timezone.utc)
    assert calculate_eligible_hours(t1, t2) == 0.0

    # 08:00 to 12:00 (4 hours within eligible hours)
    t3 = datetime(2026, 11, 1, 8, 0, tzinfo=timezone.utc)
    t4 = datetime(2026, 11, 1, 12, 0, tzinfo=timezone.utc)
    assert calculate_eligible_hours(t3, t4) == 4.0

    # Full day (00:00 to 23:59) -> exactly 9 hours (08:00 to 17:00)
    t_start = datetime(2026, 11, 1, 0, 0, tzinfo=timezone.utc)
    t_end = datetime(2026, 11, 1, 23, 59, 59, tzinfo=timezone.utc)
    assert calculate_eligible_hours(t_start, t_end) == 9.0


def test_record_device_interval_and_totals_survive_restarts():
    """Verify intervals write EnergyRecord with watts from settings, and totals survive restart."""
    db = SessionLocal()
    now = datetime.now(timezone.utc)
    try:
        # Record 2 hours for fan1 (75W)
        energy_tracker.record_interval(
            db=db,
            device_id="fan1",
            ts_start=now - timedelta(hours=2),
            ts_end=now,
            watts=75.0,
            data_source="simulation",
        )
        # Record 1 hour for light1 (18W)
        energy_tracker.record_interval(
            db=db,
            device_id="light1",
            ts_start=now - timedelta(hours=1),
            ts_end=now,
            watts=18.0,
            data_source="simulation",
        )
        db.commit()

        # Simulate in-memory restart / clear tracker state
        energy_tracker.reset_state()

        # Query summary — totals must survive restart from DB records!
        summary = energy_tracker.get_summary(db, now=now)
        # fan1: 0.15 kWh, light1: 0.018 kWh -> total = 0.168 kWh
        assert summary.today_kwh == pytest.approx(0.168, abs=1e-4)
        assert summary.fan_kwh == pytest.approx(0.150, abs=1e-4)
        assert summary.light_kwh == pytest.approx(0.018, abs=1e-4)
        # Cost: 0.168 * 8 = 1.344 -> 1.34 INR
        assert summary.cost_inr == 1.34
        assert summary.is_estimate is True
    finally:
        db.close()


def test_energy_tick_tracking_on_state_change():
    """Verify tracker closes active intervals when device turns ON and then OFF."""
    db = SessionLocal()
    t0 = datetime(2026, 11, 1, 10, 0, 0, tzinfo=timezone.utc)
    t1 = t0 + timedelta(seconds=10)
    t2 = t1 + timedelta(seconds=10)

    try:
        # Device turns ON at t0
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        fan1.state = True
        db.commit()

        # Tick at t0: tracker notes fan1 is ON
        energy_tracker.record_tick(db, now=t0, data_source="simulation")

        # Tick at t1: 10s elapsed while fan1 ON -> records interval
        recs = energy_tracker.record_tick(db, now=t1, data_source="simulation")
        assert len(recs) == 1
        assert recs[0].device_id == "fan1"
        assert recs[0].watts == 75.0
        # 75W * (10/3600) / 1000 = 0.000208 kWh
        assert recs[0].kwh == pytest.approx(0.000208, abs=1e-5)

        # Device turns OFF at t2
        fan1.state = False
        db.commit()

        # Tick at t2: fan1 turned OFF -> closes final interval
        recs_off = energy_tracker.record_tick(db, now=t2, data_source="simulation")
        assert len(recs_off) == 1
        assert recs_off[0].device_id == "fan1"

        # Subsequent tick at t3 (remains OFF): no records created
        t3 = t2 + timedelta(seconds=10)
        recs_idle = energy_tracker.record_tick(db, now=t3, data_source="simulation")
        assert len(recs_idle) == 0
    finally:
        db.close()


def test_get_energy_summary_api(client: TestClient):
    """Verify GET /api/energy/summary returns complete schema and correct fields."""
    db = SessionLocal()
    now = datetime.now(timezone.utc)
    try:
        # Turn fan1 and light1 ON right now (75W + 18W = 93W)
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        light1 = db.query(DeviceState).filter(DeviceState.device_id == "light1").first()
        fan1.state = True
        light1.state = True

        # Insert 75W for 2h on fan1 (0.15 kWh)
        energy_tracker.record_interval(
            db=db,
            device_id="fan1",
            ts_start=now - timedelta(hours=2),
            ts_end=now,
            watts=75.0,
            data_source="simulation",
        )
        db.commit()
    finally:
        db.close()

    response = client.get("/api/energy/summary")
    assert response.status_code == 200
    data = response.json()

    assert data["is_estimate"] is True
    assert data["current_power_w"] == 93.0
    assert data["today_kwh"] == pytest.approx(0.15, abs=1e-3)
    assert data["cost_inr"] == 1.20  # 0.15 * 8
    assert data["fan_kwh"] == pytest.approx(0.15, abs=1e-3)
    assert data["light_kwh"] == 0.0

    # Per row checks
    assert "row1" in data["per_row"]
    assert "row2" in data["per_row"]
    assert "row3" in data["per_row"]
    assert data["per_row"]["row1"]["today_kwh"] == pytest.approx(0.15, abs=1e-3)
    assert data["per_row"]["row1"]["power_w"] == 93.0

    # Baseline definition checks
    assert "definition" in data["baseline"]
    assert data["baseline"]["eligible_hours"] == "08:00 - 17:00"
    assert data["baseline"]["total_power_w"] == 279.0
    assert data["saved_kwh"] >= 0.0


def test_get_energy_history_ranges(client: TestClient):
    """Verify GET /api/energy/history returns valid buckets for hour, today, 7d, 30d."""
    # 1. Range = hour
    r_hour = client.get("/api/energy/history?range=hour")
    assert r_hour.status_code == 200
    d_hour = r_hour.json()
    assert d_hour["range"] == "hour"
    assert len(d_hour["buckets"]) == 12
    assert len(d_hour["per_row_series"]["row1"]) == 12
    assert len(d_hour["temp_humidity_series"]) == 12
    assert len(d_hour["savings_series"]) == 12

    # 2. Range = today
    r_today = client.get("/api/energy/history?range=today")
    assert r_today.status_code == 200
    d_today = r_today.json()
    assert d_today["range"] == "today"
    assert len(d_today["buckets"]) == 24
    assert len(d_today["per_row_series"]["row1"]) == 24

    # 3. Range = 7d
    r_7d = client.get("/api/energy/history?range=7d")
    assert r_7d.status_code == 200
    d_7d = r_7d.json()
    assert d_7d["range"] == "7d"
    assert len(d_7d["buckets"]) == 7

    # 4. Range = 30d
    r_30d = client.get("/api/energy/history?range=30d")
    assert r_30d.status_code == 200
    d_30d = r_30d.json()
    assert d_30d["range"] == "30d"
    assert len(d_30d["buckets"]) == 30


def test_empty_range_returns_empty_arrays(client: TestClient):
    """Verify prompt requirement: 'Empty range returns empty arrays'."""
    # Query with empty range param
    r_empty = client.get("/api/energy/history?range=")
    assert r_empty.status_code == 200
    d_empty = r_empty.json()
    assert d_empty["buckets"] == []
    assert d_empty["per_row_series"]["row1"] == []
    assert d_empty["per_row_series"]["row2"] == []
    assert d_empty["per_row_series"]["row3"] == []
    assert d_empty["temp_humidity_series"] == []
    assert d_empty["savings_series"] == []

    # Query with invalid range
    r_invalid = client.get("/api/energy/history?range=unknown_range")
    assert r_invalid.status_code == 200
    d_invalid = r_invalid.json()
    assert d_invalid["buckets"] == []
    assert d_invalid["temp_humidity_series"] == []


def test_reset_energy_endpoint_clears_energy_only(client: TestClient):
    """Verify POST /api/data/reset-energy clears EnergyRecord only, preserving readings and settings."""
    db = SessionLocal()
    now = datetime.now(timezone.utc)
    try:
        # 1. Seed an EnergyRecord
        energy_tracker.record_interval(
            db=db,
            device_id="fan2",
            ts_start=now - timedelta(hours=1),
            ts_end=now,
            watts=75.0,
            data_source="simulation",
        )
        # 2. Seed a SensorReading
        reading = SensorReading(
            ts=now,
            temperature=26.5,
            humidity=58.0,
            ldr=2300,
            data_source="simulation",
        )
        db.add(reading)
        db.commit()

        # Verify records exist before reset
        assert db.query(EnergyRecord).count() > 0
        assert db.query(SensorReading).count() > 0
    finally:
        db.close()

    # Call reset endpoint
    response = client.post("/api/data/reset-energy")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["deleted_records"] > 0

    # Verify EnergyRecords are cleared, but SensorReadings and Settings remain intact!
    db = SessionLocal()
    try:
        assert db.query(EnergyRecord).count() == 0
        assert db.query(SensorReading).count() > 0
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        assert settings is not None
        assert settings.tariff == 8.0
    finally:
        db.close()

    # Verify GET /api/energy/summary reflects 0.0 kWh
    summary_resp = client.get("/api/energy/summary")
    assert summary_resp.status_code == 200
    assert summary_resp.json()["today_kwh"] == 0.0

