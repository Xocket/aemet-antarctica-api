"""Unit tests for the AEMET record parser (FR-9)."""

from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from app.aemet.parser import parse_fhora, parse_float, parse_many, parse_one
from app.domain.stations import Station

STATION = Station(slug="test", aemet_id="89064", label="Meteo Station Juan Carlos I")
UTC_TZ = ZoneInfo("UTC")


class TestParseFloat:
    def test_plain_string(self) -> None:
        assert parse_float("1.25") == 1.25

    def test_comma_decimal(self) -> None:
        assert parse_float("1,25") == 1.25

    def test_missing_variants(self) -> None:
        assert parse_float(None) is None
        assert parse_float("") is None
        assert parse_float("   ") is None

    def test_unparseable(self) -> None:
        assert parse_float("n/a") is None

    def test_numeric_types(self) -> None:
        assert parse_float(3) == 3.0
        assert parse_float(2.5) == 2.5

    def test_nan_string_is_missing(self) -> None:
        # Observed in the live API: absent values arrive as the string "NaN".
        assert parse_float("NaN") is None
        assert parse_float("nan") is None

    def test_float_nan_is_missing(self) -> None:
        assert parse_float(float("nan")) is None


class TestParseFhora:
    def test_naive_utc(self) -> None:
        assert parse_fhora("2024-01-05T13:20:00", UTC_TZ) == datetime(
            2024, 1, 5, 13, 20, tzinfo=UTC
        )

    def test_space_separator(self) -> None:
        assert parse_fhora("2024-01-05 13:20:00", UTC_TZ) == datetime(
            2024, 1, 5, 13, 20, tzinfo=UTC
        )

    def test_z_suffix(self) -> None:
        assert parse_fhora("2024-01-05T13:20:00Z", UTC_TZ) == datetime(
            2024, 1, 5, 13, 20, tzinfo=UTC
        )

    def test_source_timezone_applied_when_naive(self) -> None:
        madrid = ZoneInfo("Europe/Madrid")
        # 13:20 Madrid (UTC+1 in January) == 12:20 UTC
        assert parse_fhora("2024-01-05T13:20:00", madrid) == datetime(
            2024, 1, 5, 12, 20, tzinfo=UTC
        )

    def test_invalid(self) -> None:
        assert parse_fhora("not-a-date", UTC_TZ) is None
        assert parse_fhora(None, UTC_TZ) is None
        assert parse_fhora("", UTC_TZ) is None


class TestParseOne:
    def test_full_record(self) -> None:
        record = {
            "nombre": "BASE JUAN CARLOS I",
            "fhora": "2024-01-05T13:20:00",
            "temp": "1.2",
            "pres": "990.4",
            "vel": "8.3",
        }
        observation = parse_one(record, STATION, UTC_TZ)
        assert observation is not None
        assert observation.station_name == "BASE JUAN CARLOS I"
        assert observation.datetime_utc == datetime(2024, 1, 5, 13, 20, tzinfo=UTC)
        assert observation.temperature == 1.2
        assert observation.pressure == 990.4
        assert observation.speed == 8.3

    def test_missing_metrics_become_none(self) -> None:
        record = {"nombre": "X", "fhora": "2024-01-05T13:20:00"}
        observation = parse_one(record, STATION, UTC_TZ)
        assert observation is not None
        assert observation.temperature is None
        assert observation.pressure is None
        assert observation.speed is None

    def test_record_without_timestamp_is_unusable(self) -> None:
        assert parse_one({"temp": "1"}, STATION, UTC_TZ) is None

    def test_fallback_station_label(self) -> None:
        record = {"fhora": "2024-01-05T13:20:00"}
        observation = parse_one(record, STATION, UTC_TZ)
        assert observation is not None
        assert observation.station_name == STATION.label


class TestParseMany:
    def test_quality_counter(self) -> None:
        records = [
            {"fhora": "2024-01-05T13:20:00", "temp": "1.0"},
            {"temp": "1.0"},  # malformed: no timestamp
            "garbage",  # malformed: not a mapping
        ]
        result = parse_many(records, STATION, UTC_TZ)
        assert len(result.observations) == 1
        assert result.malformed == 2

    def test_empty(self) -> None:
        result = parse_many([], STATION, UTC_TZ)
        assert result.observations == []
        assert result.malformed == 0
