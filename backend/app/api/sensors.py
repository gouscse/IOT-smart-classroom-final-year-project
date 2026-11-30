"""
API endpoints for sensor telemetry.
POST /api/sensors — Ingest raw sensor payload from hardware or simulation.
GET /api/sensors/latest — Retrieve latest sensor reading and connection status.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.telemetry import (
    TelemetryPayload,
    TelemetryIngestResponse,
    LatestTelemetryResponse,
)
from app.services.telemetry_service import (
    ingest_telemetry,
    get_latest_telemetry,
    extract_client_ip,
)

router = APIRouter(tags=["sensors"])


@router.post(
    "/sensors",
    response_model=TelemetryIngestResponse,
    summary="Ingest sensor telemetry",
    description="Accepts telemetry JSON from ESP32 hardware or simulation. Updates sensor readings, row activity, and runs control engine.",
)
def post_sensors(
    payload: TelemetryPayload,
    request: Request,
    db: Session = Depends(get_db),
) -> TelemetryIngestResponse:
    client_ip = extract_client_ip(request)
    return ingest_telemetry(db, payload, client_ip=client_ip)


@router.get(
    "/sensors/latest",
    response_model=LatestTelemetryResponse,
    summary="Get latest sensor reading",
    description="Returns most recent sensor telemetry, row states, age in seconds, and connection health state.",
)
def read_latest_sensors(
    db: Session = Depends(get_db),
) -> LatestTelemetryResponse:
    return get_latest_telemetry(db)

