"""
Pure, testable control engine for Smart Classroom IoT automatic control.
Contains zero database or web framework dependencies.
Rules strictly adhere to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime
from typing import Dict, Optional, Any, Union


def classify_ldr(
    value: Optional[Union[int, float]],
    threshold: Union[int, float],
    dark_when: str = "below",
) -> str:
    """
    Classify ambient light into 'dark', 'bright', or 'unknown'.

    - If value is None or absent: returns 'unknown' (never treated as 0).
    - If dark_when == 'below': returns 'dark' if value < threshold else 'bright'.
    - If dark_when == 'above': returns 'dark' if value > threshold else 'bright'.
    """
    if value is None:
        return "unknown"

    if dark_when == "above":
        return "dark" if value > threshold else "bright"
    # Default is "below"
    return "dark" if value < threshold else "bright"


def evaluate_single_row(
    row_id: int,
    now: datetime,
    last_motion_at: Optional[datetime],
    pir: Optional[Union[int, bool]],
    ldr_state: str,
    timeout_s: float = 10.0,
    previous_fan: Optional[bool] = None,
    previous_light: Optional[bool] = None,
    temperature: Optional[float] = None,
    fan_temp_threshold: float = 18.0,
) -> dict[str, Any]:
    """
    Evaluate state for a single independent row.

    Rules:
    - PIR n motion (1 or True) -> row n active, last_motion updated to now.
    - Fan n ON when row active AND (temperature absent or temperature >= fan_temp_threshold).
    - If dark -> light n ON; if bright -> light n OFF; if unknown -> preserve previous_light.
    - Row stays active for motion_timeout_s after last motion.
    - New motion restarts timer.
    - Timeout (elapsed >= timeout_s) -> row inactive, fan n and light n OFF.
    - Missing PIR (None) does not reset or trigger motion; evaluates based on existing last_motion timer.
    """
    # 1. Evaluate motion and update timer
    is_motion_detected = pir == 1 or pir is True

    if is_motion_detected:
        effective_last_motion = now
        active = True
        status_label = "Motion detected"
        seconds_since_motion = 0.0
    elif last_motion_at is not None:
        # Normalize timezone awareness to avoid offset-naive vs offset-aware TypeError in SQLite
        now_tz = now if now.tzinfo is not None else now.astimezone()
        last_tz = last_motion_at if last_motion_at.tzinfo is not None else last_motion_at.replace(tzinfo=now_tz.tzinfo)
        elapsed = (now_tz - last_tz).total_seconds()
        seconds_since_motion = max(0.0, elapsed)
        if elapsed < timeout_s:
            active = True
            effective_last_motion = last_motion_at
            status_label = "Active row"
        else:
            active = False
            effective_last_motion = last_motion_at
            status_label = "No recent motion"
    else:
        active = False
        effective_last_motion = None
        status_label = "No recent motion"
        seconds_since_motion = None

    # 2. Evaluate fan and light states
    if not active:
        fan_on = False
        light_on = False
    else:
        fan_on = True if temperature is None else (temperature >= fan_temp_threshold)
        if ldr_state == "dark":
            light_on = True
        elif ldr_state == "bright":
            light_on = False
        else:  # "unknown" (e.g. missing sensor)
            # Retain previous state if known, otherwise safe default (False)
            light_on = previous_light if previous_light is not None else False

    return {
        "row": row_id,
        "active": active,
        "fan_on": fan_on,
        "light_on": light_on,
        "status_label": status_label,
        "last_motion_at": effective_last_motion,
        "seconds_since_motion": seconds_since_motion,
    }


def evaluate_rows(
    now: datetime,
    last_motion_by_row: Dict[int, Optional[datetime]],
    pir_by_row: Dict[int, Optional[Union[int, bool]]],
    ldr_state: str,
    timeout: float = 10.0,
    previous_devices: Optional[Dict[str, bool]] = None,
    row_ids: tuple[int, ...] = (1, 2, 3),
    temperature: Optional[float] = None,
    fan_temp_threshold: float = 18.0,
) -> Dict[int, dict[str, Any]]:
    """
    Evaluate all classroom rows independently.

    Returns a dict mapping row_id -> {active, fan_on, light_on, status_label, last_motion_at, ...}
    """
    results: Dict[int, dict[str, Any]] = {}
    prev_devs = previous_devices or {}

    for r in row_ids:
        last_motion = last_motion_by_row.get(r)
        pir = pir_by_row.get(r)
        prev_fan = prev_devs.get(f"fan{r}")
        prev_light = prev_devs.get(f"light{r}")

        row_result = evaluate_single_row(
            row_id=r,
            now=now,
            last_motion_at=last_motion,
            pir=pir,
            ldr_state=ldr_state,
            timeout_s=timeout,
            previous_fan=prev_fan,
            previous_light=prev_light,
            temperature=temperature,
            fan_temp_threshold=fan_temp_threshold,
        )
        results[r] = row_result

    return results


def apply_device_overrides(
    device_states: Dict[str, bool],
    active_overrides: Dict[str, bool],
) -> Dict[str, bool]:
    """
    Pure layer applying active temporary overrides over evaluated automatic device states.
    An active override strictly wins over automatic rules while active.
    """
    result = dict(device_states)
    for dev_id, override_val in active_overrides.items():
        if dev_id in result:
            result[dev_id] = override_val
    return result


