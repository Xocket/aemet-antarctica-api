"""Programmatic migration runner (production startup path).

Migrations run inside the application's event loop: the caller injects a
sync SQLAlchemy connection through Alembic's config attributes, so the
environment script never needs ``asyncio.run`` (impossible inside a
running loop).

Databases created before Alembic existed (tables present, no
``alembic_version``) are stamped to ``0001`` first, then upgraded — the
standard adoption path for pre-existing SQLite volumes.
"""

from __future__ import annotations

import logging

import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine

logger = logging.getLogger(__name__)


async def run_migrations(
    engine: AsyncEngine,
    *,
    database_url: str | None = None,
    alembic_ini_path: str = "alembic.ini",
) -> None:
    """Apply all pending migrations (``upgrade head``) via the async engine."""
    configuration = Config(alembic_ini_path)
    if database_url:
        configuration.set_main_option("sqlalchemy.url", database_url)

    def apply(connection: Connection) -> None:
        inspector = sa.inspect(connection)
        has_tables = inspector.has_table("measurements")
        has_version = inspector.has_table("alembic_version")
        configuration.attributes["connection"] = connection
        if has_tables and not has_version:
            logger.info("db.migrations.stamping_legacy_schema")
            command.stamp(configuration, "0001")
        command.upgrade(configuration, "head")

    async with engine.begin() as connection:
        await connection.run_sync(apply)
    logger.info("db.migrations.applied")
