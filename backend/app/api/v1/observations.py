"""Observations endpoint — the main query surface (FR-4..FR-10, ADR-0005)."""

from __future__ import annotations

import csv
import io
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import get_observations_service
from app.api.v1.schemas import (
    MAX_WINDOW_DAYS,
    CacheInfoOut,
    MetaOut,
    ObservationsResponse,
    OutputFormat,
    RowOut,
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

_CSV_COLUMNS = ["station", "datetime", "temperature", "pressure", "speed", "count"]
_TYPES_DEFAULT: list[Metric] = []  # module-level default: safe singleton for FastAPI


def _to_csv(rows: list[RowOut]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(_CSV_COLUMNS)
    for row in rows:
        writer.writerow(
            [
                row.station or "",
                row.datetime,
                "" if row.temperature is None else row.temperature,
                "" if row.pressure is None else row.pressure,
                "" if row.speed is None else row.speed,
                "" if row.count is None else row.count,
            ]
        )
    return buffer.getvalue()


@router.get(
    "/observations",
    response_model=ObservationsResponse,
    summary="Query Antarctic observations",
    description=(
        "Returns the 10-minute observation series (or an aggregated version) "
        "for one station. `start`/`end` are naive datetimes interpreted in "
        "`tz`; output datetimes are Europe/Madrid with explicit DST offset. "
        "`types` accepts zero to three values (empty = all). "
        "`format=csv` streams the same rows as a CSV attachment. "
        "Responses are served from the local cache whenever the window is "
        "covered and fresh (see `meta.cache`)."
    ),
)
async def list_observations(
    service: Annotated[ObservationsService, Depends(get_observations_service)],
    station: Annotated[str, Query(description="Station slug or AEMET id")],
    start: Annotated[str, Query(description="YYYY-MM-DDTHH:MM:SS (naive)")],
    end: Annotated[str, Query(description="YYYY-MM-DDTHH:MM:SS (naive)")],
    tz: Annotated[
        str | None,
        Query(description="IANA zone (Europe/Berlin) or fixed offset (+02:00); default UTC"),
    ] = None,
    aggregation: Annotated[
        Aggregation, Query(description="none | hourly | daily | monthly")
    ] = Aggregation.NONE,
    types: Annotated[
        list[Metric],
        Query(description="temperature, pressure, speed — repeatable; omit for all"),
    ] = _TYPES_DEFAULT,
    format: Annotated[OutputFormat, Query(description="json | csv")] = OutputFormat.JSON,
    limit: Annotated[int, Query(ge=1, le=50_000)] = 10_000,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Response:
    start_naive = parse_naive_datetime(start, "start")
    end_naive = parse_naive_datetime(end, "end")
    tzinfo, tz_name = parse_timezone(tz)

    if end_naive <= start_naive:
        raise ApiError(422, "Invalid range", "'end' must be later than 'start'.")
    if end_naive - start_naive > timedelta(days=MAX_WINDOW_DAYS):
        raise ApiError(
            422,
            "Range too large",
            f"Window exceeds the {MAX_WINDOW_DAYS // 365}-year guard; split the query.",
        )

    resolved = resolve_station(station)
    if resolved is None:
        valid = ", ".join(station_.slug for station_ in STATIONS.values())
        raise ApiError(422, "Unknown station", f"Unknown station '{station}'. Valid: {valid}.")

    request = ObservationsRequest(
        station=resolved,
        start_utc=to_utc(localize(start_naive, tzinfo)),
        end_utc=to_utc(localize(end_naive, tzinfo)),
        aggregation=aggregation,
        types=validate_types(types),
    )

    result = await service.get_observations(request)
    total = len(result.rows)
    windowed = result.rows[offset : offset + limit]
    rows = [RowOut(**row.as_dict()) for row in windowed]
    meta = MetaOut(
        station=resolved.slug,
        station_label=resolved.label,
        station_aemet_id=resolved.aemet_id,
        start_utc=request.start_utc.isoformat(),
        end_utc=request.end_utc.isoformat(),
        input_timezone=tz_name,
        aggregation=aggregation,
        types=sorted(request.types, key=lambda metric: metric.value),
        count=total,
        limit=limit,
        offset=offset,
        malformed_source_records=result.malformed,
        cache=CacheInfoOut(hit=result.cache.hit, fetched_at_utc=result.cache.fetched_at_utc),
    )

    if format is OutputFormat.CSV:
        return Response(
            content=_to_csv(rows),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="observations.csv"'},
        )
    return Response(
        content=ObservationsResponse(meta=meta, data=rows).model_dump_json(exclude_none=True),
        media_type="application/json",
    )
