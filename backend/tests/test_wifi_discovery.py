"""
Unit and integration tests for Wi-Fi auto-discovery and ESP32 detection (Prompt 30).
Tests:
  1. UDP discovery responder broadcast replies with service, host_ip, and port.
  2. ESP32 registry updates and audit-logging (discovery and IP changes).
  3. ESP32 status states: searching, connected, stale, offline.
  4. Backward compatibility with older telemetry payloads lacking hardware metadata.
  5. Automatic pausing of simulation when hardware connects, and resumption when hardware goes offline (>60s).
  6. Health and dashboard endpoints including ESP32 connectivity details.
"""
import json
import socket
import time
from datetime import timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    ESP32Device,
    EventLog,
    SensorReading,
    SettingsRow,
    utc_now,
)
from app.services.discovery_responder import DiscoveryResponder, DISCOVERY_MAGIC
from app.services.simulation import simulation_engine


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is initialized."""
    init_db()


@pytest.fixture(autouse=True)
def clean_esp32_state():
    """Ensure clean ESP32 registry and settings state before each test."""
    db = SessionLocal()
    try:
        db.query(ESP32Device).delete()
        db.query(EventLog).filter(EventLog.type.in_(["esp32_discovered", "esp32_ip_change"])).delete()

        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if settings:
            settings.data_source = "simulation"
            settings.stale_threshold_s = 15
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_udp_discovery_responder_reply():
    """
    Test that the UDP DiscoveryResponder responds to b'SC_DISCOVER'
    with valid JSON containing service, host_ip, and port.
    """
    # Use a high ephemeral test port to avoid conflicting with any running services
    test_port = 14210
    responder = DiscoveryResponder(port=test_port, api_port=8000)
    responder.start()

    try:
        # Create a client UDP socket
        client_sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        client_sock.settimeout(2.0)

        # Send discovery magic packet
        client_sock.sendto(DISCOVERY_MAGIC, ("127.0.0.1", test_port))

        data, addr = client_sock.recvfrom(1024)
        client_sock.close()

        payload = json.loads(data.decode("utf-8"))
        assert payload.get("service") == "smart-classroom"
        assert payload.get("port") == 8000
        assert "host_ip" in payload
        assert len(payload["host_ip"]) > 0
    finally:
        responder.stop()


def test_esp32_registry_and_ip_change_logging(client):
    """
    Test that telemetry ingestion registers a new ESP32, creates an 'esp32_discovered'
    event, and records an 'esp32_ip_change' event when the client IP changes.
    """
    # 1. Ingest from initial IP
    res1 = client.post(
        "/api/sensors",
        headers={"x-forwarded-for": "192.168.1.101"},
        json={
            "data_source": "hardware",
            "device_id": "24:6F:28:01:02:03",
            "fw_version": "1.2.0",
            "wifi_rssi": -65,
            "wifi_ssid": "Classroom-WiFi",
            "pir1": True,
            "pir2": False,
            "pir3": False,
            "ldr": 1500,
            "temperature": 25.5,
            "humidity": 55.0,
        },
    )
    assert res1.status_code == 200

    db = SessionLocal()
    try:
        dev = db.query(ESP32Device).filter(ESP32Device.device_id == "24:6F:28:01:02:03").first()
        assert dev is not None
        assert dev.ip == "192.168.1.101"
        assert dev.fw_version == "1.2.0"
        assert dev.wifi_rssi == -65
        assert dev.wifi_ssid == "Classroom-WiFi"

        disc_event = (
            db.query(EventLog)
            .filter(EventLog.type == "esp32_discovered")
            .order_by(EventLog.id.desc())
            .first()
        )
        assert disc_event is not None
        assert "24:6F:28:01:02:03" in disc_event.message
        assert disc_event.source_ip == "192.168.1.101"
    finally:
        db.close()

    # 2. Ingest from a new IP (e.g. DHCP lease renewal)
    res2 = client.post(
        "/api/sensors",
        headers={"x-forwarded-for": "192.168.1.102"},
        json={
            "data_source": "hardware",
            "device_id": "24:6F:28:01:02:03",
            "fw_version": "1.2.0",
            "wifi_rssi": -62,
            "wifi_ssid": "Classroom-WiFi",
            "pir1": False,
            "pir2": False,
            "pir3": False,
            "ldr": 1600,
        },
    )
    assert res2.status_code == 200

    db = SessionLocal()
    try:
        dev = db.query(ESP32Device).filter(ESP32Device.device_id == "24:6F:28:01:02:03").first()
        assert dev is not None
        assert dev.ip == "192.168.1.102"
        assert dev.wifi_rssi == -62

        ip_change_event = (
            db.query(EventLog)
            .filter(EventLog.type == "esp32_ip_change")
            .order_by(EventLog.id.desc())
            .first()
        )
        assert ip_change_event is not None
        assert "192.168.1.101 -> 192.168.1.102" in ip_change_event.message
        assert ip_change_event.source_ip == "192.168.1.102"
    finally:
        db.close()


def test_esp32_status_states(client):
    """
    Test GET /api/esp32/status returns:
      - 'searching' when no ESP32 has communicated yet
      - 'connected' when telemetry is within stale_threshold_s
      - 'stale' when telemetry is between stale_threshold_s and 60s
      - 'offline' when telemetry is older than 60s
    """
    # 1. Searching (no devices)
    r0 = client.get("/api/esp32/status")
    assert r0.status_code == 200
    data0 = r0.json()
    assert data0["state"] == "searching"
    assert data0["device_id"] is None
    assert data0["ip"] is None

    # 2. Connected
    r1 = client.post(
        "/api/sensors",
        headers={"x-forwarded-for": "192.168.1.105"},
        json={
            "data_source": "hardware",
            "device_id": "esp32-states-test",
            "fw_version": "1.0.0",
            "wifi_rssi": -55,
            "wifi_ssid": "Lab-WiFi",
            "pir1": False,
            "pir2": False,
            "pir3": False,
            "ldr": 1800,
        },
    )
    assert r1.status_code == 200

    r_conn = client.get("/api/esp32/status")
    assert r_conn.status_code == 200
    data_conn = r_conn.json()
    assert data_conn["state"] == "connected"
    assert data_conn["device_id"] == "esp32-states-test"
    assert data_conn["ip"] == "192.168.1.105"
    assert data_conn["age_s"] is not None
    assert data_conn["age_s"] <= 5.0

    # 3. Stale (age between 15s and 60s)
    db = SessionLocal()
    try:
        dev = db.query(ESP32Device).filter(ESP32Device.device_id == "esp32-states-test").first()
        assert dev is not None
        dev.last_seen = utc_now() - timedelta(seconds=25)
        db.commit()
    finally:
        db.close()

    r_stale = client.get("/api/esp32/status")
    assert r_stale.status_code == 200
    data_stale = r_stale.json()
    assert data_stale["state"] == "stale"
    assert 20.0 <= data_stale["age_s"] <= 35.0

    # 4. Offline (age > 60s)
    db = SessionLocal()
    try:
        dev = db.query(ESP32Device).filter(ESP32Device.device_id == "esp32-states-test").first()
        assert dev is not None
        dev.last_seen = utc_now() - timedelta(seconds=75)
        db.commit()
    finally:
        db.close()

    r_off = client.get("/api/esp32/status")
    assert r_off.status_code == 200
    data_off = r_off.json()
    assert data_off["state"] == "offline"
    assert data_off["age_s"] >= 70.0


def test_backward_compatible_telemetry(client):
    """
    Test telemetry payload without optional ESP32 metadata fields succeeds
    and still updates readings properly.
    """
    res = client.post(
        "/api/sensors",
        headers={"x-forwarded-for": "192.168.1.120"},
        json={
            "data_source": "hardware",
            "pir1": True,
            "pir2": False,
            "pir3": True,
            "ldr": 2100,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert "reading_id" in data

    # Verify a device entry was created/updated using the fallback ID
    db = SessionLocal()
    try:
        dev = db.query(ESP32Device).filter(ESP32Device.device_id == "esp32-192.168.1.120").first()
        assert dev is not None
        assert dev.ip == "192.168.1.120"
    finally:
        db.close()


def test_simulation_pauses_and_resumes(client):
    """
    Test that hardware telemetry sets data_source='hardware' (pausing simulation),
    and when hardware becomes offline (>60s), simulation automatically resumes.
    """
    # 1. Ingest hardware telemetry
    res = client.post(
        "/api/sensors",
        json={
            "data_source": "hardware",
            "device_id": "esp32-auto-resume",
            "pir1": False,
            "pir2": False,
            "pir3": False,
            "ldr": 2000,
        },
    )
    assert res.status_code == 200

    db = SessionLocal()
    try:
        settings = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        assert settings.data_source == "hardware"

        # Calling step_simulation while hardware is fresh returns None
        sim_reading = simulation_engine.step_simulation(db)
        assert sim_reading is None

        # Age the latest hardware reading to > 60 seconds ago
        latest_hw = (
            db.query(SensorReading)
            .filter(SensorReading.data_source == "hardware")
            .order_by(SensorReading.id.desc())
            .first()
        )
        assert latest_hw is not None
        latest_hw.ts = utc_now() - timedelta(seconds=70)
        db.commit()

        # Calling step_simulation now detects offline hardware and auto-resumes
        simulation_engine.step_simulation(db)
        db.refresh(settings)
        assert settings.data_source == "simulation"

        # Check EventLog contains resumption event
        resume_event = (
            db.query(EventLog)
            .filter(EventLog.message.like("%resumed simulation mode%"))
            .first()
        )
        assert resume_event is not None
    finally:
        db.close()


def test_health_and_dashboard_include_esp32(client):
    """
    Test that /api/health and /api/dashboard include ESP32 connectivity state and details.
    """
    # Register an ESP32
    client.post(
        "/api/sensors",
        headers={"x-forwarded-for": "192.168.1.150"},
        json={
            "data_source": "hardware",
            "device_id": "esp32-health-test",
            "fw_version": "1.2.0",
            "wifi_rssi": -70,
            "wifi_ssid": "UniNet",
            "pir1": False,
            "pir2": False,
            "pir3": False,
            "ldr": 1900,
        },
    )

    # Health endpoint
    h_res = client.get("/api/health")
    assert h_res.status_code == 200
    h_data = h_res.json()
    assert h_data["esp32_status"] in ("connected", "stale", "offline", "searching")
    assert h_data["esp32_ip"] == "192.168.1.150"

    # Dashboard endpoint
    d_res = client.get("/api/dashboard")
    assert d_res.status_code == 200
    d_data = d_res.json()
    assert "esp32_details" in d_data["connection"]
    assert d_data["connection"]["esp32_details"] is not None
    assert d_data["connection"]["esp32_details"]["device_id"] == "esp32-health-test"
    assert d_data["connection"]["esp32_details"]["ip"] == "192.168.1.150"
    assert d_data["connection"]["esp32_details"]["state"] == "connected"
