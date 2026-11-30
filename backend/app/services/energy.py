"""
backend/app/services/energy.py
Pure calculation utilities and stateful energy tracking service.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime, timezone, timedelta
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.entities import (
    EnergyRecord,
    DeviceState,
    SensorReading,
    SettingsRow,
    utc_now,
)
from app.schemas.energy import (
    BaselineInfo,
    RowEnergySummary,
    EnergySummaryResponse,
    TempHumidityPoint,
    SavingsPoint,
    EnergyHistoryResponse,
)
from app.services.settings_service import get_settings


def ensure_utc(dt: datetime) -> datetime:
    """Ensure datetime has timezone.utc."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def calculate_kwh(watts: float, hours: float) -> float:
    """
    Calculate energy in kilowatt-hours (kWh).
    Formula: kWh = Watts * hours / 1000.
    Example: 75 W for 2 h = 0.15 kWh.
    """
    if watts < 0 or hours < 0:
        return 0.0
    return round((watts * hours) / 1000.0, 6)


def calculate_cost(kwh: float, tariff: float) -> float:
    """
    Calculate electricity cost in INR.
    Formula: Cost = kWh * tariff.
    Example: 0.15 kWh at 8 INR/kWh = 1.20 INR.
    """
    if kwh < 0 or tariff < 0:
        return 0.0
    return round(kwh * tariff, 2)


def calculate_eligible_hours(
    start_dt: datetime,
    end_dt: datetime,
    eligible_start_hour: int = 8,
    eligible_end_hour: int = 17,
) -> float:
    """
    Calculate elapsed classroom eligible hours (08:00 to 17:00) in interval [start_dt, end_dt].
    Handles multi-day intervals by iterating day by day.
    """
    start = ensure_utc(start_dt)
    end = ensure_utc(end_dt)
    if end <= start:
        return 0.0

    total_seconds = 0.0
    curr = start
    while curr.date() <= end.date():
        day_eligible_start = curr.replace(hour=eligible_start_hour, minute=0, second=0, microsecond=0)
        day_eligible_end = curr.replace(hour=eligible_end_hour, minute=0, second=0, microsecond=0)

        window_start = max(start, day_eligible_start)
        window_end = min(end, day_eligible_end)

        if window_end > window_start:
            total_seconds += (window_end - window_start).total_seconds()

        # Advance to start of next day
        next_day = curr.date() + timedelta(days=1)
        curr = datetime(next_day.year, next_day.month, next_day.day, 0, 0, 0, tzinfo=timezone.utc)

    return total_seconds / 3600.0


