"""Parser tests against the real AEMET payload (recorded fixture).

The fixture was captured from the live API (see ``scripts/probe_api.py``)
so these tests pin the *observed* response shape: numeric metric values,
``"NaN"`` strings for missing data, and ``Z``-suffixed UTC timestamps.
"""

from __future__ import annotations

import itertools
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from app.aemet.parser import parse_many
from app.domain.models import Observation
from app.domain.stations import STATIONS

FIXTURE = Path(__file__).parents[1] / "fixtures" / "aemet_raw_sample.json"
UTC_TZ = ZoneInfo("UTC")


def _records(station_id: str) -> list[dict[str, object]]:
    payload = json.loads(FIXTURE.read_text(encoding="utf-8"))
    records = payload[station_id]
    assert isinstance(records, list)
    return records


def test_fixture_parses_completely_for_both_stations() -> None:
    for station in STATIONS.values():
        result = parse_many(_records(station.aemet_id), station, UTC_TZ)
        assert result.malformed == 0
        assert len(result.observations) > 100


def test_fixture_values_and_names_match_reality() -> None:
    station = STATIONS["juan_carlos_i"]
    raw = _records("89064")
    first = parse_many(raw, station, UTC_TZ).observations[0]
    assert isinstance(first, Observation)
    assert first.station_id == "89064"
    assert first.station_name == "JCI Estacion meteorologica"
    # Timestamp normalised from the fixture's own fhora (Z-suffixed UTC).
    assert first.datetime_utc.isoformat() == raw[0]["fhora"].replace("Z", "+00:00")
    assert first.temperature is not None and -80 < first.temperature < 40
    assert first.pressure is not None and 900 < first.pressure < 1100
    assert first.speed is not None and first.speed >= 0


def test_series_is_ten_minute_cadence() -> None:
    station = STATIONS["gabriel_de_castilla"]
    observations = parse_many(_records("89070"), station, UTC_TZ).observations
    deltas = {
        (later.datetime_utc - earlier.datetime_utc).total_seconds() / 60
        for earlier, later in itertools.pairwise(observations)
    }
    assert deltas == {10.0}
