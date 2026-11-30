"""
backend/app/api/history.py
API endpoint for paginated event log history with filters (GET /api/history).
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.history import HistoryResponse
from app.services.history_service import get_event_history

router = APIRouter(tags=["history"])


@router.get(
    "/history",
    response_model=HistoryResponse,
    summary="Get paginated event and audit logs",
    description=(
        "Retrieves system, device, and settings event logs with filtering by "
        "type, row, date range (from/to), search keyword (q), and pagination (page, page_size up to 100)."
    ),
)
def read_event_history(
    type: Optional[str] = Query(default=None, description="Filter by event type"),
    row: Optional[int] = Query(default=None, ge=1, le=3, description="Filter by row (1..3)"),
    from_ts: Optional[datetime] = Query(default=None, alias="from", description="Filter events on or after timestamp"),
    to_ts: Optional[datetime] = Query(default=None, alias="to", description="Filter events on or before timestamp"),
    q: Optional[str] = Query(default=None, description="Search keyword in event message"),
    page: int = Query(default=1, ge=1, description="Page number (1-based)"),
    page_size: int = Query(default=20, ge=1, le=100, description="Page size limit (max 100)"),
    db: Session = Depends(get_db),
) -> HistoryResponse:
    return get_event_history(
        db=db,
        event_type=type,
        row=row,
        from_ts=from_ts,
        to_ts=to_ts,
        q=q,
        page=page,
        page_size=page_size,
    )

