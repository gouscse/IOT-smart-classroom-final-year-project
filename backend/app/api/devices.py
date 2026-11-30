"""
backend/app/api/devices.py
API endpoints for device inspection, remote commands, per-device temporary overrides,
and all-off safety controls.
"""
from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, Path, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.devices import (
    DeviceDetail,
    DeviceCommandRequest,
    DeviceCommandResponse,
    DeviceOverrideRequest,
    DeviceOverrideResponse,
    AllOffRequest,
    AllOffResponse,
    PendingCommandResponse,
)
from app.services.device_service import (
    get_devices,
    send_device_command,
    set_device_override,
    cancel_device_override,
    override_all_off,
    get_pending_commands,
)

router = APIRouter(prefix="/devices", tags=["devices"])


def _extract_remote_info(request: Request) -> tuple[str, str]:
    """Extract client IP and User-Agent for audit logging."""
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        ip = forwarded_for.split(",")[0].strip()
    elif request.client and request.client.host:
        ip = request.client.host
    else:
        ip = "unknown"
    ua = request.headers.get("user-agent", "unknown")
    return ip, ua


@router.get(
    "",
    response_model=List[DeviceDetail],
    summary="Get status of all 6 classroom devices",
    description="Returns devices (fan1..3, light1..3) with state, mode, confirmed, pending, row activity, and active override timers.",
)
def list_devices(db: Session = Depends(get_db)) -> List[DeviceDetail]:
    return get_devices(db)


@router.get(
    "/pending-commands",
    response_model=List[PendingCommandResponse],
    summary="Get active pending hardware commands",
    description="Returns commands queued for hardware acknowledgment within the 10-second confirmation window.",
)
def list_pending_commands(db: Session = Depends(get_db)) -> List[PendingCommandResponse]:
    return get_pending_commands(db)


@router.post(
    "/{device_id}/command",
    response_model=DeviceCommandResponse,
    summary="Send remote control command to device",
    description=(
        "Sends a remote control command to turn device ON/OFF. "
        "In Automatic mode, applies as a per-device temporary override for the specified duration (default 30m). "
        "In Manual mode, applies as permanent command. "
        "Applies instantly in simulation; queues pending command in hardware mode."
    ),
)
def command_device(
    request: Request,
    device_id: str = Path(..., description="Device ID (fan1, fan2, fan3, light1, light2, light3)"),
    command: DeviceCommandRequest = ...,
    db: Session = Depends(get_db),
) -> DeviceCommandResponse:
    ip, ua = _extract_remote_info(request)
    return send_device_command(
        db,
        device_id=device_id,
        target_state=command.state,
        duration_minutes=command.duration_minutes,
        source_ip=ip,
        user_agent=ua,
    )


@router.post(
    "/{device_id}/override",
    response_model=DeviceOverrideResponse,
    summary="Explicitly set a temporary per-device override",
    description="Overrides a device ON or OFF for a chosen duration (15m, 30m, 60m, or None for until cancelled).",
)
def set_override(
    request: Request,
    device_id: str = Path(..., description="Device ID (fan1..3, light1..3)"),
    override: DeviceOverrideRequest = ...,
    db: Session = Depends(get_db),
) -> DeviceOverrideResponse:
    ip, ua = _extract_remote_info(request)
    return set_device_override(
        db,
        device_id=device_id,
        target_state=override.state,
        duration_minutes=override.duration_minutes,
        source_ip=ip,
        user_agent=ua,
    )


@router.post(
    "/{device_id}/cancel-override",
    response_model=DeviceOverrideResponse,
    summary="Cancel active override and return device to automatic control",
    description="Removes any temporary override on the device, returning it to automatic sensor rules.",
)
def cancel_override(
    request: Request,
    device_id: str = Path(..., description="Device ID (fan1..3, light1..3)"),
    db: Session = Depends(get_db),
) -> DeviceOverrideResponse:
    ip, ua = _extract_remote_info(request)
    return cancel_device_override(db, device_id=device_id, source_ip=ip, user_agent=ua)


@router.post(
    "/all-off",
    response_model=AllOffResponse,
    summary="Override all 6 classroom devices to OFF",
    description="Safety shutoff: immediately turns off all fans and lights, with an override duration in Automatic mode.",
)
def turn_all_off(
    request: Request,
    req: AllOffRequest = AllOffRequest(),
    db: Session = Depends(get_db),
) -> AllOffResponse:
    ip, ua = _extract_remote_info(request)
    return override_all_off(db, duration_minutes=req.duration_minutes, source_ip=ip, user_agent=ua)
