"""
Pydantic schemas for system settings configuration and updates.
"""
from __future__ import annotations

from enum import Enum
from typing import Optional
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class ControlMode(str, Enum):
    AUTOMATIC = "automatic"
    MANUAL = "manual"


class DataSource(str, Enum):
    SIMULATION = "simulation"
    HARDWARE = "hardware"


class LdrDarkWhen(str, Enum):
    BELOW = "below"
    ABOVE = "above"


class SettingsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    mode: ControlMode
    motion_timeout_s: int = Field(..., description="Motion timeout in seconds (3-600 s)")
    ldr_threshold: int = Field(..., description="LDR darkness threshold (0-4095)")
    ldr_dark_when: LdrDarkWhen = Field(..., description="Threshold trigger condition: 'below' or 'above'")
    fan_temp_threshold: float = Field(18.0, description="Minimum temperature in °C for auto fan ON (10-45 °C)")
    stale_threshold_s: int = Field(..., description="Threshold in seconds to mark telemetry stale (5-300 s)")
    tariff: float = Field(..., description="Electricity tariff in INR per kWh (0-100)")
    fan1_w: float = Field(..., description="Rated power for Fan 1 in Watts (0-2000 W)")
    fan2_w: float = Field(..., description="Rated power for Fan 2 in Watts (0-2000 W)")
    fan3_w: float = Field(..., description="Rated power for Fan 3 in Watts (0-2000 W)")
    light1_w: float = Field(..., description="Rated power for Light 1 in Watts (0-2000 W)")
    light2_w: float = Field(..., description="Rated power for Light 2 in Watts (0-2000 W)")
    light3_w: float = Field(..., description="Rated power for Light 3 in Watts (0-2000 W)")
    data_source: DataSource = Field(..., description="Active telemetry source: 'simulation' or 'hardware'")
    updated_at: Optional[datetime] = None


class SettingsUpdate(BaseModel):
    mode: Optional[ControlMode] = None
    motion_timeout_s: Optional[int] = Field(None, ge=3, le=600, description="Must be between 3 and 600 seconds")
    ldr_threshold: Optional[int] = Field(None, ge=0, le=4095, description="Must be between 0 and 4095")
    ldr_dark_when: Optional[LdrDarkWhen] = None
    fan_temp_threshold: Optional[float] = Field(None, ge=10.0, le=45.0, description="Must be between 10.0 and 45.0 °C")
    stale_threshold_s: Optional[int] = Field(None, ge=5, le=300, description="Must be between 5 and 300 seconds")
    tariff: Optional[float] = Field(None, ge=0.0, le=100.0, description="Must be between 0 and 100 INR/kWh")
    fan1_w: Optional[float] = Field(None, ge=0.0, le=2000.0, description="Must be between 0 and 2000 Watts")
    fan2_w: Optional[float] = Field(None, ge=0.0, le=2000.0, description="Must be between 0 and 2000 Watts")
    fan3_w: Optional[float] = Field(None, ge=0.0, le=2000.0, description="Must be between 0 and 2000 Watts")
    light1_w: Optional[float] = Field(None, ge=0.0, le=2000.0, description="Must be between 0 and 2000 Watts")
    light2_w: Optional[float] = Field(None, ge=0.0, le=2000.0, description="Must be between 0 and 2000 Watts")
    light3_w: Optional[float] = Field(None, ge=0.0, le=2000.0, description="Must be between 0 and 2000 Watts")
    data_source: Optional[DataSource] = None

