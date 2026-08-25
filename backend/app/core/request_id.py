"""Request-ID correlation (FR-19, ADR-0005).

Every request gets an ``X-Request-ID`` (honoured if the client supplies
one); it is attached to responses, to structured log records, and to every
error envelope — so a trader complaint maps to exact log lines.
"""

from __future__ import annotations

import logging
import time
from contextvars import ContextVar
from uuid import uuid4

from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")


class RequestIdLogFilter(logging.Filter):
    """Inject the current request id into every log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()
        return True


class RequestIdMiddleware:
    """Pure-ASGI middleware setting/exchanging the request id header."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        supplied = ""
        for name, value in scope.get("headers", []):
            if name == b"x-request-id":
                supplied = value.decode("latin-1").strip()
                break
        request_id = supplied[:64] if supplied else uuid4().hex[:12]
        token = request_id_var.set(request_id)

        status_holder: dict[str, int] = {"status": 0}

        async def send_with_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                status_holder["status"] = message.get("status", 0)
                headers = list(message.get("headers", []))
                headers.append((b"x-request-id", request_id.encode("latin-1")))
                message["headers"] = headers
            await send(message)

        started = time.perf_counter()
        try:
            await self.app(scope, receive, send_with_id)
        finally:
            request_id_var.reset(token)
            query = scope.get("query_string", b"").decode("latin-1")[:200]
            logger.info(
                "http.request method=%s path=%s query=%s status=%d duration_ms=%.0f request_id=%s",
                scope.get("method", "?"),
                scope.get("path", "?"),
                query,
                status_holder["status"],
                (time.perf_counter() - started) * 1000,
                request_id,
            )
