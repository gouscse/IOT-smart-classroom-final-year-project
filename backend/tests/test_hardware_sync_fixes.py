"""
Regression tests for hardware-mode isolation, bidirectional ESP32 sync,
pending command race protection, energy history naive-datetime safety, and health server_ip.
"""
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.database.init_db import init_db
from app.models.entities import (
    CommandLog,
    DeviceState,
    EnergyRecord,
    EventLog,
    RowActivity,
    SensorReading,
    SettingsRow,
    StateEvent,
    utc_now,
)
from app.services.control_engine import evaluate_single_row
from app.services.energy import energy_tracker, calculate_kwh
from app.services.simulation import simulation_engine


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    init_db()


@pytest.fixture(autouse=True)
def reset_state():
    simulation_engine.reset()
    db = SessionLocal()
    try:
        db.query(CommandLog).delete()
        db.query(EventLog).delete()
        db.query(SensorReading).delete()
        db.query(EnergyRecord).delete()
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
        s = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        if s:
            s.mode = "automatic"
            s.data_source = "simulation"
            s.motion_timeout_s = 10
            s.ldr_threshold = 2000
            s.ldr_dark_when = "below"
            s.fan_temp_threshold = 18.0
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_explicit_hardware_mode_stays_hardware_and_hides_simulation_data(client: TestClient):
    """
    Switching to hardware mode via PUT /api/settings must NOT revert to simulation
    even if old hardware rows exist in DB, and must not display stale simulation readings.
    """
    now = utc_now()
    db = SessionLocal()
    try:
        # Insert an old hardware reading (2 hours ago) and a brand-new simulation reading
        db.add(SensorReading(
            ts=now - timedelta(hours=2),
            data_source="hardware",
            temperature=24.0,
            humidity=50.0,
            ldr=1200,
        ))
        db.add(SensorReading(
            ts=now,
            data_source="simulation",
            temperature=27.2,
            humidity=60.5,
            ldr=2450,
        ))
        db.commit()
    finally:
        db.close()

    # User explicitly switches to Hardware mode
    res = client.put("/api/settings", json={"data_source": "hardware"})
    assert res.status_code == 200
    assert res.json()["data_source"] == "hardware"

    # Tick simulation engine — must NOT flip data_source back to simulation
    db = SessionLocal()
    try:
        assert simulation_engine.step_simulation(db, now=now) is None
        s = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
        assert s.data_source == "hardware"
    finally:
        db.close()

    # Latest telemetry & dashboard must show the hardware reading (offline), NOT simulation 27.2°C
    latest = client.get("/api/sensors/latest").json()
    assert latest["data_source"] == "hardware"
    assert latest["state"] == "offline"
    assert latest["temperature"] == 24.0

    dash = client.get("/api/dashboard").json()
    assert dash["connection"]["data_source"] == "hardware"
    assert dash["connection"]["state"] == "offline"
    assert dash["metrics"]["temperature"] == 24.0

    # If no hardware readings exist at all, must report offline with None values (no simulation leak)
    db = SessionLocal()
    try:
        db.query(SensorReading).filter(SensorReading.data_source == "hardware").delete()
        db.commit()
    finally:
        db.close()

    latest_empty = client.get("/api/sensors/latest").json()
    assert latest_empty["state"] == "offline"
    assert latest_empty["data_source"] == "hardware"
    assert latest_empty["temperature"] is None
    assert latest_empty["humidity"] is None
    assert latest_empty["ldr"] is None


def test_telemetry_ingest_returns_sync_state_and_overrides(client: TestClient):
    """POST /api/sensors response must deliver live settings, mode, overrides, and desired states."""
    client.put("/api/settings", json={
        "mode": "automatic",
        "motion_timeout_s": 25,
        "ldr_threshold": 1800,
        "ldr_dark_when": "above",
    })
    client.post("/api/devices/fan1/override", json={"state": False, "duration_minutes": 30})

    res = client.post("/api/sensors", json={
        "classroom": "Smart Classroom",
        "temperature": 26.0,
        "humidity": 55.0,
        "ldr": 1900,
        "row1": {"pir": 1, "fan": 1, "light": 1},
    })
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "automatic"
    assert body["motion_timeout_s"] == 25
    assert body["ldr_threshold"] == 1800
    assert body["ldr_dark_when"] == "above"
    assert body["overrides"].get("fan1") is False
    assert body["desired_states"]["fan1"] is False
    assert body["desired_states"]["light1"] is True


