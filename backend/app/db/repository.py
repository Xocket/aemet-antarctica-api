"""Repository: all database access lives here (FR-14, FR-15).

Batched idempotent upserts (``INSERT … ON CONFLICT DO UPDATE``) keep
re-fetches safe; range reads serve the cache-first path.
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.db.models import Base, Measurement, SyncWindow
from app.domain.models import Observation
from app.domain.stations import Station

logger = logging.getLogger(__name__)

_UPSERT_BATCH_SIZE = 500


class ObservationsRepository:
    """Data access for measurements and sync bookkeeping."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine
        self._sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def create_all(self) -> None:
        """Create tables if absent (Alembic owns production migrations)."""
        async with self._engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    async def upsert_measurements(self, observations: Sequence[Observation]) -> int:
        """Idempotently store observations; returns number of rows written."""
        if not observations:
            return 0
        written = 0
        async with self._sessions() as session:
            for offset in range(0, len(observations), _UPSERT_BATCH_SIZE):
                batch = observations[offset : offset + _UPSERT_BATCH_SIZE]
                statement = sqlite_insert(Measurement).values(
                    [
                        {
                            "station_id": obs.station_id,
                            "datetime_utc": obs.datetime_utc,
                            "station_name": obs.station_name,
                            "temperature": obs.temperature,
                            "pressure": obs.pressure,
                            "speed": obs.speed,
                        }
                        for obs in batch
                    ]
                )
                statement = statement.on_conflict_do_update(
                    index_elements=["station_id", "datetime_utc"],
                    set_={
                        "station_name": statement.excluded.station_name,
                        "temperature": statement.excluded.temperature,
                        "pressure": statement.excluded.pressure,
                        "speed": statement.excluded.speed,
                    },
                )
                await session.execute(statement)
                written += len(batch)
            await session.commit()
        logger.info("db.upsert rows=%d", written)
        return written

    async def fetch_range(
        self, station: Station, start_utc: datetime, end_utc: datetime
    ) -> list[Observation]:
        """Load observations for ``[start_utc, end_utc]`` (inclusive)."""
        statement = (
            select(Measurement)
            .where(
                Measurement.station_id == station.aemet_id,
                Measurement.datetime_utc >= start_utc,
                Measurement.datetime_utc <= end_utc,
            )
            .order_by(Measurement.datetime_utc.asc())
        )
        async with self._sessions() as session:
            rows = (await session.execute(statement)).scalars().all()
        return [
            Observation(
                station_id=row.station_id,
                station_name=row.station_name,
                datetime_utc=row.datetime_utc,
                temperature=row.temperature,
                pressure=row.pressure,
                speed=row.speed,
            )
            for row in rows
        ]

    async def record_sync_window(
        self,
        station: Station,
        start_utc: datetime,
        end_utc: datetime,
        record_count: int,
        *,
        fetched_at: datetime,
        malformed_count: int = 0,
    ) -> None:
        """Persist a successfully fetched window (coverage bookkeeping).

        Idempotent per ``(station, start, end)``: re-recording a span (the
        background scheduler refreshes the same aligned window repeatedly)
        updates freshness counters instead of appending duplicate rows.
        """
        async with self._sessions() as session:
            statement = sqlite_insert(SyncWindow).values(
                station_id=station.aemet_id,
                window_start_utc=start_utc,
                window_end_utc=end_utc,
                fetched_at_utc=fetched_at,
                record_count=record_count,
                malformed_count=malformed_count,
            )
            statement = statement.on_conflict_do_update(
                index_elements=["station_id", "window_start_utc", "window_end_utc"],
                set_={
                    "fetched_at_utc": statement.excluded.fetched_at_utc,
                    "record_count": statement.excluded.record_count,
                    "malformed_count": statement.excluded.malformed_count,
                },
            )
            await session.execute(statement)
            await session.commit()

    async def find_covering_window(
        self, station: Station, start_utc: datetime, end_utc: datetime
    ) -> SyncWindow | None:
        """Latest sync window that fully contains ``[start_utc, end_utc]``."""
        statement = (
            select(SyncWindow)
            .where(
                SyncWindow.station_id == station.aemet_id,
                SyncWindow.window_start_utc <= start_utc,
                SyncWindow.window_end_utc >= end_utc,
            )
            .order_by(SyncWindow.fetched_at_utc.desc())
            .limit(1)
        )
        async with self._sessions() as session:
            return (await session.execute(statement)).scalar_one_or_none()

    async def last_sync(self, station: Station) -> SyncWindow | None:
        """Most recent sync window for a station (status reporting)."""
        statement = (
            select(SyncWindow)
            .where(SyncWindow.station_id == station.aemet_id)
            .order_by(SyncWindow.fetched_at_utc.desc())
            .limit(1)
        )
        async with self._sessions() as session:
            return (await session.execute(statement)).scalar_one_or_none()

    async def purge_windows_before(self, station: Station, cutoff: datetime) -> int:
        """Drop bookkeeping rows wholly older than ``cutoff`` (housekeeping)."""
        statement = delete(SyncWindow).where(
            SyncWindow.station_id == station.aemet_id,
            SyncWindow.window_end_utc < cutoff,
        )
        async with self._sessions() as session:
            result = await session.execute(statement)
            await session.commit()
        return int(getattr(result, "rowcount", 0) or 0)

    async def cache_stats(self) -> list[dict[str, object]]:
        """Per-station cache summary: stored days, records and sync windows."""
        measurements = select(
            Measurement.station_id,
            func.count(func.distinct(func.date(Measurement.datetime_utc))).label("days"),
            func.count().label("records"),
        ).group_by(Measurement.station_id)
        windows = select(SyncWindow.station_id, func.count().label("windows")).group_by(
            SyncWindow.station_id
        )
        async with self._sessions() as session:
            measure_rows = (await session.execute(measurements)).all()
            window_rows = (await session.execute(windows)).all()
        by_station = {
            row.station_id: {
                "station_id": row.station_id,
                "days": int(row.days),
                "records": int(row.records),
                "windows": 0,
            }
            for row in measure_rows
        }
        for row in window_rows:
            entry = by_station.setdefault(
                row.station_id,
                {"station_id": row.station_id, "days": 0, "records": 0, "windows": 0},
            )
            entry["windows"] = int(row.windows)
        return list(by_station.values())

    async def clear_cache(self, station_id: str | None = None) -> dict[str, int]:
        """Delete stored measurements and sync bookkeeping (optionally one station)."""
        measurements = delete(Measurement)
        windows = delete(SyncWindow)
        if station_id is not None:
            measurements = measurements.where(Measurement.station_id == station_id)
            windows = windows.where(SyncWindow.station_id == station_id)
        async with self._sessions() as session:
            measure_result = await session.execute(measurements)
            window_result = await session.execute(windows)
            await session.commit()
        return {
            "measurements": int(getattr(measure_result, "rowcount", 0) or 0),
            "sync_windows": int(getattr(window_result, "rowcount", 0) or 0),
        }

    async def aclose(self) -> None:
        """Dispose the engine."""
        await self._engine.dispose()
