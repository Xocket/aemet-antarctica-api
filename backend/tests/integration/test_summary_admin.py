"""Integration tests for summary, stations-status and admin sync (FR-21)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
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
from httpx import ASGITransport, AsyncClient, Response
from sqlalchemy.ext.asyncio import create_async_engine

BASE = "https://opendata.aemet.es/opendata/api"
DATOS_URL = "https://opendata.aemet.es/opendata/sh/sum123/data.json"

RECORDS = [
    {
        "nombre": "JCI Estacion meteorologica",
        "fhora": "2024-01-05T00:00:00Z",
        "temp": 1.0,
        "pres": 990.0,
        "vel": 8.0,
    },
    {
        "nombre": "JCI Estacion meteorologica",
        "fhora": "2024-01-05T00:10:00Z",
        "temp": None,
        "pres": None,
        "vel": 9.0,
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


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[AsyncClient[None, None]]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as async_client:
        yield async_client


@respx.mock
async def test_summary_reports_counts_and_availability(client: AsyncClient[None, None]) -> None:
    respx.get(
        f"{BASE}/antartida/datos/fechaini/2024-01-05T00:00:00UTC"
        f"/fechafin/2024-01-06T00:00:00UTC/estacion/89064"
    ).mock(return_value=Response(200, json={"estado": 200, "datos": DATOS_URL}))
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))

    response = await client.get(
        "/api/v1/observations/summary"
        "?station=juan_carlos_i&start=2024-01-05T00:00:00&end=2024-01-05T01:00:00"
    )
    assert response.status_code == 200
    body = response.json()
    summary = body["summary"]
    assert summary["rows"] == 2
    assert summary["first_datetime"] == "2024-01-05T00:00:00+00:00"
    assert summary["last_datetime"] == "2024-01-05T00:10:00+00:00"
    assert summary["metrics"]["temperature"] == {"available": 1, "missing": 1}
    assert summary["metrics"]["speed"] == {"available": 2, "missing": 0}


async def test_stations_include_sync_status(client: AsyncClient[None, None]) -> None:
    response = await client.get("/api/v1/stations")
    assert response.status_code == 200
    stations = response.json()["stations"]
    assert len(stations) == 2
    by_slug = {s["slug"]: s for s in stations}
    assert by_slug["juan_carlos_i"]["status"]["last_sync_utc"] is None


@respx.mock
async def test_admin_sync_triggers_refresh(client: AsyncClient[None, None]) -> None:
    respx.get(url__startswith=f"{BASE}/antartida/datos/").mock(
        return_value=Response(200, json={"estado": 404, "datos": None})
    )
    response = await client.post("/api/v1/admin/sync")
    assert response.status_code == 202
    assert response.json() == {"triggered": True}
    # The background refresh completes within the ASGI request cycle, so both
    # stations now report a recorded (empty) sync window.
    stations = (await client.get("/api/v1/stations")).json()["stations"]
    assert all(station["status"]["last_sync_utc"] is not None for station in stations)


@respx.mock
async def test_admin_sync_rejects_bad_token(
    client: AsyncClient[None, None], monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(
        settings.admin_sync_token, "get_secret_value", lambda: "sekrit", raising=False
    )
    response = await client.post("/api/v1/admin/sync", headers={"Authorization": "Bearer nope"})
    assert response.status_code == 401


@respx.mock
async def test_admin_logs_tails_ring_buffer(client: AsyncClient[None, None]) -> None:
    # Generate activity first: a fresh app instance starts with an empty tail.
    logging.getLogger("aemet.test-probe").info("probe-info-entry")
    response = await client.get("/api/v1/admin/logs?limit=50")
    assert response.status_code == 200
    body = response.json()
    assert body["count"] >= 1
    record = body["records"][-1]
    assert set(record.keys()) == {"timestamp", "level", "logger", "message", "request_id"}
    assert any("probe-info-entry" in entry["message"] for entry in body["records"])


@respx.mock
async def test_admin_logs_level_filter(client: AsyncClient[None, None]) -> None:
    logging.getLogger("aemet.test-probe").error("probe-error-entry")
    response = await client.get("/api/v1/admin/logs?level=ERROR&limit=100")
    body = response.json()
    assert body["count"] >= 1
    assert all(entry["level"] in ("ERROR", "CRITICAL") for entry in body["records"])
    assert any("probe-error-entry" in entry["message"] for entry in body["records"])


@respx.mock
async def test_admin_logs_csv_download(client: AsyncClient[None, None]) -> None:
    response = await client.get("/api/v1/admin/logs?format=csv&limit=10")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    lines = response.text.strip().splitlines()
    assert lines[0] == "timestamp,level,logger,message,request_id"


async def test_request_lifecycle_is_logged(client: AsyncClient[None, None]) -> None:
    """Every HTTP request lands in the log tail, correlated by request id."""
    from app.core.logging import get_log_buffer

    response = await client.get("/api/v1/stations")
    assert response.status_code == 200
    request_id = response.headers.get("x-request-id")
    assert request_id

    buffer = get_log_buffer()
    assert buffer is not None
    records = [r for r in buffer.snapshot() if r.message.startswith("http.request")]
    assert any(
        f"request_id={request_id}" in r.message and "status=200" in r.message for r in records
    )


@respx.mock
async def test_stream_logs_lifecycle(client: AsyncClient[None, None]) -> None:
    """The streaming path reports start/chunk/done records to the tail."""
    from app.core.logging import get_log_buffer

    respx.get(url__startswith=f"{BASE}/antartida/datos/").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))

    response = await client.get(
        "/api/v1/observations/stream"
        "?station=juan_carlos_i&start=2024-01-05T00:00:00&end=2024-01-06T00:00:00"
    )
    assert response.status_code == 200

    buffer = get_log_buffer()
    assert buffer is not None
    messages = [r.message for r in buffer.snapshot()]
    assert any(m.startswith("stream.start station=juan_carlos_i") for m in messages)
    assert any(m.startswith("stream.chunk station=juan_carlos_i") for m in messages)
    assert any(m.startswith("stream.done station=juan_carlos_i") for m in messages)


@respx.mock
async def test_stations_include_public_cache_stats(client: AsyncClient[None, None]) -> None:
    """Cache totals are public (no token) via the stations catalogue."""
    respx.get(
        f"{BASE}/antartida/datos/fechaini/2024-01-05T00:00:00UTC"
        f"/fechafin/2024-01-06T00:00:00UTC/estacion/89064"
    ).mock(return_value=Response(200, json={"estado": 200, "datos": DATOS_URL}))
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))
    await client.get(
        "/api/v1/observations/summary"
        "?station=juan_carlos_i&start=2024-01-05T00:00:00&end=2024-01-05T01:00:00"
    )

    response = await client.get("/api/v1/stations")
    assert response.status_code == 200
    stations = response.json()["stations"]
    by_slug = {s["slug"]: s for s in stations}
    jci = by_slug["juan_carlos_i"]["status"]
    assert jci["cached_days"] == 1
    assert jci["cached_records"] == 2
    assert jci["cache_windows"] == 1
    assert by_slug["gabriel_de_castilla"]["status"]["cached_records"] == 0


@respx.mock
async def test_admin_cache_clear_empties_and_allows_refetch(
    client: AsyncClient[None, None], app: FastAPI
) -> None:
    respx.get(
        f"{BASE}/antartida/datos/fechaini/2024-01-05T00:00:00UTC"
        f"/fechafin/2024-01-06T00:00:00UTC/estacion/89064"
    ).mock(return_value=Response(200, json={"estado": 200, "datos": DATOS_URL}))
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))
    await client.get(
        "/api/v1/observations/summary"
        "?station=juan_carlos_i&start=2024-01-05T00:00:00&end=2024-01-05T01:00:00"
    )

    response = await client.post("/api/v1/admin/cache/clear")
    assert response.status_code == 200
    removed = response.json()
    assert removed["measurements"] == 2
    assert removed["sync_windows"] == 1

    stations = (await client.get("/api/v1/stations")).json()["stations"]
    assert all(s["status"]["cached_records"] == 0 for s in stations)

    # A new query refetches from upstream and repopulates the cache.
    respx.get(
        f"{BASE}/antartida/datos/fechaini/2024-01-05T00:00:00UTC"
        f"/fechafin/2024-01-06T00:00:00UTC/estacion/89064"
    ).mock(return_value=Response(200, json={"estado": 200, "datos": DATOS_URL}))
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))
    summary = await client.get(
        "/api/v1/observations/summary"
        "?station=juan_carlos_i&start=2024-01-05T00:00:00&end=2024-01-05T01:00:00"
    )
    assert summary.status_code == 200
    assert summary.json()["summary"]["rows"] == 2


@respx.mock
async def test_admin_cache_clear_per_station_and_token(
    client: AsyncClient[None, None], monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(
        settings.admin_sync_token, "get_secret_value", lambda: "sekrit", raising=False
    )
    unauthorized = await client.post("/api/v1/admin/cache/clear", json={"station": "89064"})
    assert unauthorized.status_code == 401

    unknown = await client.post(
        "/api/v1/admin/cache/clear",
        json={"station": "mars_base"},
        headers={"Authorization": "Bearer sekrit"},
    )
    assert unknown.status_code == 422

    response = await client.post(
        "/api/v1/admin/cache/clear",
        json={"station": "89064"},
        headers={"Authorization": "Bearer sekrit"},
    )
    assert response.status_code == 200
    assert response.json() == {"measurements": 0, "sync_windows": 0}
