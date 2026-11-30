"""
Unit tests for the pure control engine (backend/app/services/control_engine.py).
Tests all rules strictly per docs/PROJECT_CONTEXT.md.
"""
from datetime import datetime, timedelta, timezone
from app.services.control_engine import (
    classify_ldr,
    evaluate_single_row,
    evaluate_rows,
)


def test_classify_ldr_dark_when_below():
    """Verify LDR classification when dark_when is 'below'."""
    threshold = 2000
    # Less than threshold -> dark
    assert classify_ldr(1500, threshold, dark_when="below") == "dark"
    assert classify_ldr(1999, threshold, dark_when="below") == "dark"
    # Equal or greater -> bright
    assert classify_ldr(2000, threshold, dark_when="below") == "bright"
    assert classify_ldr(2500, threshold, dark_when="below") == "bright"


def test_classify_ldr_dark_when_above():
    """Verify LDR classification when dark_when is 'above'."""
    threshold = 2000
    # Greater than threshold -> dark
    assert classify_ldr(2500, threshold, dark_when="above") == "dark"
    # Equal or less -> bright
    assert classify_ldr(2000, threshold, dark_when="above") == "bright"
    assert classify_ldr(1500, threshold, dark_when="above") == "bright"


def test_classify_ldr_missing_value():
    """Missing LDR must return 'unknown' and never be treated as 0."""
    assert classify_ldr(None, 2000, dark_when="below") == "unknown"
    assert classify_ldr(None, 2000, dark_when="above") == "unknown"


def test_each_row_alone():
    """Rows are fully independent. Verify motion in one row activates only that row."""
    now = datetime(2026, 10, 31, 12, 0, 0, tzinfo=timezone.utc)
    last_motion = {1: None, 2: None, 3: None}

    # Only Row 1 detects motion
    pir = {1: 1, 2: 0, 3: 0}
    res = evaluate_rows(now, last_motion, pir, ldr_state="dark", timeout=10.0)
    assert res[1]["active"] is True
    assert res[1]["fan_on"] is True
    assert res[1]["light_on"] is True
    assert res[1]["status_label"] == "Motion detected"

    assert res[2]["active"] is False
    assert res[2]["fan_on"] is False
    assert res[2]["light_on"] is False
    assert res[2]["status_label"] == "No recent motion"

    assert res[3]["active"] is False
    assert res[3]["fan_on"] is False
    assert res[3]["light_on"] is False

    # Only Row 2 detects motion
    pir2 = {1: 0, 2: 1, 3: 0}
    res2 = evaluate_rows(now, last_motion, pir2, ldr_state="bright", timeout=10.0)
    assert res2[1]["active"] is False
    assert res2[2]["active"] is True
    assert res2[2]["fan_on"] is True
    assert res2[2]["light_on"] is False  # Bright -> light OFF
    assert res2[3]["active"] is False


def test_two_rows_at_once():
    """Simultaneous motion in Rows 1 and 3 leaves Row 2 inactive."""
    now = datetime(2026, 10, 31, 12, 0, 0, tzinfo=timezone.utc)
    last_motion = {1: None, 2: None, 3: None}
    pir = {1: 1, 2: 0, 3: 1}

    res = evaluate_rows(now, last_motion, pir, ldr_state="dark", timeout=10.0)
    assert res[1]["active"] is True
    assert res[1]["fan_on"] is True
    assert res[2]["active"] is False
    assert res[2]["fan_on"] is False
    assert res[3]["active"] is True
    assert res[3]["fan_on"] is True


def test_timeout_at_exactly_10s():
    """Verify row stays active until exactly 10s timeout, then deactivates."""
    now = datetime(2026, 10, 31, 12, 0, 10, tzinfo=timezone.utc)
    timeout = 10.0

    # Case A: Elapsed 9.99 seconds -> STILL ACTIVE
    motion_at_9_99 = now - timedelta(seconds=9.99)
    res_active = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=motion_at_9_99,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
    )
    assert res_active["active"] is True
    assert res_active["fan_on"] is True
    assert res_active["light_on"] is True
    assert res_active["status_label"] == "Active row"

    # Case B: Elapsed exactly 10.0 seconds -> TIMED OUT
    motion_at_10_0 = now - timedelta(seconds=10.0)
    res_timeout = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=motion_at_10_0,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
    )
    assert res_timeout["active"] is False
    assert res_timeout["fan_on"] is False
    assert res_timeout["light_on"] is False
    assert res_timeout["status_label"] == "No recent motion"

    # Case C: Elapsed 10.01 seconds -> TIMED OUT
    motion_at_10_01 = now - timedelta(seconds=10.01)
    res_expired = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=motion_at_10_01,
        pir=0,
        ldr_state="dark",
        timeout_s=timeout,
    )
    assert res_expired["active"] is False
    assert res_expired["fan_on"] is False
    assert res_expired["light_on"] is False


