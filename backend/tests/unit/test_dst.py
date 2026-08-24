"""DST test suite (FR-11) — explicitly confirms the challenge's DST concern.

Covers the three conversions that matter:
1. *Input qualification* — naive datetimes interpreted in a caller zone
   (fixed offset or IANA, including DST-observing zones).
2. *Output rendering* — Europe/Madrid with explicit +01:00/+02:00 across
   both EU transitions (spring forward, fall back).
3. *Bucket boundaries* — daily/monthly buckets honour the station zone's
   DST (demonstrated with Europe/Madrid as station zone).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from app.domain.aggregation import Aggregation, aggregate
from app.domain.models import Observation
from app.domain.timezones import (
    TimeZoneError,
    localize,
    parse_tz,
    render_madrid,
    to_utc,
)


def obs_at(dt_utc: datetime, temp: float = 1.0) -> Observation:
    return Observation(
        station_id="89064",
        station_name="TEST",
        datetime_utc=dt_utc,
        temperature=temp,
        pressure=None,
        speed=None,
    )


class TestInputTimeZoneQualification:
    def test_default_is_utc(self) -> None:
        naive = datetime(2024, 8, 10, 12, 0, 0)
        assert to_utc(localize(naive, parse_tz(None))) == datetime(2024, 8, 10, 12, 0, tzinfo=UTC)

    def test_fixed_offset_plus_two(self) -> None:
        naive = datetime(2024, 8, 10, 12, 0, 0)
        aware = localize(naive, parse_tz("+02:00"))
        assert to_utc(aware) == datetime(2024, 8, 10, 10, 0, tzinfo=UTC)

    def test_fixed_offset_negative(self) -> None:
        aware = localize(datetime(2024, 8, 10, 0, 30), parse_tz("-03:30"))
        assert to_utc(aware) == datetime(2024, 8, 10, 4, 0, tzinfo=UTC)

    def test_iana_zone_summer_and_winter(self) -> None:
        berlin = parse_tz("Europe/Berlin")
        summer = to_utc(localize(datetime(2024, 8, 10, 12, 0), berlin))
        winter = to_utc(localize(datetime(2024, 1, 10, 12, 0), berlin))
        assert summer == datetime(2024, 8, 10, 10, 0, tzinfo=UTC)  # CEST +02:00
        assert winter == datetime(2024, 1, 10, 11, 0, tzinfo=UTC)  # CET +01:00

    def test_nonexistent_local_time_uses_pre_gap_offset(self) -> None:
        # 2024-03-31 02:30 does not exist in Europe/Berlin (02:00→03:00).
        # fold=0 semantics: interpreted as CET (+01:00) → 01:30 UTC.
        berlin = parse_tz("Europe/Berlin")
        ghost = to_utc(localize(datetime(2024, 3, 31, 2, 30), berlin))
        assert ghost == datetime(2024, 3, 31, 1, 30, tzinfo=UTC)

    def test_ambiguous_local_time_takes_first_occurrence(self) -> None:
        # 2024-10-27 02:30 occurs twice in Europe/Berlin; fold=0 → CEST (+02:00).
        berlin = parse_tz("Europe/Berlin")
        first = to_utc(localize(datetime(2024, 10, 27, 2, 30), berlin))
        assert first == datetime(2024, 10, 27, 0, 30, tzinfo=UTC)

    def test_invalid_zone_names_rejected(self) -> None:
        for bad in ("Mars/Olympus", "+99:00", "not-a-zone", "Europe/*"):
            with pytest.raises(TimeZoneError):
                parse_tz(bad)

    def test_boundary_offsets(self) -> None:
        assert to_utc(localize(datetime(2024, 1, 1), parse_tz("+14:00"))) == datetime(
            2023, 12, 31, 10, 0, tzinfo=UTC
        )
        with pytest.raises(TimeZoneError):
            parse_tz("+14:30")


class TestMadridOutputRendering:
    """EU transitions 2024: spring 2024-03-31 01:00 UTC, fall 2024-10-27 01:00 UTC."""

    def test_winter_offset_is_plus_one(self) -> None:
        instant = datetime(2024, 1, 15, 12, 0, tzinfo=UTC)
        assert render_madrid(instant) == "2024-01-15T13:00:00+01:00"

    def test_summer_offset_is_plus_two(self) -> None:
        instant = datetime(2024, 7, 15, 12, 0, tzinfo=UTC)
        assert render_madrid(instant) == "2024-07-15T14:00:00+02:00"

    def test_spring_forward_minute_by_minute(self) -> None:
        before = datetime(2024, 3, 31, 0, 59, tzinfo=UTC)
        after = datetime(2024, 3, 31, 1, 1, tzinfo=UTC)
        assert render_madrid(before) == "2024-03-31T01:59:00+01:00"
        assert render_madrid(after) == "2024-03-31T03:01:00+02:00"
        # The local time 02:xx never appears in the output.
        assert "T02:" not in {render_madrid(before), render_madrid(after)}

    def test_fall_back_produces_both_offsets_for_same_wall_time(self) -> None:
        # Both instants render as 02:30 local, but with different offsets —
        # the explicit offset is what disambiguates them (FR-10).
        first = datetime(2024, 10, 27, 0, 30, tzinfo=UTC)
        second = datetime(2024, 10, 27, 1, 30, tzinfo=UTC)
        assert render_madrid(first) == "2024-10-27T02:30:00+02:00"
        assert render_madrid(second) == "2024-10-27T02:30:00+01:00"

    def test_transition_instants_themselves(self) -> None:
        switch = datetime(2024, 3, 31, 1, 0, tzinfo=UTC)  # 02:00 CET → 03:00 CEST
        assert render_madrid(switch) == "2024-03-31T03:00:00+02:00"
        switch_back = datetime(2024, 10, 27, 1, 0, tzinfo=UTC)  # 03:00→02:00
        assert render_madrid(switch_back) == "2024-10-27T02:00:00+01:00"

    def test_offsets_across_many_years(self) -> None:
        """Property-style check: Madrid is always UTC+1 or UTC+2, never naive."""
        instant = datetime(2020, 1, 1, tzinfo=UTC)
        while instant.year <= 2030:
            rendered = render_madrid(instant)
            assert rendered.endswith(("+01:00", "+02:00"))
            instant += timedelta(days=47)  # pseudo-random walk across seasons


class TestDstAwareBucketBoundaries:
    """Daily buckets follow the station zone's midnight, DST included."""

    def test_daily_bucket_starts_shift_with_dst(self) -> None:
        station_tz = ZoneInfo("Europe/Madrid")
        # Hourly samples covering 2024-03-30T00:00Z → 2024-04-01T00:00Z:
        # three Madrid calendar days (Mar 30, Mar 31, Apr 1). Mar 31 only
        # has 23 hours (02:00→03:00 local) and from Apr 1 onwards Madrid
        # midnight falls at 22:00Z instead of 23:00Z.
        samples: list[Observation] = []
        moment = datetime(2024, 3, 30, 0, 0, tzinfo=UTC)
        while moment <= datetime(2024, 4, 1, 0, 0, tzinfo=UTC):
            samples.append(obs_at(moment))
            moment += timedelta(hours=1)
        assert len(samples) == 49

        rows = aggregate(samples, Aggregation.DAILY, station_tz)
        assert len(rows) == 3
        # Bucket starts at Madrid midnight: 23:00Z (+01), 23:00Z (+01), 22:00Z (+02)
        assert rows[0].bucket_start_utc == datetime(2024, 3, 29, 23, 0, tzinfo=UTC)
        assert rows[1].bucket_start_utc == datetime(2024, 3, 30, 23, 0, tzinfo=UTC)
        assert rows[2].bucket_start_utc == datetime(2024, 3, 31, 22, 0, tzinfo=UTC)
        # The DST day has 23 hourly samples; normal days have 24 — partial
        # boundary buckets are reported by their true sample count.
        assert [row.count for row in rows] == [23, 23, 3]
