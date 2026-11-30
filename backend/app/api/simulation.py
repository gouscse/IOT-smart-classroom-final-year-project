"""
API endpoints for simulation control and scenario triggers.
POST /api/simulation/scenario
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.simulation import ScenarioRequest, ScenarioResponse
from app.services.simulation import simulation_engine

router = APIRouter(tags=["simulation"])


@router.post(
    "/simulation/scenario",
    response_model=ScenarioResponse,
    summary="Trigger simulation scenario",
    description="Inject virtual events (motion_row1..3, dark, bright, disconnect, reconnect, reset). Returns 409 Conflict if not in simulation mode.",
)
def trigger_scenario(
    request: ScenarioRequest,
    db: Session = Depends(get_db),
) -> ScenarioResponse:
    return simulation_engine.handle_scenario(db, request.action)

