"""ASGI application entry point.

The app is assembled as a factory so tests can build isolated instances.
Lifespan owns the application-scoped AEMET client (built only when the API
key is configured); the SQLite layer and scheduler attach here in Part 2.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.aemet.client import AemetClient
from app.api.v1.observations import router as observations_router
from app.api.v1.stations import router as stations_router
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import setup_logging
from app.core.request_id import RequestIdMiddleware

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    """Build the FastAPI application."""
    settings = get_settings()
    setup_logging(settings.log_level, settings.log_format)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        client: AemetClient | None = None
        if settings.aemet_api_key.get_secret_value():
            client = AemetClient.build(settings)
        app.state.aemet = client
        logger.info(
            "startup.complete",
            extra={"service": "aemet-antarctica-api", "aemet_client": client is not None},
        )
        try:
            yield
        finally:
            if client is not None:
                await client.aclose()
            logger.info("shutdown.complete")

    app = FastAPI(
        title="AEMET Antarctica Data Service",
        description=(
            "Middleware service exposing meteorological observations from the "
            "Spanish Antarctic stations (Juan Carlos I, Gabriel de Castilla) "
            "with caching, aggregation and timezone handling."
        ),
        version="1.0.0",
        lifespan=lifespan,
        openapi_url="/api/openapi.json",
        docs_url="/api/docs",
    )
    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET"],
        allow_headers=["*"],
    )
    register_error_handlers(app)

    app.include_router(observations_router, prefix="/api/v1")
    app.include_router(stations_router, prefix="/api/v1")

    @app.get("/healthz", tags=["ops"], summary="Liveness probe")
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz", tags=["ops"], summary="Readiness probe")
    async def readyz() -> dict[str, str]:
        return {"status": "ready"}

    return app


app = create_app()
