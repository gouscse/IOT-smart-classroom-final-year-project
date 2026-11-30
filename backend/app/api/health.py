"""
GET /api/health
Returns service status, version, current UTC time, and active data_source.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.services.settings_service import get_settings
from app.services.esp32_service import get_esp32_status
from app.services.discovery_responder import get_lan_ip_for_client

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str
    version: str
    time: str          # ISO-8601 UTC
    data_source: str   # "simulation" | "hardware"
    esp32_status: Optional[str] = None
    esp32_ip: Optional[str] = None
    server_ip: Optional[str] = None


@router.get("/health", response_model=HealthResponse, summary="Service health check")
def get_health(db: Session = Depends(get_db)) -> HealthResponse:
    """Returns a simple liveness payload consumed by the frontend status badge."""
    current_data_source = settings.default_data_mode
    esp32_state = "searching"
    esp32_ip = None
    server_ip = None
    try:
        current_data_source = get_settings(db).data_source
        esp32_stat = get_esp32_status(db)
        esp32_state = esp32_stat.state
        esp32_ip = esp32_stat.ip
    except Exception:
        pass
    try:
        server_ip = get_lan_ip_for_client()
    except Exception:
        pass

    return HealthResponse(
        status="ok",
        version=settings.app_version,
        time=datetime.now(timezone.utc).isoformat(),
        data_source=current_data_source,
        esp32_status=esp32_state,
        esp32_ip=esp32_ip,
        server_ip=server_ip,
    )

