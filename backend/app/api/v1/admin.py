"""Operator endpoints (ADR-0005).

``POST /api/v1/admin/sync`` triggers the incremental recent-window refresh
out of band (useful before market open). Guarded by a bearer token when
``ADMIN_SYNC_TOKEN`` is configured; open in local/demo deployments where
the token is unset (localhost only by default via CORS).
"""

from __future__ import annotations

import json
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Response

from app.api.deps import get_observations_service
from app.core.config import get_settings
from app.sync.service import ObservationsService

router = APIRouter(prefix="/admin", tags=["ops"])


@router.post(
    "/sync",
    summary="Trigger an incremental sync of recent windows",
    status_code=202,
)
async def trigger_sync(
    service: Annotated[ObservationsService, Depends(get_observations_service)],
    authorization: Annotated[str | None, Header()] = None,
) -> Response:
    token = get_settings().admin_sync_token.get_secret_value()
    if token:
        supplied = authorization or ""
        if supplied != f"Bearer {token}":
            return Response(status_code=401, content="Invalid admin token")
    summary = await service.refresh_recent()
    return Response(
        status_code=202,
        content=json.dumps({"triggered": True, "summary": summary}),
        media_type="application/json",
    )
