"""
backend/app/api/data.py
API endpoints for data reset operations.
POST /api/data/reset-energy
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.energy import ResetEnergyResponse
from app.services.energy import energy_tracker

router = APIRouter(prefix="/data", tags=["data"])


@router.post(
    "/reset-energy",
    response_model=ResetEnergyResponse,
    summary="Reset energy records only",
    description="Clears all EnergyRecord entries from the database while preserving SensorReadings, DeviceStates, and Settings.",
)
def reset_energy_data(db: Session = Depends(get_db)) -> ResetEnergyResponse:
    deleted_count = energy_tracker.reset_energy(db)
    return ResetEnergyResponse(
        status="ok",
        message=f"Energy records cleared successfully. Deleted {deleted_count} records.",
        deleted_records=deleted_count,
    )

