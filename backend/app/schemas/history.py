"""
backend/app/schemas/history.py
Pydantic schemas for event log history and pagination (GET /api/history).
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class EventLogItem(BaseModel):
    id: int = Field(description="Event log entry ID")
    ts: datetime = Field(description="Timestamp of the event")
    type: str = Field(description="Event classification: 'device_state_change', 'settings_change', 'device_command', 'system'")
    row: Optional[int] = Field(default=None, description="Classroom row (1..3) if applicable")
    message: str = Field(description="Audit/log message description")
    data_source: str = Field(description="Data source: 'simulation' or 'hardware'")
    source_ip: Optional[str] = Field(default=None, description="Originating client IP address")


class HistoryResponse(BaseModel):
    items: List[EventLogItem] = Field(description="Paginated list of event log items")
    total: int = Field(ge=0, description="Total number of matching event log entries")
    page: int = Field(ge=1, description="Current page number (1-based)")
    page_size: int = Field(ge=1, le=100, description="Number of items per page")
    total_pages: int = Field(ge=0, description="Total number of available pages")

