"""Time aggregation of observation series (FR-7; ADR-0003).

Bucketing rules:
- ``hourly``  → fixed 1-hour buckets (timezone-invariant).
- ``daily``/``monthly`` → boundaries computed in the **station's timezone**
  (both Antarctic stations are UTC, but the engine is generic and DST-correct
  for any station zone — pinned by tests).
- Aggregation is the arithmetic mean of each metric over the bucket,
  missing-value-safe (NaNs excluded); the row ``count`` reports how many
  samples fell into the bucket, including partial buckets.

Implemented with pandas ``resample`` behind this module boundary, so the
rest of the codebase stays pandas-free (ADR-0003).
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, tzinfo
from enum import StrEnum
from typing import Any

import pandas as pd

from app.domain.models import Observation


class Aggregation(StrEnum):
    """User-selectable aggregation levels (FR-7)."""

    NONE = "none"
    HOURLY = "hourly"
    DAILY = "daily"
    MONTHLY = "monthly"


_AGG_FREQUENCY: dict[Aggregation, str] = {
    Aggregation.HOURLY: "h",
    Aggregation.DAILY: "D",
    Aggregation.MONTHLY: "MS",  # month start
}


@dataclass(frozen=True, slots=True)
class AggregatedRow:
    """One aggregated bucket (bucket start expressed in UTC)."""

    bucket_start_utc: datetime
    count: int
    temperature: float | None
    pressure: float | None
    speed: float | None


def _or_none(value: Any) -> float | None:
    """NaN/None → ``None``, else float — missing metrics stay missing."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(number) else number


def aggregate(
    observations: Sequence[Observation],
    aggregation: Aggregation,
    station_tz: tzinfo,
) -> list[AggregatedRow]:
    """Aggregate observations into buckets defined in ``station_tz``.

    ``aggregation=NONE`` must bypass this function (defended); empty input
    returns an empty list.
    """
    if aggregation is Aggregation.NONE:
        raise ValueError("Aggregation.NONE bypasses aggregation entirely")
    if not observations:
        return []

    index = pd.DatetimeIndex([obs.datetime_utc for obs in observations])
    frame = pd.DataFrame(
        {
            "temperature": [obs.temperature for obs in observations],
            "pressure": [obs.pressure for obs in observations],
            "speed": [obs.speed for obs in observations],
        },
        index=index,
    ).sort_index()

    frequency = _AGG_FREQUENCY[aggregation]
    local = frame.tz_convert(station_tz)
    grouped = local.resample(frequency, label="left", closed="left")
    means = grouped.mean()
    counts = grouped.size()

    rows: list[AggregatedRow] = []
    for position in range(len(means)):
        bucket_count = int(counts.iloc[position])
        if bucket_count == 0:
            # ``resample`` materialises every bin in the index range; bins
            # without samples (data gaps) are not part of the dataset and
            # would render as null noise in charts — skip them.
            continue
        bucket_timestamp = means.index[position]
        rows.append(
            AggregatedRow(
                bucket_start_utc=bucket_timestamp.to_pydatetime().astimezone(UTC),
                count=bucket_count,
                temperature=_or_none(means.iloc[position, 0]),
                pressure=_or_none(means.iloc[position, 1]),
                speed=_or_none(means.iloc[position, 2]),
            )
        )
    return rows