def test_manual_pending_command_not_clobbered_by_stale_telemetry(client: TestClient):
    """Stale hardware telemetry before ESP32 applies command must not clear pending CommandLog."""
    client.put("/api/settings", json={"mode": "manual", "data_source": "hardware"})
    cmd_res = client.post("/api/devices/fan1/command", json={"state": True})
    assert cmd_res.status_code == 200
    assert cmd_res.json()["status"] == "pending"

    # Stale telemetry packet arrives still reporting fan=0
    client.post("/api/sensors", json={"row1": {"fan": 0}})
    pending = client.get("/api/devices/pending-commands").json()
    assert any(c["device_id"] == "fan1" and c["status"] == "pending" for c in pending)

    # Next packet after ESP32 applies command reports fan=1 -> confirmed
    ingest_res = client.post("/api/sensors", json={"row1": {"fan": 1}})
    assert ingest_res.status_code == 200
    assert ingest_res.json()["desired_states"]["fan1"] is True

    pending_after = client.get("/api/devices/pending-commands").json()
    assert not any(c["device_id"] == "fan1" for c in pending_after)

    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan1"]["state"] is True
    assert devs["fan1"]["confirmed"] is True


def test_energy_history_and_health_server_ip(client: TestClient):
    """Energy history handles records cleanly and /api/health returns server_ip."""
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        db.add(EnergyRecord(
            ts_start=now - timedelta(minutes=10),
            ts_end=now - timedelta(minutes=5),
            device_id="fan1",
            watts=75.0,
            kwh=0.00625,
            data_source="hardware",
        ))
        db.commit()
    finally:
        db.close()

    hist = client.get("/api/energy/history?range=today")
    assert hist.status_code == 200
    assert len(hist.json()["buckets"]) == 24

    health = client.get("/api/health")
    assert health.status_code == 200
    assert "server_ip" in health.json()
    assert health.json()["server_ip"] is not None


