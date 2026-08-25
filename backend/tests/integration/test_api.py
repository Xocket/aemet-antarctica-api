"""Integration tests for the observations/stations API (FR-4..FR-10).

AEMET is mocked at the HTTP boundary (respx); the full in-process stack
(validation → cache-first service → SQLite → render) runs for real against
a temp database.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest
import respx
from app.aemet.client import AemetClient
from app.core.config import Settings
from app.db.repository import ObservationsRepository
from app.main import create_app
from app.sync.service import ObservationsService
from fastapi import FastAPI
from httpx import AsyncClient, Response
from sqlalchemy.ext.asyncio import create_async_engine

BASE = "https://opendata.aemet.es/opendata/api"
DATOS_URL = "https://opendata.aemet.es/opendata/sh/abc123/data.json"

RECORDS = [
    {
        "nombre": "JCI Estacion meteorologica",
        "fhora": "2024-01-04T23:00:00Z",
        "temp": 1.0,
        "pres": 990.0,
        "vel": 8.0,
    },
    {
        "nombre": "JCI Estacion meteorologica",
        "fhora": "2024-01-04T23:10:00Z",
        "temp": 2.0,
        "pres": 991.0,
        "vel": 10.0,
    },
]


class NoSleep:
    async def __call__(self, seconds: float) -> None:
        pass


@pytest.fixture
async def app(tmp_path: Path) -> AsyncIterator[FastAPI]:
    application = create_app()
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/api.db")
    repository = ObservationsRepository(engine)
    await repository.create_all()
    settings = Settings(AEMET_API_KEY="test-key", SCHEDULER_ENABLED=False)
    test_client = AemetClient(
        settings,
        http=httpx.AsyncClient(base_url=BASE),
        limiter=None,
        sleep=NoSleep(),
    )
    application.state.observations_service = ObservationsService(test_client, repository, settings)
    yield application
    await test_client.aclose()
    await repository.aclose()


def resolution_route(start_aemet: str, end_aemet: str, station_id: str = "89064"):
    return respx.get(
        f"{BASE}/antartida/datos/fechaini/{start_aemet}/fechafin/{end_aemet}/estacion/{station_id}"
    )


@pytest.fixture
def datos_route() -> respx.Route:
    return respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))


def url(**params: str) -> str:
    base = "/api/v1/observations?station=juan_carlos_i"
    return base + "".join(f"&{key}={value}" for key, value in params.items())


# Query window [2024-01-04T22:00Z, 2024-01-05T00:00Z) in +02:00 terms; the
# service fetches the day-aligned span 2024-01-04T00:00Z..2024-01-05T00:00Z.
ALIGNED = ("2024-01-04T00:00:00UTC", "2024-01-05T00:00:00UTC")


@respx.mock
async def test_raw_series_rendered_in_madrid_with_offset(
    client: AsyncClient[None, None], datos_route: respx.Route
) -> None:
    # Inputs in +02:00 → UTC window [22:00 Jan 4, 00:00 Jan 5).
    resolution_route(*ALIGNED).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    response = await client.get(
        url(start="2024-01-05T00:00:00", end="2024-01-05T02:00:00", tz="%2B02:00")
    )
    assert response.status_code == 200
    body = response.json()
    assert body["meta"]["input_timezone"] == "+02:00"
    assert body["meta"]["count"] == 2
    # 23:00Z + 1h (winter CET) = 00:00+01:00 Madrid.
    assert body["data"][0]["datetime"] == "2024-01-05T00:00:00+01:00"
    assert body["data"][0]["temperature"] == 1.0
    assert datos_route.called


@respx.mock
async def test_type_filter_returns_only_selected_metrics(
    client: AsyncClient[None, None], datos_route: respx.Route
) -> None:
    resolution_route(*ALIGNED).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    response = await client.get(
        url(
            start="2024-01-05T00:00:00",
            end="2024-01-05T02:00:00",
            tz="%2B02:00",
            types="speed",
        )
    )
    body = response.json()
    assert body["meta"]["types"] == ["speed"]
    assert body["data"][0]["speed"] == 8.0
    assert "temperature" not in body["data"][0]  # exclude_none drops unselected
    assert "pressure" not in body["data"][0]


@respx.mock
async def test_hourly_aggregation_with_count(
    client: AsyncClient[None, None], datos_route: respx.Route
) -> None:
    resolution_route(*ALIGNED).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    response = await client.get(
        url(
            start="2024-01-05T00:00:00",
            end="2024-01-05T02:00:00",
            tz="%2B02:00",
            aggregation="hourly",
        )
    )
    body = response.json()
    assert body["meta"]["count"] == 1
    row = body["data"][0]
    assert row["count"] == 2
    assert row["temperature"] == pytest.approx(1.5)
    assert row["pressure"] == pytest.approx(990.5)
    assert row["speed"] == pytest.approx(9.0)


@respx.mock
async def test_csv_format_streams_attachment(
    client: AsyncClient[None, None], datos_route: respx.Route
) -> None:
    resolution_route(*ALIGNED).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    response = await client.get(
        url(
            start="2024-01-05T00:00:00",
            end="2024-01-05T02:00:00",
            tz="%2B02:00",
            format="csv",
        )
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment" in response.headers["content-disposition"]
    lines = response.text.strip().splitlines()
    assert lines[0] == "station,datetime,temperature,pressure,speed,count"
    assert len(lines) == 3


@respx.mock
async def test_malformed_source_records_reported_in_meta(
    client: AsyncClient[None, None],
) -> None:
    resolution_route(*ALIGNED).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    payload = [
        RECORDS[0],
        {"fhora": "garbage-time"},  # malformed: unparseable timestamp
        "not-a-mapping",  # malformed: wrong shape
    ]
    respx.get(DATOS_URL).mock(return_value=Response(200, json=payload))
    response = await client.get(
        url(start="2024-01-05T00:00:00", end="2024-01-05T02:00:00", tz="%2B02:00")
    )
    assert response.status_code == 200
    body = response.json()
    assert body["meta"]["count"] == 1
    assert body["meta"]["malformed_source_records"] == 2


@respx.mock
async def test_empty_window_returns_empty_data_not_error(client: AsyncClient[None, None]) -> None:
    resolution_route("2024-06-01T00:00:00UTC", "2024-06-02T00:00:00UTC").mock(
        return_value=Response(200, json={"estado": 404, "datos": None})
    )
    response = await client.get(url(start="2024-06-01T00:00:00", end="2024-06-02T00:00:00"))
    assert response.status_code == 200
    assert response.json()["data"] == []


@respx.mock
async def test_pagination_limit_and_offset(
    client: AsyncClient[None, None], datos_route: respx.Route
) -> None:
    resolution_route(*ALIGNED).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    response = await client.get(
        url(
            start="2024-01-05T00:00:00",
            end="2024-01-05T02:00:00",
            tz="%2B02:00",
            limit="1",
            offset="1",
        )
    )
    body = response.json()
    assert body["meta"]["count"] == 2
    assert len(body["data"]) == 1
    assert body["data"][0]["datetime"] == "2024-01-05T00:10:00+01:00"


async def test_stations_catalogue(client: AsyncClient[None, None]) -> None:
    response = await client.get("/api/v1/stations")
    assert response.status_code == 200
    stations = response.json()["stations"]
    assert {s["slug"] for s in stations} == {"juan_carlos_i", "gabriel_de_castilla"}
    assert {s["aemet_id"] for s in stations} == {"89064", "89070"}


# --------------------------------------------------------------------------- #
# validation & error paths                                                     #
# --------------------------------------------------------------------------- #


async def test_unknown_station_is_422_with_options(client: AsyncClient[None, None]) -> None:
    response = await client.get(url(start="2024-01-01T00:00:00", end="2024-01-02T00:00:00"))
    # default station param missing here would be FastAPI's own 422; add explicitly
    response = await client.get(
        "/api/v1/observations?station=nowhere&start=2024-01-01T00:00:00&end=2024-01-02T00:00:00"
    )
    assert response.status_code == 422
    body = response.json()
    assert "juan_carlos_i" in body["detail"]
    assert body["request_id"]


async def test_bad_datetime_format_is_422(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations?station=juan_carlos_i&start=2024-01-01&end=2024-01-02T00:00:00"
    )
    assert response.status_code == 422


async def test_offset_in_datetime_rejected(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations"
        "?station=juan_carlos_i&start=2024-01-01T00:00:00%2B01:00&end=2024-01-02T00:00:00"
    )
    assert response.status_code == 422


async def test_end_before_start_is_422(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations"
        "?station=juan_carlos_i&start=2024-01-02T00:00:00&end=2024-01-01T00:00:00"
    )
    assert response.status_code == 422
    assert "later" in response.json()["detail"]


async def test_five_year_span_guard(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations"
        "?station=juan_carlos_i&start=2010-01-01T00:00:00&end=2024-01-01T00:00:00"
    )
    assert response.status_code == 422
    assert "guard" in response.json()["detail"]


async def test_invalid_timezone_is_422_with_hint(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations"
        "?station=juan_carlos_i&start=2024-01-01T00:00:00&end=2024-01-02T00:00:00&tz=Mars/Olympus"
    )
    assert response.status_code == 422
    assert "IANA" in response.json()["detail"]


async def test_invalid_aggregation_enum_is_422(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations"
        "?station=juan_carlos_i&start=2024-01-01T00:00:00&end=2024-01-02T00:00:00"
        "&aggregation=weekly"
    )
    assert response.status_code == 422


async def test_missing_api_key_yields_503_envelope(client: AsyncClient[None, None]) -> None:
    # Fixture client has a key; simulate unconfigured by replacing state.
    client._transport.app.state.observations_service = None  # type: ignore[union-attr]
    response = await client.get(
        "/api/v1/observations"
        "?station=juan_carlos_i&start=2024-01-01T00:00:00&end=2024-01-02T00:00:00"
    )
    assert response.status_code == 503
    assert response.json()["title"] == "Service not configured"


async def test_request_id_header_present(client: AsyncClient[None, None]) -> None:
    response = await client.get("/healthz")
    assert response.headers.get("x-request-id")


async def test_request_id_echoed_when_supplied(client: AsyncClient[None, None]) -> None:
    response = await client.get("/healthz", headers={"X-Request-ID": "my-trace-42"})
    assert response.headers["x-request-id"] == "my-trace-42"


def test_records_fixture_is_valid() -> None:
    # Guards against accidental edits to the constants above.
    assert RECORDS[0]["fhora"].endswith("Z")
    assert datetime(2024, 1, 4, 23, 0, tzinfo=UTC).isoformat().startswith("2024-01-04")
