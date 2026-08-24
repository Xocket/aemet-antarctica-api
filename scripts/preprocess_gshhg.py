#!/usr/bin/env python3
"""GSHHG / High-Resolution Shoreline Preprocessing Script for South Shetland Islands.

Extracts the South Shetland Islands archipelago:
- Livingston Island (BAE Juan Carlos I: -62.6627778, -60.3880556)
- Deception Island (BAE Gabriel de Castilla: -62.9777778, -60.6750000)
- King George Island, Nelson Island, Robert Island, Greenwich Island, Snow Island, Smith Island, Low Island

Outputs: frontend/src/data/south-shetland-islands.json
"""

import json
import os
import urllib.request
from typing import Any

# Precise South Shetland Islands Bounding Box
# Lon: -63.3 to -57.5, Lat: -63.5 to -62.0
MIN_LON, MAX_LON = -63.3, -57.5
MIN_LAT, MAX_LAT = -63.5, -62.0


def is_south_shetland_island(ring: list[list[float]]) -> bool:
    """Determine if a polygon ring is an island within the South Shetland archipelago."""
    if not ring or len(ring) < 4:
        return False

    lons = [pt[0] for pt in ring]
    lats = [pt[1] for pt in ring]

    min_ring_lon, max_ring_lon = min(lons), max(lons)
    min_ring_lat, max_ring_lat = min(lats), max(lats)

    # Check if the island center/bbox is within the South Shetland box
    centroid_lon = sum(lons) / len(lons)
    centroid_lat = sum(lats) / len(lats)

    # Reject Antarctic mainland (extends south of -63.6 or very huge)
    if min_ring_lat < -63.6:
        return False

    # Must be inside archipelago bounds
    return (
        MIN_LON <= centroid_lon <= MAX_LON
        and MIN_LAT <= centroid_lat <= MAX_LAT
        and (max_ring_lon - min_ring_lon) < 2.5
        and (max_ring_lat - min_ring_lat) < 1.5
    )


def simplify_ring(ring: list[list[float]], tolerance: float = 0.0012) -> list[list[float]]:
    """Ramer-Douglas-Peucker simplification for geographic coordinates."""
    if len(ring) <= 4:
        return ring

    def get_sq_dist(p: list[float], p1: list[float], p2: list[float]) -> float:
        x, y = p[0], p[1]
        x1, y1 = p1[0], p1[1]
        x2, y2 = p2[0], p2[1]
        dx = x2 - x1
        dy = y2 - y1
        if dx == 0 and dy == 0:
            return (x - x1) ** 2 + (y - y1) ** 2
        t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)
        t = max(0.0, min(1.0, t))
        return (x - (x1 + t * dx)) ** 2 + (y - (y1 + t * dy)) ** 2

    def rdp(pts: list[list[float]], tol_sq: float) -> list[list[float]]:
        if len(pts) <= 2:
            return pts
        dmax = 0.0
        index = 0
        for i in range(1, len(pts) - 1):
            d = get_sq_dist(pts[i], pts[0], pts[-1])
            if d > dmax:
                index = i
                dmax = d
        if dmax > tol_sq:
            rec1 = rdp(pts[: index + 1], tol_sq)
            rec2 = rdp(pts[index:], tol_sq)
            return rec1[:-1] + rec2
        return [pts[0], pts[-1]]

    tol_sq = tolerance * tolerance
    simplified = rdp(ring, tol_sq)
    return [[round(pt[0], 5), round(pt[1], 5)] for pt in simplified]


def identify_island_name(ring: list[list[float]]) -> str:
    """Identify key island name by centroid."""
    lons = [pt[0] for pt in ring]
    lats = [pt[1] for pt in ring]
    c_lon = sum(lons) / len(lons)
    c_lat = sum(lats) / len(lats)

    if -60.8 <= c_lon <= -60.0 and -62.8 <= c_lat <= -62.4:
        return "Livingston Island"
    if -60.8 <= c_lon <= -60.5 and -63.1 <= c_lat <= -62.9:
        return "Deception Island"
    if -59.2 <= c_lon <= -57.5 and -62.3 <= c_lat <= -61.8:
        return "King George Island"
    if -60.0 <= c_lon <= -59.4 and -62.5 <= c_lat <= -62.1:
        return "Greenwich & Robert Islands"
    if -59.4 <= c_lon <= -58.9 and -62.4 <= c_lat <= -62.2:
        return "Nelson Island"
    if -61.5 <= c_lon <= -61.0 and -62.9 <= c_lat <= -62.6:
        return "Snow Island"
    if -62.8 <= c_lon <= -62.3 and -63.1 <= c_lat <= -62.7:
        return "Smith Island"
    if -62.4 <= c_lon <= -61.8 and -63.5 <= c_lat <= -63.2:
        return "Low Island"
    return "South Shetland Island"


def main() -> None:
    url = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson"
    print(f"Fetching shoreline data from {url}...")
    req = urllib.request.Request(url, headers={"User-Agent": "AEMET-Antarctica-GIS/1.0"})

    with urllib.request.urlopen(req, timeout=60) as resp:
        raw_geojson = json.loads(resp.read().decode("utf-8"))

    filtered_features = []

    for feat in raw_geojson.get("features", []):
        geom = feat.get("geometry", {})
        gtype = geom.get("type")
        coords = geom.get("coordinates", [])

        if gtype == "Polygon":
            outer_ring = coords[0]
            if is_south_shetland_island(outer_ring):
                simp_coords = [simplify_ring(r) for r in coords]
                island_name = identify_island_name(outer_ring)
                filtered_features.append({
                    "type": "Feature",
                    "properties": {"name": island_name},
                    "geometry": {"type": "Polygon", "coordinates": simp_coords},
                })
        elif gtype == "MultiPolygon":
            for poly in coords:
                outer_ring = poly[0]
                if is_south_shetland_island(outer_ring):
                    simp_poly = [simplify_ring(r) for r in poly]
                    island_name = identify_island_name(outer_ring)
                    filtered_features.append({
                        "type": "Feature",
                        "properties": {"name": island_name},
                        "geometry": {"type": "Polygon", "coordinates": simp_poly},
                    })

    out_geojson = {
        "type": "FeatureCollection",
        "bbox": [MIN_LON, MIN_LAT, MAX_LON, MAX_LAT],
        "metadata": {
            "source": "GSHHG / Natural Earth 10m High-Res Shorelines",
            "region": "South Shetland Islands, Antarctica",
            "stations": {
                "juan_carlos_i": {
                    "name": "BAE Juan Carlos I (89064)",
                    "lat": -62.6627778,
                    "lon": -60.3880556,
                    "elevation_m": 12,
                    "island": "Livingston Island",
                },
                "gabriel_de_castilla": {
                    "name": "BAE Gabriel de Castilla (89070)",
                    "lat": -62.9777778,
                    "lon": -60.6750000,
                    "elevation_m": 15,
                    "island": "Deception Island",
                },
            },
        },
        "features": filtered_features,
    }

    out_path = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "frontend", "src", "data", "south-shetland-islands.json")
    )
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out_geojson, f, separators=(",", ":"))

    size_kb = os.path.getsize(out_path) / 1024
    print(f"Generated clean South Shetland Islands geometry: {len(filtered_features)} islands ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