def test_v1_slide_firmware_telemetry_and_commands_lifecycle(client: TestClient):
    """Verify /api/v1/devices/{device_id}/telemetry and /commands match the slide ESP32 firmware."""
    # 1. During 60s PIR warm-up, warmup_done=False with ldr=0 and temp=None must not store bogus ldr=0
    warmup_res = client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "auto",
        "temperature": None,
        "humidity": None,
        "ldr": 0,
        "warmup_done": False,
        "pir": [False, False, False],
        "fans": [False, False, False],
        "lights": [False, False, False],
    })
    assert warmup_res.status_code == 200
    assert warmup_res.json()["mode"] == "auto"

    latest_warmup = client.get("/api/sensors/latest").json()
    assert latest_warmup["ldr"] is None
    assert latest_warmup["state"] == "live"

    # 2. Confirmed motion in Front & Rear rows (dark LDR=1650, temp=27.5 >= 18C)
    live_res = client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "auto",
        "temperature": 27.5,
        "humidity": 58.0,
        "ldr": 1650,
        "warmup_done": True,
        "pir": [True, False, True],
        "fans": [True, False, True],
        "lights": [True, False, True],
    })
    assert live_res.status_code == 200

    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan1"]["state"] is True
    assert devs["fan2"]["state"] is False
    assert devs["fan3"]["state"] is True
    assert devs["light1"]["state"] is True
    assert devs["light2"]["state"] is False
    assert devs["light3"]["state"] is True

    # 3. Single-row override in automatic mode shows up in fan_overrides
    client.post("/api/devices/fan1/override", json={"state": False, "duration_minutes": 15})
    cmd_auto = client.get("/api/v1/devices/classroom-esp32-01/commands").json()
    assert cmd_auto["mode"] == "auto"
    assert cmd_auto["fan_overrides"] == [False, None, None]

    # 4. All-OFF overrides force effective mode='manual' with all outputs False
    client.post("/api/devices/all-off", json={"duration_minutes": 15})
    cmd_all_off = client.get("/api/v1/devices/classroom-esp32-01/commands").json()
    assert cmd_all_off["mode"] == "manual"
    assert cmd_all_off["fans"] == [False, False, False]
    assert cmd_all_off["lights"] == [False, False, False]

    # 5. Switch to explicit manual mode and command fan2 ON -> ESP32 receives and confirms it
    client.put("/api/settings", json={"mode": "manual"})
    client.post("/api/devices/fan2/command", json={"state": True})
    cmd_manual = client.get("/api/v1/devices/classroom-esp32-01/commands").json()
    assert cmd_manual["mode"] == "manual"
    assert cmd_manual["fans"][1] is True

    client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "manual",
        "temperature": 27.5,
        "humidity": 58.0,
        "ldr": 1650,
        "warmup_done": True,
        "pir": [False, False, False],
        "fans": [False, True, False],
        "lights": [False, False, False],
    })
    devs_after = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_after["fan2"]["state"] is True
    assert devs_after["fan2"]["confirmed"] is True

    # 6. Return to automatic and end motion -> row clears immediately
    client.put("/api/settings", json={"mode": "automatic"})
    client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "auto",
        "temperature": 27.5,
        "humidity": 58.0,
        "ldr": 1650,
        "warmup_done": True,
        "pir": [False, False, False],
        "fans": [False, False, False],
        "lights": [False, False, False],
    })
    dash = client.get("/api/dashboard").json()
    assert dash["metrics"]["active_rows"] == 0
    assert dash["per_row"]["row1"]["status_label"] == "No recent motion"


def test_fan_temp_threshold_config_and_gating(client: TestClient):
    """
    Verify configurable fan_temp_threshold persists, syncs to ESP32 /commands,
    and gates automatic fan activation cleanly while validating bounds.
    """
    assert client.get("/api/settings").json()["fan_temp_threshold"] == 18.0
    assert client.put("/api/settings", json={"fan_temp_threshold": 50.0}).status_code == 422
    assert client.put("/api/settings", json={"fan_temp_threshold": 5.0}).status_code == 422

    upd = client.put("/api/settings", json={"fan_temp_threshold": 22.5, "ldr_threshold": 1850})
    assert upd.status_code == 200
    assert upd.json()["fan_temp_threshold"] == 22.5

    cmds = client.get("/api/v1/devices/classroom-esp32-01/commands").json()
    assert cmds["fan_temp_min_c"] == 22.5
    assert cmds["ldr_threshold"] == 1850
    assert cmds["ldr_dark_when"] == "below"

    now = utc_now()
    below = evaluate_single_row(1, now, now, 1, "dark", temperature=21.9, fan_temp_threshold=22.5)
    assert below["active"] is True
    assert below["fan_on"] is False
    assert below["light_on"] is True

    at_thresh = evaluate_single_row(1, now, now, 1, "dark", temperature=22.5, fan_temp_threshold=22.5)
    assert at_thresh["fan_on"] is True
    assert at_thresh["light_on"] is True


def test_stale_out_of_order_telemetry_preserves_newer_state(client: TestClient):
    """
    Delayed/outdated hardware telemetry timestamps must not overwrite newer
    SensorReading, RowActivity, or DeviceState.
    """
    now = utc_now()
    client.put("/api/settings", json={"data_source": "hardware", "mode": "automatic"})

    res_new = client.post("/api/sensors", json={
        "timestamp": now.isoformat(),
        "temperature": 28.4,
        "humidity": 55.0,
        "ldr": 1500,
        "row1": {"pir": 1, "fan": 1, "light": 1},
    })
    assert res_new.status_code == 200
    assert res_new.json()["status"] == "ok"

    res_old = client.post("/api/sensors", json={
        "timestamp": (now - timedelta(minutes=5)).isoformat(),
        "temperature": 14.0,
        "humidity": 30.0,
        "ldr": 3500,
        "row1": {"pir": 0, "fan": 0, "light": 0},
    })
    assert res_old.status_code == 200
    assert res_old.json()["status"] == "ignored_stale"

    latest = client.get("/api/sensors/latest").json()
    assert latest["temperature"] == 28.4
    assert latest["row1"]["pir"] == 1
    devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs["fan1"]["state"] is True
    assert devs["light1"]["state"] is True


