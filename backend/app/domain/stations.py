"""Station catalogue (FR-6, AMB-6).

Exactly two meteorological stations are selectable, mapped to their official
AEMET identifiers (verified against AEMET's `xml/antartida.xml`). The
radiometric variants (89064R, 89064RA) are deliberately excluded: the
challenge scopes selection to the two meteorological stations.

Both stations operate on UTC (Antarctica has no DST); used for daily/monthly
bucket boundaries (FR-7, AMB-3).
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Station:
    """A meteorological station exposed by the service."""

    slug: str  # public identifier used in URLs
    aemet_id: str  # AEMET OpenData station id
    label: str  # human-friendly name (challenge wording)
    tz: str = "UTC"  # bucketing timezone (ADR-0002)


STATIONS: dict[str, Station] = {
    "juan_carlos_i": Station(
        slug="juan_carlos_i",
        aemet_id="89064",
        label="Meteo Station Juan Carlos I",
    ),
    "gabriel_de_castilla": Station(
        slug="gabriel_de_castilla",
        aemet_id="89070",
        label="Meteo Station Gabriel de Castilla",
    ),
}


def station_by_slug(slug: str) -> Station | None:
    """Look up a station by its public slug (case-sensitive)."""
    return STATIONS.get(slug)


def resolve_station(value: str) -> Station | None:
    """Resolve a station by slug, AEMET id or (case-insensitive) label."""
    key = value.strip().lower()
    for station in STATIONS.values():
        if key in (station.slug, station.aemet_id, station.label.lower()):
            return station
    return None
