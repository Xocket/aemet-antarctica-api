"""Migration runner tests (FR-14).

Covers the three startup paths: a fresh database, a legacy volume whose
tables predate Alembic (stamp-then-upgrade), and an idempotent re-run.
"""

from __future__ import annotations

from pathlib import Path

import sqlalchemy as sa
from app.db.migrations import run_migrations
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

_LEGACY_SCHEMA = [
    "CREATE TABLE measurements ("
    "station_id VARCHAR(16) NOT NULL, "
    "datetime_utc DATETIME NOT NULL, "
    "station_name VARCHAR(128) NOT NULL, "
    "temperature FLOAT, pressure FLOAT, speed FLOAT, "
    "PRIMARY KEY (station_id, datetime_utc))",
    "CREATE TABLE sync_windows ("
    "id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, "
    "station_id VARCHAR(16) NOT NULL, "
    "window_start_utc DATETIME NOT NULL, "
    "window_end_utc DATETIME NOT NULL, "
    "fetched_at_utc DATETIME NOT NULL, "
    "record_count INTEGER NOT NULL DEFAULT 0)",
]


def _url(tmp_path: Path) -> str:
    return f"sqlite+aiosqlite:///{tmp_path}/mig.db"


async def _columns(engine: AsyncEngine, table: str) -> list[str]:
    async with engine.connect() as connection:
        return await connection.run_sync(
            lambda sync_conn: [col["name"] for col in sa.inspect(sync_conn).get_columns(table)]
        )


async def _version(engine: AsyncEngine) -> str | None:
    async with engine.connect() as connection:
        return await connection.run_sync(
            lambda sync_conn: sync_conn.execute(
                sa.text("SELECT version_num FROM alembic_version")
            ).scalar_one()
        )


async def test_fresh_database_migrates_to_head(tmp_path: Path) -> None:
    engine = create_async_engine(_url(tmp_path))
    await run_migrations(engine, database_url=_url(tmp_path))

    assert "malformed_count" in await _columns(engine, "sync_windows")
    assert await _version(engine) == "0002"
    await engine.dispose()


async def test_legacy_volume_is_stamped_then_upgraded(tmp_path: Path) -> None:
    engine = create_async_engine(_url(tmp_path))
    async with engine.begin() as connection:
        for ddl in _LEGACY_SCHEMA:
            await connection.execute(sa.text(ddl))
        await connection.execute(
            sa.text(
                "INSERT INTO sync_windows (station_id, window_start_utc, window_end_utc, "
                "fetched_at_utc, record_count) VALUES "
                "('89064', '2026-01-01 00:00:00', '2026-01-02 00:00:00', "
                "'2026-08-24 12:00:00', 10), "
                "('89064', '2026-01-01 00:00:00', '2026-01-02 00:00:00', "
                "'2026-08-24 13:00:00', 20)"
            )
        )

    await run_migrations(engine, database_url=_url(tmp_path))

    assert "malformed_count" in await _columns(engine, "sync_windows")
    assert await _version(engine) == "0002"
    # Pre-existing duplicates were pruned; the unique span constraint holds.
    async with engine.connect() as connection:
        count = await connection.run_sync(
            lambda sync_conn: sync_conn.execute(
                sa.text("SELECT COUNT(*) FROM sync_windows")
            ).scalar_one()
        )
    assert count == 1
    await engine.dispose()


async def test_rerun_is_idempotent(tmp_path: Path) -> None:
    engine = create_async_engine(_url(tmp_path))
    await run_migrations(engine, database_url=_url(tmp_path))
    await run_migrations(engine, database_url=_url(tmp_path))

    assert await _version(engine) == "0002"
    await engine.dispose()
