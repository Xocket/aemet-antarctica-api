"""Shared pytest fixtures."""

from __future__ import annotations

import pytest
from app.main import create_app
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient


@pytest.fixture
def app() -> FastAPI:
    """Fresh application instance per test (isolated settings overrides)."""
    return create_app()


@pytest.fixture
async def client(app: FastAPI) -> AsyncClient[None, None]:
    """ASGI test client — no network involved."""
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")
