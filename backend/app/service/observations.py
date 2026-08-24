"""Observations orchestration (FR-4..FR-9).

Owns the query pipeline so the HTTP layer stays a thin shell:
validation result → upstream fetch → aggregation → rendering.

In Part 2 (ADR-0004) the fetch step gains a cache-first path; this module
is the single place where that substitution happens.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.aemet.client import AemetClient
from app.domain.aggregation import AggregatedRow, Aggregation, aggregate
from app.domain.models import Metric, Observation
from app.domain.stations import Station
from app.domain.timezones import render_madrid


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


@dataclass(frozen=True, slots=True)
class ObservationsPayload:
    """Rows plus quality metadata for the response envelope."""

    rows: list[RenderedRow]
    malformed: int


def _render_raw(observations: Sequence[Observation], keep: frozenset[Metric]) -> list[RenderedRow]:
    return [
        RenderedRow(
            datetime=render_madrid(observation.datetime_utc),
            station=observation.station_name,
            temperature=observation.temperature if Metric.TEMPERATURE in keep else None,
            pressure=observation.pressure if Metric.PRESSURE in keep else None,
            speed=observation.speed if Metric.SPEED in keep else None,
        )
        for observation in observations
    ]


def _render_aggregated(rows: Sequence[AggregatedRow], keep: frozenset[Metric]) -> list[RenderedRow]:
    return [
        RenderedRow(
            datetime=render_madrid(row.bucket_start_utc),
            count=row.count,
            temperature=row.temperature if Metric.TEMPERATURE in keep else None,
            pressure=row.pressure if Metric.PRESSURE in keep else None,
            speed=row.speed if Metric.SPEED in keep else None,
        )
        for row in rows
    ]


async def collect_observations(
    client: AemetClient, request: ObservationsRequest
) -> ObservationsPayload:
    """Fetch, aggregate and render one query (live path — no cache yet)."""
    station_tz = ZoneInfo(request.station.tz)
    result = await client.fetch_window(request.station, request.start_utc, request.end_utc)
    keep = request.types
    if request.aggregation is Aggregation.NONE:
        rows = _render_raw(result.observations, keep)
    else:
        aggregated = aggregate(result.observations, request.aggregation, station_tz)
        rows = _render_aggregated(aggregated, keep)
    return ObservationsPayload(rows=rows, malformed=result.malformed)
