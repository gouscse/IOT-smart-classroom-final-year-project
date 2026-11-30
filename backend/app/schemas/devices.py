"""
Pydantic schemas for Device control and status API.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class DeviceDetail(BaseModel):
    device_id: str = Field(description="Unique device identifier (fan1..3, light1..3)")
    name: str = Field(description="Human readable name e.g. 'Row 1 Fan'")
    row: int = Field(ge=1, le=3, description="Row number (1, 2, or 3)")
    type: str = Field(description="'fan' or 'light'")
    watts: float = Field(ge=0, description="Configured power rating in Watts")
    state: bool = Field(description="Active state (False=OFF, True=ON)")
    mode: str = Field(description="Operating mode: 'automatic' or 'manual'")
    confirmed: bool = Field(description="True if state is acknowledged/confirmed")
    pending: bool = Field(description="True if a command is awaiting confirmation")
    last_motion_at: Optional[datetime] = Field(default=None, description="Last detected motion time for this row")
    control_available: bool = Field(description="Whether manual command toggle is enabled (manual mode)")
    data_source: str = Field(description="'simulation' or 'hardware'")
    updated_at: Optional[datetime] = Field(default=None, description="Last state update timestamp")

    # Temporary Override attributes
    override_active: bool = Field(default=False, description="Whether temporary override is active")
    override_state: Optional[bool] = Field(default=None, description="Target state of active override")
    override_until: Optional[datetime] = Field(default=None, description="Expiration time of override (None if indefinite)")
    override_remaining_s: Optional[float] = Field(default=None, description="Remaining seconds until override expires")


class DeviceListResponse(BaseModel):
    devices: List[DeviceDetail] = Field(description="List of 6 classroom devices")
    system_mode: str = Field(description="Global system mode: 'automatic' or 'manual'")
    data_source: str = Field(description="'simulation' or 'hardware'")


class DeviceCommandRequest(BaseModel):
    state: bool = Field(description="Requested target state: True=ON, False=OFF")
    duration_minutes: Optional[int] = Field(
        default=30,
        description="Override duration in minutes when system is in automatic mode (15, 30, 60, or None for until cancelled)",
    )


class DeviceCommandResponse(BaseModel):
    status: str = Field(description="'success' or 'pending'")
    device_id: str = Field(description="Target device ID")
    requested_state: bool = Field(description="Requested state")
    confirmed: bool = Field(description="Whether command was confirmed immediately")
    pending: bool = Field(description="Whether command is pending hardware confirmation")
    data_source: str = Field(description="Current data source")
    message: str = Field(description="Status message")
    override_active: bool = Field(default=False, description="Whether an override is active on the device")
    override_until: Optional[datetime] = Field(default=None, description="Override expiration timestamp")
    override_remaining_s: Optional[float] = Field(default=None, description="Seconds remaining on override")


class DeviceOverrideRequest(BaseModel):
    state: bool = Field(description="Requested override target state: True=ON, False=OFF")
    duration_minutes: Optional[int] = Field(
        default=30,
        description="Duration in minutes (e.g. 15, 30, 60), or None for until cancelled",
    )


class DeviceOverrideResponse(BaseModel):
    status: str = Field(description="'success' or 'cancelled'")
    device_id: str = Field(description="Target device ID")
    override_active: bool = Field(description="Whether override is active")
    override_state: Optional[bool] = Field(default=None, description="Override target state")
    override_until: Optional[datetime] = Field(default=None, description="Override expiry timestamp")
    override_remaining_s: Optional[float] = Field(default=None, description="Remaining seconds")
    message: str = Field(description="Action summary message")


class AllOffRequest(BaseModel):
    duration_minutes: Optional[int] = Field(
        default=30,
        description="Duration in minutes to keep all devices overridden OFF (15, 30, 60, or None for until cancelled)",
    )


class AllOffResponse(BaseModel):
    status: str = Field(default="success")
    affected_devices: List[str] = Field(description="List of device IDs overridden to OFF")
    duration_minutes: Optional[int] = Field(description="Duration applied")
    message: str = Field(description="Summary message")


class PendingCommandResponse(BaseModel):
    id: int = Field(description="CommandLog ID")
    ts: datetime = Field(description="Timestamp command was queued")
    device_id: str = Field(description="Target device ID")
    requested_state: bool = Field(description="Requested state")
    status: str = Field(description="Command status: 'pending', 'success', or 'failed'")
    age_s: float = Field(ge=0, description="Seconds since command was issued")
    message: Optional[str] = Field(default=None, description="Status detail")

