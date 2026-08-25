"""ASGI application entry point.

The app is assembled as a factory so tests can build isolated instances.
Lifespan owns all application-scoped resources: AEMET client, SQLite
engine/repository, the cache-first observations service and the background
sync scheduler (Part 2).
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.aemet.client import AemetClient
from app.api.v1.admin import router as admin_router
from app.api.v1.observations import router as observations_router
from app.api.v1.stations import router as stations_router
from app.api.v1.stream import router as stream_router
from app.api.v1.summary import router as summary_router
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import setup_logging
from app.core.request_id import RequestIdMiddleware
from app.db.database import build_engine
from app.db.migrations import run_migrations
from app.db.repository import ObservationsRepository
from app.sync.scheduler import build_scheduler, start_scheduler, stop_scheduler
from app.sync.service import ObservationsService

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    """Build the FastAPI application."""
    settings = get_settings()
    setup_logging(settings.log_level, settings.log_format)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        scheduler = None
        service: ObservationsService | None = None
        client: AemetClient | None = None
        if settings.aemet_api_key.get_secret_value():
            client = AemetClient.build(settings)
            engine = build_engine(settings)
            repository = ObservationsRepository(engine)
            try:
                await run_migrations(engine, database_url=settings.database_url)
            except Exception:
                logger.warning(
                    "db.migrations.fallback_create_all url=%s",
                    settings.database_url,
                    exc_info=True,
                )
                await repository.create_all()
            service = ObservationsService(client, repository, settings)
            app.state.observations_service = service
            if settings.scheduler_enabled:
                scheduler = build_scheduler(service, settings.scheduler_interval_minutes)
                app.state.scheduler = scheduler
                start_scheduler(scheduler)
        else:
            app.state.observations_service = None
            logger.warning("startup.no_api_key aemet endpoints disabled")

        logger.info(
            "startup.complete",
            extra={
                "service": "aemet-antarctica-api",
                "aemet_client": client is not None,
                "scheduler": scheduler is not None,
            },
        )
        try:
            yield
        finally:
            if scheduler is not None:
                stop_scheduler(scheduler)
            if service is not None:
                await service.aclose()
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
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )
    register_error_handlers(app)

    app.include_router(observations_router, prefix="/api/v1")
    app.include_router(stream_router, prefix="/api/v1")
    app.include_router(summary_router, prefix="/api/v1")
    app.include_router(stations_router, prefix="/api/v1")
    app.include_router(admin_router, prefix="/api/v1")

    @app.get("/healthz", tags=["ops"], summary="Liveness probe")
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz", tags=["ops"], summary="Readiness probe")
    async def readyz() -> dict[str, str]:
        ready = getattr(app.state, "observations_service", None) is not None
        return {"status": "ready" if ready else "degraded"}

    return app


app = create_app()
