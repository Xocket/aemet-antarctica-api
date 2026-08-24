"""Parsing of raw AEMET Antarctica records into domain observations (FR-9).

Source record shape (10-minute series)::

    {
      "nombre": "BASE JUAN CARLOS I",
      "fhora": "2024-01-05T13:20:00",
      "temp": "1.2",
      "pres": "990.4",
      "vel":   "8.3"
    }

Rules:
- ``fhora`` may be naive (interpreted in the configurable source timezone —
  AEMET publishes UTC, see ADR-0002/AMB-5), carry a ``Z``/offset, or use a
  space separator; all accepted forms normalise to aware UTC.
- Metric values may be missing (``null``, ``""``); decimal commas tolerated.
- Malformed records are skipped and *counted* (quality reporting), never
  silently dropped.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.domain.models import Observation
from app.domain.stations import Station


@dataclass(frozen=True, slots=True)
class ParseResult:
    """Parsed observations plus quality counters for meta reporting."""

    observations: list[Observation]
    malformed: int


def parse_float(value: Any) -> float | None:
    """Best-effort float conversion; missing/unparseable → ``None``.

    Handles the shapes observed in the live API: JSON numbers, numeric
    strings (decimal comma tolerated), and the string ``"NaN"`` which AEMET
    uses for missing values — must become ``None``, never ``float("nan")``.
    """
    if value is None:
        return None
    if isinstance(value, int | float):
        result = float(value)
    else:
        text = value.strip() if isinstance(value, str) else str(value).strip()
        if not text or text.lower() == "nan":
            return None
        try:
            result = float(text.replace(",", "."))
        except ValueError:
            return None
    return None if math.isnan(result) else result


def parse_fhora(value: Any, source_tz: ZoneInfo) -> datetime | None:
    """Normalise the source timestamp to aware UTC."""
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip().replace(" ", "T")
    if text.endswith(("Z", "z")):
        text = f"{text[:-1]}+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=source_tz)
    return parsed.astimezone(UTC)


def parse_one(
    record: Mapping[str, Any], station: Station, source_tz: ZoneInfo
) -> Observation | None:
    """Convert a raw record; ``None`` if the record is unusable."""
    datetime_utc = parse_fhora(record.get("fhora"), source_tz)
    if datetime_utc is None:
        return None
    station_name = str(record.get("nombre") or station.label).strip()
    return Observation(
        station_id=station.aemet_id,
        station_name=station_name,
        datetime_utc=datetime_utc,
        temperature=parse_float(record.get("temp")),
        pressure=parse_float(record.get("pres")),
        speed=parse_float(record.get("vel")),
    )


def parse_many(
    records: Iterable[Mapping[str, Any]], station: Station, source_tz: ZoneInfo
) -> ParseResult:
    """Parse a batch of raw records, counting malformed ones."""
    observations: list[Observation] = []
    malformed = 0
    for record in records:
        if not isinstance(record, Mapping):
            malformed += 1
            continue
        observation = parse_one(record, station, source_tz)
        if observation is None:
            malformed += 1
        else:
            observations.append(observation)
    return ParseResult(observations=observations, malformed=malformed)
