"""
backend/app/api/esp32.py
API endpoints for ESP32 auto-discovery and device status.
GET /api/esp32/status
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.esp32 import ESP32StatusResponse
from app.services.esp32_service import get_esp32_status

router = APIRouter(prefix="/esp32", tags=["esp32"])


@router.get(
    "/status",
    response_model=ESP32StatusResponse,
    summary="Get ESP32 auto-discovery and connectivity status",
    description="Returns real-time hardware status: state ('searching' | 'connected' | 'stale' | 'offline'), IP, RSSI, SSID, last seen, and data age.",
)
def read_esp32_status(db: Session = Depends(get_db)) -> ESP32StatusResponse:
    return get_esp32_status(db)

