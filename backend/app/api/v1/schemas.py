"""Request/response schemas and parameter parsing for API v1."""

from __future__ import annotations

import re
from datetime import datetime
from datetime import tzinfo as tzinfo_type
from enum import StrEnum

from pydantic import BaseModel

from app.core.errors import ApiError
from app.domain.aggregation import Aggregation
from app.domain.models import Metric
from app.domain.timezones import parse_tz

_NAIVE_DATETIME_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$")

MAX_WINDOW_DAYS = 5 * 365  # span guard (AMB-8)


class OutputFormat(StrEnum):
    """Response formats offered by the observations endpoint."""

    JSON = "json"
    CSV = "csv"


def parse_naive_datetime(value: str, field: str) -> datetime:
    """Parse ``YYYY-MM-DDTHH:MM:SS`` strictly (FR-4) — naive only."""
    if not _NAIVE_DATETIME_PATTERN.match(value):
        raise ApiError(
            422,
            "Invalid datetime",
            f"'{field}' must use format YYYY-MM-DDTHH:MM:SS (naive, no offset); "
            f"got '{value}'. Use the 'tz' parameter to qualify the time zone.",
        )
    try:
        return datetime.fromisoformat(value)
    except ValueError as exc:
        raise ApiError(
            422, "Invalid datetime", f"'{field}' is not a valid datetime: {exc}"
        ) from exc


def parse_timezone(value: str | None) -> tuple[tzinfo_type, str]:
    """Parse the ``tz`` parameter into a tzinfo + display name (FR-5)."""
    return parse_tz(value), (value or "UTC")


def validate_types(types: list[Metric]) -> frozenset[Metric]:
    """Deduplicate; empty selection means *all* metrics (FR-8)."""
    return frozenset(types) if types else frozenset(Metric)


# --------------------------------------------------------------------------- #
# Response models                                                              #
# --------------------------------------------------------------------------- #


class CacheInfoOut(BaseModel):
    """Cache outcome for this response (Part 2, FR-15)."""

    hit: bool
    fetched_at_utc: str | None = None


class MetaOut(BaseModel):
    """Envelope metadata describing exactly what the rows represent."""

    station: str
    station_label: str
    station_aemet_id: str
    start_utc: str
    end_utc: str
    input_timezone: str
    output_timezone: str = "Europe/Madrid"
    aggregation: Aggregation
    types: list[Metric]
    count: int
    limit: int
    offset: int
    malformed_source_records: int
    cache: CacheInfoOut | None = None


class RowOut(BaseModel):
    """One observation or aggregated bucket."""

    station: str | None = None
    datetime: str
    count: int | None = None
    temperature: float | None = None
    pressure: float | None = None
    speed: float | None = None


class ObservationsResponse(BaseModel):
    """Uniform envelope: meta travels with the data (ADR-0005)."""

    meta: MetaOut
    data: list[RowOut]


class StationOut(BaseModel):
    """A station catalogue entry (FR-6), with cache status when available."""

    slug: str
    aemet_id: str
    label: str
    tz: str
    status: dict[str, object] | None = None


class StationsResponse(BaseModel):
    stations: list[StationOut]
