"""Async engine and session factory (FR-14, ADR-0004).

SQLite best practices applied at connection time:
- WAL journal mode (concurrent readers while a writer commits),
- ``busy_timeout`` (writers queue instead of failing instantly),
- ``foreign_keys=ON`` (defensive; no FKs currently defined).

A file-backed database is created lazily inside its parent directory.
"""

from __future__ import annotations

import logging
from pathlib import Path

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from app.core.config import Settings

logger = logging.getLogger(__name__)

_SQLITE_PRAGMAS = (
    "PRAGMA journal_mode=WAL",
    "PRAGMA busy_timeout=5000",
    "PRAGMA foreign_keys=ON",
    "PRAGMA synchronous=NORMAL",
)


def build_engine(settings: Settings) -> AsyncEngine:
    """Create the async engine with SQLite pragmas wired in."""
    _ensure_sqlite_directory(settings.database_url)
    engine = create_async_engine(settings.database_url, echo=False, pool_pre_ping=True)

    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection: object, _record: object) -> None:
        cursor = dbapi_connection.cursor()  # type: ignore[attr-defined]
        try:
            for pragma in _SQLITE_PRAGMAS:
                cursor.execute(pragma)
        finally:
            cursor.close()

    logger.info("db.engine.ready url=%s", _redact_url(settings.database_url))
    return engine


def _ensure_sqlite_directory(url: str) -> None:
    """Create the parent directory of a file-backed SQLite database."""
    prefix = "sqlite+aiosqlite:///"
    if not url.startswith(prefix):
        return
        # Non-file URLs (e.g. :memory:) need no directory.
    raw_path = url[len(prefix) :]
    if raw_path in (":memory:", "") or raw_path.startswith("?"):
        return
    Path(raw_path).parent.mkdir(parents=True, exist_ok=True)


def _redact_url(url: str) -> str:
    """Keep credentials out of logs, just in case one day they appear."""
    if "@" in url:
        scheme, rest = url.split("://", 1)
        credentials, target = rest.rsplit("@", 1)
        user = credentials.split(":", 1)[0]
        return f"{scheme}://{user}:***@{target}"
    return url
