"""Cache-first observations orchestration (FR-15..FR-17; ADR-0004).

Read path::

    query ──▶ coverage check (sync_windows + TTL)
        hit  ──▶ serve from SQLite (zero upstream calls)
        miss ──▶ single-flight lock ──▶ re-check ──▶ AEMET fetch (day-aligned)
                                        └─▶ upsert + record window ──▶ serve

Windows are fetched day-aligned so overlapping queries from different
consumers maximally reuse each other's cached spans. The TTL policy
distinguishes *closed historical* windows (long TTL: they never change)
from windows *touching recent time* (short TTL matching AEMET's few
updates per day).
"""

from __future__ import annotations

import logging
from asyncio import Lock
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.aemet.client import AemetClient, AemetError
from app.core.config import Settings
from app.db.repository import ObservationsRepository
from app.domain.aggregation import AggregatedRow, Aggregation, aggregate
from app.domain.models import Metric, Observation
from app.domain.stations import STATIONS, Station
from app.domain.timezones import render_madrid
from app.service.observations import ObservationsRequest, RenderedRow

logger = logging.getLogger(__name__)

_SYNC_BOOKKEEPING_RETENTION_DAYS = 7


@dataclass(frozen=True, slots=True)
class CacheInfo:
    """Cache outcome for the response envelope."""

    hit: bool
    fetched_at_utc: str | None = None


@dataclass(frozen=True, slots=True)
class ServiceResult:
    """Rendered rows, quality counters, cache metadata and optional stats."""

    rows: list[RenderedRow]
    malformed: int
    cache: CacheInfo
    body: dict[str, object] | None = None  # summary payload (get_summary)


def align_to_days(start: datetime, end: datetime) -> tuple[datetime, datetime]:
    """Expand a window to whole UTC days (station timezone is UTC)."""
    aligned_start = datetime.combine(start.astimezone(UTC).date(), time.min, tzinfo=UTC)
    end_utc = end.astimezone(UTC)
    end_date = end_utc.date() + timedelta(days=1) if end_utc.time() != time.min else end_utc.date()
    aligned_end = datetime.combine(end_date, time.min, tzinfo=UTC)
    return aligned_start, aligned_end


def _render(
    observations: Sequence[Observation],
    aggregated: Sequence[AggregatedRow] | None,
    keep: frozenset[Metric],
) -> list[RenderedRow]:
    if aggregated is not None:
        return [
            RenderedRow(
                datetime=render_madrid(row.bucket_start_utc),
                count=row.count,
                temperature=row.temperature if Metric.TEMPERATURE in keep else None,
                pressure=row.pressure if Metric.PRESSURE in keep else None,
                speed=row.speed if Metric.SPEED in keep else None,
            )
            for row in aggregated
        ]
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


class SingleFlight:
    """Per-key coalescing of concurrent identical fetches (FR-16).

    Locks are retained in the registry — the key space (station + aligned
    window) is small and bounded by query variety, and removal would risk
    orphaning queued waiters mid-flight.
    """

    def __init__(self) -> None:
        self._locks: dict[str, Lock] = {}

    @asynccontextmanager
    async def guard(self, key: str) -> AsyncIterator[None]:
        lock = self._locks.setdefault(key, Lock())
        async with lock:
            yield


