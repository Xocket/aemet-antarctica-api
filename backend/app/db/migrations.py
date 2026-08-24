"""Programmatic migration runner (production startup path)."""

from __future__ import annotations

import logging

from alembic import command
from alembic.config import Config

logger = logging.getLogger(__name__)


def run_migrations(alembic_ini_path: str = "alembic.ini", database_url: str | None = None) -> None:
    """Apply all pending migrations (``upgrade head``)."""
    configuration = Config(alembic_ini_path)
    if database_url:
        configuration.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(configuration, "head")
    logger.info("db.migrations.applied")
