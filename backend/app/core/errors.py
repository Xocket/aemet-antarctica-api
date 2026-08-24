"""Uniform API error model (ADR-0005).

Every error response shares one envelope::

    {"type": "...", "title": "...", "detail": "...", "request_id": "..."}

Domain/adapter exceptions are mapped here once; the HTTP layer never
shapes errors ad hoc.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.aemet.client import AemetAuthError, AemetClientError, AemetUnavailableError
from app.core.request_id import request_id_var
from app.domain.timezones import TimeZoneError

logger = logging.getLogger(__name__)


class ApiError(Exception):
    """Raise anywhere in request handling to emit the uniform envelope."""

    def __init__(self, status_code: int, title: str, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.title = title
        self.detail = detail


def error_body(status_code: int, title: str, detail: str) -> dict[str, object]:
    return {
        "type": f"https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/{status_code}",
        "title": title,
        "status": status_code,
        "detail": detail,
        "request_id": request_id_var.get(),
    }


def register_error_handlers(app: FastAPI) -> None:
    """Attach all exception handlers to the application."""

    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_body(exc.status_code, exc.title, exc.detail),
        )

    @app.exception_handler(TimeZoneError)
    async def _time_zone_error(_: Request, exc: TimeZoneError) -> JSONResponse:
        return JSONResponse(status_code=422, content=error_body(422, "Invalid time zone", str(exc)))

    @app.exception_handler(AemetAuthError)
    async def _aemet_auth(_: Request, exc: AemetAuthError) -> JSONResponse:
        # Deliberately vague about the key itself (NFR-8).
        logger.error("aemet.auth.failed %s", exc)
        return JSONResponse(
            status_code=503,
            content=error_body(
                503, "Upstream configuration error", "AEMET rejected the configured API key."
            ),
        )

    @app.exception_handler(AemetUnavailableError)
    async def _aemet_unavailable(_: Request, exc: AemetUnavailableError) -> JSONResponse:
        logger.warning("aemet.unavailable %s", exc)
        return JSONResponse(
            status_code=503,
            content=error_body(
                503,
                "Upstream unavailable",
                "AEMET OpenData is currently unavailable; please retry shortly.",
            ),
        )

    @app.exception_handler(AemetClientError)
    async def _aemet_client(_: Request, exc: AemetClientError) -> JSONResponse:
        logger.warning("aemet.client_error %s", exc)
        return JSONResponse(
            status_code=502,
            content=error_body(
                502, "Upstream error", "AEMET OpenData returned an unexpected response."
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        problems = [
            {
                "field": ".".join(str(part) for part in error["loc"][1:]) or "query",
                "message": error["msg"],
            }
            for error in exc.errors()
        ]
        body = error_body(422, "Invalid request parameters", "Validation failed.")
        body["errors"] = problems
        return JSONResponse(status_code=422, content=body)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("unhandled.error path=%s", request.url.path)
        return JSONResponse(
            status_code=500,
            content=error_body(500, "Internal server error", "An unexpected error occurred."),
        )
