"""
backend/app/api/energy.py
API endpoints for energy consumption summary and historical analytics.
GET /api/energy/summary
GET /api/energy/history?range=hour|today|7d|30d
"""
from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.energy import EnergySummaryResponse, EnergyHistoryResponse
from app.services.energy import energy_tracker

router = APIRouter(prefix="/energy", tags=["energy"])


@router.get(
    "/summary",
    response_model=EnergySummaryResponse,
    summary="Get current classroom energy summary",
    description="Returns current power (W), today's estimated kWh, cost in INR, per-row breakdown, and baseline savings.",
)
def get_energy_summary(db: Session = Depends(get_db)) -> EnergySummaryResponse:
    return energy_tracker.get_summary(db)


@router.get(
    "/history",
    response_model=EnergyHistoryResponse,
    summary="Get energy consumption history series",
    description="Returns time-bucketed series for energy, temperature/humidity, and baseline savings. Supports hour, today, 7d, 30d.",
)
def get_energy_history(
    range: Optional[str] = Query(
        default="today",
        description="Time range for energy history: hour | today | 7d | 30d (empty returns empty arrays)",
    ),
    db: Session = Depends(get_db),
) -> EnergyHistoryResponse:
    return energy_tracker.get_history(db, range_type=range)

