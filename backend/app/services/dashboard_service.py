"""
backend/app/services/dashboard_service.py
Service for assembling the consolidated Dashboard response (GET /api/dashboard).
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime, timezone, timedelta
from typing import Dict, List, Optional
from sqlalchemy.orm import Session

from app.models.entities import (
    SensorReading,
    DeviceState,
    RowActivity,
    EnergyRecord,
    utc_now,
)
from app.schemas.dashboard import (
    ConnectionStatus,
    DashboardMetrics,
    DashboardRowStatus,
    LdrStatus,
    PowerPoint,
    DashboardResponse,
)
from app.services.settings_service import get_settings
from app.services.control_engine import classify_ldr
from app.services.energy import energy_tracker, ensure_utc
from app.services.simulation import simulation_engine
from app.services.esp32_service import get_esp32_status


def get_dashboard_data(db: Session, now: Optional[datetime] = None) -> DashboardResponse:
    """
    Assemble the complete real-time dashboard payload in a single optimized query set.
    """
    ts = ensure_utc(now or utc_now())
    settings = get_settings(db)
    energy_summary = energy_tracker.get_summary(db, now=ts)
    devices = {d.device_id: d for d in db.query(DeviceState).all()}
    activities = {ra.row: ra.last_motion_at for ra in db.query(RowActivity).all()}
    reading_query = db.query(SensorReading)
    if settings.data_source == "hardware":
        reading_query = reading_query.filter(SensorReading.data_source == "hardware")
    latest_reading = reading_query.order_by(SensorReading.ts.desc(), SensorReading.id.desc()).first()

    # 1. Connection status & state
    age_s = None
    last_update = None
    if latest_reading:
        reading_ts = ensure_utc(latest_reading.ts)
        last_update = reading_ts
        age_s = max(0.0, round((ts - reading_ts).total_seconds(), 2))

    if settings.data_source == "simulation":
        state = "simulation"
        esp32_status = "disconnected" if simulation_engine.esp32_disconnected else "connected"
    else:
        # Hardware connection determination
        if not latest_reading:
            state = "offline"
            esp32_status = "disconnected"
        else:
            # Check sensor bounds
            is_sensor_error = False
            if latest_reading.temperature is not None and not (-40.0 <= latest_reading.temperature <= 80.0):
                is_sensor_error = True
            if latest_reading.humidity is not None and not (0.0 <= latest_reading.humidity <= 100.0):
                is_sensor_error = True
            if latest_reading.ldr is not None and not (0 <= latest_reading.ldr <= 4095):
                is_sensor_error = True

            if is_sensor_error:
                state = "sensor_error"
                esp32_status = "connected"
            elif age_s is not None and age_s > float(settings.stale_threshold_s):
                state = "offline" if age_s > 60.0 else "stale"
                esp32_status = "disconnected" if age_s > 60.0 else "connected"
            else:
                state = "live"
                esp32_status = "connected"

    esp32_details = get_esp32_status(db, ts)

    connection = ConnectionStatus(
        backend="ok",
        esp32=esp32_status,
        data_source=settings.data_source,
        last_update=last_update,
        state=state,
        esp32_details=esp32_details,
    )

    # 2. Per-row status computation
    timeout_s = float(settings.motion_timeout_s)
    per_row: Dict[str, DashboardRowStatus] = {}
    active_rows_count = 0

    for r in (1, 2, 3):
        last_motion = activities.get(r)
        pir_val = None
        if latest_reading:
            pir_val = getattr(latest_reading, f"pir{r}", None)

        fan_dev = devices.get(f"fan{r}")
        light_dev = devices.get(f"light{r}")
        fan_state = fan_dev.state if fan_dev else False
        light_state = light_dev.state if light_dev else False

        seconds_remaining = 0.0
        is_active = False

        if pir_val == 1:
            is_active = True
            if last_motion:
                lm_utc = ensure_utc(last_motion)
                elapsed = max(0.0, (ts - lm_utc).total_seconds())
                seconds_remaining = max(0.0, round(timeout_s - elapsed, 1))
            else:
                seconds_remaining = timeout_s
            active_rows_count += 1
        elif last_motion:
            lm_utc = ensure_utc(last_motion)
            elapsed = (ts - lm_utc).total_seconds()
            if elapsed < timeout_s:
                is_active = True
                seconds_remaining = max(0.0, round(timeout_s - elapsed, 1))
                active_rows_count += 1

        if is_active:
            status_label = "Motion detected" if pir_val == 1 else "Active row"
        else:
            status_label = "No recent motion"

        per_row[f"row{r}"] = DashboardRowStatus(
            row=r,
            pir=pir_val,
            active=is_active,
            fan=fan_state,
            light=light_state,
            last_motion_at=ensure_utc(last_motion) if last_motion else None,
            seconds_remaining=seconds_remaining,
            status_label=status_label,
        )

    # 3. Ambient LDR classification
    ldr_val = latest_reading.ldr if latest_reading else None
    ldr_class = classify_ldr(ldr_val, settings.ldr_threshold, settings.ldr_dark_when)
    ldr_status = LdrStatus(
        value=ldr_val,
        classification=ldr_class,
    )

    # 4. Device count metrics
    fans_on = sum(1 for d in devices.values() if d.device_id.startswith("fan") and d.state)
    lights_on = sum(1 for d in devices.values() if d.device_id.startswith("light") and d.state)

    metrics = DashboardMetrics(
        active_rows=active_rows_count,
        fans_on=fans_on,
        lights_on=lights_on,
        temperature=latest_reading.temperature if latest_reading else None,
        humidity=latest_reading.humidity if latest_reading else None,
        current_power_w=energy_summary.current_power_w,
        today_kwh=energy_summary.today_kwh,
        saved_kwh=energy_summary.saved_kwh,
        cost_inr=energy_summary.cost_inr,
        is_estimate=True,
    )

    # 5. 1-Hour historical power series (12 x 5-minute buckets)
    window_start = ts - timedelta(minutes=60)
    energy_records_1h = (
        db.query(EnergyRecord)
        .filter(EnergyRecord.ts_end >= window_start, EnergyRecord.ts_start <= ts)
        .all()
    )

    power_series_1h: List[PowerPoint] = []
    for i in range(12):
        b_start = window_start + timedelta(minutes=i * 5)
        b_end = b_start + timedelta(minutes=5)
        label = b_end.strftime("%H:%M")

        bucket_recs = [
            r for r in energy_records_1h
            if ensure_utc(r.ts_end) > b_start and ensure_utc(r.ts_start) < b_end
        ]
        b_kwh = sum(r.kwh for r in bucket_recs)
        # Power in Watts = kWh * 1000 / (hours in bucket: 5/60 = 1/12) -> kWh * 12000
        b_power = (b_kwh * 12000.0)

        # For the latest bucket (right now), if power is 0 but devices are currently ON, show current power
        if i == 11 and b_power == 0.0 and energy_summary.current_power_w > 0:
            b_power = energy_summary.current_power_w

        power_series_1h.append(
            PowerPoint(
                timestamp=label,
                power_w=round(b_power, 1),
                kwh=round(b_kwh, 4),
            )
        )

    return DashboardResponse(
        connection=connection,
        mode=settings.mode,
        metrics=metrics,
        per_row=per_row,
        ldr=ldr_status,
        power_series_1h=power_series_1h,
    )
