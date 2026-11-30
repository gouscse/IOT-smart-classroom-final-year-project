"""
Simulation engine for virtual classroom environment.
Ticks every 1s when data_source="simulation".
Produces smooth sensor drift, simulates motion, evaluates automatic rules,
respects manual overrides, and supports testable scenario triggers.
"""
from __future__ import annotations

import asyncio
import logging
import math
import random
from datetime import datetime, timezone
from typing import Optional, Set, Dict
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.entities import (
    SensorReading,
    DeviceState,
    RowActivity,
    StateEvent,
    EventLog,
    utc_now,
)
from app.schemas.simulation import ScenarioAction, ScenarioResponse
from app.services.settings_service import get_settings
from app.services.control_engine import classify_ldr, evaluate_rows
from app.services.energy import energy_tracker, ensure_utc
from app.config import settings as app_config

logger = logging.getLogger("smart_classroom.simulation")


class SimulationEngine:
    def __init__(self) -> None:
        self.is_running: bool = False
        self.task: Optional[asyncio.Task] = None
        self.esp32_disconnected: bool = False
        self.auto_resume_allowed: bool = False
        self.ldr_override: Optional[str] = None  # None | "dark" | "bright"
        self.motion_triggers: Set[int] = set()
        self.tick_count: int = 0
        self.base_temp: float = 27.2
        self.base_humidity: float = 60.5

    def reset(self) -> None:
        """Reset simulation state to defaults."""
        self.esp32_disconnected = False
        self.auto_resume_allowed = False
        self.ldr_override = None
        self.motion_triggers.clear()
        self.tick_count = 0
        self.base_temp = 27.2
        self.base_humidity = 60.5
        energy_tracker.reset_state()

    def step_simulation(self, db: Session, now: Optional[datetime] = None) -> Optional[SensorReading]:
        """
        Execute a single simulation tick:
        1. Checks data_source == "simulation".
        2. If esp32_disconnected, skips generating data.
        3. Computes drifted temp/humidity/LDR and motion.
        4. Saves SensorReading with data_source="simulation".
        5. Updates RowActivity and evaluates device rules respecting manual overrides.
        """
        settings = get_settings(db)
        if settings.data_source != "simulation":
            # Only auto-resume simulation if hardware previously auto-preempted an active simulation
            if app_config.default_data_mode == "simulation" and self.auto_resume_allowed:
                latest_hw = (
                    db.query(SensorReading)
                    .filter(SensorReading.data_source == "hardware")
                    .order_by(SensorReading.id.desc())
                    .first()
                )
                ts_check = now or utc_now()
                if latest_hw:
                    age_s = (ensure_utc(ts_check) - ensure_utc(latest_hw.ts)).total_seconds()
                    if age_s > 60.0:
                        settings.data_source = "simulation"
                        db.add(EventLog(
                            ts=ts_check,
                            type="system",
                            row=None,
                            message="Hardware telemetry stream offline (>60s); resumed simulation mode.",
                            data_source="simulation",
                        ))
                        db.commit()
                        logger.info("Hardware telemetry stream offline (>60s); resumed simulation mode.")
                    else:
                        return None
                else:
                    return None
            else:
                return None

        if self.esp32_disconnected:
            # ESP32 is simulated as disconnected; do not produce fresh readings
            return None

        ts = now or utc_now()
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)

        self.tick_count += 1

        # 1. Smooth sensor value drift
        temperature = round(
            self.base_temp + 0.8 * math.sin(self.tick_count * 0.05) + random.uniform(-0.05, 0.05),
            1,
        )
        humidity = round(
            self.base_humidity + 1.5 * math.cos(self.tick_count * 0.04) + random.uniform(-0.1, 0.1),
            1,
        )

        if self.ldr_override == "dark":
            ldr = 1450 + random.randint(-20, 20)
        elif self.ldr_override == "bright":
            ldr = 2650 + random.randint(-30, 30)
        else:
            ldr = 2450 + int(150 * math.sin(self.tick_count * 0.03)) + random.randint(-15, 15)
        ldr = max(0, min(4095, ldr))

        # 2. Per-row PIR motion simulation
        pir_by_row: Dict[int, int] = {}
        for r in (1, 2, 3):
            if r in self.motion_triggers:
                pir_by_row[r] = 1
                self.motion_triggers.remove(r)
            else:
                pir_by_row[r] = 0

        # 3. Persist SensorReading
        reading = SensorReading(
            ts=ts,
            data_source="simulation",
            temperature=temperature,
            humidity=humidity,
            ldr=ldr,
            pir1=pir_by_row[1],
            pir2=pir_by_row[2],
            pir3=pir_by_row[3],
        )
        db.add(reading)

        # 4. Update RowActivity for rows detecting motion
        for r in (1, 2, 3):
            if pir_by_row[r] == 1:
                row_act = db.query(RowActivity).filter(RowActivity.row == r).first()
                if not row_act:
                    row_act = RowActivity(row=r, last_motion_at=ts)
                    db.add(row_act)
                else:
                    row_act.last_motion_at = ts

        db.flush()

        # 5. Evaluate control engine rules
        row_activities = {ra.row: ra.last_motion_at for ra in db.query(RowActivity).all()}
        current_devices: Dict[str, DeviceState] = {
            d.device_id: d for d in db.query(DeviceState).all()
        }
        current_device_bools = {k: v.state for k, v in current_devices.items()}
        ldr_state = classify_ldr(ldr, settings.ldr_threshold, settings.ldr_dark_when)

        if settings.mode == "automatic":
            evaluations = evaluate_rows(
                now=ts,
                last_motion_by_row=row_activities,
                pir_by_row=pir_by_row,
                ldr_state=ldr_state,
                timeout=float(settings.motion_timeout_s),
                previous_devices=current_device_bools,
                temperature=temperature,
                fan_temp_threshold=float(getattr(settings, "fan_temp_threshold", 18.0)),
            )

            # Check and expire any active overrides that reached their expiry time
            for dev in current_devices.values():
                if dev.override_active and dev.override_until:
                    until_utc = ensure_utc(dev.override_until)
                    if ts >= until_utc:
                        dev.override_active = False
                        dev.override_state = None
                        dev.override_until = None
                        row_num = int(dev.device_id.replace("fan", "").replace("light", ""))
                        db.add(EventLog(
                            ts=ts,
                            type="device_override_expired",
                            row=row_num,
                            message=f"Override on {dev.device_id} expired; returned to automatic control.",
                            data_source="simulation",
                        ))

            for r in (1, 2, 3):
                row_eval = evaluations[r]

                # Fan device
                fan_dev = current_devices.get(f"fan{r}")
                if fan_dev:
                    if fan_dev.override_active:
                        target_fan = fan_dev.override_state
                    elif fan_dev.mode == "manual":
                        target_fan = fan_dev.state
                    else:
                        target_fan = row_eval["fan_on"]

                    if fan_dev.state != target_fan:
                        fan_dev.state = target_fan
                        fan_dev.updated_at = ts
                        fan_dev.source = "simulation"
                        fan_dev.confirmed = True
                        reason = "Remote override" if fan_dev.override_active else row_eval["status_label"]
                        db.add(StateEvent(
                            ts=ts,
                            device_id=f"fan{r}",
                            new_state=target_fan,
                            reason=reason,
                            data_source="simulation",
                        ))
                        db.add(EventLog(
                            ts=ts,
                            type="device_state_change",
                            row=r,
                            message=f"fan{r} turned {'ON' if target_fan else 'OFF'} ({reason})",
                            data_source="simulation",
                        ))
                    else:
                        fan_dev.confirmed = True
                        fan_dev.updated_at = ts

                # Light device
                light_id = f"light{r}"
                light_dev = current_devices.get(light_id)
                if light_dev:
                    if light_dev.override_active:
                        target_light = light_dev.override_state
                    elif light_dev.mode == "manual":
                        target_light = light_dev.state
                    else:
                        target_light = row_eval["light_on"]

                    if light_dev.state != target_light:
                        light_dev.state = target_light
                        light_dev.updated_at = ts
                        light_dev.source = "simulation"
                        light_dev.confirmed = True
                        reason = "Remote override" if light_dev.override_active else f"{row_eval['status_label']} (LDR: {ldr_state})"
                        db.add(StateEvent(
                            ts=ts,
                            device_id=f"light{r}",
                            new_state=target_light,
                            reason=reason,
                            data_source="simulation",
                        ))
                        db.add(EventLog(
                            ts=ts,
                            type="device_state_change",
                            row=r,
                            message=f"{light_id} turned {'ON' if target_light else 'OFF'} ({reason})",
                            data_source="simulation",
                        ))
                    else:
                        light_dev.confirmed = True
                        light_dev.updated_at = ts

        # Record energy intervals for all active devices during this tick
        energy_tracker.record_tick(db, ts, "simulation")

        db.commit()
        db.refresh(reading)
        return reading

    def handle_scenario(self, db: Session, action: ScenarioAction) -> ScenarioResponse:
        """
        Handle a scenario action from the POST /api/simulation/scenario endpoint.
        """
        settings = get_settings(db)
        if settings.data_source != "simulation":
            from fastapi import HTTPException
            raise HTTPException(
                status_code=409,
                detail="Cannot trigger simulation scenario: system is currently in 'hardware' mode.",
            )

        msg = ""
        if action == ScenarioAction.MOTION_ROW1:
            self.motion_triggers.add(1)
            msg = "Motion injected into Row 1."
        elif action == ScenarioAction.MOTION_ROW2:
            self.motion_triggers.add(2)
            msg = "Motion injected into Row 2."
        elif action == ScenarioAction.MOTION_ROW3:
            self.motion_triggers.add(3)
            msg = "Motion injected into Row 3."
        elif action == ScenarioAction.DARK:
            self.ldr_override = "dark"
            msg = "Ambient lighting forced to dark scenario."
        elif action == ScenarioAction.BRIGHT:
            self.ldr_override = "bright"
            msg = "Ambient lighting forced to bright daylight scenario."
        elif action == ScenarioAction.DISCONNECT:
            self.esp32_disconnected = True
            msg = "Simulated ESP32 disconnection: telemetry generation halted."
        elif action == ScenarioAction.RECONNECT:
            self.esp32_disconnected = False
            msg = "Simulated ESP32 reconnected: telemetry generation resumed."
        elif action == ScenarioAction.RESET:
            self.reset()
            msg = "Simulation scenario state reset to normal."

        # Immediately execute one step to apply the action
        self.step_simulation(db)

        return ScenarioResponse(
            status="ok",
            action=action.value,
            message=msg,
            esp32_disconnected=self.esp32_disconnected,
            ldr_state=self.ldr_override or "auto",
        )

    async def run_loop(self) -> None:
        """Background loop ticking every 1 second."""
        logger.info("Simulation background worker started.")
        try:
            while self.is_running:
                try:
                    db = SessionLocal()
                    try:
                        self.step_simulation(db)
                    finally:
                        db.close()
                except Exception as e:
                    logger.error(f"Error in simulation tick: {e}", exc_info=True)

                await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            pass
        finally:
            self.is_running = False
            logger.info("Simulation background worker stopped.")

    def start(self) -> None:
        """Start the async background simulation worker."""
        if not self.is_running:
            self.is_running = True
            self.task = asyncio.create_task(self.run_loop())

    async def stop(self) -> None:
        """Stop the async background simulation worker."""
        if self.is_running:
            self.is_running = False
            if self.task and not self.task.done():
                self.task.cancel()
                try:
                    await self.task
                except asyncio.CancelledError:
                    pass


# Singleton instance
simulation_engine = SimulationEngine()
