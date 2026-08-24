"""FastAPI dependency wiring."""

from __future__ import annotations

from fastapi import Request

from app.aemet.client import AemetClient
from app.core.errors import ApiError


def get_aemet_client(request: Request) -> AemetClient:
    """Return the application-scoped AEMET client, failing fast if unset."""
    client: AemetClient | None = getattr(request.app.state, "aemet", None)
    if client is None:
        raise ApiError(
            503,
            "AEMET API not configured",
            "Set the AEMET_API_KEY environment variable to enable this endpoint.",
        )
    return client
