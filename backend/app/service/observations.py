"""Observations request/response contracts for the service layer (FR-4..FR-9)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from app.domain.aggregation import Aggregation
from app.domain.models import Metric
from app.domain.stations import Station


@dataclass(frozen=True, slots=True)
class ObservationsRequest:
    """A validated, UTC-normalised query."""

    station: Station
    start_utc: datetime
    end_utc: datetime
    aggregation: Aggregation
    types: frozenset[Metric]


@dataclass(frozen=True, slots=True)
class RenderedRow:
    """One output row: ``datetime`` in Europe/Madrid with explicit offset."""

    datetime: str
    station: str | None = None  # raw rows carry the station name
    count: int | None = None  # aggregated rows carry the sample count
    temperature: float | None = None
    pressure: float | None = None
    speed: float | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "station": self.station,
            "datetime": self.datetime,
            "count": self.count,
            "temperature": self.temperature,
            "pressure": self.pressure,
            "speed": self.speed,
        }
