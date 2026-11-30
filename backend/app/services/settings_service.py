"""
Settings service: business logic for retrieving, updating, and auditing system settings.
"""
from __future__ import annotations

import logging
from typing import Optional
from sqlalchemy.orm import Session
from app.models.entities import SettingsRow, DeviceState, EventLog, utc_now
from app.schemas.settings import SettingsUpdate
from app.config import settings as app_config

logger = logging.getLogger("smart_classroom.settings")


def get_settings(db: Session) -> SettingsRow:
    """
    Retrieve singleton SettingsRow (id=1).
    Creates default row if not present.
    """
    row = db.query(SettingsRow).filter(SettingsRow.id == 1).first()
    if not row:
        row = SettingsRow(
            id=1,
            mode="automatic",
            motion_timeout_s=10,
            ldr_threshold=2000,
            ldr_dark_when="below",
            fan_temp_threshold=18.0,
            stale_threshold_s=15,
            tariff=8.0,
            fan1_w=75.0,
            fan2_w=75.0,
            fan3_w=75.0,
            light1_w=18.0,
            light2_w=18.0,
            light3_w=18.0,
            data_source=app_config.default_data_mode,
            updated_at=utc_now(),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def update_settings(
    db: Session,
    updates: SettingsUpdate,
    source_ip: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> SettingsRow:
    """
    Apply updates to singleton SettingsRow and log changes in EventLog.
    """
    row = get_settings(db)
    update_dict = updates.model_dump(exclude_unset=True)

    if not update_dict:
        return row

    changes: list[str] = []
    mode_switched_to_auto = False

    for field, new_val in update_dict.items():
        if new_val is not None:
            old_val = getattr(row, field, None)
            # Normalize Enum values to str for model attribute storage
            val_to_set = new_val.value if hasattr(new_val, "value") else new_val

            if field == "data_source":
                from app.services.simulation import simulation_engine
                simulation_engine.auto_resume_allowed = False

            if old_val != val_to_set:
                setattr(row, field, val_to_set)
                changes.append(f"{field}: {old_val} -> {val_to_set}")

                if field == "mode" and val_to_set == "automatic":
                    mode_switched_to_auto = True

    if changes:
        row.updated_at = utc_now()

        # If mode was switched to automatic, clear manual mode on devices per PROJECT_CONTEXT
        if mode_switched_to_auto:
            from app.services.device_service import clear_device_overrides
            clear_device_overrides(db)
            changes.append("Cleared device manual overrides -> resumed automatic control")

        # Audit log in EventLog
        change_summary = "; ".join(changes)
        event = EventLog(
            ts=utc_now(),
            type="settings_change",
            row=None,
            message=f"Settings updated: {change_summary}",
            data_source=row.data_source,
            source_ip=source_ip,
            user_agent=user_agent,
        )
        db.add(event)

        db.commit()
        db.refresh(row)
        logger.info(f"Updated settings: {change_summary}")

    return row

