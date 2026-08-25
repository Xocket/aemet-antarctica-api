"""Operator endpoints (ADR-0005).

- ``POST /api/v1/admin/sync`` triggers the incremental recent-window
  refresh out of band (useful before market open). The refresh runs as a
  background task — the endpoint acknowledges immediately (202 Accepted).
- ``GET /api/v1/admin/logs`` tails the in-process ring buffer of recent
  log records (JSON or CSV download) for quick troubleshooting from the
  frontend operations panel.

Both are guarded by a bearer token when ``ADMIN_SYNC_TOKEN`` is
configured; open in local/demo deployments where the token is unset.
"""

from __future__ import annotations

import csv
import io
import json
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Query, Response

from app.api.deps import get_observations_service
from app.core.config import get_settings
from app.core.logbuffer import RingBufferHandler
from app.core.logging import get_log_buffer
from app.sync.service import ObservationsService

router = APIRouter(prefix="/admin", tags=["ops"])


def _require_token(authorization: str | None) -> Response | None:
    """Return a 401 response when the configured token does not match."""
    token = get_settings().admin_sync_token.get_secret_value()
    if not token:
        return None
    supplied = authorization or ""
    return None if supplied == f"Bearer {token}" else Response(status_code=401)


@router.post(
    "/sync",
    summary="Trigger an incremental sync of recent windows",
    status_code=202,
)
async def trigger_sync(
    service: Annotated[ObservationsService, Depends(get_observations_service)],
    background_tasks: BackgroundTasks,
    authorization: Annotated[str | None, Header()] = None,
) -> Response:
    unauthorized = _require_token(authorization)
    if unauthorized is not None:
        return unauthorized
    background_tasks.add_task(service.refresh_recent)
    return Response(
        status_code=202,
        content=json.dumps({"triggered": True}),
        media_type="application/json",
    )


def _logs_to_csv(entries: list[dict[str, object]]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["timestamp", "level", "logger", "message", "request_id"])
    for entry in entries:
        writer.writerow(
            [
                entry.get("timestamp", ""),
                entry.get("level", ""),
                entry.get("logger", ""),
                entry.get("message", ""),
                entry.get("request_id") or "",
            ]
        )
    return buffer.getvalue()


@router.get(
    "/logs",
    summary="Tail recent log records from the in-memory ring buffer",
    description=(
        "Returns the most recent structured log records captured by this "
        "process (newest last). Supports a minimum-level filter and CSV "
        "download. The durable sink remains stdout/container logs; this "
        "endpoint is a live operational tail."
    ),
)
async def tail_logs(
    level: Annotated[
        str | None, Query(description="Minimum level: DEBUG|INFO|WARNING|ERROR")
    ] = None,
    limit: Annotated[int, Query(ge=1, le=2000)] = 500,
    format: Annotated[str, Query(description="json | csv")] = "json",
    authorization: Annotated[str | None, Header()] = None,
) -> Response:
    unauthorized = _require_token(authorization)
    if unauthorized is not None:
        return unauthorized

    buffer: RingBufferHandler | None = get_log_buffer()
    records = (
        [entry.as_dict() for entry in buffer.snapshot(min_level=level, limit=limit)]
        if buffer is not None
        else []
    )

    if format.lower() == "csv":
        return Response(
            content=_logs_to_csv(records),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="service-logs.csv"'},
        )
    return Response(
        content=json.dumps({"records": records, "count": len(records)}),
        media_type="application/json",
    )
