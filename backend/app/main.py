"""ASGI application entry point.

The app is assembled as a factory so tests can build isolated instances.
Routers for the API v1 surface are included as they land (Parts 1-3).
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.logging import setup_logging

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    """Build the FastAPI application."""
    settings = get_settings()
    setup_logging(settings.log_level, settings.log_format)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        logger.info("startup.complete", extra={"service": "aemet-antarctica-api"})
        yield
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
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET"],
        allow_headers=["*"],
    )

    @app.get("/healthz", tags=["ops"], summary="Liveness probe")
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz", tags=["ops"], summary="Readiness probe")
    async def readyz() -> dict[str, str]:
        return {"status": "ready"}

    return app


app = create_app()
