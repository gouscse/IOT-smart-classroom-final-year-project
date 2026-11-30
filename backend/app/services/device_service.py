"""
backend/app/services/device_service.py
Business logic for Device querying, command queuing, per-device temporary overrides,
audit logging, hardware confirmation, and mode clearing.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.entities import (
    DeviceState,
    CommandLog,
    RowActivity,
    StateEvent,
    EventLog,
    SettingsRow,
    utc_now,
)
from app.schemas.devices import (
    DeviceDetail,
    DeviceCommandResponse,
    DeviceOverrideResponse,
    AllOffResponse,
    PendingCommandResponse,
)
from app.services.settings_service import get_settings
from app.services.energy import energy_tracker, ensure_utc

logger = logging.getLogger("smart_classroom.devices")

VALID_DEVICE_IDS = ("fan1", "fan2", "fan3", "light1", "light2", "light3")


def parse_device_info(device_id: str, settings: SettingsRow) -> Dict:
    """Parse name, row, type, and wattage from device_id."""
    if device_id.startswith("fan"):
        r = int(device_id.replace("fan", ""))
        watts = getattr(settings, f"fan{r}_w", 75.0)
        return {"name": f"Row {r} Fan", "row": r, "type": "fan", "watts": watts}
    elif device_id.startswith("light"):
        r = int(device_id.replace("light", ""))
        watts = getattr(settings, f"light{r}_w", 18.0)
        return {"name": f"Row {r} Light", "row": r, "type": "light", "watts": watts}
    raise ValueError(f"Unknown device_id format: {device_id}")


def expire_stale_commands(db: Session, now: Optional[datetime] = None) -> int:
    """
    Expire pending commands older than 10 seconds without confirmation.
    Marks CommandLog as status='failed'.
    """
    ts = ensure_utc(now or utc_now())

    pending_cmds = (
        db.query(CommandLog)
        .filter(CommandLog.status == "pending")
        .all()
    )

    expired_count = 0
    for cmd in pending_cmds:
        cmd_ts = ensure_utc(cmd.ts)
        if (ts - cmd_ts).total_seconds() > 10.0:
            cmd.status = "failed"
            cmd.message = "Command timed out after 10s without hardware confirmation."
            expired_count += 1

            # Reset device confirmed flag to True if it was awaiting this command
            dev = db.query(DeviceState).filter(DeviceState.device_id == cmd.device_id).first()
            if dev and not dev.confirmed:
                dev.confirmed = True

    if expired_count > 0:
        db.commit()
    return expired_count


def expire_active_overrides(db: Session, now: Optional[datetime] = None) -> int:
    """
    Expire any active overrides whose duration has passed (now >= override_until).
    Returns number of expired overrides.
    """
    ts = ensure_utc(now or utc_now())
    settings = get_settings(db)

    active_overrides = (
        db.query(DeviceState)
        .filter(DeviceState.override_active == True, DeviceState.override_until != None)
        .all()
    )

    expired_count = 0
    for dev in active_overrides:
        until_utc = ensure_utc(dev.override_until)
        if ts >= until_utc:
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None
            expired_count += 1

            info = parse_device_info(dev.device_id, settings)
            db.add(EventLog(
                ts=ts,
                type="device_override_expired",
                row=info["row"],
                message=f"Override on {info['name']} expired; returned to automatic control",
                data_source=settings.data_source,
            ))

    if expired_count > 0:
        db.commit()
        logger.info(f"Expired {expired_count} active device override(s).")
    return expired_count


def get_devices(db: Session, now: Optional[datetime] = None) -> List[DeviceDetail]:
    """
    Retrieve all 6 devices with real-time state, mode, confirmation status,
    pending status, row activity, and active override countdown.
    """
    ts = ensure_utc(now or utc_now())
    expire_stale_commands(db, ts)
    expire_active_overrides(db, ts)

    settings = get_settings(db)
    devices = db.query(DeviceState).all()
    activities = {ra.row: ra.last_motion_at for ra in db.query(RowActivity).all()}

    # Check for active pending commands per device (created within last 10s)
    cutoff = ts - timedelta(seconds=10.0)
    pending_cmd_devices = {
        c.device_id
        for c in db.query(CommandLog)
        .filter(CommandLog.status == "pending", CommandLog.ts >= cutoff)
        .all()
    }

    result: List[DeviceDetail] = []
    # Sort in canonical order: fan1, fan2, fan3, light1, light2, light3
    sorted_devs = sorted(devices, key=lambda d: (0 if "fan" in d.device_id else 1, d.device_id))

    for dev in sorted_devs:
        info = parse_device_info(dev.device_id, settings)
        is_pending = dev.device_id in pending_cmd_devices or not dev.confirmed
        control_available = True

        last_motion = activities.get(info["row"])
        if last_motion and last_motion.tzinfo is None:
            last_motion = last_motion.replace(tzinfo=timezone.utc)

        updated_at = dev.updated_at
        if updated_at and updated_at.tzinfo is None:
            updated_at = updated_at.replace(tzinfo=timezone.utc)

        # Remaining override duration in seconds
        override_rem_s: Optional[float] = None
        if dev.override_active:
            if dev.override_until:
                until_utc = ensure_utc(dev.override_until)
                override_rem_s = max(0.0, round((until_utc - ts).total_seconds(), 1))
            else:
                override_rem_s = None  # indefinite (until cancelled)

        result.append(
            DeviceDetail(
                device_id=dev.device_id,
                name=info["name"],
                row=info["row"],
                type=info["type"],
                watts=info["watts"],
                state=dev.state,
                mode=dev.mode,
                confirmed=dev.confirmed and not (dev.device_id in pending_cmd_devices),
                pending=is_pending,
                last_motion_at=last_motion,
                control_available=control_available,
                data_source=settings.data_source,
                updated_at=updated_at,
                override_active=dev.override_active,
                override_state=dev.override_state,
                override_until=dev.override_until,
                override_remaining_s=override_rem_s,
            )
        )

    return result


def send_device_command(
    db: Session,
    device_id: str,
    target_state: bool,
    duration_minutes: Optional[int] = 30,
    source_ip: Optional[str] = None,
    user_agent: Optional[str] = None,
    now: Optional[datetime] = None,
) -> DeviceCommandResponse:
    """
    Send a remote control command to a device.
    - Validates device_id (404 on invalid).
    - If in Automatic mode: applies as a per-device OVERRIDE for duration_minutes.
      (Options: 15, 30, 60 min, or None for until cancelled). Override wins while active.
    - If in Manual mode: applies permanent manual command (no expiry).
    - In simulation mode: applies immediately, confirmed=True.
    - In hardware mode: queues pending CommandLog, awaiting telemetry confirmation.
    - Records audit details: action, duration_minutes, source_ip, user_agent.
    """
    if device_id not in VALID_DEVICE_IDS:
        raise HTTPException(
            status_code=404,
            detail=f"Device '{device_id}' not found. Valid device IDs are: {', '.join(VALID_DEVICE_IDS)}",
        )

    ts = ensure_utc(now or utc_now())
    settings = get_settings(db)
    expire_stale_commands(db, ts)

    device = db.query(DeviceState).filter(DeviceState.device_id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail=f"Device '{device_id}' record not found.")

    info = parse_device_info(device_id, settings)
    row = info["row"]
    state_desc = "ON" if target_state else "OFF"

    # ──────────────────────────────────────────────────────────────────────────
    # CASE A: System in AUTOMATIC mode -> Apply as Temporary Override
    # ──────────────────────────────────────────────────────────────────────────
    if settings.mode == "automatic":
        override_until = None
        if duration_minutes is not None and duration_minutes > 0:
            override_until = ts + timedelta(minutes=duration_minutes)

        dur_label = f"{duration_minutes} min" if duration_minutes else "until cancelled"

        device.override_active = True
        device.override_state = target_state
        device.override_until = override_until
        device.state = target_state
        # In hardware mode, wait until ESP32 telemetry verifies the relay matched override_state
        is_confirmed = settings.data_source != "hardware"
        device.confirmed = is_confirmed
        device.updated_at = ts
        device.source = settings.data_source

        dur_label = f"{duration_minutes} min" if duration_minutes else "until cancelled"
        msg = (
            f"Override engaged: {info['name']} set to {state_desc} for {dur_label}"
            + (" (awaiting ESP32 relay confirmation)." if not is_confirmed else ".")
        )
        cmd_status = "success"
        is_pending = False

        # Audit log in command_logs
        cmd_log = CommandLog(
            ts=ts,
            device_id=device_id,
            requested_state=target_state,
            status=cmd_status,
            action="override_set",
            duration_minutes=duration_minutes,
            source_ip=source_ip,
            user_agent=user_agent,
            message=msg,
        )
        db.add(cmd_log)

        # Audit log in event_logs
        db.add(
            EventLog(
                ts=ts,
                type="device_override",
                row=row,
                message=f"{info['name']} override set to {state_desc} ({dur_label}) from {source_ip or 'remote'}",
                data_source=settings.data_source,
                source_ip=source_ip,
                user_agent=user_agent,
            )
        )

        # State transition event
        db.add(
            StateEvent(
                ts=ts,
                device_id=device_id,
                new_state=target_state,
                reason=f"Remote override ({dur_label})",
                data_source=settings.data_source,
            )
        )

        db.commit()

        remaining_s = (
            round(max(0.0, (override_until - ts).total_seconds()), 1)
            if override_until
            else None
        )

        return DeviceCommandResponse(
            status=cmd_status,
            device_id=device_id,
            requested_state=target_state,
            confirmed=is_confirmed,
            pending=is_pending,
            data_source=settings.data_source,
            message=msg,
            override_active=True,
            override_until=override_until,
            override_remaining_s=remaining_s,
        )

    # ──────────────────────────────────────────────────────────────────────────
    # CASE B: System in MANUAL mode -> Permanent command (no expiry)
    # ──────────────────────────────────────────────────────────────────────────
    device.mode = "manual"
    device.override_active = False
    device.override_state = None
    device.override_until = None

    if settings.data_source == "simulation":
        state_changed = device.state != target_state
        device.state = target_state
        device.confirmed = True
        device.source = "simulation"
        device.updated_at = ts

        cmd_log = CommandLog(
            ts=ts,
            device_id=device_id,
            requested_state=target_state,
            status="success",
            action="manual_command",
            duration_minutes=None,
            source_ip=source_ip,
            user_agent=user_agent,
            message=f"Manual command applied instantly in simulation ({state_desc}).",
        )
        db.add(cmd_log)

        if state_changed:
            db.add(
                StateEvent(
                    ts=ts,
                    device_id=device_id,
                    new_state=target_state,
                    reason=f"Manual control via UI ({source_ip or 'remote'})",
                    data_source="simulation",
                )
            )
            db.add(
                EventLog(
                    ts=ts,
                    type="device_state_change",
                    row=row,
                    message=f"{device_id} manually switched {state_desc} via remote ({source_ip or 'remote'})",
                    data_source="simulation",
                    source_ip=source_ip,
                    user_agent=user_agent,
                )
            )

        db.commit()

        return DeviceCommandResponse(
            status="success",
            device_id=device_id,
            requested_state=target_state,
            confirmed=True,
            pending=False,
            data_source="simulation",
            message=f"Manual command applied successfully: {info['name']} is {state_desc}.",
            override_active=False,
            override_until=None,
            override_remaining_s=None,
        )

    else:
        # Hardware mode: supersede any stale queued commands on this device, then queue new pending command
        prior_pending = (
            db.query(CommandLog)
            .filter(CommandLog.device_id == device_id, CommandLog.status == "pending")
            .all()
        )
        for old_cmd in prior_pending:
            old_cmd.status = "failed"
            old_cmd.message = "Superseded by newer manual command."

        device.confirmed = False
        device.updated_at = ts

        cmd_log = CommandLog(
            ts=ts,
            device_id=device_id,
            requested_state=target_state,
            status="pending",
            action="manual_command",
            duration_minutes=None,
            source_ip=source_ip,
            user_agent=user_agent,
            message=f"Command queued for ESP32 hardware relay ({state_desc}).",
        )
        db.add(cmd_log)

        db.add(
            EventLog(
                ts=ts,
                type="device_command",
                row=row,
                message=f"Manual command dispatched to {device_id}: {state_desc} (pending confirmation)",
                data_source="hardware",
                source_ip=source_ip,
                user_agent=user_agent,
            )
        )
        db.commit()

        return DeviceCommandResponse(
            status="pending",
            device_id=device_id,
            requested_state=target_state,
            confirmed=False,
            pending=True,
            data_source="hardware",
            message=(
                f"Manual command queued for {info['name']}. "
                "Waiting for ESP32 hardware telemetry confirmation (expires in 10s)..."
            ),
            override_active=False,
            override_until=None,
            override_remaining_s=None,
        )


def set_device_override(
    db: Session,
    device_id: str,
    target_state: bool,
    duration_minutes: Optional[int] = 30,
    source_ip: Optional[str] = None,
    user_agent: Optional[str] = None,
    now: Optional[datetime] = None,
) -> DeviceOverrideResponse:
    """Explicitly engage or update a per-device override."""
    res = send_device_command(
        db=db,
        device_id=device_id,
        target_state=target_state,
        duration_minutes=duration_minutes,
        source_ip=source_ip,
        user_agent=user_agent,
        now=now,
    )
    return DeviceOverrideResponse(
        status="success",
        device_id=device_id,
        override_active=True,
        override_state=target_state,
        override_until=res.override_until,
        override_remaining_s=res.override_remaining_s,
        message=res.message,
    )


def cancel_device_override(
    db: Session,
    device_id: str,
    source_ip: Optional[str] = None,
    user_agent: Optional[str] = None,
    now: Optional[datetime] = None,
) -> DeviceOverrideResponse:
    """
    Cancel an active override on a single device, returning it to automatic control.
    """
    if device_id not in VALID_DEVICE_IDS:
        raise HTTPException(status_code=404, detail=f"Device '{device_id}' not found.")

    ts = ensure_utc(now or utc_now())
    settings = get_settings(db)
    device = db.query(DeviceState).filter(DeviceState.device_id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail=f"Device '{device_id}' not found.")

    device.override_active = False
    device.override_state = None
    device.override_until = None
    device.updated_at = ts

    info = parse_device_info(device_id, settings)
    msg = f"Override cancelled for {info['name']}; returned to automatic control."

    # Audit log
    db.add(
        CommandLog(
            ts=ts,
            device_id=device_id,
            requested_state=device.state,
            status="success",
            action="override_cancel",
            source_ip=source_ip,
            user_agent=user_agent,
            message=msg,
        )
    )
    db.add(
        EventLog(
            ts=ts,
            type="device_override_cancel",
            row=info["row"],
            message=f"{info['name']} override cancelled by remote ({source_ip or 'unknown'}); restored to Auto",
            data_source=settings.data_source,
            source_ip=source_ip,
            user_agent=user_agent,
        )
    )
    db.commit()

    return DeviceOverrideResponse(
        status="cancelled",
        device_id=device_id,
        override_active=False,
        override_state=None,
        override_until=None,
        override_remaining_s=None,
        message=msg,
    )


def override_all_off(
    db: Session,
    duration_minutes: Optional[int] = 30,
    source_ip: Optional[str] = None,
    user_agent: Optional[str] = None,
    now: Optional[datetime] = None,
) -> AllOffResponse:
    """
    Override all 6 fans and lights to OFF for chosen duration.
    Safety feature for end of class or emergency room shutdown.
    """
    ts = ensure_utc(now or utc_now())
    settings = get_settings(db)
    override_until = None
    if duration_minutes is not None and duration_minutes > 0:
        override_until = ts + timedelta(minutes=duration_minutes)

    devices = db.query(DeviceState).all()
    affected_ids = []

    dur_label = f"{duration_minutes} min" if duration_minutes else "until cancelled"

    is_hardware = settings.data_source == "hardware"

    for dev in devices:
        affected_ids.append(dev.device_id)
        if settings.mode == "automatic":
            dev.override_active = True
            dev.override_state = False
            dev.override_until = override_until
            dev.state = False
            dev.confirmed = not is_hardware
            dev.updated_at = ts
            dev.source = settings.data_source
            cmd_status = "success"
            cmd_msg = f"All OFF: {dev.device_id} overridden to OFF ({dur_label})"
        else:
            dev.override_active = False
            dev.override_state = None
            dev.override_until = None
            if is_hardware:
                prior_pending = (
                    db.query(CommandLog)
                    .filter(CommandLog.device_id == dev.device_id, CommandLog.status == "pending")
                    .all()
                )
                for old_cmd in prior_pending:
                    old_cmd.status = "failed"
                    old_cmd.message = "Superseded by All OFF command."
                dev.confirmed = False
                dev.updated_at = ts
                cmd_status = "pending"
                cmd_msg = f"All OFF queued for ESP32: {dev.device_id} -> OFF ({dur_label})"
            else:
                dev.state = False
                dev.confirmed = True
                dev.updated_at = ts
                dev.source = settings.data_source
                cmd_status = "success"
                cmd_msg = f"All OFF: {dev.device_id} switched OFF ({dur_label})"

        db.add(
            CommandLog(
                ts=ts,
                device_id=dev.device_id,
                requested_state=False,
                status=cmd_status,
                action="all_off",
                duration_minutes=duration_minutes,
                source_ip=source_ip,
                user_agent=user_agent,
                message=cmd_msg,
            )
        )

    db.add(
        EventLog(
            ts=ts,
            type="all_off",
            row=None,
            message=f"All OFF triggered: all 6 devices overridden to OFF for {dur_label} from {source_ip or 'remote'}",
            data_source=settings.data_source,
            source_ip=source_ip,
            user_agent=user_agent,
        )
    )
    db.commit()

    return AllOffResponse(
        status="success",
        affected_devices=affected_ids,
        duration_minutes=duration_minutes,
        message=f"All {len(affected_ids)} devices successfully overridden to OFF for {dur_label}.",
    )


def clear_device_overrides(db: Session) -> int:
    """
    Clear all manual device overrides and return all devices to automatic mode:
    - Sets override_active=False, override_state=None, override_until=None.
    - Sets all devices mode back to 'automatic' and confirmed=True.
    - Cancels any active pending CommandLogs.
    """
    updated_count = db.query(DeviceState).update({
        "mode": "automatic",
        "confirmed": True,
        "override_active": False,
        "override_state": None,
        "override_until": None,
    })

    # Cancel any active pending commands
    pending_cmds = db.query(CommandLog).filter(CommandLog.status == "pending").all()
    for cmd in pending_cmds:
        cmd.status = "failed"
        cmd.message = "Cancelled: system returned to automatic mode."

    db.commit()
    logger.info("Cleared all device overrides -> resumed global automatic control.")
    return updated_count


def get_pending_commands(db: Session, now: Optional[datetime] = None) -> List[PendingCommandResponse]:
    """Retrieve all active pending hardware commands within the 10s confirmation window."""
    ts = ensure_utc(now or utc_now())
    expire_stale_commands(db, ts)

    pending_cmds = (
        db.query(CommandLog)
        .filter(CommandLog.status == "pending")
        .order_by(CommandLog.ts.desc())
        .all()
    )

    result: List[PendingCommandResponse] = []
    for cmd in pending_cmds:
        cmd_ts = ensure_utc(cmd.ts)
        age = round(max(0.0, (ts - cmd_ts).total_seconds()), 1)
        result.append(
            PendingCommandResponse(
                id=cmd.id,
                ts=cmd_ts,
                device_id=cmd.device_id,
                requested_state=cmd.requested_state,
                status=cmd.status,
                age_s=age,
                message=cmd.message,
            )
        )
    return result
