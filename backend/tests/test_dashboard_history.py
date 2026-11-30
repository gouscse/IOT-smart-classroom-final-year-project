"""
backend/tests/test_dashboard_history.py
Tests for Dashboard (GET /api/dashboard) and History (GET /api/history) endpoints.
Verifies OpenAPI schema /docs lists all expected endpoints.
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
    EventLog,
    SettingsRow,
)
from app.services.energy import energy_tracker


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and default values are restored."""
    init_db()


@pytest.fixture(autouse=True)
def clean_db_state():
    """Reset database and energy state before each test."""
    energy_tracker.reset_state()
    db = SessionLocal()
    try:
        db.query(EventLog).delete()
        for r in (1, 2, 3):
            act = db.query(RowActivity).filter(RowActivity.row == r).first()
            if act:
                act.last_motion_at = None

        for dev in db.query(DeviceState).all():
            dev.state = False
            dev.mode = "automatic"
            dev.confirmed = True
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None

        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.mode = "automatic"
            settings.data_source = "simulation"
            settings.motion_timeout_s = 10
            settings.ldr_threshold = 2000
            settings.ldr_dark_when = "below"
            settings.fan1_w = 75.0
            settings.fan2_w = 75.0
            settings.fan3_w = 75.0
            settings.light1_w = 18.0
            settings.light2_w = 18.0
            settings.light3_w = 18.0
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_get_dashboard_payload_structure(client: TestClient):
    """Verify GET /api/dashboard returns complete single payload matching context specs."""
    # Seed a sensor reading and active motion on Row 1
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        reading = SensorReading(
            ts=now,
            temperature=27.5,
            humidity=61.0,
            ldr=1850,
            pir1=1,
            pir2=0,
            pir3=0,
            data_source="simulation",
        )
        db.add(reading)

        # Row 1 active motion 3 seconds ago
        act1 = db.query(RowActivity).filter(RowActivity.row == 1).first()
        act1.last_motion_at = now - timedelta(seconds=3)

        # Devices fan1 and light1 ON
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        light1 = db.query(DeviceState).filter(DeviceState.device_id == "light1").first()
        fan1.state = True
        light1.state = True

        db.commit()
    finally:
        db.close()

    response = client.get("/api/dashboard")
    assert response.status_code == 200
    data = response.json()

    # 1. Connection
    conn = data["connection"]
    assert conn["backend"] == "ok"
    assert conn["data_source"] == "simulation"
    assert conn["state"] == "simulation"
    assert conn["last_update"] is not None

    # 2. Mode
    assert data["mode"] == "automatic"

    # 3. Metrics
    metrics = data["metrics"]
    assert metrics["active_rows"] == 1
    assert metrics["fans_on"] == 1
    assert metrics["lights_on"] == 1
    assert metrics["temperature"] == 27.5
    assert metrics["humidity"] == 61.0
    assert metrics["current_power_w"] == 93.0  # 75W fan + 18W light
    assert metrics["is_estimate"] is True
    assert metrics["today_kwh"] >= 0.0
    assert metrics["saved_kwh"] >= 0.0

    # 4. Per-row details
    per_row = data["per_row"]
    assert "row1" in per_row and "row2" in per_row and "row3" in per_row

    # Row 1 active
    r1 = per_row["row1"]
    assert r1["row"] == 1
    assert r1["pir"] == 1
    assert r1["active"] is True
    assert r1["fan"] is True
    assert r1["light"] is True
    assert r1["status_label"] == "Motion detected"
    assert 6.0 <= r1["seconds_remaining"] <= 8.0  # 10s - 3s = ~7s

    # Row 2 inactive
    r2 = per_row["row2"]
    assert r2["row"] == 2
    assert r2["pir"] == 0
    assert r2["active"] is False
    assert r2["fan"] is False
    assert r2["status_label"] == "No recent motion"
    assert r2["seconds_remaining"] == 0.0

    # 5. LDR
    ldr = data["ldr"]
    assert ldr["value"] == 1850
    # 1850 < threshold 2000 in 'below' -> dark
    assert ldr["classification"] == "dark"

    # 6. 1-hour power series
    series = data["power_series_1h"]
    assert len(series) == 12
    assert "timestamp" in series[0]
    assert "power_w" in series[0]
    assert "kwh" in series[0]


