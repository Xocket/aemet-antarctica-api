"""Core domain models (FR-9 field mapping).

Domain objects are framework-free frozen dataclasses: the API layer converts
them to Pydantic response schemas, the persistence layer to ORM rows.
All datetimes are timezone-aware and normalised to UTC.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum


class Metric(StrEnum):
    """Selectable measurement types (FR-8)."""

    TEMPERATURE = "temperature"
    PRESSURE = "pressure"
    SPEED = "speed"


ALL_METRICS: frozenset[Metric] = frozenset(Metric)


@dataclass(frozen=True, slots=True)
class Observation:
    """A single 10-minute measurement from an Antarctic station."""

    station_id: str
    station_name: str
    datetime_utc: datetime
    temperature: float | None  # °C
    pressure: float | None  # hPa
    speed: float | None  # m/s
