"""Integration tests for the SSE streaming endpoint (ADR-0008).

AEMET is mocked (respx); the assertions pin the contract the frontend
streaming hook relies on: ordered ``progress`` events with monotonic day
counts, ``data`` events only for raw aggregation, and a ``done`` event
whose payload equals ``GET /observations`` for the same query.
"""

from __future__ import annotations

import json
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
DATOS_URL = "https://opendata.aemet.es/opendata/sh/stream123/data.json"


class NoSleep:
    async def __call__(self, seconds: float) -> None:
        pass


@pytest.fixture
async def app(tmp_path: Path) -> AsyncIterator[FastAPI]:
    application = create_app()
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/stream.db")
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


def parse_sse(body: str) -> list[tuple[str, dict[str, object]]]:
    events: list[tuple[str, dict[str, object]]] = []
    for block in body.strip().split("\n\n"):
        if not block:
            continue
        event_name = ""
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event: "):
                event_name = line[len("event: ") :]
            elif line.startswith("data: "):
                data_lines.append(line[len("data: ") :])
        events.append((event_name, json.loads("\n".join(data_lines))))
    return events


def records_for_day(day: str) -> list[dict[str, object]]:
    """Six 10-minute samples spread over the day."""
    return [
        {
            "nombre": "JCI Estacion meteorologica",
            "fhora": f"{day}T{hour:02d}:00:00Z",
            "temp": float(hour),
            "pres": 990.0,
            "vel": 5.0,
        }
        for hour in range(0, 6)
    ]


def mock_full_window() -> None:
    """Mock AEMET for a 62-day window (2026-01-01..2026-03-04 UTC).

    The streaming endpoint chunks into 30+30+2 days; each chunk resolution
    is answered with the shared datos URL serving that chunk's records via
    a side-effect queue.
    """

    responses: list[list[dict[str, object]]] = [
        records_for_day("2026-01-01") + records_for_day("2026-01-31"),
        records_for_day("2026-02-01") + records_for_day("2026-03-01"),
        records_for_day("2026-03-03") + records_for_day("2026-03-03"),
    ]

    def resolution_handler(request: httpx.Request) -> Response:
        return Response(200, json={"estado": 200, "datos": DATOS_URL})

    respx.get(url__startswith=f"{BASE}/antartida/datos/").mock(side_effect=resolution_handler)

    state = {"index": 0}

    def datos_handler(_: httpx.Request) -> Response:
        records = responses[state["index"] % len(responses)]
        state["index"] += 1
        return Response(200, json=records)

    respx.get(DATOS_URL).mock(side_effect=datos_handler)


@respx.mock
async def test_stream_emits_ordered_progress_data_done(client: AsyncClient[None, None]) -> None:
    mock_full_window()
    response = await client.get(
        "/api/v1/observations/stream"
        "?station=juan_carlos_i&start=2026-01-01T00:00:00&end=2026-03-04T00:00:00"
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")

    events = parse_sse(response.text)
    names = [name for name, _ in events]

    assert names[0] == "progress"
    assert names[-1] == "done"
    assert "data" in names  # aggregation=none streams raw preview rows
    assert names.count("progress") == 3  # 30 + 30 + 2 days

    progress_events = [payload for name, payload in events if name == "progress"]
    days_seen = [int(payload["days_done"]) for payload in progress_events]  # type: ignore[call-overload]
    assert days_seen == sorted(days_seen)  # monotonic
    assert days_seen[-1] == 62  # total aligned days (Jan 1 -> Mar 4)
    assert all(payload["days_total"] == 62 for payload in progress_events)  # type: ignore[union-attr]

    done_payload = events[-1][1]
    assert isinstance(done_payload, dict)
    # 12 rows in each of the first two chunks + 6 unique in the last.
    assert done_payload["meta"]["count"] == 30
    assert done_payload["meta"]["aggregation"] == "none"
    assert done_payload["meta"]["cache"]["hit"] is True  # served from warmed cache


@respx.mock
async def test_stream_aggregated_emits_no_data_events(
    client: AsyncClient[None, None],
) -> None:
    mock_full_window()
    response = await client.get(
        "/api/v1/observations/stream"
        "?station=juan_carlos_i&start=2026-01-01T00:00:00&end=2026-03-04T00:00:00"
        "&aggregation=daily"
    )
    events = parse_sse(response.text)
    names = [name for name, _ in events]
    assert names.count("progress") == 3
    assert "data" not in names  # aggregated queries skip the raw preview firehose
    done_payload = events[-1][1]
    assert isinstance(done_payload, dict)
    assert done_payload["meta"]["aggregation"] == "daily"
    # Only days carrying samples produce buckets: 01-01, 01-31, 02-01,
    # 03-01, 03-03 (gap days are skipped, not emitted as null rows).
    assert len(done_payload["data"]) == 5


@respx.mock
async def test_stream_done_matches_regular_endpoint(
    client: AsyncClient[None, None],
) -> None:
    mock_full_window()
    query = (
        "?station=juan_carlos_i&start=2026-01-01T00:00:00&end=2026-03-04T00:00:00"
        "&aggregation=daily&types=speed"
    )
    stream_response = await client.get(f"/api/v1/observations/stream{query}")
    done_payload = parse_sse(stream_response.text)[-1][1]

    regular_response = await client.get(f"/api/v1/observations{query}")
    assert regular_response.status_code == 200
    assert done_payload == regular_response.json()


async def test_stream_validation_errors_are_synchronous(client: AsyncClient[None, None]) -> None:
    response = await client.get(
        "/api/v1/observations/stream?station=nowhere&start=2026-01-01T00:00:00"
        "&end=2026-02-01T00:00:00"
    )
    assert response.status_code == 422
    assert "juan_carlos_i" in response.json()["detail"]


@respx.mock
async def test_stream_upstream_failure_emits_error_event(
    client: AsyncClient[None, None],
) -> None:
    respx.get(url__startswith=f"{BASE}/antartida/datos/").mock(
        return_value=Response(401)  # non-retryable auth failure
    )
    response = await client.get(
        "/api/v1/observations/stream"
        "?station=juan_carlos_i&start=2026-01-01T00:00:00&end=2026-02-01T00:00:00"
    )
    events = parse_sse(response.text)
    assert events[-1][0] == "error"
    assert "detail" in events[-1][1]  # type: ignore[attr-defined]