def test_get_history_filtering_and_pagination(client: TestClient):
    """Verify GET /api/history filters by type, row, dates, text search (q), and paginates."""
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        # Clear any prior event logs
        db.query(EventLog).delete()
        db.commit()

        # Seed test event logs
        events = [
            EventLog(ts=now - timedelta(minutes=10), type="device_state_change", row=1, message="fan1 turned ON (Motion detected)", data_source="simulation"),
            EventLog(ts=now - timedelta(minutes=8), type="device_state_change", row=1, message="light1 turned ON (LDR: dark)", data_source="simulation"),
            EventLog(ts=now - timedelta(minutes=6), type="device_state_change", row=2, message="fan2 turned ON (Motion detected)", data_source="simulation"),
            EventLog(ts=now - timedelta(minutes=4), type="settings_change", row=None, message="Settings updated: tariff: 8.0 -> 9.0", data_source="simulation"),
            EventLog(ts=now - timedelta(minutes=2), type="system", row=None, message="System startup completed", data_source="simulation"),
        ]
        db.add_all(events)
        db.commit()
    finally:
        db.close()

    # 1. Base query: all events
    r_all = client.get("/api/history")
    assert r_all.status_code == 200
    d_all = r_all.json()
    assert d_all["total"] == 5
    assert len(d_all["items"]) == 5

    # 2. Filter by type="device_state_change"
    r_type = client.get("/api/history?type=device_state_change")
    assert r_type.status_code == 200
    d_type = r_type.json()
    assert d_type["total"] == 3
    assert all(i["type"] == "device_state_change" for i in d_type["items"])

    # 3. Filter by row=2
    r_row = client.get("/api/history?row=2")
    assert r_row.status_code == 200
    d_row = r_row.json()
    assert d_row["total"] == 1
    assert d_row["items"][0]["row"] == 2
    assert "fan2" in d_row["items"][0]["message"]

    # 4. Text search q="tariff"
    r_q = client.get("/api/history?q=tariff")
    assert r_q.status_code == 200
    d_q = r_q.json()
    assert d_q["total"] == 1
    assert "tariff" in d_q["items"][0]["message"].lower()

    # 5. Pagination: page=1, page_size=2
    r_page = client.get("/api/history?page=1&page_size=2")
    assert r_page.status_code == 200
    d_page = r_page.json()
    assert len(d_page["items"]) == 2
    assert d_page["total"] == 5
    assert d_page["page"] == 1
    assert d_page["page_size"] == 2
    assert d_page["total_pages"] == 3

    # 6. Page 3 has 1 item
    r_p3 = client.get("/api/history?page=3&page_size=2")
    assert r_p3.status_code == 200
    assert len(r_p3.json()["items"]) == 1


def test_openapi_docs_lists_all_endpoints(client: TestClient):
    """Verify /openapi.json registers and lists all required endpoints per PROJECT_CONTEXT."""
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    paths = schema.get("paths", {})

    expected_endpoints = [
        "/api/health",
        "/api/settings",
        "/api/sensors",
        "/api/sensors/latest",
        "/api/simulation/scenario",
        "/api/energy/summary",
        "/api/energy/history",
        "/api/data/reset-energy",
        "/api/devices",
        "/api/devices/pending-commands",
        "/api/devices/{device_id}/command",
        "/api/dashboard",
        "/api/history",
    ]

    for ep in expected_endpoints:
        assert ep in paths, f"Expected endpoint '{ep}' not found in OpenAPI paths: {list(paths.keys())}"
