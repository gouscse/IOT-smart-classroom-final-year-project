"""
backend/app/api/v1_devices.py
Compatibility REST API endpoints matching the Kishkinda University ESP32 slide firmware:
  - GET  /api/v1/devices/{device_id}/commands
  - POST /api/v1/devices/{device_id}/telemetry
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Path, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.entities import (
    CommandLog,
    DeviceState,
    RowActivity,
    SensorReading,
    utc_now,
)
from app.schemas.telemetry import RowTelemetry, TelemetryPayload
from app.services.device_service import expire_active_overrides, expire_stale_commands
from app.services.energy import energy_tracker, ensure_utc
from app.services.esp32_service import update_esp32_registry
from app.services.settings_service import get_settings
from app.services.telemetry_service import (
    extract_client_ip,
    get_latest_hardware_reading,
    is_stale_hardware_telemetry,
    reconcile_hardware_device_auto,
    reconcile_hardware_device_manual,
    switch_to_hardware_source,
)

router = APIRouter(prefix="/v1/devices", tags=["esp32-v1"])


class V1CommandsResponse(BaseModel):
    mode: str = Field(description="'auto' or 'manual'")
    fans: List[bool] = Field(description="[fan1, fan2, fan3] target states")
    lights: List[bool] = Field(description="[light1, light2, light3] target states")
    fan_overrides: List[Optional[bool]] = Field(
        default_factory=lambda: [None, None, None],
        description="Optional per-fan overrides when mode is 'auto'",
    )
    light_overrides: List[Optional[bool]] = Field(
        default_factory=lambda: [None, None, None],
        description="Optional per-light overrides when mode is 'auto'",
    )
    fan_temp_min_c: float = Field(18.0, description="Configured minimum temperature (°C) for auto fan ON")
    ldr_threshold: int = Field(2000, description="Configured 12-bit LDR darkness threshold (0-4095)")
    ldr_dark_when: str = Field("below", description="'below' or 'above'")
    motion_timeout_s: int = Field(10, description="Configured inactivity hold timeout (s) for simulator / sensors API")


class V1TelemetryPayload(BaseModel):
    mode: Optional[str] = "auto"
    temperature: Optional[float] = Field(None, ge=-40.0, le=80.0)
    humidity: Optional[float] = Field(None, ge=0.0, le=100.0)
    ldr: Optional[int] = Field(None, ge=0, le=4095)
    warmup_done: Optional[bool] = True
    pir: Optional[List[bool]] = None
    fans: Optional[List[bool]] = None
    lights: Optional[List[bool]] = None
    fw_version: Optional[str] = "1.1.0-slide"
    wifi_rssi: Optional[int] = None
    wifi_ssid: Optional[str] = None
    timestamp: Optional[datetime] = None

    @field_validator("timestamp")
    @classmethod
    def check_not_in_future(cls, v: Optional[datetime]) -> Optional[datetime]:
        if v is not None:
            now = datetime.now(timezone.utc)
            val_tz = v if v.tzinfo is not None else v.replace(tzinfo=timezone.utc)
            if val_tz > now + timedelta(seconds=60):
                raise ValueError("Timestamp cannot be more than 60 seconds in the future")
        return v


class V1TelemetryResponse(BaseModel):
    status: str = "ok"
    device_id: str
    reading_id: int
    data_source: str = "hardware"
    mode: str = "auto"


@router.get(
    "/{device_id}/commands",
    response_model=V1CommandsResponse,
    summary="Poll operating mode and output states for ESP32",
)
def get_v1_device_commands(
    device_id: str = Path(..., description="ESP32 device ID (e.g. classroom-esp32-01)"),
    db: Session = Depends(get_db),
) -> V1CommandsResponse:
    ts = utc_now()
    expire_stale_commands(db, ts)
    expire_active_overrides(db, ts)

    settings = get_settings(db)
    devices: Dict[str, DeviceState] = {
        d.device_id: d for d in db.query(DeviceState).all()
    }

    # Overlay active pending hardware commands onto current device states so the ESP32
    # receives requested manual toggles before telemetry confirms them.
    desired_map: Dict[str, bool] = {
        d_id: bool(dev.state) for d_id, dev in devices.items()
    }
    pending_cmds = (
        db.query(CommandLog)
        .filter(CommandLog.status == "pending")
        .order_by(CommandLog.ts.asc(), CommandLog.id.asc())
        .all()
    )
    for cmd in pending_cmds:
        desired_map[cmd.device_id] = bool(cmd.requested_state)

    fans = [desired_map.get(f"fan{r}", False) for r in (1, 2, 3)]
    lights = [desired_map.get(f"light{r}", False) for r in (1, 2, 3)]

    fan_overrides: List[Optional[bool]] = []
    light_overrides: List[Optional[bool]] = []
    for r in (1, 2, 3):
        f_dev = devices.get(f"fan{r}")
        l_dev = devices.get(f"light{r}")
        fan_overrides.append(
            bool(f_dev.override_state) if (f_dev and f_dev.override_active and f_dev.override_state is not None) else None
        )
        light_overrides.append(
            bool(l_dev.override_state) if (l_dev and l_dev.override_active and l_dev.override_state is not None) else None
        )

    # If global mode is manual OR all 6 outputs have active overrides (e.g. All OFF),
    # command the ESP32 into manual mode so even unmodified slide firmware follows All OFF.
    all_overridden = len(devices) == 6 and all(d.override_active for d in devices.values())
    if settings.mode == "manual":
        effective_mode = "manual"
    elif all_overridden:
        effective_mode = "manual"
        fans = [bool(devices[f"fan{r}"].override_state) for r in (1, 2, 3)]
        lights = [bool(devices[f"light{r}"].override_state) for r in (1, 2, 3)]
    else:
        effective_mode = "auto"

    return V1CommandsResponse(
        mode=effective_mode,
        fans=fans,
        lights=lights,
        fan_overrides=fan_overrides,
        light_overrides=light_overrides,
        fan_temp_min_c=float(getattr(settings, "fan_temp_threshold", 18.0)),
        ldr_threshold=int(settings.ldr_threshold),
        ldr_dark_when=settings.ldr_dark_when,
        motion_timeout_s=int(settings.motion_timeout_s),
    )


@router.post(
    "/{device_id}/telemetry",
    response_model=V1TelemetryResponse,
    summary="Ingest ESP32 array-format telemetry",
)
def post_v1_device_telemetry(
    payload: V1TelemetryPayload,
    request: Request,
    device_id: str = Path(..., description="ESP32 device ID (e.g. classroom-esp32-01)"),
    db: Session = Depends(get_db),
) -> V1TelemetryResponse:
    ts = ensure_utc(payload.timestamp or utc_now())
    client_ip = extract_client_ip(request)
    settings = get_settings(db)

    if payload.timestamp is not None and is_stale_hardware_telemetry(db, ts):
        latest_hw = get_latest_hardware_reading(db)
        return V1TelemetryResponse(
            status="ignored_stale",
            device_id=device_id,
            reading_id=latest_hw.id if latest_hw else 0,
            data_source="hardware",
            mode="manual" if settings.mode == "manual" else "auto",
        )

    pir_arr = payload.pir if (payload.pir and len(payload.pir) >= 3) else [False, False, False]
    fan_arr = payload.fans if (payload.fans and len(payload.fans) >= 3) else [False, False, False]
    light_arr = payload.lights if (payload.lights and len(payload.lights) >= 3) else [False, False, False]

    # Guard against warm-up sentinel ldr=0 when DHT22 hasn't produced a reading yet
    effective_ldr = payload.ldr
    if payload.warmup_done is False and effective_ldr == 0 and payload.temperature is None:
        effective_ldr = None

    # 1. Persist raw SensorReading
    reading = SensorReading(
        ts=ts,
        data_source="hardware",
        temperature=payload.temperature,
        humidity=payload.humidity,
        ldr=effective_ldr,
        pir1=1 if pir_arr[0] else 0,
        pir2=1 if pir_arr[1] else 0,
        pir3=1 if pir_arr[2] else 0,
    )
    db.add(reading)

    # 2. Register/update ESP32 device entry
    compat_payload = TelemetryPayload(
        classroom="Smart Classroom of Kishkinda University",
        temperature=payload.temperature,
        humidity=payload.humidity,
        ldr=effective_ldr,
        device_id=device_id,
        fw_version=payload.fw_version or "1.1.0-slide",
        wifi_rssi=payload.wifi_rssi,
        wifi_ssid=payload.wifi_ssid,
        row1=RowTelemetry(pir=1 if pir_arr[0] else 0, fan=1 if fan_arr[0] else 0, light=1 if light_arr[0] else 0),
        row2=RowTelemetry(pir=1 if pir_arr[1] else 0, fan=1 if fan_arr[1] else 0, light=1 if light_arr[1] else 0),
        row3=RowTelemetry(pir=1 if pir_arr[2] else 0, fan=1 if fan_arr[2] else 0, light=1 if light_arr[2] else 0),
    )
    update_esp32_registry(db, compat_payload, client_ip, ts)

    # 3. Switch active data source to hardware if currently simulation
    settings = switch_to_hardware_source(
        db, ts, f"Active data source transitioned to hardware via {device_id}."
    )

    # 4. Update RowActivity (slide rule: PIR goes LOW -> outputs go OFF immediately)
    for r in (1, 2, 3):
        idx = r - 1
        row_act = db.query(RowActivity).filter(RowActivity.row == r).first()
        if pir_arr[idx]:
            if not row_act:
                db.add(RowActivity(row=r, last_motion_at=ts))
            else:
                row_act.last_motion_at = ts
        elif (
            settings.mode == "automatic"
            and payload.warmup_done is not False
            and not fan_arr[idx]
            and not light_arr[idx]
            and row_act is not None
            and row_act.last_motion_at is not None
        ):
            row_act.last_motion_at = None

    db.flush()

    current_devices: Dict[str, DeviceState] = {
        d.device_id: d for d in db.query(DeviceState).all()
    }

    if settings.mode == "automatic":
        expire_active_overrides(db, ts)
        for r in (1, 2, 3):
            idx = r - 1
            for dev_prefix, reported_val in (("fan", bool(fan_arr[idx])), ("light", bool(light_arr[idx]))):
                dev_id = f"{dev_prefix}{r}"
                reconcile_hardware_device_auto(
                    db=db,
                    row_num=r,
                    dev_id=dev_id,
                    dev_obj=current_devices.get(dev_id),
                    reported_val=reported_val,
                    auto_target_val=reported_val,
                    auto_reason="ESP32 automatic rule" if reported_val else "Motion ended / threshold OFF",
                    source_type="hardware",
                    ts=ts,
                )
    else:
        for r in (1, 2, 3):
            idx = r - 1
            for dev_prefix, reported_val in (("fan", bool(fan_arr[idx])), ("light", bool(light_arr[idx]))):
                dev_id = f"{dev_prefix}{r}"
                reconcile_hardware_device_manual(
                    db=db,
                    row_num=r,
                    dev_id=dev_id,
                    dev_obj=current_devices.get(dev_id),
                    reported_state=reported_val,
                    device_label=device_id,
                    ts=ts,
                )

    energy_tracker.record_tick(db, ts, "hardware")
    db.commit()
    db.refresh(reading)

    return V1TelemetryResponse(
        status="ok",
        device_id=device_id,
        reading_id=reading.id,
        data_source="hardware",
        mode="manual" if settings.mode == "manual" else "auto",
    )
