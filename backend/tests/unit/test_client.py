"""Unit tests for the AEMET client two-step flow (FR-2, FR-3, FR-17).

All HTTP traffic is mocked with respx; sleeps are recorded, never awaited.
"""

from __future__ import annotations

import time
from datetime import UTC, datetime

import httpx
import pytest
import respx
from app.aemet.client import (
    AemetAuthError,
    AemetClient,
    AemetClientError,
    AemetUnavailableError,
)
from app.core.config import Settings
from app.domain.stations import Station
from httpx import Response

BASE = "https://opendata.aemet.es/opendata/api"
DATOS_URL = "https://opendata.aemet.es/opendata/sh/dfb0c5e2/1724b849/data.json"

STATION = Station(slug="jci", aemet_id="89064", label="Meteo Station Juan Carlos I")
START = datetime(2024, 1, 5, 0, 0, tzinfo=UTC)
END = datetime(2024, 1, 6, 0, 0, tzinfo=UTC)
RESOLUTION_PATH = (
    f"{BASE}/antartida/datos/fechaini/2024-01-05T00:00:00UTC"
    f"/fechafin/2024-01-06T00:00:00UTC/estacion/89064"
)

RECORDS = [
    {
        "nombre": "BASE JUAN CARLOS I",
        "fhora": "2024-01-05T13:20:00",
        "temp": "1.2",
        "pres": "990.4",
        "vel": "8.3",
    }
]


class NoSleep:
    """Record sleeps so we can assert on backoff without waiting."""

    def __init__(self) -> None:
        self.waits: list[float] = []

    async def __call__(self, seconds: float) -> None:
        self.waits.append(seconds)


def make_client(**settings_overrides: str) -> tuple[AemetClient, NoSleep]:
    settings = Settings(AEMET_API_KEY="secret-key", **settings_overrides)
    sleep = NoSleep()
    http = httpx.AsyncClient(base_url=BASE)
    client = AemetClient(settings, http=http, limiter=None, sleep=sleep)
    return client, sleep


@respx.mock
async def test_happy_path_two_step_flow() -> None:
    resolution = respx.get(RESOLUTION_PATH).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    datos = respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))

    client, sleep = make_client()
    result = await client.fetch_window(STATION, START, END)

    assert resolution.called and datos.called
    assert len(result.observations) == 1
    assert result.observations[0].temperature == 1.2
    assert result.malformed == 0
    assert sleep.waits == []
    # The API key must travel as a query parameter on the resolution call.
    request = resolution.calls[0].request
    assert str(request.url.params["api_key"]) == "secret-key"
    # The datos URL is absolute: no api_key must leak there.
    assert "api_key" not in str(datos.calls[0].request.url)
    await client.aclose()


@respx.mock
async def test_estado_404_means_empty_window() -> None:
    resolution = respx.get(RESOLUTION_PATH).mock(
        return_value=Response(200, json={"estado": 404, "datos": None})
    )
    datos = respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))

    client, _ = make_client()
    result = await client.fetch_window(STATION, START, END)

    assert result.observations == []
    assert resolution.called
    assert not datos.called  # never dereferences a null datos URL
    await client.aclose()


@respx.mock
async def test_http_401_raises_auth_error_without_retry() -> None:
    resolution = respx.get(RESOLUTION_PATH).mock(return_value=Response(401))

    client, sleep = make_client()
    with pytest.raises(AemetAuthError):
        await client.fetch_window(STATION, START, END)
    assert len(resolution.calls) == 1  # non-retryable
    assert sleep.waits == []
    await client.aclose()


@respx.mock
async def test_429_honours_retry_after_then_succeeds() -> None:
    resolution = respx.get(RESOLUTION_PATH).mock(
        side_effect=[
            Response(429, headers={"Retry-After": "2"}),
            Response(200, json={"estado": 200, "datos": DATOS_URL}),
        ]
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=[]))

    client, sleep = make_client()
    result = await client.fetch_window(STATION, START, END)

    assert result.observations == []
    assert len(resolution.calls) == 2
    assert 2.0 in sleep.waits  # waited exactly the advertised Retry-After
    await client.aclose()


@respx.mock
async def test_429_arms_global_cooldown_for_followup_requests() -> None:
    """A 429 must slow down subsequent requests, not just the retrying one."""
    resolution = respx.get(RESOLUTION_PATH).mock(
        side_effect=[
            Response(429, headers={"Retry-After": "2"}),
            Response(200, json={"estado": 200, "datos": DATOS_URL}),
            Response(200, json={"estado": 200, "datos": DATOS_URL}),
        ]
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=[]))

    client, sleep = make_client()
    await client.fetch_window(STATION, START, END)
    assert client._cooldown_until > 0.0  # the 429 armed the global cooldown

    # The cooldown gate waits out the remaining period deterministically
    # (no wall-clock dependency: arm it directly and observe the recorded wait).
    client._cooldown_until = time.monotonic() + 2.0
    await client._wait_cooldown()
    assert any(wait >= 1.5 for wait in sleep.waits)

    # Follow-up requests still work after the cooldown expires.
    await client.fetch_window(STATION, START, END)
    assert len(resolution.calls) == 3
    await client.aclose()


@respx.mock
async def test_datos_url_404_is_transient_and_retried() -> None:
    respx.get(RESOLUTION_PATH).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    datos = respx.get(DATOS_URL).mock(side_effect=[Response(404), Response(200, json=RECORDS)])

    client, sleep = make_client()
    result = await client.fetch_window(STATION, START, END)

    assert len(result.observations) == 1
    assert len(datos.calls) == 2  # materialised on the second poll
    assert len(sleep.waits) == 1
    await client.aclose()


@respx.mock
async def test_datos_url_persistently_missing_raises_unavailable() -> None:
    respx.get(RESOLUTION_PATH).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    datos = respx.get(DATOS_URL).mock(return_value=Response(404))

    client, sleep = make_client()
    with pytest.raises(AemetUnavailableError):
        await client.fetch_window(STATION, START, END)
    assert len(datos.calls) == 8  # bounded attempts, then surfaced
    assert len(sleep.waits) == 7
    await client.aclose()


@respx.mock
async def test_transport_error_then_success_retries() -> None:
    resolution = respx.get(RESOLUTION_PATH).mock(
        side_effect=[
            httpx.ConnectError("boom"),
            Response(200, json={"estado": 200, "datos": DATOS_URL}),
        ]
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))

    client, sleep = make_client()
    result = await client.fetch_window(STATION, START, END)

    assert len(result.observations) == 1
    assert len(resolution.calls) == 2
    assert len(sleep.waits) == 1
    await client.aclose()


@respx.mock
async def test_unexpected_4xx_is_client_error_not_retried() -> None:
    resolution = respx.get(RESOLUTION_PATH).mock(return_value=Response(400))

    client, _ = make_client()
    with pytest.raises(AemetClientError):
        await client.fetch_window(STATION, START, END)
    assert len(resolution.calls) == 1
    await client.aclose()


@respx.mock
async def test_malformed_records_are_counted_not_dropped() -> None:
    respx.get(RESOLUTION_PATH).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=[*RECORDS, {"temp": "9"}, "junk"]))

    client, _ = make_client()
    result = await client.fetch_window(STATION, START, END)

    assert len(result.observations) == 1
    assert result.malformed == 2
    await client.aclose()


@respx.mock
async def test_non_list_datos_payload_raises_client_error() -> None:
    respx.get(RESOLUTION_PATH).mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json={"unexpected": True}))

    client, _ = make_client()
    with pytest.raises(AemetClientError):
        await client.fetch_window(STATION, START, END)
    await client.aclose()


@respx.mock
async def test_multi_month_window_is_chunked() -> None:
    # 60-day window: Jan 1 to Mar 1 (2 chunks)
    start = datetime(2024, 1, 1, 0, 0, tzinfo=UTC)
    end = datetime(2024, 3, 1, 0, 0, tzinfo=UTC)

    # Mock all resolution and datos paths
    respx.get(url__regex=rf"{BASE}/antartida/datos/fechaini/.*").mock(
        return_value=Response(200, json={"estado": 200, "datos": DATOS_URL})
    )
    respx.get(DATOS_URL).mock(return_value=Response(200, json=RECORDS))

    client, _ = make_client()
    result = await client.fetch_window(STATION, start, end)

    # 2 chunks fetched, each with 1 record -> total 2
    assert len(result.observations) == 2
    await client.aclose()