class ObservationsService:
    """Facade used by the API: cache-first reads with upstream protection."""

    def __init__(
        self,
        client: AemetClient,
        repository: ObservationsRepository,
        settings: Settings,
        *,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._client = client
        self._repository = repository
        self._settings = settings
        self._clock = clock
        self._flight = SingleFlight()

    # ------------------------------------------------------------------ #
    # staleness policy (FR-15)                                           #
    # ------------------------------------------------------------------ #

    def _is_fresh(self, fetched_at: datetime, window_end: datetime, now: datetime) -> bool:
        recency_boundary = now - timedelta(hours=self._settings.scheduler_recent_window_hours)
        if window_end > recency_boundary:
            ttl = timedelta(minutes=self._settings.cache_ttl_recent_minutes)
        else:
            ttl = timedelta(hours=self._settings.cache_ttl_historical_hours)
        return now <= fetched_at + ttl

    # ------------------------------------------------------------------ #
    # read path                                                          #
    # ------------------------------------------------------------------ #

    async def _load(self, request: ObservationsRequest) -> tuple[list[Observation], CacheInfo, int]:
        """Coverage check, optional fetch, then read the raw observations.

        Shared by :meth:`get_observations` and :meth:`get_summary` so the
        window is fetched and read from SQLite exactly once per request.
        Returns ``(observations, cache_info, malformed)``.
        """
        station = request.station
        aligned_start, aligned_end = align_to_days(request.start_utc, request.end_utc)
        now = self._clock()

        covering = await self._repository.find_covering_window(station, aligned_start, aligned_end)
        if covering is not None and self._is_fresh(
            covering.fetched_at_utc, covering.window_end_utc, now
        ):
            cache_info = CacheInfo(hit=True, fetched_at_utc=covering.fetched_at_utc.isoformat())
            malformed = covering.malformed_count
        else:
            fetched_at, did_fetch, malformed = await self._fetch_and_store(
                station, aligned_start, aligned_end
            )
            cache_info = CacheInfo(hit=not did_fetch, fetched_at_utc=fetched_at.isoformat())

        observations = await self._repository.fetch_range(
            station, request.start_utc, request.end_utc
        )
        return observations, cache_info, malformed

    async def get_observations(self, request: ObservationsRequest) -> ServiceResult:
        station = request.station
        aligned_start, aligned_end = align_to_days(request.start_utc, request.end_utc)
        observations, cache_info, malformed = await self._load(request)

        aggregated: Sequence[AggregatedRow] | None = None
        if request.aggregation is not Aggregation.NONE:
            aggregated = aggregate(observations, request.aggregation, ZoneInfo(station.tz))
        rows = _render(observations, aggregated, request.types)
        logger.info(
            "cache.read station=%s window=[%s..%s] rows=%d hit=%s",
            station.slug,
            aligned_start,
            aligned_end,
            len(rows),
            cache_info.hit,
        )
        return ServiceResult(rows=rows, malformed=malformed, cache=cache_info)

    async def _fetch_and_store(
        self, station: Station, aligned_start: datetime, aligned_end: datetime
    ) -> tuple[datetime, bool, int]:
        """Fetch a day-aligned window exactly once per concurrent callers.

        Returns ``(fetched_at_utc, did_fetch, malformed)`` — waiters released
        after a concurrent fetch report ``did_fetch=False`` (effective cache
        hit) and inherit the fetched window's malformed-source counter.
        """
        key = f"{station.aemet_id}:{aligned_start.isoformat()}..{aligned_end.isoformat()}"
        async with self._flight.guard(key):
            # Double-checked locking: a concurrent request may have fetched
            # while we waited for the guard.
            now = self._clock()
            covering = await self._repository.find_covering_window(
                station, aligned_start, aligned_end
            )
            if covering is not None and self._is_fresh(
                covering.fetched_at_utc, covering.window_end_utc, now
            ):
                return covering.fetched_at_utc, False, covering.malformed_count

            result = await self._client.fetch_window(station, aligned_start, aligned_end)
            await self._repository.upsert_measurements(result.observations)
            await self._repository.record_sync_window(
                station,
                aligned_start,
                aligned_end,
                len(result.observations),
                fetched_at=now,
                malformed_count=result.malformed,
            )
            logger.info(
                "sync.window station=%s window=[%s..%s] records=%d malformed=%d",
                station.slug,
                aligned_start,
                aligned_end,
                len(result.observations),
                result.malformed,
            )
            return now, True, result.malformed

    # ------------------------------------------------------------------ #
    # summary (FR-21) & station status                                   #
    # ------------------------------------------------------------------ #

    async def get_summary(self, request: ObservationsRequest) -> ServiceResult:
        """Coverage/availability stats for the raw series in a window."""
        observations, cache_info, malformed = await self._load(request)
        total = len(observations)
        body: dict[str, object] = {
            "rows": total,
            "first_datetime": observations[0].datetime_utc.isoformat() if observations else None,
            "last_datetime": observations[-1].datetime_utc.isoformat() if observations else None,
            "metrics": {
                metric.value: {
                    "available": sum(
                        1 for obs in observations if getattr(obs, metric.value) is not None
                    ),
                    "missing": sum(1 for obs in observations if getattr(obs, metric.value) is None),
                }
                for metric in Metric
            },
        }
        rows = _render(observations, None, request.types)
        return ServiceResult(rows=rows, malformed=malformed, cache=cache_info, body=body)

    async def clear_cache(self, station_id: str | None = None) -> dict[str, int]:
        """Delete stored measurements and sync bookkeeping (optionally one station)."""
        return await self._repository.clear_cache(station_id)

    async def station_status(self, station: Station) -> dict[str, object]:
        """Last-sync bookkeeping plus cache totals for the stations catalogue."""
        last = await self._repository.last_sync(station)
        stats = await self._repository.cache_stats()
        entry = next((s for s in stats if s["station_id"] == station.aemet_id), None)
        result: dict[str, object] = {
            "last_sync_utc": None,
            "last_window_utc": None,
            "cached_days": entry["days"] if entry else 0,
            "cached_records": entry["records"] if entry else 0,
            "cache_windows": entry["windows"] if entry else 0,
        }
        if last is None:
            return result
        result["last_sync_utc"] = last.fetched_at_utc.isoformat()
        result["last_window_utc"] = [
            last.window_start_utc.isoformat(),
            last.window_end_utc.isoformat(),
        ]
        return result

    async def mark_window_synced(
        self,
        station: Station,
        start_utc: datetime,
        end_utc: datetime,
        *,
        malformed_count: int = 0,
    ) -> datetime:
        """Record coverage for a window whose data is already persisted.

        Used by the streaming endpoint after fetching a wide window chunk by
        chunk: every chunk has been upserted, so the full span is covered —
        recording it turns the final aggregation read into a pure cache hit
        instead of re-fetching the whole range from AEMET.
        """
        now = self._clock()
        await self._repository.record_sync_window(
            station,
            start_utc,
            end_utc,
            0,
            fetched_at=now,
            malformed_count=malformed_count,
        )
        logger.info(
            "sync.window.marked station=%s window=[%s..%s]",
            station.slug,
            start_utc,
            end_utc,
        )
        return now

    # ------------------------------------------------------------------ #
    # background incremental sync (FR-18)                                #
    # ------------------------------------------------------------------ #

    async def refresh_recent(self) -> dict[str, int]:
        """Warm the recent window for every station (scheduler entry point)."""
        now = self._clock()
        start = now - timedelta(hours=self._settings.scheduler_recent_window_hours)
        summary: dict[str, int] = {}
        for station in STATIONS.values():
            aligned_start, aligned_end = align_to_days(start, now)
            try:
                result = await self._client.fetch_window(station, aligned_start, aligned_end)
                await self._repository.upsert_measurements(result.observations)
                await self._repository.record_sync_window(
                    station,
                    aligned_start,
                    aligned_end,
                    len(result.observations),
                    fetched_at=now,
                    malformed_count=result.malformed,
                )
                # Housekeeping: coverage bookkeeping older than the retention
                # window is dead weight (historical TTL is far shorter).
                await self._repository.purge_windows_before(
                    station,
                    now - timedelta(days=_SYNC_BOOKKEEPING_RETENTION_DAYS),
                )
                summary[station.slug] = len(result.observations)
            except AemetError as exc:
                logger.warning("sync.recent.failed station=%s error=%r", station.slug, exc)
                summary[station.slug] = -1
        logger.info("sync.recent summary=%s", summary)
        return summary

    async def aclose(self) -> None:
        """Release resources owned by the service."""
        await self._repository.aclose()
