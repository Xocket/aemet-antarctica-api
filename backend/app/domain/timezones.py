"""Time zone handling (FR-5, FR-10, FR-11; ADR-0002).

The single pipeline for every datetime in the system::

    naive input ──parse_tz──▶ aware (caller zone) ──▶ UTC
        storage / bucketing in UTC (+ station zone for day/month bounds)
    UTC ──▶ Europe/Madrid ──▶ ISO-8601 with explicit +01:00 / +02:00

Input datetimes are *naive* strings qualified by the ``tz`` parameter, which
accepts either an IANA zone name (``Europe/Berlin``) or a fixed offset
(``+02:00``) — the challenge offers both spellings (FR-5). When ``tz`` is
omitted, UTC is assumed.

DST semantics for IANA zones follow PEP 495: ambiguous local times resolve
with ``fold=0`` (first occurrence), nonexistent times shift with the pre-gap
offset. Both behaviours are pinned by tests (`tests/unit/test_dst.py`).
"""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

MADRID = ZoneInfo("Europe/Madrid")

_FIXED_OFFSET_PATTERN = re.compile(r"^(?P<sign>[+-])(?P<hh>\d{2}):(?P<mm>\d{2})$")


class TimeZoneError(ValueError):
    """Raised when the ``tz`` parameter is not a valid IANA zone or offset."""


def parse_tz(tz: str | None) -> tzinfo:
    """Build a tzinfo from an IANA name or a ``±HH:MM`` offset.

    ``None``/empty defaults to UTC (AMB-1). Raises :class:`TimeZoneError`
    with a helpful message for anything else (the API layer maps it to 422).
    """
    if tz is None or not tz.strip():
        return UTC
    text = tz.strip()

    if text.upper() == "UTC":
        return UTC

    if match := _FIXED_OFFSET_PATTERN.match(text):
        hours, minutes = int(match["hh"]), int(match["mm"])
        if hours > 14 or minutes > 59 or (hours == 14 and minutes > 0):
            raise TimeZoneError(f"Invalid UTC offset '{tz}' (max +14:00 / -14:00, minutes < 60)")
        delta = timedelta(hours=hours, minutes=minutes)
        if match["sign"] == "-":
            delta = -delta
        return timezone(delta)

    try:
        return ZoneInfo(text)
    except (ZoneInfoNotFoundError, ValueError, OSError) as exc:
        raise TimeZoneError(
            f"Unknown time zone '{tz}'. Use an IANA name (e.g. 'Europe/Berlin') "
            "or a fixed offset (e.g. '+02:00')."
        ) from exc


def localize(naive: datetime, tz: tzinfo) -> datetime:
    """Attach a timezone to a naive datetime (fold=0 for DST edges)."""
    if naive.tzinfo is not None:
        raise ValueError("datetime is already aware")
    return naive.replace(tzinfo=tz)


def to_utc(aware: datetime) -> datetime:
    """Normalise an aware datetime to UTC."""
    return aware.astimezone(UTC)


def to_madrid(aware: datetime) -> datetime:
    """Convert an aware datetime to Europe/Madrid (CET/CEST)."""
    return aware.astimezone(MADRID)


def render_madrid(aware: datetime) -> str:
    """ISO-8601 string in Europe/Madrid **with** the DST offset (FR-10).

    ``+01:00`` in winter (CET), ``+02:00`` in summer (CEST) — the offset is
    always explicit, never implicit UTC.
    """
    return to_madrid(aware).isoformat()
