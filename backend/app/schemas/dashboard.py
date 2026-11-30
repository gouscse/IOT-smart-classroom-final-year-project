"""
backend/app/schemas/dashboard.py
Pydantic schemas for the consolidated Dashboard payload (GET /api/dashboard).
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional
from pydantic import BaseModel, Field

from app.schemas.esp32 import ESP32StatusResponse


class ConnectionStatus(BaseModel):
    backend: str = Field(default="ok", description="FastAPI backend status: 'ok'")
    esp32: str = Field(description="'connected' or 'disconnected'")
    data_source: str = Field(description="'simulation' or 'hardware'")
    last_update: Optional[datetime] = Field(default=None, description="Timestamp of latest reading or state change")
    state: str = Field(description="'live' | 'simulation' | 'stale' | 'offline' | 'connecting' | 'sensor_error'")
    esp32_details: Optional[ESP32StatusResponse] = Field(default=None, description="Detailed ESP32 auto-discovery and connectivity metrics")



class DashboardMetrics(BaseModel):
    active_rows: int = Field(ge=0, le=3, description="Count of rows with active motion timer")
    fans_on: int = Field(ge=0, le=3, description="Count of fans currently ON")
    lights_on: int = Field(ge=0, le=3, description="Count of lights currently ON")
    temperature: Optional[float] = Field(default=None, description="Current temperature in °C")
    humidity: Optional[float] = Field(default=None, description="Current relative humidity in %")
    current_power_w: float = Field(ge=0, description="Current classroom power draw in Watts")
    today_kwh: float = Field(ge=0, description="Estimated energy consumed today in kWh")
    saved_kwh: float = Field(ge=0, description="Estimated energy saved compared to baseline in kWh")
    cost_inr: float = Field(ge=0, description="Estimated electricity cost today in INR")
    is_estimate: bool = Field(default=True, description="Always true for estimated figures")


class DashboardRowStatus(BaseModel):
    row: int = Field(ge=1, le=3, description="Row number (1, 2, 3)")
    pir: Optional[int] = Field(default=None, description="Current PIR motion state (0, 1, or null)")
    active: bool = Field(description="True if row motion is active")
    fan: bool = Field(description="Fan ON/OFF state")
    light: bool = Field(description="Light ON/OFF state")
    last_motion_at: Optional[datetime] = Field(default=None, description="Timestamp of last detected motion")
    seconds_remaining: float = Field(ge=0, description="Seconds remaining before motion timeout")
    status_label: str = Field(description="'Motion detected' | 'Active row' | 'No recent motion'")


class LdrStatus(BaseModel):
    value: Optional[int] = Field(default=None, ge=0, le=4095, description="Raw LDR sensor reading (0-4095)")
    classification: str = Field(description="'dark' | 'bright' | 'unknown'")


class PowerPoint(BaseModel):
    timestamp: str = Field(description="Time bucket label (HH:MM)")
    power_w: float = Field(ge=0, description="Estimated power draw in Watts")
    kwh: float = Field(ge=0, description="Energy consumed in this interval in kWh")


class DashboardResponse(BaseModel):
    connection: ConnectionStatus = Field(description="System and telemetry connection status")
    mode: str = Field(description="Operating mode: 'automatic' or 'manual'")
    metrics: DashboardMetrics = Field(description="Consolidated classroom metrics")
    per_row: Dict[str, DashboardRowStatus] = Field(description="Detailed per-row status")
    ldr: LdrStatus = Field(description="Ambient light sensor status")
    power_series_1h: List[PowerPoint] = Field(description="1-hour historical power trend")

