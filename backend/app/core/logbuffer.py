"""In-memory ring-buffer log handler with a snapshot API.

Captures the most recent records so operators can inspect them through
``GET /api/v1/admin/logs`` without shelling into the container
(FR-19 companion to stdout logging — the file/console stream remains the
durable source of truth; this buffer is a live tail).
"""

from __future__ import annotations

import logging
from collections import deque
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime


@dataclass(frozen=True, slots=True)
class CapturedRecord:
    """A serialisable snapshot of one log record."""

    timestamp: str
    level: str
    logger: str
    message: str
    request_id: str | None = None

    def as_dict(self) -> dict[str, object]:
        return {
            "timestamp": self.timestamp,
            "level": self.level,
            "logger": self.logger,
            "message": self.message,
            "request_id": self.request_id,
        }


class RingBufferHandler(logging.Handler):
    """Keep the last ``capacity`` records; thread-safe via the logging lock.

    Deliberately a plain class: subclassing ``logging.Handler`` means the
    parent ``__init__`` (lock creation, level default) must run, which a
    ``@dataclass``-generated constructor would silently skip.
    """

    def __init__(self, capacity: int = 2000) -> None:
        super().__init__()
        self.capacity = capacity
        self._buffer: deque[CapturedRecord] = deque()

    def emit(self, record: logging.LogRecord) -> None:
        try:
            request_id = getattr(record, "request_id", None)
            entry = CapturedRecord(
                timestamp=datetime.fromtimestamp(record.created, tz=UTC).isoformat(),
                level=record.levelname,
                logger=record.name,
                message=record.getMessage(),
                request_id=str(request_id) if request_id is not None else None,
            )
            self._buffer.append(entry)
            while len(self._buffer) > self.capacity:
                self._buffer.popleft()
        except Exception:  # pragma: no cover - logging must never raise
            self.handleError(record)

    def snapshot(
        self, min_level: str | None = None, limit: int | None = None
    ) -> list[CapturedRecord]:
        """Return newest-last records, optionally filtered and bounded."""
        threshold = logging.getLevelName(min_level.upper()) if min_level else 0
        if not isinstance(threshold, int):  # unknown level name → no filter
            threshold = 0

        def matches(entry: CapturedRecord) -> bool:
            numeric = logging.getLevelName(entry.level)
            return isinstance(numeric, int) and numeric >= threshold

        selected = [entry for entry in self._buffer if matches(entry)]
        if limit is not None and limit > 0:
            selected = list(selected[-limit:])
        return selected

    def __iter__(self) -> Iterator[CapturedRecord]:  # convenience for tests
        return iter(self._buffer)

    def __len__(self) -> int:
        return len(self._buffer)