def test_hardware_override_confirmation_requires_matching_telemetry(client: TestClient):
    """
    In hardware mode, setting an automatic override marks confirmed=False until
    ESP32 telemetry confirms the physical relay matches target state.
    """
    client.put("/api/settings", json={"data_source": "hardware", "mode": "automatic"})
    cmd_ov = client.post("/api/devices/fan2/command", json={"state": True, "duration_minutes": 15})
    assert cmd_ov.status_code == 200
    assert cmd_ov.json()["confirmed"] is False

    ov = client.post("/api/devices/fan1/override", json={"state": True, "duration_minutes": 15})
    assert ov.status_code == 200
    devs_init = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_init["fan1"]["override_active"] is True
    assert devs_init["fan1"]["confirmed"] is False

    # Pre-poll telemetry still reports fan1=False -> must NOT mark confirmed=True
    client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "auto",
        "temperature": 26.0,
        "humidity": 55.0,
        "ldr": 2400,
        "warmup_done": True,
        "pir": [False, False, False],
        "fans": [False, False, False],
        "lights": [False, False, False],
    })
    devs_mid = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_mid["fan1"]["override_active"] is True
    assert devs_mid["fan1"]["confirmed"] is False

    # Telemetry after ESP32 applies override confirms physical state
    client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "auto",
        "temperature": 26.0,
        "humidity": 55.0,
        "ldr": 2400,
        "warmup_done": True,
        "pir": [False, False, False],
        "fans": [True, False, False],
        "lights": [False, False, False],
    })
    devs_done = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_done["fan1"]["state"] is True
    assert devs_done["fan1"]["confirmed"] is True


def test_manual_all_off_hardware_queues_pending_and_confirms(client: TestClient):
    """Verify All OFF in manual+hardware mode queues pending OFF commands and confirms cleanly."""
    client.put("/api/settings", json={"data_source": "hardware", "mode": "manual"})
    client.post("/api/devices/fan1/command", json={"state": True})
    client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "manual",
        "temperature": 26.5,
        "humidity": 55.0,
        "ldr": 2400,
        "warmup_done": True,
        "pir": [False, False, False],
        "fans": [True, False, False],
        "lights": [False, False, False],
    })

    off_res = client.post("/api/devices/all-off", json={"duration_minutes": 15})
    assert off_res.status_code == 200

    devs_pending = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_pending["fan1"]["pending"] is True
    assert devs_pending["fan1"]["confirmed"] is False

    cmds = client.get("/api/v1/devices/classroom-esp32-01/commands").json()
    assert cmds["mode"] == "manual"
    assert cmds["fans"] == [False, False, False]
    assert cmds["lights"] == [False, False, False]

    client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "manual",
        "temperature": 26.5,
        "humidity": 55.0,
        "ldr": 2400,
        "warmup_done": True,
        "pir": [False, False, False],
        "fans": [False, False, False],
        "lights": [False, False, False],
    })
    devs_confirmed = {d["device_id"]: d for d in client.get("/api/devices").json()}
    assert devs_confirmed["fan1"]["pending"] is False
    assert devs_confirmed["fan1"]["confirmed"] is True
    assert devs_confirmed["fan1"]["state"] is False


