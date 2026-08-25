"""Service tests: cache-first path, TTL staleness, single-flight (FR-15..FR-17).

AEMET is mocked (respx); the SQLite repository uses a temp file; the clock
is a controllable fake so TTL expiry is deterministic.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest
import respx
from app.aemet.client import AemetClient
from app.core.config import Settings
from app.db.models import Base
from app.db.repository import ObservationsRepository
from app.domain.aggregation import Aggregation
from app.domain.models import Metric
from app.domain.stations import STATIONS
from app.service.observations import ObservationsRequest
from app.sync.service import ObservationsService, align_to_days
from httpx import Response
from sqlalchemy.ext.asyncio import create_async_engine

BASE = "https://opendata.aemet.es/opendata/api"
DATOS_URL = "https://opendata.aemet.es/opendata/sh/svc123/data.json"
JCI = STATIONS["juan_carlos_i"]


class FakeClock:
    def __init__(self, start: datetime) -> None:
        self.now = start

    def __call__(self) -> datetime:
        return self.now


class NoSleep:
    async def __call__(self, seconds: float) -> None:
        pass


def make_records(day: str) -> list[dict[str, object]]:
    return [
        {
            "nombre": "JCI Estacion meteorologica",
            "fhora": f"{day}T{hour:02d}:{minute:02d}:00Z",
            "temp": float(hour),
            "pres": 990.0,
            "vel": 5.0,
        }
        for hour in range(0, 2)
        for minute in (0, 30)
    ]


def aemet_route(day_start: str, day_end: str, station_id: str = "89064") -> respx.Route:
    return respx.get(
        f"{BASE}/antartida/datos/fechaini/{day_start}T00:00:00UTC"
        f"/fechafin/{day_end}T00:00:00UTC/estacion/{station_id}"
    )


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock(datetime(2026, 8, 24, 12, tzinfo=UTC))


@pytest.fixture
async def service(tmp_path: Path, clock: FakeClock) -> ObservationsService:
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/svc.db")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    settings = Settings(
        AEMET_API_KEY="test-key",
        CACHE_TTL_HISTORICAL_HOURS=24,
        CACHE_TTL_RECENT_MINUTES=15,
        SCHEDULER_RECENT_WINDOW_HOURS=48,
    )
    client = AemetClient(
        settings,
        http=httpx.AsyncClient(base_url=BASE),
        limiter=None,
        sleep=NoSleep(),
    )
    return ObservationsService(client, ObservationsRepository(engine), settings, clock=clock)


def request_for(
    start: str, end: str, aggregation: Aggregation = Aggregation.NONE
) -> ObservationsRequest:
    return ObservationsRequest(
        station=JCI,
        start_utc=datetime.fromisoformat(start),
        end_utc=datetime.fromisoformat(end),
        aggregation=aggregation,
        types=frozenset(Metric),
    )


class TestAlignToDays:
    def test_expand_to_whole_days(self) -> None:
        aligned = align_to_days(
            datetime(2026, 2, 10, 6, 30, tzinfo=UTC),
            datetime(2026, 2, 11, 18, 0, tzinfo=UTC),
        )
        assert aligned == (
            datetime(2026, 2, 10, tzinfo=UTC),
            datetime(2026, 2, 12, tzinfo=UTC),
        )

    def test_exact_midnight_end_is_not_extended(self) -> None:
        aligned = align_to_days(
            datetime(2026, 2, 10, tzinfo=UTC),
            datetime(2026, 2, 11, tzinfo=UTC),
        )
        assert aligned == (
            datetime(2026, 2, 10, tzinfo=UTC),
            datetime(2026, 2, 11, tzinfo=UTC),
        )


@respx.mock
async def test_first_call_fetches_and_second_is_cache_hit(
    service: ObservationsService, clock: FakeClock
) -> None:
    resolution = aemet_route("2026-02-10", "2026-02-11").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    datos = respx.get(DATOS_URL).mock(return_value=Response(200, json=make_records("2026-02-10")))

    request = request_for("2026-02-10T00:00:00+00:00", "2026-02-10T02:00:00+00:00")

    first = await service.get_observations(request)
    assert first.cache.hit is False
    assert len(first.rows) == 4
    assert resolution.call_count == 1
    assert datos.call_count == 1

    second = await service.get_observations(request)
    assert second.cache.hit is True
    assert second.rows == first.rows
    assert resolution.call_count == 1  # no new upstream calls
    assert datos.call_count == 1


@respx.mock
async def test_rows_filtered_to_exact_requested_window(
    service: ObservationsService,
) -> None:
    aemet_route("2026-02-10", "2026-02-11").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=make_records("2026-02-10")))

    result = await service.get_observations(
        request_for("2026-02-10T00:30:00+00:00", "2026-02-10T01:00:00+00:00")
    )
    # Only 00:30 and 01:00 samples — day-aligned fetch, exact-window response.
    assert [row.datetime for row in result.rows] == [
        "2026-02-10T01:30:00+01:00",
        "2026-02-10T02:00:00+01:00",
    ]


@respx.mock
async def test_historical_ttl_expiry_triggers_refetch(
    service: ObservationsService, clock: FakeClock
) -> None:
    resolution = aemet_route("2026-02-10", "2026-02-11").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=make_records("2026-02-10")))
    request = request_for("2026-02-10T00:00:00+00:00", "2026-02-10T02:00:00+00:00")

    await service.get_observations(request)
    assert resolution.call_count == 1

    clock.now += timedelta(hours=25)  # beyond the 24h historical TTL
    result = await service.get_observations(request)
    assert result.cache.hit is False
    assert resolution.call_count == 2  # refetched


@respx.mock
async def test_recent_window_uses_short_ttl(service: ObservationsService, clock: FakeClock) -> None:
    # Window ends "now-ish" (Aug 24): recent TTL of 15 minutes applies.
    aemet_route("2026-08-24", "2026-08-25").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=[]))

    request = ObservationsRequest(
        station=JCI,
        start_utc=clock.now - timedelta(minutes=30),
        end_utc=clock.now,
        aggregation=Aggregation.NONE,
        types=frozenset(Metric),
    )
    await service.get_observations(request)
    clock.now += timedelta(minutes=16)  # just past the recent TTL
    result = await service.get_observations(request)
    assert result.cache.hit is False


@respx.mock
async def test_concurrent_identical_requests_single_flight(
    service: ObservationsService,
) -> None:
    import asyncio

    aemet_route("2026-02-10", "2026-02-11").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    datos = respx.get(DATOS_URL).mock(return_value=Response(200, json=make_records("2026-02-10")))
    request = request_for("2026-02-10T00:00:00+00:00", "2026-02-10T02:00:00+00:00")

    results = await asyncio.gather(*(service.get_observations(request) for _ in range(8)))
    assert results is not None
    assert all(r.rows == results[0].rows for r in results)
    assert sum(1 for r in results if not r.cache.hit) == 1  # one miss, rest hits
    # The datos URL is downloaded exactly once across all eight callers.
    assert datos.call_count == 1


@respx.mock
async def test_empty_source_window_is_cached_as_absence(
    service: ObservationsService, clock: FakeClock
) -> None:
    resolution = aemet_route("2026-08-18", "2026-08-19").mock(
        return_value=Response(200, json={"estado": 404, "datos": None})
    )
    request = request_for("2026-08-18T00:00:00+00:00", "2026-08-19T00:00:00+00:00")

    first = await service.get_observations(request)
    assert first.rows == []
    assert first.cache.hit is False

    second = await service.get_observations(request)
    assert second.cache.hit is True  # absence cached, no second call
    assert resolution.call_count == 1


@respx.mock
async def test_malformed_count_propagates_from_fetch_and_cache(
    service: ObservationsService,
) -> None:
    aemet_route("2026-02-10", "2026-02-11").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    payload: list[object] = [
        make_records("2026-02-10")[0],
        {"temp": "1.0"},  # malformed: no usable timestamp
        "garbage",  # malformed: not a mapping
    ]
    respx.get(DATOS_URL).mock(return_value=Response(200, json=payload))
    request = request_for("2026-02-10T00:00:00+00:00", "2026-02-10T02:00:00+00:00")

    first = await service.get_observations(request)
    assert first.cache.hit is False
    assert first.malformed == 2

    second = await service.get_observations(request)
    assert second.cache.hit is True
    assert second.malformed == 2  # counter survives cache hits


@respx.mock
async def test_aggregation_uses_cached_data(
    service: ObservationsService,
) -> None:
    aemet_route("2026-02-10", "2026-02-11").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=make_records("2026-02-10")))

    result = await service.get_observations(
        request_for("2026-02-10T00:00:00+00:00", "2026-02-10T02:00:00+00:00")
    )
    raw_count = len(result.rows)

    hourly = await service.get_observations(
        request_for("2026-02-10T00:00:00+00:00", "2026-02-10T02:00:00+00:00", Aggregation.HOURLY)
    )
    assert raw_count == 4
    assert len(hourly.rows) == 2
    assert hourly.rows[0].count == 2
    assert hourly.cache.hit is True  # aggregated from cache, no refetch
