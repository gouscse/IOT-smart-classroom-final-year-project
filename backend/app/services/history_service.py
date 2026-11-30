"""
backend/app/services/history_service.py
Service for querying and paginating EventLogs with multi-criteria filtering.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

import math
from datetime import datetime
from typing import Optional
from sqlalchemy.orm import Session

from app.models.entities import EventLog
from app.schemas.history import EventLogItem, HistoryResponse
from app.services.energy import ensure_utc


def get_event_history(
    db: Session,
    event_type: Optional[str] = None,
    row: Optional[int] = None,
    from_ts: Optional[datetime] = None,
    to_ts: Optional[datetime] = None,
    q: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> HistoryResponse:
    """
    Query event logs with filters: type, row, from, to, q (search text), page, page_size.
    Page size is capped at 100.
    """
    page_size = max(1, min(100, page_size))
    page = max(1, page)

    query = db.query(EventLog)

    if event_type:
        query = query.filter(EventLog.type == event_type)

    if row is not None:
        query = query.filter(EventLog.row == row)

    if from_ts is not None:
        query = query.filter(EventLog.ts >= ensure_utc(from_ts))

    if to_ts is not None:
        query = query.filter(EventLog.ts <= ensure_utc(to_ts))

    if q and q.strip():
        search_term = f"%{q.strip()}%"
        query = query.filter(EventLog.message.ilike(search_term))

    total = query.count()
    total_pages = math.ceil(total / page_size) if total > 0 else 0

    records = (
        query.order_by(EventLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items = [
        EventLogItem(
            id=rec.id,
            ts=ensure_utc(rec.ts),
            type=rec.type,
            row=rec.row,
            message=rec.message,
            data_source=rec.data_source,
            source_ip=rec.source_ip,
        )
        for rec in records
    ]

    return HistoryResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )

