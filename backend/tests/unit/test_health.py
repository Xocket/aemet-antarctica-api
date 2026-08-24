"""Smoke tests: the app builds and serves operational probes."""

from __future__ import annotations

from fastapi import FastAPI
from httpx import AsyncClient


async def test_app_factory_builds(app: FastAPI) -> None:
    assert app.title == "AEMET Antarctica Data Service"


async def test_healthz(client: AsyncClient[None, None]) -> None:
    response = await client.get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_readyz(client: AsyncClient[None, None]) -> None:
    response = await client.get("/readyz")
    assert response.status_code == 200
    # Without an observations service attached, the app reports degraded.
    assert response.json()["status"] in {"ready", "degraded"}
