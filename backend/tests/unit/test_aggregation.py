"""Unit tests for time aggregation (FR-7, FR-8; ADR-0003)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from app.domain.aggregation import Aggregation, aggregate
from app.domain.models import Observation

UTC_TZ = UTC


def obs(dt_utc: datetime, temp: float | None = 1.0, speed: float | None = 2.0) -> Observation:
    return Observation(
        station_id="89064",
        station_name="TEST",
        datetime_utc=dt_utc,
        temperature=temp,
        pressure=None,
        speed=speed,
    )


class TestHourly:
    def test_means_and_counts_per_hour(self) -> None:
        base = datetime(2024, 1, 5, 13, 0, tzinfo=UTC)
        samples = [
            obs(base, temp=0.0, speed=10.0),
            obs(base + timedelta(minutes=10), temp=2.0, speed=20.0),
            obs(base + timedelta(minutes=20), temp=4.0, speed=30.0),
            obs(base + timedelta(hours=1), temp=9.0, speed=90.0),
        ]
        rows = aggregate(samples, Aggregation.HOURLY, UTC_TZ)
        assert len(rows) == 2
        assert rows[0].bucket_start_utc == base
        assert rows[0].count == 3
        assert rows[0].temperature == pytest.approx(2.0)
        assert rows[0].speed == pytest.approx(20.0)
        assert rows[1].count == 1
        assert rows[1].temperature == pytest.approx(9.0)

    def test_null_values_excluded_from_mean_but_counted(self) -> None:
        base = datetime(2024, 1, 5, 13, 0, tzinfo=UTC)
        samples = [
            obs(base, temp=None, speed=10.0),
            obs(base + timedelta(minutes=10), temp=6.0, speed=None),
        ]
        rows = aggregate(samples, Aggregation.HOURLY, UTC_TZ)
        assert rows[0].count == 2
        assert rows[0].temperature == pytest.approx(6.0)
        assert rows[0].speed == pytest.approx(10.0)

    def test_all_null_metric_yields_none(self) -> None:
        base = datetime(2024, 1, 5, 13, 0, tzinfo=UTC)
        samples = [obs(base, temp=None), obs(base + timedelta(minutes=10), temp=None)]
        rows = aggregate(samples, Aggregation.HOURLY, UTC_TZ)
        assert rows[0].temperature is None


class TestDaily:
    def test_daily_buckets_in_station_timezone(self) -> None:
        day1 = datetime(2024, 1, 5, 5, 30, tzinfo=UTC)
        day2 = datetime(2024, 1, 6, 18, 45, tzinfo=UTC)
        rows = aggregate(
            [obs(day1, temp=10.0), obs(day2, temp=20.0)],
            Aggregation.DAILY,
            UTC_TZ,
        )
        assert len(rows) == 2
        assert rows[0].bucket_start_utc == datetime(2024, 1, 5, tzinfo=UTC)
        assert rows[1].bucket_start_utc == datetime(2024, 1, 6, tzinfo=UTC)
        assert rows[0].temperature == pytest.approx(10.0)
        assert rows[1].temperature == pytest.approx(20.0)

    def test_same_utc_instant_different_station_zone(self) -> None:
        # 2024-01-05T23:30Z is Jan 5 in UTC but Jan 6 in Madrid (+01).
        instant = datetime(2024, 1, 5, 23, 30, tzinfo=UTC)
        rows_utc = aggregate([obs(instant)], Aggregation.DAILY, UTC)
        rows_madrid = aggregate([obs(instant)], Aggregation.DAILY, ZoneInfo("Europe/Madrid"))
        assert rows_utc[0].bucket_start_utc == datetime(2024, 1, 5, tzinfo=UTC)
        # Madrid's Jan-6 bucket starts at Madrid midnight = Jan 5 23:00Z.
        assert rows_madrid[0].bucket_start_utc == datetime(2024, 1, 5, 23, 0, tzinfo=UTC)


class TestMonthly:
    def test_month_start_buckets(self) -> None:
        jan = datetime(2024, 1, 15, 12, 0, tzinfo=UTC)
        feb = datetime(2024, 2, 10, 12, 0, tzinfo=UTC)
        mar = datetime(2024, 3, 20, 12, 0, tzinfo=UTC)
        rows = aggregate(
            [obs(jan, temp=0.0), obs(feb, temp=10.0), obs(mar, temp=20.0)],
            Aggregation.MONTHLY,
            UTC_TZ,
        )
        assert len(rows) == 3
        assert rows[0].bucket_start_utc == datetime(2024, 1, 1, tzinfo=UTC)
        assert rows[1].bucket_start_utc == datetime(2024, 2, 1, tzinfo=UTC)
        assert rows[2].bucket_start_utc == datetime(2024, 3, 1, tzinfo=UTC)


class TestEdges:
    def test_empty_input(self) -> None:
        for agg in (Aggregation.HOURLY, Aggregation.DAILY, Aggregation.MONTHLY):
            assert aggregate([], agg, UTC_TZ) == []

    def test_none_bypass_is_defended(self) -> None:
        with pytest.raises(ValueError, match="NONE"):
            aggregate([obs(datetime(2024, 1, 5, tzinfo=UTC))], Aggregation.NONE, UTC_TZ)

    def test_unsorted_input_is_sorted(self) -> None:
        base = datetime(2024, 1, 5, 13, 0, tzinfo=UTC)
        samples = [obs(base + timedelta(hours=1)), obs(base)]
        rows = aggregate(samples, Aggregation.HOURLY, UTC_TZ)
        assert rows[0].bucket_start_utc == base

    def test_partial_bucket_is_included(self) -> None:
        # Single sample at 13:40 → its hourly bucket starts at 13:00.
        sample = obs(datetime(2024, 1, 5, 13, 40, tzinfo=UTC))
        rows = aggregate([sample], Aggregation.HOURLY, UTC_TZ)
        assert len(rows) == 1
        assert rows[0].count == 1

    def test_gap_days_do_not_emit_empty_buckets(self) -> None:
        # Samples on Jan 5 and Jan 20 only: pandas resample would
        # materialise 16 daily bins; gap days must be skipped.
        samples = [
            obs(datetime(2024, 1, 5, 12, tzinfo=UTC)),
            obs(datetime(2024, 1, 20, 12, tzinfo=UTC)),
        ]
        rows = aggregate(samples, Aggregation.DAILY, UTC_TZ)
        assert [row.bucket_start_utc.day for row in rows] == [5, 20]
        assert all(row.count == 1 for row in rows)
