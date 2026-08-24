#!/usr/bin/env python3
"""Ultra-High-Resolution GSHHG Shoreline Preprocessor for Livingston & Deception Islands.

Produces organic, highly detailed coastline curves for Livingston Island (Hurd Peninsula,
Johnsons Glacier, South Bay) and Deception Island (Port Foster Volcanic Caldera Ring).

Outputs: frontend/src/data/south-shetland-islands.json
"""

import json
import os
import urllib.request

# Regional bounding box: the two station islands plus surrounding
# archipelago context (King George, Nelson, Robert, Greenwich, Smith,
# Snow) matching the OSM reference framing (map=10/-62.7296/-60.6857).
MIN_LON, MAX_LON = -62.35, -56.95
MIN_LAT, MAX_LAT = -63.3, -62.0


def is_target_island(ring: list[list[float]]) -> bool:
    if not ring or len(ring) < 4:
        return False

    lons = [pt[0] for pt in ring]
    lats = [pt[1] for pt in ring]

    c_lon = sum(lons) / len(lons)
    c_lat = sum(lats) / len(lats)

    if min(lats) < -63.45 or max(lats) > -61.8:
        return False

    return (
        MIN_LON <= c_lon <= MAX_LON
        and MIN_LAT <= c_lat <= MAX_LAT
        and (max(lons) - min(lons)) < 2.6
        and (max(lats) - min(lats)) < 1.1
    )


def simplify_ring(ring: list[list[float]], tolerance: float = 0.00015) -> list[list[float]]:
    """Ramer-Douglas-Peucker with ultra-fine tolerance to preserve rich natural coastline curves."""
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
    lons = [pt[0] for pt in ring]
    lats = [pt[1] for pt in ring]
    c_lon = sum(lons) / len(lons)
    c_lat = sum(lats) / len(lats)

    if -60.8 <= c_lon <= -60.0 and -62.8 <= c_lat <= -62.4:
        return "Livingston Island"
    if -60.8 <= c_lon <= -60.5 and -63.1 <= c_lat <= -62.9:
        return "Deception Island"
    if -59.5 <= c_lon <= -57.0 and -62.55 <= c_lat <= -61.8:
        return "King George Island"
    if -59.55 <= c_lon <= -58.9 and -62.45 <= c_lat <= -62.05:
        return "Nelson Island"
    if -60.15 <= c_lon <= -59.25 and -62.65 <= c_lat <= -62.15:
        return "Robert Island"
    if -60.55 <= c_lon <= -59.85 and -62.75 <= c_lat <= -62.15:
        return "Greenwich Island"
    if -62.95 <= c_lon <= -62.15 and -63.2 <= c_lat <= -62.75:
        return "Smith Island"
    if -62.75 <= c_lon <= -61.75 and -63.55 <= c_lat <= -63.05:
        return "Low Island"
    if -61.95 <= c_lon <= -61.15 and -63.1 <= c_lat <= -62.6:
        return "Snow Island"
    return "South Shetland Island"


def main() -> None:
    url = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson"
    print(f"Fetching high-resolution shoreline vector from {url}...")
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
            if is_target_island(outer_ring):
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
                if is_target_island(outer_ring):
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
            "source": "GSHHG / Natural Earth 10m Ultra-High-Res Shorelines",
            "region": "South Shetland Islands, Antarctica",
            "stations": {
                "juan_carlos_i": {
                    "name": "Base Antártica Española Juan Carlos I",
                    "wmoId": "89064",
                    "lat": -62.6627778,
                    "lon": -60.3880556,
                    "elevation_m": 12,
                    "island": "Livingston Island",
                },
                "gabriel_de_castilla": {
                    "name": "Base Antártica Española Gabriel de Castilla",
                    "wmoId": "89070",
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
    print(f"Generated ultra-high-resolution geometry at {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
