"""Repository tests against a real (temp-file) SQLite database (FR-14)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import sqlalchemy as sa
from app.db.models import Base, SyncWindow
from app.db.repository import ObservationsRepository
from app.domain.models import Observation
from app.domain.stations import STATIONS
from sqlalchemy.ext.asyncio import create_async_engine

JCI = STATIONS["juan_carlos_i"]


def observation(dt_utc: datetime, temp: float | None = 1.5) -> Observation:
    return Observation(
        station_id=JCI.aemet_id,
        station_name="JCI Estacion meteorologica",
        datetime_utc=dt_utc,
        temperature=temp,
        pressure=990.0,
        speed=8.0,
    )


@pytest.fixture
async def repository(tmp_path: Path) -> ObservationsRepository:
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/test.db")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    repo = ObservationsRepository(engine)
    yield repo
    await repo.aclose()


class TestUpsertAndFetch:
    async def test_roundtrip(self, repository: ObservationsRepository) -> None:
        base = datetime(2026, 2, 10, tzinfo=UTC)
        observations = [observation(base + timedelta(minutes=10 * i)) for i in range(5)]
        written = await repository.upsert_measurements(observations)
        assert written == 5

        loaded = await repository.fetch_range(JCI, base, base + timedelta(minutes=40))
        assert len(loaded) == 5
        assert loaded[0].temperature == 1.5
        # Datetimes come back tz-aware UTC.
        assert loaded[0].datetime_utc.tzinfo is UTC

    async def test_upsert_is_idempotent_and_updates(
        self, repository: ObservationsRepository
    ) -> None:
        moment = datetime(2026, 2, 10, 12, tzinfo=UTC)
        await repository.upsert_measurements([observation(moment, temp=1.0)])
        await repository.upsert_measurements([observation(moment, temp=2.0)])
        loaded = await repository.fetch_range(JCI, moment, moment)
        assert len(loaded) == 1
        assert loaded[0].temperature == 2.0

    async def test_range_is_inclusive_both_ends(self, repository: ObservationsRepository) -> None:
        start = datetime(2026, 2, 10, tzinfo=UTC)
        end = datetime(2026, 2, 10, 0, 30, tzinfo=UTC)
        await repository.upsert_measurements([observation(start), observation(end)])
        loaded = await repository.fetch_range(JCI, start, end)
        assert len(loaded) == 2

    async def test_stations_do_not_mix(self, repository: ObservationsRepository) -> None:
        moment = datetime(2026, 2, 10, tzinfo=UTC)
        await repository.upsert_measurements([Observation("89070", "GdC", moment, 1.0, None, None)])
        loaded = await repository.fetch_range(JCI, moment, moment)
        assert loaded == []

    async def test_empty_write_is_a_noop(self, repository: ObservationsRepository) -> None:
        assert await repository.upsert_measurements([]) == 0


class TestSyncWindows:
    async def test_covering_window_found(self, repository: ObservationsRepository) -> None:
        start = datetime(2026, 2, 10, tzinfo=UTC)
        end = datetime(2026, 2, 11, tzinfo=UTC)
        await repository.record_sync_window(
            JCI, start, end, record_count=144, fetched_at=datetime(2026, 8, 24, 12, tzinfo=UTC)
        )
        covering = await repository.find_covering_window(
            JCI,
            datetime(2026, 2, 10, 6, tzinfo=UTC),
            datetime(2026, 2, 10, 18, tzinfo=UTC),
        )
        assert isinstance(covering, SyncWindow)
        assert covering.record_count == 144

    async def test_partial_overlap_is_not_covering(
        self, repository: ObservationsRepository
    ) -> None:
        start = datetime(2026, 2, 10, tzinfo=UTC)
        end = datetime(2026, 2, 11, tzinfo=UTC)
        await repository.record_sync_window(
            JCI, start, end, record_count=144, fetched_at=datetime(2026, 8, 24, 12, tzinfo=UTC)
        )
        assert (
            await repository.find_covering_window(JCI, start, datetime(2026, 2, 12, tzinfo=UTC))
            is None
        )

    async def test_last_sync_reports_most_recent(self, repository: ObservationsRepository) -> None:
        day1 = datetime(2026, 2, 10, tzinfo=UTC)
        day2 = datetime(2026, 2, 11, tzinfo=UTC)
        await repository.record_sync_window(
            JCI, day1, day2, 144, fetched_at=datetime(2026, 8, 24, 12, tzinfo=UTC)
        )
        await repository.record_sync_window(
            JCI, day2, day2, 0, fetched_at=datetime(2026, 8, 24, 13, tzinfo=UTC)
        )
        last = await repository.last_sync(JCI)
        assert last is not None
        assert last.window_start_utc == day2

    async def test_purge_old_windows(self, repository: ObservationsRepository) -> None:
        old_start = datetime(2026, 1, 1, tzinfo=UTC)
        old_end = datetime(2026, 1, 2, tzinfo=UTC)
        await repository.record_sync_window(
            JCI, old_start, old_end, 10, fetched_at=datetime(2026, 8, 24, 12, tzinfo=UTC)
        )
        await repository.record_sync_window(
            JCI,
            datetime(2026, 2, 10, tzinfo=UTC),
            datetime(2026, 2, 11, tzinfo=UTC),
            10,
            fetched_at=datetime(2026, 8, 24, 12, tzinfo=UTC),
        )
        removed = await repository.purge_windows_before(JCI, datetime(2026, 2, 1, tzinfo=UTC))
        assert removed == 1

    async def test_re_recording_same_span_upserts_instead_of_duplicating(
        self, repository: ObservationsRepository
    ) -> None:
        start = datetime(2026, 2, 10, tzinfo=UTC)
        end = datetime(2026, 2, 11, tzinfo=UTC)
        await repository.record_sync_window(
            JCI,
            start,
            end,
            record_count=144,
            fetched_at=datetime(2026, 8, 24, 12, tzinfo=UTC),
            malformed_count=2,
        )
        await repository.record_sync_window(
            JCI,
            start,
            end,
            record_count=200,
            fetched_at=datetime(2026, 8, 24, 13, tzinfo=UTC),
            malformed_count=5,
        )
        async with repository._engine.connect() as connection:
            count = (
                await connection.execute(sa.text("SELECT COUNT(*) FROM sync_windows"))
            ).scalar_one()
        assert count == 1
        covering = await repository.find_covering_window(JCI, start, end)
        assert covering is not None
        assert covering.record_count == 200
        assert covering.malformed_count == 5
        assert covering.fetched_at_utc == datetime(2026, 8, 24, 13, tzinfo=UTC)
