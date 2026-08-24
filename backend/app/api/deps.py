"""FastAPI dependency wiring."""

from __future__ import annotations

from fastapi import Request

from app.core.errors import ApiError
from app.sync.service import ObservationsService


def get_observations_service(request: Request) -> ObservationsService:
    """Return the application-scoped observations service, or 503."""
    service: ObservationsService | None = getattr(request.app.state, "observations_service", None)
    if service is None:
        raise ApiError(
            503,
            "Service not configured",
            "Set the AEMET_API_KEY environment variable to enable this endpoint.",
        )
    return service


def get_observations_service_or_none(request: Request) -> ObservationsService | None:
    """Like :func:`get_observations_service` but tolerates unconfigured apps."""
    return getattr(request.app.state, "observations_service", None)
