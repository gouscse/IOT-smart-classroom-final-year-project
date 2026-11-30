"""
Pydantic schemas for Energy monitoring, summary, history, and reset endpoints.
Adheres strictly to docs/PROJECT_CONTEXT.md.
"""
from __future__ import annotations

from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class BaselineInfo(BaseModel):
    definition: str = Field(
        default="All 6 devices ON during eligible hours (08:00-17:00)",
        description="Text definition of baseline energy calculation",
    )
    eligible_hours: str = Field(
        default="08:00 - 17:00",
        description="Eligible classroom operating hours",
    )
    total_power_w: float = Field(
        default=279.0,
        description="Total wattage of all 6 devices combined (3 fans + 3 lights)",
    )
    today_baseline_kwh: float = Field(
        default=0.0,
        description="Estimated baseline energy that would have been consumed up to now today",
    )


class RowEnergySummary(BaseModel):
    row: int = Field(ge=1, le=3, description="Row number (1, 2, or 3)")
    power_w: float = Field(ge=0, description="Current power draw in Watts for this row")
    today_kwh: float = Field(ge=0, description="Estimated energy consumed today in kWh")
    cost_inr: float = Field(ge=0, description="Estimated cost today in INR")
    fan_kwh: float = Field(ge=0, description="Estimated fan energy today in kWh")
    light_kwh: float = Field(ge=0, description="Estimated light energy today in kWh")


class EnergySummaryResponse(BaseModel):
    current_power_w: float = Field(ge=0, description="Current total classroom power in Watts")
    today_kwh: float = Field(ge=0, description="Total estimated energy consumed today in kWh")
    saved_kwh: float = Field(ge=0, description="Estimated energy saved compared to baseline in kWh")
    cost_inr: float = Field(ge=0, description="Estimated energy cost today in INR (tariff * today_kwh)")
    fan_kwh: float = Field(ge=0, description="Total estimated fan energy today in kWh")
    light_kwh: float = Field(ge=0, description="Total estimated light energy today in kWh")
    per_row: Dict[str, RowEnergySummary] = Field(description="Energy breakdown per row")
    baseline: BaselineInfo = Field(description="Baseline definition and parameters")
    is_estimate: bool = Field(default=True, description="Always true; all energy figures are estimates")


class TempHumidityPoint(BaseModel):
    bucket: str = Field(description="Bucket timestamp or label")
    temperature: Optional[float] = Field(default=None, description="Average temperature in °C")
    humidity: Optional[float] = Field(default=None, description="Average relative humidity in %")


class SavingsPoint(BaseModel):
    bucket: str = Field(description="Bucket timestamp or label")
    actual_kwh: float = Field(ge=0, description="Actual energy consumed in this bucket")
    baseline_kwh: float = Field(ge=0, description="Baseline energy in this bucket")
    saved_kwh: float = Field(ge=0, description="Energy saved in this bucket")


class EnergyHistoryResponse(BaseModel):
    range: str = Field(description="Requested range: hour | today | 7d | 30d")
    buckets: List[str] = Field(default_factory=list, description="Array of time bucket labels")
    per_row_series: Dict[str, List[float]] = Field(
        default_factory=lambda: {"row1": [], "row2": [], "row3": []},
        description="Per-row series of kWh values per bucket",
    )
    temp_humidity_series: List[TempHumidityPoint] = Field(
        default_factory=list,
        description="Average temperature and humidity per bucket",
    )
    savings_series: List[SavingsPoint] = Field(
        default_factory=list,
        description="Savings comparison series per bucket",
    )


class ResetEnergyResponse(BaseModel):
    status: str = Field(default="ok")
    message: str = Field(default="Energy records cleared successfully")
    deleted_records: int = Field(ge=0)

