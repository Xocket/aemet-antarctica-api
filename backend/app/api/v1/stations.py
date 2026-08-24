"""Station catalogue endpoint (FR-6, FR-21)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import get_observations_service_or_none
from app.api.v1.schemas import StationOut, StationsResponse
from app.domain.stations import STATIONS
from app.sync.service import ObservationsService

router = APIRouter(tags=["stations"])


@router.get(
    "/stations",
    response_model=StationsResponse,
    summary="List selectable stations (with cache status when available)",
)
async def list_stations(
    service: Annotated[ObservationsService | None, Depends(get_observations_service_or_none)],
) -> StationsResponse:
    """The two Antarctic meteorological stations exposed by this service."""
    stations: list[StationOut] = []
    for station in STATIONS.values():
        status = await service.station_status(station) if service is not None else None
        stations.append(
            StationOut(
                slug=station.slug,
                aemet_id=station.aemet_id,
                label=station.label,
                tz=station.tz,
                status=status,
            )
        )
    return StationsResponse(stations=stations)
