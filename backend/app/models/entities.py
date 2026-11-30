"""
SQLAlchemy database models for Smart Classroom IoT system.
All tables defined per docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    Integer,
    Float,
    String,
    Boolean,
    DateTime,
    Index,
)
from app.database.session import Base


def utc_now() -> datetime:
    """Helper to return current UTC datetime."""
    return datetime.now(timezone.utc)


class SettingsRow(Base):
    """
    Singleton system configuration row.
    Contains automation thresholds, energy tariffs, and wattages.
    """
    __tablename__ = "settings"

    id = Column(Integer, primary_key=True, default=1)
    mode = Column(String(20), nullable=False, default="automatic")  # "automatic" | "manual"
    motion_timeout_s = Column(Integer, nullable=False, default=10)
    ldr_threshold = Column(Integer, nullable=False, default=2000)
    ldr_dark_when = Column(String(10), nullable=False, default="below")  # "below" | "above"
    fan_temp_threshold = Column(Float, nullable=False, default=18.0)  # °C minimum for auto fan activation
    stale_threshold_s = Column(Integer, nullable=False, default=15)
    tariff = Column(Float, nullable=False, default=8.0)  # INR/kWh

    # Power consumption per device in Watts
    fan1_w = Column(Float, nullable=False, default=75.0)
    fan2_w = Column(Float, nullable=False, default=75.0)
    fan3_w = Column(Float, nullable=False, default=75.0)
    light1_w = Column(Float, nullable=False, default=18.0)
    light2_w = Column(Float, nullable=False, default=18.0)
    light3_w = Column(Float, nullable=False, default=18.0)

    data_source = Column(String(20), nullable=False, default="simulation")  # "simulation" | "hardware"
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class SensorReading(Base):
    """
    Raw sensor readings logged from telemetry (DHT22, LDR, PIRs).
    """
    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ts = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    data_source = Column(String(20), nullable=False, default="simulation")
    temperature = Column(Float, nullable=True)
    humidity = Column(Float, nullable=True)
    ldr = Column(Integer, nullable=True)
    pir1 = Column(Integer, nullable=True)
    pir2 = Column(Integer, nullable=True)
    pir3 = Column(Integer, nullable=True)

    __table_args__ = (
        Index("idx_sensor_readings_ts_source", "ts", "data_source"),
    )


class DeviceState(Base):
    """
    Current authoritative state of the 6 devices (fan1..3, light1..3).
    """
    __tablename__ = "device_states"

    device_id = Column(String(20), primary_key=True)  # fan1, fan2, fan3, light1, light2, light3
    state = Column(Boolean, nullable=False, default=False)  # False=OFF, True=ON
    mode = Column(String(20), nullable=False, default="automatic")  # "automatic" | "manual"
    confirmed = Column(Boolean, nullable=False, default=True)  # True if state is acknowledged
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)
    source = Column(String(20), nullable=False, default="startup")  # "sensor"|"manual"|"simulation"|"startup"

    # Temporary Override attributes (active in automatic mode for sensor fault or remote intervention)
    override_active = Column(Boolean, nullable=False, default=False)
    override_state = Column(Boolean, nullable=True)  # True=ON, False=OFF
    override_until = Column(DateTime(timezone=True), nullable=True)  # Expiry timestamp; None = indefinite / until cancelled


class RowActivity(Base):
    """
    Tracks last motion detected time for each row (1, 2, 3).
    Used by the control engine for motion_timeout_s countdown.
    """
    __tablename__ = "row_activity"

    row = Column(Integer, primary_key=True)  # 1, 2, 3
    last_motion_at = Column(DateTime(timezone=True), nullable=True)


class StateEvent(Base):
    """
    State change events history (e.g. fan turned ON due to PIR motion).
    """
    __tablename__ = "state_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ts = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    device_id = Column(String(20), nullable=False, index=True)
    new_state = Column(Boolean, nullable=False)
    reason = Column(String(255), nullable=False)
    data_source = Column(String(20), nullable=False, default="simulation")


class EnergyRecord(Base):
    """
    Aggregated or interval energy consumption records for devices.
    """
    __tablename__ = "energy_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ts_start = Column(DateTime(timezone=True), nullable=False, index=True)
    ts_end = Column(DateTime(timezone=True), nullable=False, index=True)
    device_id = Column(String(20), nullable=False, index=True)
    watts = Column(Float, nullable=False)
    kwh = Column(Float, nullable=False)
    data_source = Column(String(20), nullable=False, default="simulation")


class CommandLog(Base):
    """
    Audit log of manual control commands sent from UI to devices.
    """
    __tablename__ = "command_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ts = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    device_id = Column(String(20), nullable=False, index=True)
    requested_state = Column(Boolean, nullable=False)
    status = Column(String(20), nullable=False, default="pending")  # "pending"|"success"|"failed"
    message = Column(String(255), nullable=True)

    # Remote control & Override audit tracking fields
    action = Column(String(50), nullable=True, default="manual_command")  # "manual_command" | "override_set" | "override_cancel" | "all_off"
    duration_minutes = Column(Integer, nullable=True)
    source_ip = Column(String(50), nullable=True)
    user_agent = Column(String(255), nullable=True)


class EventLog(Base):
    """
    General system and automation activity logs.
    """
    __tablename__ = "event_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ts = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    type = Column(String(50), nullable=False, index=True)
    row = Column(Integer, nullable=True)
    message = Column(String(255), nullable=False)
    data_source = Column(String(20), nullable=False, default="simulation")

    # Remote audit fields
    source_ip = Column(String(50), nullable=True)
    user_agent = Column(String(255), nullable=True)


class ESP32Device(Base):
    """
    Registry of discovered ESP32 microcontrollers streaming telemetry over Wi-Fi.
    """
    __tablename__ = "esp32_devices"

    device_id = Column(String(50), primary_key=True)  # MAC address or unique device ID
    ip = Column(String(50), nullable=True)
    fw_version = Column(String(50), nullable=True)
    wifi_rssi = Column(Integer, nullable=True)
    wifi_ssid = Column(String(100), nullable=True)
    first_seen = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    last_seen = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)