def test_energy_tracker_ignores_out_of_order_and_duplicate_ticks():
    """Verify EnergyTracker ignores duplicate and backwards timestamps without inflating kWh."""
    energy_tracker.reset_state()
    db = SessionLocal()
    try:
        fan1 = db.query(DeviceState).filter(DeviceState.device_id == "fan1").first()
        fan1.state = True
        db.commit()

        t0 = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)
        t1 = t0 + timedelta(seconds=10)
        t_back = t0 + timedelta(seconds=2)
        t2 = t1 + timedelta(seconds=10)

        assert len(energy_tracker.record_tick(db, t0, "hardware")) == 0
        r1 = energy_tracker.record_tick(db, t1, "hardware")
        assert len(r1) == 1
        # Duplicate tick at exact t1 -> 0 intervals
        assert len(energy_tracker.record_tick(db, t1, "hardware")) == 0
        # Backwards out-of-order tick -> ignored and does not rewind device_last_ts
        assert len(energy_tracker.record_tick(db, t_back, "hardware")) == 0
        # Next forward tick -> only 10s (t1 -> t2), NOT 18s!
        r2 = energy_tracker.record_tick(db, t2, "hardware")
        assert len(r2) == 1
        assert r2[0].ts_start.replace(tzinfo=timezone.utc) == t1
        assert r2[0].kwh == pytest.approx(calculate_kwh(75.0, 10.0 / 3600.0), abs=1e-6)
    finally:
        energy_tracker.reset_state()
        db.close()


def test_v1_duplicate_telemetry_does_not_create_duplicate_events(client: TestClient):
    """Repeated identical v1 telemetry packets must not emit duplicate StateEvents."""
    client.put("/api/settings", json={"data_source": "hardware", "mode": "automatic"})
    payload = {
        "mode": "auto",
        "temperature": 25.0,
        "humidity": 55.0,
        "ldr": 1500,
        "warmup_done": True,
        "pir": [True, False, False],
        "fans": [True, False, False],
        "lights": [True, False, False],
    }
    res1 = client.post("/api/v1/devices/classroom-esp32-01/telemetry", json=payload)
    assert res1.status_code == 200

    db = SessionLocal()
    try:
        state_count_1 = db.query(StateEvent).count()
    finally:
        db.close()

    res2 = client.post("/api/v1/devices/classroom-esp32-01/telemetry", json=payload)
    assert res2.status_code == 200

    db = SessionLocal()
    try:
        assert db.query(StateEvent).count() == state_count_1
    finally:
        db.close()


def test_missing_or_disconnected_ldr_safe_default(client: TestClient):
    """Absent/null LDR (e.g. disconnected sensor) must not fabricate 0 or force lights ON."""
    client.put("/api/settings", json={"data_source": "hardware", "mode": "automatic"})
    res = client.post("/api/v1/devices/classroom-esp32-01/telemetry", json={
        "mode": "auto",
        "temperature": 25.0,
        "humidity": 55.0,
        "ldr": None,
        "warmup_done": True,
        "pir": [True, False, False],
        "fans": [True, False, False],
        "lights": [False, False, False],
    })
    assert res.status_code == 200
    latest = client.get("/api/sensors/latest").json()
    assert latest["ldr"] is None
    dash = client.get("/api/dashboard").json()
    assert dash["ldr"]["classification"] == "unknown"
    assert dash["per_row"]["row1"]["fan"] is True
    assert dash["per_row"]["row1"]["light"] is False


def test_all_six_actuators_independent_control(client: TestClient):
    """Each of fan1..3 and light1..3 toggles independently without changing sibling channels."""
    client.put("/api/settings", json={"mode": "manual", "data_source": "simulation"})
    for target_id in ("fan1", "fan2", "fan3", "light1", "light2", "light3"):
        on_res = client.post(f"/api/devices/{target_id}/command", json={"state": True})
        assert on_res.status_code == 200
        assert on_res.json()["confirmed"] is True

        devs = {d["device_id"]: d for d in client.get("/api/devices").json()}
        for check_id, dev in devs.items():
            assert dev["state"] is (check_id == target_id)

        off_res = client.post(f"/api/devices/{target_id}/command", json={"state": False})
        assert off_res.status_code == 200
        assert off_res.json()["confirmed"] is True
