"""
Service for processing incoming sensor telemetry and retrieving latest status.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict
from fastapi import Request
from sqlalchemy.orm import Session

from app.models.entities import (
    SensorReading,
    DeviceState,
    RowActivity,
    StateEvent,
    EventLog,
    CommandLog,
    SettingsRow,
    utc_now,
)
from app.schemas.telemetry import (
    TelemetryPayload,
    TelemetryIngestResponse,
    LatestTelemetryResponse,
    RowStatusDetail,
)
from app.services.settings_service import get_settings
from app.services.control_engine import classify_ldr, evaluate_rows, evaluate_single_row
from app.services.energy import energy_tracker, ensure_utc
from app.services.esp32_service import update_esp32_registry

logger = logging.getLogger("smart_classroom.telemetry")


def extract_client_ip(request: Request) -> str:
    """Extract client IP address for ESP32 discovery and audit logging."""
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def switch_to_hardware_source(db: Session, ts: datetime, reason: str) -> SettingsRow:
    """Transition system active telemetry pipeline from simulation to hardware."""
    settings = get_settings(db)
    if settings.data_source != "hardware":
        from app.services.simulation import simulation_engine
        simulation_engine.auto_resume_allowed = True
        settings.data_source = "hardware"
        db.add(EventLog(
            ts=ts,
            type="system",
            row=None,
            message=reason,
            data_source="hardware",
        ))
    return settings


def get_latest_hardware_reading(db: Session) -> Optional[SensorReading]:
    """Retrieve newest hardware SensorReading ordered by timestamp then id."""
    return (
        db.query(SensorReading)
        .filter(SensorReading.data_source == "hardware")
        .order_by(SensorReading.ts.desc(), SensorReading.id.desc())
        .first()
    )


def is_stale_hardware_telemetry(db: Session, ts: datetime) -> bool:
    """
    Detect outdated out-of-order hardware packets (>1.0s older than latest reading)
    so delayed retries cannot overwrite newer device or occupancy state.
    """
    latest_hw = get_latest_hardware_reading(db)
    if not latest_hw or not latest_hw.ts:
        return False
    return ts < ensure_utc(latest_hw.ts) - timedelta(seconds=1.0)


def reconcile_hardware_device_auto(
    db: Session,
    row_num: int,
    dev_id: str,
    dev_obj: Optional[DeviceState],
    reported_val: Optional[bool],
    auto_target_val: bool,
    auto_reason: str,
    source_type: str,
    ts: datetime,
) -> None:
    """
    Update a device in Automatic mode while verifying physical ESP32 confirmation
    when a remote override (or All OFF) is active.
    """
    if not dev_obj:
        return

    if dev_obj.override_active and dev_obj.override_state is not None:
        target_val = bool(dev_obj.override_state)
        reason = "Remote override"
        is_confirmed = bool(reported_val is not None and bool(reported_val) == target_val)
    else:
        target_val = auto_target_val
        reason = auto_reason
        is_confirmed = True

    if dev_obj.state != target_val:
        dev_obj.state = target_val
        dev_obj.updated_at = ts
        dev_obj.source = source_type
        dev_obj.confirmed = is_confirmed
        db.add(StateEvent(
            ts=ts,
            device_id=dev_id,
            new_state=target_val,
            reason=reason,
            data_source="hardware",
        ))
        db.add(EventLog(
            ts=ts,
            type="device_state_change",
            row=row_num,
            message=f"{dev_id} turned {'ON' if target_val else 'OFF'} ({reason})",
            data_source="hardware",
        ))
    else:
        dev_obj.confirmed = is_confirmed
        dev_obj.updated_at = ts


def reconcile_hardware_device_manual(
    db: Session,
    row_num: int,
    dev_id: str,
    dev_obj: Optional[DeviceState],
    reported_state: bool,
    device_label: str,
    ts: datetime,
) -> None:
    """
    Confirm pending manual commands against incoming ESP32 relay feedback and prevent
    stale pre-command packets from overwriting an active pending manual command.
    """
    pending_cutoff = ts - timedelta(seconds=10.0)
    pending_cmds = (
        db.query(CommandLog)
        .filter(CommandLog.device_id == dev_id, CommandLog.status == "pending")
        .order_by(CommandLog.ts.desc(), CommandLog.id.desc())
        .all()
    )
    newest_pending = pending_cmds[0] if pending_cmds else None

    if newest_pending and ensure_utc(newest_pending.ts) >= pending_cutoff:
        if newest_pending.requested_state == reported_state:
            if dev_obj:
                state_changed = dev_obj.state != reported_state
                dev_obj.state = reported_state
                dev_obj.confirmed = True
                dev_obj.source = "hardware"
                dev_obj.updated_at = ts
                if state_changed:
                    db.add(StateEvent(
                        ts=ts,
                        device_id=dev_id,
                        new_state=reported_state,
                        reason=f"Confirmed by {device_label}",
                        data_source="hardware",
                    ))
            for cmd in pending_cmds:
                if ensure_utc(cmd.ts) >= pending_cutoff and cmd.requested_state == reported_state:
                    cmd.status = "success"
                    cmd.message = f"Confirmed by {device_label} telemetry at {ts.isoformat()}"
                else:
                    cmd.status = "failed"
                    cmd.message = "Superseded by newer confirmed command."
        return

    if dev_obj:
        state_changed = dev_obj.state != reported_state
        dev_obj.state = reported_state
        dev_obj.confirmed = True
        dev_obj.source = "hardware"
        dev_obj.updated_at = ts
        if state_changed:
            db.add(StateEvent(
                ts=ts,
                device_id=dev_id,
                new_state=reported_state,
                reason=f"Hardware telemetry sync ({device_label})",
                data_source="hardware",
            ))
            db.add(EventLog(
                ts=ts,
                type="device_state_change",
                row=row_num,
                message=f"{dev_id} synced {'ON' if reported_state else 'OFF'} via {device_label}",
                data_source="hardware",
            ))


def build_telemetry_sync_response(
    db: Session,
    settings: SettingsRow,
    current_devices: Dict[str, DeviceState],
    reading_id: int,
    ts: datetime,
    status: str = "ok",
    message: str = "Telemetry processed successfully",
) -> TelemetryIngestResponse:
    """Build hardware response containing current targets, overrides, and thresholds."""
    desired_states = {d_id: bool(dev.state) for d_id, dev in current_devices.items()}
    pending_cutoff_resp = utc_now() - timedelta(seconds=10.0)
    for p_cmd in (
        db.query(CommandLog)
        .filter(CommandLog.status == "pending")
        .order_by(CommandLog.ts.asc(), CommandLog.id.asc())
        .all()
    ):
        if ensure_utc(p_cmd.ts) >= pending_cutoff_resp:
            desired_states[p_cmd.device_id] = bool(p_cmd.requested_state)
    active_overrides = {
        d_id: bool(dev.override_state)
        for d_id, dev in current_devices.items()
        if dev.override_active and dev.override_state is not None
    }

    return TelemetryIngestResponse(
        status=status,
        message=message,
        reading_id=reading_id,
        data_source="hardware",
        timestamp=ts,
        mode=settings.mode,
        motion_timeout_s=int(settings.motion_timeout_s),
        ldr_threshold=int(settings.ldr_threshold),
        ldr_dark_when=settings.ldr_dark_when,
        fan_temp_threshold=float(getattr(settings, "fan_temp_threshold", 18.0)),
        desired_states=desired_states,
        overrides=active_overrides,
    )


def ingest_telemetry(
    db: Session,
    payload: TelemetryPayload,
    client_ip: Optional[str] = None,
) -> TelemetryIngestResponse:
    """
    Process incoming hardware telemetry:
    1. Reject out-of-order stale telemetry without overwriting newer state.
    2. Persist SensorReading (marked as 'hardware').
    3. Register or update ESP32 device entry with client IP & Wi-Fi metrics.
    4. Update RowActivity timestamps for rows detecting motion.
    5. Evaluate automatic rules via control_engine and update DeviceState.
    6. Log StateEvent and EventLog only when actual device states change.
    7. Confirm physical relay state / pending commands.
    """
    ts = ensure_utc(payload.timestamp or utc_now())
    settings = get_settings(db)
    current_devices: Dict[str, DeviceState] = {
        d.device_id: d for d in db.query(DeviceState).all()
    }

    if payload.timestamp is not None and is_stale_hardware_telemetry(db, ts):
        latest_hw = get_latest_hardware_reading(db)
        return build_telemetry_sync_response(
            db=db,
            settings=settings,
            current_devices=current_devices,
            reading_id=latest_hw.id if latest_hw else 0,
            ts=ts,
            status="ignored_stale",
            message="Outdated telemetry packet ignored so newer device and sensor states are preserved.",
        )

    # 1. Save raw SensorReading (never fabricate absent values as 0)
    reading = SensorReading(
        ts=ts,
        data_source="hardware",
        temperature=payload.temperature,
        humidity=payload.humidity,
        ldr=payload.ldr,
        pir1=payload.row1.pir if payload.row1 else None,
        pir2=payload.row2.pir if payload.row2 else None,
        pir3=payload.row3.pir if payload.row3 else None,
    )
    db.add(reading)

    # 2. Update ESP32 hardware registry (MAC, IP, RSSI, SSID, firmware)
    update_esp32_registry(db, payload, client_ip, ts)

    # 3. Update RowActivity for rows reporting motion (pir == 1)
    for r in (1, 2, 3):
        row_payload = getattr(payload, f"row{r}", None)
        pir = row_payload.pir if row_payload else None
        if pir == 1:
            row_act = db.query(RowActivity).filter(RowActivity.row == r).first()
            if not row_act:
                row_act = RowActivity(row=r, last_motion_at=ts)
                db.add(row_act)
            else:
                row_act.last_motion_at = ts

    db.flush()

    # 4. Transition to hardware mode if needed
    settings = switch_to_hardware_source(
        db, ts, "Active data source transitioned to hardware via live telemetry."
    )

    # Build maps for control engine evaluation
    row_activities = {ra.row: ra.last_motion_at for ra in db.query(RowActivity).all()}
    pir_by_row = {
        1: payload.row1.pir if payload.row1 else None,
        2: payload.row2.pir if payload.row2 else None,
        3: payload.row3.pir if payload.row3 else None,
    }
    ldr_state = classify_ldr(payload.ldr, settings.ldr_threshold, settings.ldr_dark_when)
    current_device_bools = {k: v.state for k, v in current_devices.items()}

    # 5. Evaluate and apply state changes
    if settings.mode == "automatic":
        fan_temp_thresh = float(getattr(settings, "fan_temp_threshold", 18.0))
        evaluations = evaluate_rows(
            now=ts,
            last_motion_by_row=row_activities,
            pir_by_row=pir_by_row,
            ldr_state=ldr_state,
            timeout=float(settings.motion_timeout_s),
            previous_devices=current_device_bools,
            temperature=payload.temperature,
            fan_temp_threshold=fan_temp_thresh,
        )

        # Check and expire active overrides
        for dev in current_devices.values():
            if dev.override_active and dev.override_until:
                until_utc = ensure_utc(dev.override_until)
                if ts >= until_utc:
                    dev.override_active = False
                    dev.override_state = None
                    dev.override_until = None

        for r in (1, 2, 3):
            row_payload = getattr(payload, f"row{r}", None)
            row_eval = evaluations[r]

            reported_fan = (
                bool(row_payload.fan)
                if (row_payload and row_payload.fan is not None)
                else None
            )
            fan_reason = (
                f"Below {fan_temp_thresh:.1f}C threshold"
                if (row_eval["active"] and not row_eval["fan_on"])
                else row_eval["status_label"]
            )
            reconcile_hardware_device_auto(
                db=db,
                row_num=r,
                dev_id=f"fan{r}",
                dev_obj=current_devices.get(f"fan{r}"),
                reported_val=reported_fan,
                auto_target_val=reported_fan if reported_fan is not None else row_eval["fan_on"],
                auto_reason=fan_reason,
                source_type="hardware" if reported_fan is not None else "sensor",
                ts=ts,
            )

            reported_light = (
                bool(row_payload.light)
                if (row_payload and row_payload.light is not None)
                else None
            )
            reconcile_hardware_device_auto(
                db=db,
                row_num=r,
                dev_id=f"light{r}",
                dev_obj=current_devices.get(f"light{r}"),
                reported_val=reported_light,
                auto_target_val=reported_light if reported_light is not None else row_eval["light_on"],
                auto_reason=f"{row_eval['status_label']} (LDR: {ldr_state})",
                source_type="hardware" if reported_light is not None else "sensor",
                ts=ts,
            )

    else:
        for r in (1, 2, 3):
            row_payload = getattr(payload, f"row{r}", None)
            if not row_payload:
                continue
            for dev_prefix, raw_state in (("fan", row_payload.fan), ("light", row_payload.light)):
                if raw_state is None:
                    continue
                dev_id = f"{dev_prefix}{r}"
                reconcile_hardware_device_manual(
                    db=db,
                    row_num=r,
                    dev_id=dev_id,
                    dev_obj=current_devices.get(dev_id),
                    reported_state=bool(raw_state),
                    device_label="hardware",
                    ts=ts,
                )

    # 6. Record energy intervals for all active devices during this telemetry tick
    energy_tracker.record_tick(db, ts, "hardware")

    db.commit()
    db.refresh(reading)

    return build_telemetry_sync_response(
        db=db,
        settings=settings,
        current_devices=current_devices,
        reading_id=reading.id,
        ts=ts,
    )


def get_latest_telemetry(db: Session) -> LatestTelemetryResponse:
    """
    Return the most recent sensor reading and current row states.
    Determines connection state: live | stale | offline | simulation | sensor_error.
    Never fabricates missing readings (absent values remain None).
    """
    settings = get_settings(db)
    reading_query = db.query(SensorReading)
    if settings.data_source == "hardware":
        reading_query = reading_query.filter(SensorReading.data_source == "hardware")
    reading = reading_query.order_by(SensorReading.ts.desc(), SensorReading.id.desc()).first()
    now = ensure_utc(utc_now())

    if not reading:
        return LatestTelemetryResponse(
            classroom="Smart Classroom",
            timestamp=None,
            age_s=None,
            state="offline",
            data_source=settings.data_source,
            temperature=None,
            humidity=None,
            ldr=None,
            row1=RowStatusDetail(),
            row2=RowStatusDetail(),
            row3=RowStatusDetail(),
        )

    # Calculate age in seconds (normalize SQLite naive timestamps to UTC)
    reading_ts = ensure_utc(reading.ts)
    age_s = max(0.0, round((now - reading_ts).total_seconds(), 2))

    # Determine connection state
    if reading.data_source == "simulation":
        state = "simulation"
    else:
        # Check physical sensor error boundaries
        is_sensor_error = False
        if reading.temperature is not None and not (-40.0 <= reading.temperature <= 80.0):
            is_sensor_error = True
        if reading.humidity is not None and not (0.0 <= reading.humidity <= 100.0):
            is_sensor_error = True
        if reading.ldr is not None and not (0 <= reading.ldr <= 4095):
            is_sensor_error = True

        if is_sensor_error:
            state = "sensor_error"
        elif age_s > float(settings.stale_threshold_s):
            state = "offline" if age_s > 60.0 else "stale"
        else:
            state = "live"

    # Evaluate rows for details
    row_activities = {ra.row: ra.last_motion_at for ra in db.query(RowActivity).all()}
    devices = {d.device_id: d for d in db.query(DeviceState).all()}
    ldr_state = classify_ldr(reading.ldr, settings.ldr_threshold, settings.ldr_dark_when)

    row_details: Dict[str, RowStatusDetail] = {}
    for r in (1, 2, 3):
        pir_val = getattr(reading, f"pir{r}", None)
        last_motion = row_activities.get(r)
        fan_dev = devices.get(f"fan{r}")
        light_dev = devices.get(f"light{r}")

        eval_res = evaluate_single_row(
            row_id=r,
            now=now,
            last_motion_at=last_motion,
            pir=pir_val,
            ldr_state=ldr_state,
            timeout_s=float(settings.motion_timeout_s),
            previous_fan=fan_dev.state if fan_dev else False,
            previous_light=light_dev.state if light_dev else False,
            temperature=reading.temperature,
            fan_temp_threshold=float(getattr(settings, "fan_temp_threshold", 18.0)),
        )

        row_details[f"row{r}"] = RowStatusDetail(
            pir=pir_val,
            fan=1 if (fan_dev and fan_dev.state) else 0,
            light=1 if (light_dev and light_dev.state) else 0,
            active=eval_res["active"],
            status_label=eval_res["status_label"],
            last_motion_at=eval_res["last_motion_at"],
            seconds_since_motion=round(eval_res["seconds_since_motion"], 1) if eval_res["seconds_since_motion"] is not None else None,
        )

    return LatestTelemetryResponse(
        classroom="Smart Classroom",
        timestamp=reading.ts,
        age_s=age_s,
        state=state,
        data_source=reading.data_source,
        temperature=reading.temperature,
        humidity=reading.humidity,
        ldr=reading.ldr,
        row1=row_details["row1"],
        row2=row_details["row2"],
        row3=row_details["row3"],
    )
