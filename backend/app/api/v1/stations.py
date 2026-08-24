"""Station catalogue endpoint (FR-6, FR-21)."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.schemas import StationOut, StationsResponse
from app.domain.stations import STATIONS

router = APIRouter(tags=["stations"])


@router.get("/stations", response_model=StationsResponse, summary="List selectable stations")
async def list_stations() -> StationsResponse:
    """The two Antarctic meteorological stations exposed by this service."""
    return StationsResponse(
        stations=[
            StationOut(
                slug=station.slug,
                aemet_id=station.aemet_id,
                label=station.label,
                tz=station.tz,
            )
            for station in STATIONS.values()
        ]
    )
