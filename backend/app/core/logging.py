"""Logging configuration (FR-19).

Structured logging with a switchable text/JSON formatter. A request-id
context variable is attached by the API middleware once the HTTP layer
lands (Part 2). Secrets are never logged: the API key lives in a
`SecretStr` and is masked anywhere settings are rendered.

A small in-memory ring buffer tails the same stream so operators can pull
recent records through ``GET /api/v1/admin/logs`` (R4); the durable sink
remains stdout/container logs.
"""

from __future__ import annotations

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

from app.core.logbuffer import RingBufferHandler

_RESERVED = {
    "name",
    "msg",
    "args",
    "levelname",
    "levelno",
    "pathname",
    "filename",
    "module",
    "exc_info",
    "exc_text",
    "stack_info",
    "lineno",
    "funcName",
    "created",
    "msecs",
    "relativeCreated",
    "thread",
    "threadName",
    "processName",
    "process",
    "taskName",
    "message",
}

_LOG_BUFFER_CAPACITY = 2000

# Module-level singleton: configured by setup_logging(), consumed by the
# admin logs endpoint.
_log_buffer: RingBufferHandler | None = None


def get_log_buffer() -> RingBufferHandler | None:
    """Return the process-wide ring buffer, if logging has been set up."""
    return _log_buffer


class JsonFormatter(logging.Formatter):
    """Minimal JSON-lines formatter suitable for log aggregation."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.fromtimestamp(record.created, tz=UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        for key, value in record.__dict__.items():
            if key not in _RESERVED and not key.startswith("_"):
                payload[key] = value
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str, ensure_ascii=False)


def setup_logging(level: str = "INFO", fmt: str = "text") -> None:
    """Configure root logging once, idempotently."""
    global _log_buffer

    handler = logging.StreamHandler(sys.stdout)
    if fmt.lower() == "json":
        handler.setFormatter(JsonFormatter())
    else:
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)-8s %(name)s :: %(message)s")
        )
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)

    _log_buffer = RingBufferHandler(capacity=_LOG_BUFFER_CAPACITY)
    _log_buffer.setLevel(level.upper())
    root.addHandler(_log_buffer)

    root.setLevel(level.upper())
    # Tame noisy third-party loggers.
    for noisy in ("httpx", "httpcore", "apscheduler"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
