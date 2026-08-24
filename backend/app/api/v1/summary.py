"""Summary endpoint: chart-friendly metadata for a query window (FR-21)."""

from __future__ import annotations

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_observations_service
from app.api.v1.schemas import (
    MAX_WINDOW_DAYS,
    parse_naive_datetime,
    parse_timezone,
    validate_types,
)
from app.core.errors import ApiError
from app.domain.aggregation import Aggregation
from app.domain.models import Metric
from app.domain.stations import STATIONS, resolve_station
from app.domain.timezones import localize, to_utc
from app.service.observations import ObservationsRequest
from app.sync.service import ObservationsService

router = APIRouter(tags=["observations"])

_TYPES_DEFAULT: list[Metric] = []  # module-level default: safe singleton for FastAPI


@router.get(
    "/observations/summary",
    summary="Summary statistics for a query window",
    description=(
        "Row counts, time coverage and per-metric availability for the same "
        "parameters as `/observations` — lets the frontend size charts and "
        "warn about gaps without downloading the full series."
    ),
)
async def observations_summary(
    service: Annotated[ObservationsService, Depends(get_observations_service)],
    station: Annotated[str, Query(description="Station slug or AEMET id")],
    start: Annotated[str, Query(description="YYYY-MM-DDTHH:MM:SS (naive)")],
    end: Annotated[str, Query(description="YYYY-MM-DDTHH:MM:SS (naive)")],
    tz: Annotated[str | None, Query(description="IANA zone or fixed offset")] = None,
    types: Annotated[
        list[Metric], Query(description="temperature, pressure, speed — repeatable")
    ] = _TYPES_DEFAULT,
) -> dict[str, object]:
    start_naive = parse_naive_datetime(start, "start")
    end_naive = parse_naive_datetime(end, "end")
    tzinfo, tz_name = parse_timezone(tz)
    if end_naive <= start_naive:
        raise ApiError(422, "Invalid range", "'end' must be later than 'start'.")
    if end_naive - start_naive > timedelta(days=MAX_WINDOW_DAYS):
        raise ApiError(422, "Range too large", "Window exceeds the 5-year guard.")
    resolved = resolve_station(station)
    if resolved is None:
        valid = ", ".join(s.slug for s in STATIONS.values())
        raise ApiError(422, "Unknown station", f"Unknown station '{station}'. Valid: {valid}.")

    request = ObservationsRequest(
        station=resolved,
        start_utc=to_utc(localize(start_naive, tzinfo)),
        end_utc=to_utc(localize(end_naive, tzinfo)),
        aggregation=Aggregation.NONE,  # summary inspects the raw series
        types=validate_types(types),
    )
    result = await service.get_summary(request)
    return {
        "meta": {
            "station": resolved.slug,
            "station_label": resolved.label,
            "start_utc": request.start_utc.isoformat(),
            "end_utc": request.end_utc.isoformat(),
            "input_timezone": tz_name,
            "output_timezone": "Europe/Madrid",
            "cache": {
                "hit": result.cache.hit,
                "fetched_at_utc": result.cache.fetched_at_utc,
            },
        },
        "summary": result.body,
    }