def test_restart_on_new_motion():
    """New motion restarts timer and resets seconds_since_motion to 0."""
    t0 = datetime(2026, 10, 31, 12, 0, 0, tzinfo=timezone.utc)
    # 8 seconds elapsed since previous motion
    t8 = t0 + timedelta(seconds=8)
    res_at_8 = evaluate_single_row(
        row_id=1,
        now=t8,
        last_motion_at=t0,
        pir=0,
        ldr_state="dark",
        timeout_s=10.0,
    )
    assert res_at_8["active"] is True
    assert res_at_8["status_label"] == "Active row"

    # At 9 seconds, new PIR motion arrives!
    t9 = t0 + timedelta(seconds=9)
    res_new_motion = evaluate_single_row(
        row_id=1,
        now=t9,
        last_motion_at=t0,
        pir=1,
        ldr_state="dark",
        timeout_s=10.0,
    )
    assert res_new_motion["active"] is True
    assert res_new_motion["status_label"] == "Motion detected"
    assert res_new_motion["last_motion_at"] == t9
    assert res_new_motion["seconds_since_motion"] == 0.0

    # 5 seconds after t9 (t=14s relative to t0), row is still active because timer restarted
    t14 = t9 + timedelta(seconds=5)
    res_after_restart = evaluate_single_row(
        row_id=1,
        now=t14,
        last_motion_at=res_new_motion["last_motion_at"],
        pir=0,
        ldr_state="dark",
        timeout_s=10.0,
    )
    assert res_after_restart["active"] is True
    assert res_after_restart["status_label"] == "Active row"


def test_dark_vs_bright_light():
    """Motion triggers fan always; light depends on LDR dark state."""
    now = datetime(2026, 10, 31, 12, 0, 0, tzinfo=timezone.utc)

    # When dark: Fan ON, Light ON
    dark_eval = evaluate_single_row(1, now, None, pir=1, ldr_state="dark")
    assert dark_eval["fan_on"] is True
    assert dark_eval["light_on"] is True

    # When bright: Fan ON, Light OFF
    bright_eval = evaluate_single_row(1, now, None, pir=1, ldr_state="bright")
    assert bright_eval["fan_on"] is True
    assert bright_eval["light_on"] is False


def test_missing_ldr_keeps_previous_state():
    """Missing LDR ('unknown') keeps previous light state for active rows."""
    now = datetime(2026, 10, 31, 12, 0, 0, tzinfo=timezone.utc)

    # Active row with previous_light = True -> stays True
    eval_prev_true = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=None,
        pir=1,
        ldr_state="unknown",
        previous_light=True,
    )
    assert eval_prev_true["active"] is True
    assert eval_prev_true["fan_on"] is True
    assert eval_prev_true["light_on"] is True

    # Active row with previous_light = False -> stays False
    eval_prev_false = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=None,
        pir=1,
        ldr_state="unknown",
        previous_light=False,
    )
    assert eval_prev_false["active"] is True
    assert eval_prev_false["fan_on"] is True
    assert eval_prev_false["light_on"] is False

    # Inactive row always turns off both fan and light even if previous_light was True
    past = now - timedelta(seconds=20)
    eval_inactive = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=past,
        pir=0,
        ldr_state="unknown",
        previous_light=True,
    )
    assert eval_inactive["active"] is False
    assert eval_inactive["fan_on"] is False
    assert eval_inactive["light_on"] is False


def test_missing_pir_not_treated_as_zero():
    """Missing PIR (None) does not reset or abort existing active motion timer."""
    now = datetime(2026, 10, 31, 12, 0, 5, tzinfo=timezone.utc)
    t0 = datetime(2026, 10, 31, 12, 0, 0, tzinfo=timezone.utc)

    # 5s elapsed, pir is None (telemetry missing pir for row)
    res = evaluate_single_row(
        row_id=1,
        now=now,
        last_motion_at=t0,
        pir=None,
        ldr_state="dark",
        timeout_s=10.0,
    )
    assert res["active"] is True
    assert res["fan_on"] is True
    assert res["status_label"] == "Active row"

