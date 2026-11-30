"""
Pydantic schemas for simulation scenarios.
"""
from __future__ import annotations

from enum import Enum
from pydantic import BaseModel


class ScenarioAction(str, Enum):
    MOTION_ROW1 = "motion_row1"
    MOTION_ROW2 = "motion_row2"
    MOTION_ROW3 = "motion_row3"
    DARK = "dark"
    BRIGHT = "bright"
    DISCONNECT = "disconnect"
    RECONNECT = "reconnect"
    RESET = "reset"


class ScenarioRequest(BaseModel):
    action: ScenarioAction


class ScenarioResponse(BaseModel):
    status: str = "ok"
    action: str
    message: str
    esp32_disconnected: bool
    ldr_state: str