class EnergyTracker:
    def __init__(self) -> None:
        # Maps device_id -> last_timestamp_evaluated
        self.device_last_ts: Dict[str, datetime] = {}

    def reset_state(self) -> None:
        """Clear active in-memory timestamp tracking."""
        self.device_last_ts.clear()

    def get_device_wattage(self, settings: SettingsRow, device_id: str) -> float:
        """Retrieve configured wattage for a specific device."""
        wattage_map = {
            "fan1": settings.fan1_w,
            "fan2": settings.fan2_w,
            "fan3": settings.fan3_w,
            "light1": settings.light1_w,
            "light2": settings.light2_w,
            "light3": settings.light3_w,
        }
        return float(wattage_map.get(device_id, 0.0))

    def record_interval(
        self,
        db: Session,
        device_id: str,
        ts_start: datetime,
        ts_end: datetime,
        watts: float,
        data_source: str = "simulation",
    ) -> Optional[EnergyRecord]:
        """Directly insert an EnergyRecord for a completed device interval."""
        start = ensure_utc(ts_start)
        end = ensure_utc(ts_end)
        dt_s = (end - start).total_seconds()
        if dt_s <= 0 or watts <= 0:
            return None

        hours = dt_s / 3600.0
        kwh = calculate_kwh(watts, hours)

        record = EnergyRecord(
            ts_start=start,
            ts_end=end,
            device_id=device_id,
            watts=watts,
            kwh=kwh,
            data_source=data_source,
        )
        db.add(record)
        return record

    def record_tick(
        self,
        db: Session,
        now: Optional[datetime] = None,
        data_source: str = "simulation",
    ) -> List[EnergyRecord]:
        """
        Evaluate active devices and record energy intervals.
        Called on every 1-second simulation tick or incoming hardware telemetry.
        """
        ts = ensure_utc(now or utc_now())
        settings = get_settings(db)
        devices = db.query(DeviceState).all()
        created_records: List[EnergyRecord] = []

        for dev in devices:
            dev_id = dev.device_id
            watts = self.get_device_wattage(settings, dev_id)

            if dev.state:  # Device is ON
                if dev_id in self.device_last_ts:
                    last_ts = self.device_last_ts[dev_id]
                    dt_s = (ts - last_ts).total_seconds()
                    if dt_s < 0:
                        continue  # Ignore out-of-order past timestamp; never rewind last_ts
                    # Cap single interval to 300s (5 minutes) to protect against offline leaps
                    if 0 < dt_s <= 300.0:
                        rec = self.record_interval(
                            db=db,
                            device_id=dev_id,
                            ts_start=last_ts,
                            ts_end=ts,
                            watts=watts,
                            data_source=data_source,
                        )
                        if rec:
                            created_records.append(rec)
                    if dt_s > 0:
                        self.device_last_ts[dev_id] = ts
                else:
                    # Device just turned ON or tracker first encountered it
                    self.device_last_ts[dev_id] = ts
            else:  # Device is OFF
                if dev_id in self.device_last_ts:
                    last_ts = self.device_last_ts[dev_id]
                    dt_s = (ts - last_ts).total_seconds()
                    if dt_s < 0:
                        continue
                    # Device just transitioned from ON -> OFF: close final interval
                    self.device_last_ts.pop(dev_id, None)
                    if 0 < dt_s <= 300.0:
                        rec = self.record_interval(
                            db=db,
                            device_id=dev_id,
                            ts_start=last_ts,
                            ts_end=ts,
                            watts=watts,
                            data_source=data_source,
                        )
                        if rec:
                            created_records.append(rec)

        db.flush()
        return created_records

    def get_summary(self, db: Session, now: Optional[datetime] = None) -> EnergySummaryResponse:
        """
        Generate energy summary response (GET /api/energy/summary).
        """
        ts = ensure_utc(now or utc_now())
        settings = get_settings(db)
        devices = db.query(DeviceState).all()

        # 1. Current power draw in Watts
        current_power_w = 0.0
        row_power_w = {1: 0.0, 2: 0.0, 3: 0.0}
        for dev in devices:
            if dev.state:
                w = self.get_device_wattage(settings, dev.device_id)
                current_power_w += w
                if "1" in dev.device_id:
                    row_power_w[1] += w
                elif "2" in dev.device_id:
                    row_power_w[2] += w
                elif "3" in dev.device_id:
                    row_power_w[3] += w

        # 2. Query today's EnergyRecords
        start_of_today = ts.replace(hour=0, minute=0, second=0, microsecond=0)
        records_today = (
            db.query(EnergyRecord)
            .filter(EnergyRecord.ts_end >= start_of_today)
            .all()
        )

        today_kwh = sum(r.kwh for r in records_today)
        fan_kwh = sum(r.kwh for r in records_today if r.device_id.startswith("fan"))
        light_kwh = sum(r.kwh for r in records_today if r.device_id.startswith("light"))
        cost_inr = calculate_cost(today_kwh, settings.tariff)

        # 3. Per-row breakdowns
        per_row: Dict[str, RowEnergySummary] = {}
        for r in (1, 2, 3):
            r_fan = sum(rec.kwh for rec in records_today if rec.device_id == f"fan{r}")
            r_light = sum(rec.kwh for rec in records_today if rec.device_id == f"light{r}")
            r_kwh = r_fan + r_light
            per_row[f"row{r}"] = RowEnergySummary(
                row=r,
                power_w=round(row_power_w[r], 1),
                today_kwh=round(r_kwh, 4),
                cost_inr=calculate_cost(r_kwh, settings.tariff),
                fan_kwh=round(r_fan, 4),
                light_kwh=round(r_light, 4),
            )

        # 4. Baseline and Savings
        total_baseline_w = (
            settings.fan1_w + settings.fan2_w + settings.fan3_w +
            settings.light1_w + settings.light2_w + settings.light3_w
        )
        eligible_hours_today = calculate_eligible_hours(start_of_today, ts)
        today_baseline_kwh = round((total_baseline_w * eligible_hours_today) / 1000.0, 4)
        saved_kwh = max(0.0, round(today_baseline_kwh - today_kwh, 4))

        return EnergySummaryResponse(
            current_power_w=round(current_power_w, 1),
            today_kwh=round(today_kwh, 4),
            saved_kwh=saved_kwh,
            cost_inr=cost_inr,
            fan_kwh=round(fan_kwh, 4),
            light_kwh=round(light_kwh, 4),
            per_row=per_row,
            baseline=BaselineInfo(
                definition="All 6 devices ON during eligible hours (08:00-17:00)",
                eligible_hours="08:00 - 17:00",
                total_power_w=round(total_baseline_w, 1),
                today_baseline_kwh=today_baseline_kwh,
            ),
            is_estimate=True,
        )

    def get_history(
        self,
        db: Session,
        range_type: Optional[str] = "today",
        now: Optional[datetime] = None,
    ) -> EnergyHistoryResponse:
        """
        Generate time-bucketed energy history (GET /api/energy/history?range=hour|today|7d|30d).
        Empty or invalid range returns empty arrays.
        """
        if not range_type or range_type not in ("hour", "today", "7d", "30d"):
            return EnergyHistoryResponse(
                range=range_type or "",
                buckets=[],
                per_row_series={"row1": [], "row2": [], "row3": []},
                temp_humidity_series=[],
                savings_series=[],
            )

        ts = ensure_utc(now or utc_now())
        settings = get_settings(db)
        total_baseline_w = (
            settings.fan1_w + settings.fan2_w + settings.fan3_w +
            settings.light1_w + settings.light2_w + settings.light3_w
        )

        bucket_intervals: List[Tuple[str, datetime, datetime]] = []

        if range_type == "hour":
            # 12 buckets of 5 minutes across the past 60 minutes
            start_time = ts - timedelta(minutes=60)
            for i in range(12):
                b_start = start_time + timedelta(minutes=i * 5)
                b_end = b_start + timedelta(minutes=5)
                label = b_end.strftime("%H:%M")
                bucket_intervals.append((label, b_start, b_end))

        elif range_type == "today":
            # 24 hourly buckets for today: 00:00 to 23:59
            start_of_day = ts.replace(hour=0, minute=0, second=0, microsecond=0)
            for h in range(24):
                b_start = start_of_day + timedelta(hours=h)
                b_end = b_start + timedelta(hours=1)
                label = f"{h:02d}:00"
                bucket_intervals.append((label, b_start, b_end))

        elif range_type == "7d":
            # Past 7 daily buckets
            start_date = (ts - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
            for d in range(7):
                b_start = start_date + timedelta(days=d)
                b_end = b_start + timedelta(days=1)
                label = b_start.strftime("%Y-%m-%d")
                bucket_intervals.append((label, b_start, b_end))

        elif range_type == "30d":
            # Past 30 daily buckets
            start_date = (ts - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)
            for d in range(30):
                b_start = start_date + timedelta(days=d)
                b_end = b_start + timedelta(days=1)
                label = b_start.strftime("%Y-%m-%d")
                bucket_intervals.append((label, b_start, b_end))

        # Query all records covering the whole requested time window
        window_start = bucket_intervals[0][1]
        window_end = bucket_intervals[-1][2]

        all_records = (
            db.query(EnergyRecord)
            .filter(EnergyRecord.ts_end >= window_start, EnergyRecord.ts_start <= window_end)
            .all()
        )
        all_readings = (
            db.query(SensorReading)
            .filter(
                SensorReading.data_source == settings.data_source,
                SensorReading.ts >= window_start,
                SensorReading.ts <= window_end,
            )
            .all()
        )

        buckets: List[str] = []
        per_row_series: Dict[str, List[float]] = {"row1": [], "row2": [], "row3": []}
        temp_humidity_series: List[TempHumidityPoint] = []
        savings_series: List[SavingsPoint] = []

        for label, b_start, b_end in bucket_intervals:
            buckets.append(label)

            # Filter records in bucket
            bucket_records = [
                r for r in all_records
                if ensure_utc(r.ts_end) > b_start and ensure_utc(r.ts_start) < b_end
            ]

            # Row kWh in this bucket
            r1_kwh = sum(r.kwh for r in bucket_records if r.device_id in ("fan1", "light1"))
            r2_kwh = sum(r.kwh for r in bucket_records if r.device_id in ("fan2", "light2"))
            r3_kwh = sum(r.kwh for r in bucket_records if r.device_id in ("fan3", "light3"))

            per_row_series["row1"].append(round(r1_kwh, 4))
            per_row_series["row2"].append(round(r2_kwh, 4))
            per_row_series["row3"].append(round(r3_kwh, 4))

            # Temperature / humidity in this bucket
            bucket_readings = [
                s for s in all_readings
                if b_start <= ensure_utc(s.ts) < b_end
            ]
            temps = [s.temperature for s in bucket_readings if s.temperature is not None]
            humids = [s.humidity for s in bucket_readings if s.humidity is not None]

            avg_temp = round(sum(temps) / len(temps), 1) if temps else None
            avg_humid = round(sum(humids) / len(humids), 1) if humids else None

            temp_humidity_series.append(
                TempHumidityPoint(
                    bucket=label,
                    temperature=avg_temp,
                    humidity=avg_humid,
                )
            )

            # Savings in this bucket
            eligible_h = calculate_eligible_hours(b_start, b_end)
            baseline_kwh = round((total_baseline_w * eligible_h) / 1000.0, 4)
            actual_kwh = round(r1_kwh + r2_kwh + r3_kwh, 4)
            saved_kwh = max(0.0, round(baseline_kwh - actual_kwh, 4))

            savings_series.append(
                SavingsPoint(
                    bucket=label,
                    actual_kwh=actual_kwh,
                    baseline_kwh=baseline_kwh,
                    saved_kwh=saved_kwh,
                )
            )

        return EnergyHistoryResponse(
            range=range_type,
            buckets=buckets,
            per_row_series=per_row_series,
            temp_humidity_series=temp_humidity_series,
            savings_series=savings_series,
        )

    def reset_energy(self, db: Session) -> int:
        """Clear all EnergyRecord rows from database and reset in-memory tracker."""
        deleted_count = db.query(EnergyRecord).delete()
        self.reset_state()
        db.commit()
        return deleted_count


# Global singleton tracker instance
energy_tracker = EnergyTracker()

