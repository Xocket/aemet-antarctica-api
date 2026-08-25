"""SSE streaming endpoint for wide observation queries (ADR-0008).

Wide windows (multi-month) are fetched from AEMET in <= 30-day chunks
(the upstream rejects longer ranges). Instead of leaving the user staring
at a spinner for minutes, this endpoint streams Server-Sent Events:

- ``progress`` — days fetched so far / total, rolling ETA, records count;
- ``data``     — raw 10-minute rows of each chunk as they are persisted
                 (emitted only when ``aggregation=none``; aggregated queries
                 would otherwise ship tens of thousands of rows that the
                 final response discards);
- ``done``     — the canonical response, byte-identical in shape to
                 ``GET /observations`` (aggregation computed server-side
                 over the *complete* series, so DST/station-timezone
                 bucketing stays exactly correct);
- ``error``    — terminal failure with the standard envelope fields.

Each chunk travels the ordinary cache-first path (TTL freshness,
single-flight coalescing, upserts), so streaming *warms the cache* while
it reports progress, and repeated queries are served instantly.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from app.api.deps import get_observations_service
from app.api.v1.schemas import (
    CacheInfoOut,
    MetaOut,
    ObservationsResponse,
    RowOut,
    build_observations_request,
    parse_timezone,
)
from app.domain.aggregation import Aggregation
from app.domain.models import Metric
from app.service.observations import ObservationsRequest
from app.sync.service import ObservationsService, align_to_days

router = APIRouter(tags=["observations"])

logger = logging.getLogger(__name__)

_CHUNK_DAYS = 30  # mirrors AemetClient's upstream limit
_TYPES_DEFAULT: list[Metric] = []


def _sse(event: str, payload: object) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _chunks(aligned_start: datetime, aligned_end: datetime) -> list[tuple[datetime, datetime]]:
    """Split an aligned window into <= 30-day consecutive chunks."""
    spans: list[tuple[datetime, datetime]] = []
    cursor = aligned_start
    while cursor < aligned_end:
        chunk_end = min(cursor + timedelta(days=_CHUNK_DAYS), aligned_end)
        spans.append((cursor, chunk_end))
        cursor = chunk_end
    return spans


def _build_final_response(
    request: ObservationsRequest,
    tz_name: str,
    rows: list[RowOut],
    total: int,
    cache: CacheInfoOut,
    limit: int,
    offset: int,
    malformed: int,
) -> ObservationsResponse:
    meta = MetaOut(
        station=request.station.slug,
        station_label=request.station.label,
        station_aemet_id=request.station.aemet_id,
        start_utc=request.start_utc.isoformat(),
        end_utc=request.end_utc.isoformat(),
        input_timezone=tz_name,
        aggregation=request.aggregation,
        types=sorted(request.types, key=lambda metric: metric.value),
        count=total,
        limit=limit,
        offset=offset,
        malformed_source_records=malformed,
        cache=cache,
    )
    return ObservationsResponse(meta=meta, data=rows)


async def _event_generator(
    service: ObservationsService,
    request: ObservationsRequest,
    tz_name: str,
    limit: int,
    offset: int,
) -> AsyncIterator[str]:
    aligned_start, aligned_end = align_to_days(request.start_utc, request.end_utc)
    total_days = max(1, (aligned_end - aligned_start).days)
    spans = _chunks(aligned_start, aligned_end)
    logger.info(
        "stream.start station=%s window=[%s..%s] days=%d chunks=%d",
        request.station.slug,
        aligned_start,
        aligned_end,
        total_days,
        len(spans),
    )

    started = time.monotonic()
    days_done = 0
    records_so_far = 0
    malformed_total = 0

    try:
        for chunk_start, chunk_end in spans:
            chunk_request = ObservationsRequest(
                station=request.station,
                start_utc=chunk_start,
                end_utc=chunk_end,
                aggregation=Aggregation.NONE,  # preview stream is always raw
                types=frozenset(Metric),
            )
            chunk_result = await service.get_observations(chunk_request)
            if not chunk_result.cache.hit:
                await asyncio.sleep(0.12)
            days_done += max(1, (chunk_end - chunk_start).days)
            records_so_far += len(chunk_result.rows)
            malformed_total += chunk_result.malformed
            logger.info(
                "stream.chunk station=%s day=%s records=%d cache_hit=%s",
                request.station.slug,
                chunk_start.date(),
                len(chunk_result.rows),
                chunk_result.cache.hit,
            )

            elapsed_ms = int((time.monotonic() - started) * 1000)
            eta_seconds: float | None = None
            if days_done > 0 and days_done < total_days:
                eta_seconds = round(
                    (time.monotonic() - started) / days_done * (total_days - days_done), 1
                )
            yield _sse(
                "progress",
                {
                    "station": request.station.slug,
                    "days_done": days_done,
                    "days_total": total_days,
                    "chunk_records": len(chunk_result.rows),
                    "records_so_far": records_so_far,
                    "elapsed_ms": elapsed_ms,
                    "eta_seconds": eta_seconds,
                    "cache_hit": chunk_result.cache.hit,
                },
            )

            # Live preview matching the requested aggregation mode
            if request.aggregation != Aggregation.NONE:
                chunk_agg_req = ObservationsRequest(
                    station=request.station,
                    start_utc=chunk_start,
                    end_utc=chunk_end,
                    aggregation=request.aggregation,
                    types=request.types,
                )
                chunk_agg_res = await service.get_observations(chunk_agg_req)
                preview_rows = [row.as_dict() for row in chunk_agg_res.rows]
            else:
                preview_rows = [row.as_dict() for row in chunk_result.rows]

            yield _sse(
                "data",
                {"rows": preview_rows},
            )

        # All chunks are persisted: mark the full span covered so subsequent
        # reads are pure cache hits (no re-fetch of the whole range).
        await service.mark_window_synced(
            request.station, aligned_start, aligned_end, malformed_count=malformed_total
        )

        final = await service.get_observations(request)
        total = len(final.rows)
        windowed = final.rows[offset : offset + limit]
        response = _build_final_response(
            request=request,
            tz_name=tz_name,
            rows=[RowOut(**row.as_dict()) for row in windowed],
            total=total,
            cache=CacheInfoOut(hit=final.cache.hit, fetched_at_utc=final.cache.fetched_at_utc),
            limit=limit,
            offset=offset,
            malformed=final.malformed,
        )
        yield _sse("done", json.loads(response.model_dump_json(exclude_none=True)))
        logger.info(
            "stream.done station=%s records=%d malformed=%d elapsed_ms=%.0f",
            request.station.slug,
            total,
            malformed_total,
            (time.monotonic() - started) * 1000,
        )
    except Exception as exc:
        yield _sse(
            "error",
            {
                "title": "Stream failed",
                "detail": f"{type(exc).__name__}: {exc}",
                "timestamp": datetime.now(UTC).isoformat(),
            },
        )


@router.get(
    "/observations/stream",
    summary="Stream a wide observation query with progress (SSE)",
    description=(
        "Server-Sent-Events variant of `/observations` for multi-month "
        "windows. Emits `progress` events (days fetched / total, ETA), "
        "`data` events with the raw rows of each fetched chunk (only when "
        "`aggregation=none`), and a final `done` event carrying the "
        "canonical response — identical in shape to `/observations`."
    ),
)
async def stream_observations(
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
    limit: Annotated[int, Query(ge=1, le=100_000)] = 100_000,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> StreamingResponse:
    request = build_observations_request(station, start, end, tz, aggregation, types)
    _, tz_name = parse_timezone(tz)
    return StreamingResponse(
        _event_generator(service, request, tz_name, limit, offset),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",  # disable nginx proxy buffering
        },
    )
