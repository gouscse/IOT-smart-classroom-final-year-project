"""
backend/app/api/dashboard.py
Consolidated Dashboard endpoint (GET /api/dashboard).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.dashboard import DashboardResponse
from app.services.dashboard_service import get_dashboard_data

router = APIRouter(tags=["dashboard"])


@router.get(
    "/dashboard",
    response_model=DashboardResponse,
    summary="Get consolidated classroom dashboard state",
    description=(
        "Returns comprehensive real-time dashboard status in a single payload: "
        "connection status, operating mode, metrics, per-row details, LDR, and 1-hour power trend."
    ),
)
def read_dashboard(db: Session = Depends(get_db)) -> DashboardResponse:
    return get_dashboard_data(db)

