"""
API endpoints for system settings configuration.
GET /api/settings
PUT /api/settings
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.settings import SettingsResponse, SettingsUpdate
from app.services.settings_service import get_settings, update_settings

router = APIRouter(tags=["settings"])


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
    "/settings",
    response_model=SettingsResponse,
    summary="Get current system settings",
    description="Returns current automation thresholds, energy tariffs, device wattages, and control mode.",
)
def read_settings(db: Session = Depends(get_db)) -> SettingsResponse:
    settings_row = get_settings(db)
    return SettingsResponse.model_validate(settings_row)


@router.put(
    "/settings",
    response_model=SettingsResponse,
    summary="Update system settings",
    description="Updates automation thresholds, device wattages, or control mode with validation. Logs change in EventLog.",
)
def modify_settings(
    updates: SettingsUpdate,
    request: Request,
    db: Session = Depends(get_db),
) -> SettingsResponse:
    source_ip, user_agent = _extract_remote_info(request)
    updated_row = update_settings(db, updates, source_ip=source_ip, user_agent=user_agent)
    return SettingsResponse.model_validate(updated_row)

