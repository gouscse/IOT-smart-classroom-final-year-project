"""
Unit and integration tests for Settings API (GET & PUT /api/settings).
"""
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import EventLog, SettingsRow


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized and default values are restored."""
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
    finally:
        db.close()


@pytest.fixture
def client():
    """Create FastAPI test client."""
    with TestClient(app) as c:
        yield c


def test_get_settings(client: TestClient):
    """Verify GET /api/settings returns 200 with default configuration."""
    response = client.get("/api/settings")
    assert response.status_code == 200
    data = response.json()

    assert data["mode"] in ["automatic", "manual"]
    assert 3 <= data["motion_timeout_s"] <= 600
    assert 0 <= data["ldr_threshold"] <= 4095
    assert data["ldr_dark_when"] in ["below", "above"]
    assert 5 <= data["stale_threshold_s"] <= 300
    assert 0 <= data["tariff"] <= 100
    assert data["fan1_w"] == 75.0
    assert data["light1_w"] == 18.0
    assert data["data_source"] in ["simulation", "hardware"]


def test_update_settings_valid(client: TestClient):
    """Verify PUT /api/settings persists valid updates and logs change event."""
    payload = {
        "motion_timeout_s": 25,
        "ldr_threshold": 2100,
        "ldr_dark_when": "below",
        "stale_threshold_s": 20,
        "tariff": 9.5,
        "fan1_w": 80.0,
        "mode": "manual",
        "data_source": "simulation",
    }
    response = client.put("/api/settings", json=payload)
    assert response.status_code == 200
    data = response.json()

    assert data["motion_timeout_s"] == 25
    assert data["ldr_threshold"] == 2100
    assert data["stale_threshold_s"] == 20
    assert data["tariff"] == 9.5
    assert data["fan1_w"] == 80.0
    assert data["mode"] == "manual"

    # Verify persistence via GET
    get_res = client.get("/api/settings")
    assert get_res.status_code == 200
    assert get_res.json()["motion_timeout_s"] == 25

    # Verify event was logged in EventLog
    db = SessionLocal()
    try:
        event = db.query(EventLog).filter(EventLog.type == "settings_change").order_by(EventLog.id.desc()).first()
        assert event is not None
        assert "motion_timeout_s" in event.message
    finally:
        db.close()


def test_update_settings_invalid_motion_timeout(client: TestClient):
    """Verify motion_timeout_s < 3 or > 600 returns 422 with clear message."""
    # Below minimum
    res_low = client.put("/api/settings", json={"motion_timeout_s": 2})
    assert res_low.status_code == 422
    assert any("greater than or equal to 3" in err["msg"] for err in res_low.json()["detail"])

    # Above maximum
    res_high = client.put("/api/settings", json={"motion_timeout_s": 601})
    assert res_high.status_code == 422
    assert any("less than or equal to 600" in err["msg"] for err in res_high.json()["detail"])


def test_update_settings_invalid_ldr_threshold(client: TestClient):
    """Verify ldr_threshold outside 0-4095 returns 422."""
    res_low = client.put("/api/settings", json={"ldr_threshold": -1})
    assert res_low.status_code == 422

    res_high = client.put("/api/settings", json={"ldr_threshold": 4096})
    assert res_high.status_code == 422


def test_update_settings_invalid_stale_threshold(client: TestClient):
    """Verify stale_threshold_s outside 5-300 returns 422."""
    res_low = client.put("/api/settings", json={"stale_threshold_s": 4})
    assert res_low.status_code == 422

    res_high = client.put("/api/settings", json={"stale_threshold_s": 301})
    assert res_high.status_code == 422


def test_update_settings_invalid_tariff(client: TestClient):
    """Verify tariff outside 0-100 returns 422."""
    res_low = client.put("/api/settings", json={"tariff": -1.0})
    assert res_low.status_code == 422

    res_high = client.put("/api/settings", json={"tariff": 105.0})
    assert res_high.status_code == 422


def test_update_settings_invalid_watts(client: TestClient):
    """Verify device watts outside 0-2000 returns 422."""
    res_low = client.put("/api/settings", json={"fan2_w": -5.0})
    assert res_low.status_code == 422

    res_high = client.put("/api/settings", json={"light1_w": 2500.0})
    assert res_high.status_code == 422


def test_update_settings_invalid_enums(client: TestClient):
    """Verify invalid enum values for mode, ldr_dark_when, data_source return 422."""
    res_mode = client.put("/api/settings", json={"mode": "semi_automatic"})
    assert res_mode.status_code == 422

    res_dark = client.put("/api/settings", json={"ldr_dark_when": "equal"})
    assert res_dark.status_code == 422

    res_source = client.put("/api/settings", json={"data_source": "cloud"})
    assert res_source.status_code == 422

 