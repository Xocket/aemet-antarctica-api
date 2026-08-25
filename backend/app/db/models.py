"""ORM models (FR-14).

Two tables:

- ``measurements``: natural key ``(station_id, datetime_utc)`` — the unit of
  idempotent upserts. Datetimes are stored as naive UTC via :class:`UTCDateTime`
  (SQLite has no native tz-aware type); the decorator re-attaches UTC on read
  so domain objects never carry naive datetimes.
- ``sync_windows``: bookkeeping of successfully fetched windows per station —
  the basis for coverage checks and TTL staleness (FR-15).
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, UniqueConstraint, types
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class UTCDateTime(types.TypeDecorator[datetime]):
    """Store aware datetimes as naive UTC; return them aware (UTC)."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        return value.replace(tzinfo=UTC)


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


class Measurement(Base):
    """One 10-minute sample from a station."""

    __tablename__ = "measurements"

    station_id: Mapped[str] = mapped_column(String(16), primary_key=True)
    datetime_utc: Mapped[datetime] = mapped_column(UTCDateTime, primary_key=True)
    station_name: Mapped[str] = mapped_column(String(128))
    temperature: Mapped[float | None]
    pressure: Mapped[float | None]
    speed: Mapped[float | None]

    def __repr__(self) -> str:
        return f"Measurement({self.station_id}, {self.datetime_utc})"


class SyncWindow(Base):
    """A window successfully fetched from AEMET for a station.

    Recording a window (even one that returned zero records: AEMET answers
    ``estado=404`` authoritatively for empty ranges) lets the cache serve
    subsequent queries for that span without hitting the source again.
    """

    __tablename__ = "sync_windows"
    __table_args__ = (
        UniqueConstraint(
            "station_id",
            "window_start_utc",
            "window_end_utc",
            name="uq_sync_window_span",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    station_id: Mapped[str] = mapped_column(String(16), index=True)
    window_start_utc: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    window_end_utc: Mapped[datetime] = mapped_column(UTCDateTime)
    fetched_at_utc: Mapped[datetime] = mapped_column(UTCDateTime)
    record_count: Mapped[int] = mapped_column(Integer, default=0)
    malformed_count: Mapped[int] = mapped_column(Integer, default=0)

    def __repr__(self) -> str:
        return (
            f"SyncWindow({self.station_id}, "
            f"[{self.window_start_utc} .. {self.window_end_utc}], "
            f"fetched={self.fetched_at_utc}, records={self.record_count})"
        )
