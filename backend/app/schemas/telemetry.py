"""
Pydantic schemas for sensor telemetry ingestion and latest readings.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from typing import Dict, Optional
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field, field_validator


class RowTelemetry(BaseModel):
    pir: Optional[int] = Field(None, ge=0, le=1, description="PIR motion: 0 or 1")
    fan: Optional[int] = Field(None, ge=0, le=1, description="Fan relay state: 0 or 1")
    light: Optional[int] = Field(None, ge=0, le=1, description="Light relay state: 0 or 1")


class TelemetryPayload(BaseModel):
    classroom: Optional[str] = "Smart Classroom"
    temperature: Optional[float] = Field(None, ge=-40.0, le=80.0, description="Temperature in °C (-40..80)")
    humidity: Optional[float] = Field(None, ge=0.0, le=100.0, description="Relative Humidity in % (0..100)")
    ldr: Optional[int] = Field(None, ge=0, le=4095, description="LDR ambient light value (0..4095)")
    row1: Optional[RowTelemetry] = None
    row2: Optional[RowTelemetry] = None
    row3: Optional[RowTelemetry] = None
    timestamp: Optional[datetime] = None

    # Optional Wi-Fi auto-discovery & device registration fields
    device_id: Optional[str] = Field(None, description="ESP32 hardware identifier (MAC address or UUID)")
    fw_version: Optional[str] = Field(None, description="Firmware version string (e.g. '1.1.0')")
    wifi_rssi: Optional[int] = Field(None, description="Wi-Fi Signal Strength in dBm")
    wifi_ssid: Optional[str] = Field(None, description="SSID of connected Wi-Fi network")

    @field_validator("timestamp")
    @classmethod
    def check_not_in_future(cls, v: Optional[datetime]) -> Optional[datetime]:
        if v is not None:
            now = datetime.now(timezone.utc)
            val_tz = v if v.tzinfo is not None else v.replace(tzinfo=timezone.utc)
            if val_tz > now + timedelta(seconds=60):
                raise ValueError("Timestamp cannot be more than 60 seconds in the future")
        return v


class RowStatusDetail(BaseModel):
    pir: Optional[int] = None
    fan: Optional[int] = None
    light: Optional[int] = None
    active: bool = False
    status_label: str = "No recent motion"  # "Motion detected" | "Active row" | "No recent motion"
    last_motion_at: Optional[datetime] = None
    seconds_since_motion: Optional[float] = None


class LatestTelemetryResponse(BaseModel):
    classroom: str = "Smart Classroom"
    timestamp: Optional[datetime] = None
    age_s: Optional[float] = None
    state: str = "offline"  # "live" | "stale" | "offline" | "simulation" | "sensor_error"
    data_source: str = "simulation"
    temperature: Optional[float] = None
    humidity: Optional[float] = None
    ldr: Optional[int] = None
    row1: RowStatusDetail
    row2: RowStatusDetail
    row3: RowStatusDetail


class TelemetryIngestResponse(BaseModel):
    status: str = "ok"
    message: str = "Telemetry processed successfully"
    reading_id: int
    data_source: str = "hardware"
    timestamp: datetime
    mode: str = "automatic"
    motion_timeout_s: int = 10
    ldr_threshold: int = 2000
    ldr_dark_when: str = "below"
    fan_temp_threshold: float = 18.0
    desired_states: Dict[str, bool] = Field(default_factory=dict)
    overrides: Dict[str, bool] = Field(default_factory=dict)

