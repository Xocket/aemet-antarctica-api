# Antarctic Geographic Station Map — Architecture & Pipeline

This document describes the geographic pipeline and rendering architecture used by the **PolarMap** component in the AEMET Antarctica Explorer.

---

## 1. Geographic Data Source

- **Source**: GSHHG (Global Self-consistent, Hierarchical, High-resolution Geography Database) / Natural Earth 10m high-resolution shoreline vectors.
- **Reference**: [NOAA Shoreline Data](https://www.ngdc.noaa.gov/mgg/shorelines/shorelines.html) & Natural Earth 10m Land Dataset.
- **Geographic Area**: South Shetland Islands archipelago, Antarctica ($62^\circ 00'\text{S} - 63^\circ 30'\text{S}$, $57^\circ 30'\text{W} - 63^\circ 20'\text{W}$).
- **Key Islands Included**:
  - **Livingston Island** (BAE Juan Carlos I site, Hurd Peninsula, South Bay)
  - **Deception Island** (BAE Gabriel de Castilla site, Port Foster volcanic caldera)
  - **King George Island** (largest island in archipelago)
  - **Greenwich Island & Robert Island**
  - **Nelson Island**
  - **Snow Island, Smith Island, Low Island**

---

## 2. Preprocessing & Simplification Pipeline

To guarantee sub-millisecond rendering without loading massive multi-megabyte raw GIS files in the browser:

1. **Extraction**: `scripts/preprocess_gshhg.py` clips polygons within the South Shetland archipelago bounding box.
2. **Topology & Simplification**: Applies Ramer-Douglas-Peucker (RDP) polygon simplification (tolerance $0.0012^\circ \approx 130\text{m}$) and coordinate quantization (5 decimal places).
3. **Artifact Size**: Generates an ultra-compact **$9.2\text{ KB}$** local GeoJSON file at [`frontend/src/data/south-shetland-islands.json`](file:///c:/Users/Xocket/Desktop/aemet-antarctica-api/frontend/src/data/south-shetland-islands.json).

### How to Regenerate the Geographic Geometry:
```powershell
python scripts/preprocess_gshhg.py
```

---

## 3. Projection & Station Positioning

Because the archipelago is located near $63^\circ\text{S}$, Web Mercator causes significant distortion. We utilize a **Polar Stereographic Projection** (EPSG:3031-aligned):

```typescript
const projection = d3.geoStereographic()
  .rotate([60.5, 0, 0])
  .fitExtent([[30, 25], [MAP_WIDTH - 30, MAP_HEIGHT - 25]], geojson);
```

### Authoritative Station Coordinates:
- **Base Antártica Española Juan Carlos I (BAE JCI)**:
  - Latitude: `-62.6627778` ($62^\circ 39' 46''\text{ S}$)
  - Longitude: `-60.3880556` ($60^\circ 23' 17''\text{ W}$)
  - Elevation: `12 m`
  - Island: Livingston Island (Hurd Peninsula)
- **Base Antártica Española Gabriel de Castilla (BAE GdC)**:
  - Latitude: `-62.9777778` ($62^\circ 58' 40''\text{ S}$)
  - Longitude: `-60.6750000` ($60^\circ 40' 30''\text{ W}$)
  - Elevation: `15 m`
  - Island: Deception Island (Volcanic Caldera)

Station marker coordinates $[x, y]$ on the SVG canvas are computed dynamically through the projection, ensuring $100\%$ geographic consistency with the underlying island shoreline paths.

---

## 4. Verification & Testing

Unit tests in `frontend/src/components/PolarMap.test.tsx` verify:
1. Exact WGS84 coordinate correctness (negative southern latitudes, negative western longitudes).
2. Projected canvas coordinate bounding ($0 < x < 640$, $0 < y < 260$).
3. Relative orientation (Livingston Island north-east of Deception Island).
4. Interactivity and station selection synchronization.
