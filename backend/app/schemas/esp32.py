"""
backend/app/schemas/esp32.py
Pydantic schemas for ESP32 auto-discovery and connectivity status.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class ESP32StatusResponse(BaseModel):
    state: str = Field(description="Connectivity state: 'searching' | 'connected' | 'stale' | 'offline'")
    device_id: Optional[str] = Field(default=None, description="MAC address or unique identifier")
    ip: Optional[str] = Field(default=None, description="Client IPv4 address reported or extracted from request")
    rssi: Optional[int] = Field(default=None, description="Wi-Fi Received Signal Strength Indicator in dBm")
    ssid: Optional[str] = Field(default=None, description="Connected Wi-Fi Access Point SSID")
    fw_version: Optional[str] = Field(default=None, description="Firmware version running on ESP32")
    first_seen: Optional[datetime] = Field(default=None, description="Initial discovery timestamp")
    last_seen: Optional[datetime] = Field(default=None, description="Latest telemetry heartbeat timestamp")
    age_s: Optional[float] = Field(default=None, description="Elapsed seconds since last heartbeat")

