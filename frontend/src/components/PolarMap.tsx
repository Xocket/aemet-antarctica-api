/**
 * Antarctic Scientific Station Map (map.md spec).
 *
 * Real Natural Earth 10m shoreline geometry (preprocessed to a 9.5 KB
 * GeoJSON), rendered through a d3 polar stereographic projection into a
 * FIXED regional viewport matching the OSM reference framing
 * (map=10/-62.7296/-60.6857). Station markers are projected from their
 * exact WGS84 coordinates — never hand-placed. The viewport is stable:
 * no auto-fit to points, no recentering, no pan/zoom.
 */

import React, { useMemo } from "react";

import { geoGraticule, geoPath, geoStereographic, type ExtendedFeature, type ExtendedFeatureCollection } from "d3-geo";

import southShetlandData from "../data/south-shetland-islands.json";
import { POLAR_STATIONS } from "../types/stations";
import { formatDmsPair, haversineKm } from "../utils/formatters";

interface PolarMapProps {
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  disabled?: boolean;
  liveTelemetry?: {
    temperature?: number | null;
    pressure?: number | null;
    speed?: number | null;
  };
}

const WIDTH = 850;
const HEIGHT = 850;

const featureCollection = southShetlandData as unknown as ExtendedFeatureCollection;

// Target focused islands to provide a dedicated 5x zoom on the two station islands
const focusedCollection: ExtendedFeatureCollection = {
  type: "FeatureCollection",
  features: (featureCollection.features as ExtendedFeature[]).filter(
    (f) =>
      f.properties?.name === "Livingston Island" ||
      f.properties?.name === "Deception Island" ||
      f.properties?.name === "Snow Island",
  ),
};

function islandClass(name: string, isSelected: boolean): string {
  let base = "island-contour";
  if (name === "Livingston Island") base += " island-liv clickable-island";
  else if (name === "Deception Island") base += " island-dec clickable-island";
  else base += " island-context";
  if (isSelected) base += " island-selected";
  return base;
}

export const PolarMap = React.memo(function PolarMap({
  selectedStation,
  onSelectStation,
  disabled,
}: PolarMapProps) {
  // Ultra-focused 5x zoomed projection fitting Livingston and Deception islands
  const { projection, graticulePath, islands } = useMemo(() => {
    const proj = geoStereographic()
      .rotate([60.5, 0, 0])
      .fitExtent(
        [
          [60, 60],
          [WIDTH - 60, HEIGHT - 60],
        ],
        focusedCollection,
      );
    const generator = geoPath(proj);
    const graticule = geoGraticule()
      .extent([
        [-62.0, -63.5],
        [-59.0, -62.0],
      ])
      .step([0.25, 0.25])();
    const features = (featureCollection.features as ExtendedFeature[]).map((feature) => ({
      name: String(feature.properties?.name ?? "island"),
      path: generator(feature) ?? "",
      centroid: generator.centroid(feature),
    }));
    return {
      projection: proj,
      graticulePath: generator(graticule) ?? "",
      islands: features,
    };
  }, []);

  const stations = useMemo(
    () =>
      Object.values(POLAR_STATIONS).map((station) => {
        const point = projection([station.longitude, station.latitude]);
        return {
          ...station,
          x: point?.[0] ?? 0,
          y: point?.[1] ?? 0,
        };
      }),
    [projection],
  );

  const jci = stations.find((s) => s.slug === "juan_carlos_i");
  const gdc = stations.find((s) => s.slug === "gabriel_de_castilla");
  const baselineKm =
    jci && gdc
      ? haversineKm(jci.latitude, jci.longitude, gdc.latitude, gdc.longitude).toFixed(1)
      : null;

  const handleIslandClick = (islandName: string) => {
    if (disabled) return;
    if (islandName === "Livingston Island") {
      onSelectStation("juan_carlos_i");
    } else if (islandName === "Deception Island") {
      onSelectStation("gabriel_de_castilla");
    }
  };

  return (
    <div className="antarctic-map-card square-map-card" data-testid="polar-geographic-map">
      {/* Interactive 1:1 Square Map Canvas */}
      <div className="map-canvas-container">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="antarctic-svg square-svg"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Geographic map of Spanish Antarctic meteorological stations"
        >
          <defs>
            <filter id="pinShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="2.5" floodOpacity="0.35" />
            </filter>
          </defs>

          {/* Solid Ocean Background */}
          <rect width={WIDTH} height={HEIGHT} className="map-ocean-canvas" />

          {/* Graticule (1° grid) */}
          <path d={graticulePath} className="map-graticule-line" fill="none" />

          {/* Watermark sea labels */}
          <text x="40" y="50" className="sea-watermark-label">
            Drake Passage
          </text>
          <text x={WIDTH - 190} y={HEIGHT - 30} className="sea-watermark-label">
            Bransfield Strait
          </text>

          {/* Real coastline geometry with Island Click Selection */}
          {islands.map((island, index) => {
            const isSelected =
              (island.name === "Livingston Island" && selectedStation === "juan_carlos_i") ||
              (island.name === "Deception Island" && selectedStation === "gabriel_de_castilla");

            return (
              <path
                key={`${island.name}-${index}`}
                d={island.path}
                className={islandClass(island.name, isSelected)}
                onClick={() => handleIslandClick(island.name)}
                style={{ cursor: island.name.includes("Island") ? "pointer" : "default" }}
              >
                <title>{island.name} — Click to select station</title>
              </path>
            );
          })}

          {/* Island captions (positioned cleanly away from island contours) */}
          {islands
            .filter((island) => island.name === "Livingston Island")
            .map((island) => (
              <text
                key={`caption-${island.name}`}
                x={island.centroid[0] - 110}
                y={island.centroid[1] - 90}
                className="island-caption-text clickable-island-text"
                onClick={() => handleIslandClick("Livingston Island")}
              >
                Livingston Island
              </text>
            ))}
          {islands
            .filter((island) => island.name === "Deception Island")
            .map((island) => (
              <text
                key={`caption-${island.name}`}
                x={island.centroid[0] - 165}
                y={island.centroid[1] + 10}
                className="island-caption-text clickable-island-text"
                onClick={() => handleIslandClick("Deception Island")}
              >
                Deception Island
              </text>
            ))}

          {/* Geodesic baseline between the two projected stations */}
          {jci && gdc ? (
            <>
              <line
                x1={jci.x}
                y1={jci.y}
                x2={gdc.x}
                y2={gdc.y}
                className="geodesic-baseline-line"
                strokeDasharray="4 4"
              />
              <text
                x={(jci.x + gdc.x) / 2 + 10}
                y={(jci.y + gdc.y) / 2}
                className="geodesic-dist-tag font-tabular"
              >
                {baselineKm} km
              </text>
            </>
          ) : null}

          {/* Station markers — projected from exact WGS84 coordinates */}
          {stations.map((station) => {
            const isSelected = selectedStation === station.slug;
            return (
              <g
                key={station.slug}
                className={`station-map-pin ${isSelected ? "selected" : ""}`}
                transform={`translate(${station.x}, ${station.y})`}
                onClick={() => !disabled && onSelectStation(station.slug)}
                onKeyDown={(event) => {
                  if (!disabled && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    onSelectStation(station.slug);
                  }
                }}
                cursor={disabled ? "default" : "pointer"}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-label={`${station.shortName} — ${station.name}, ${station.island}, ${formatDmsPair(station.latitude, station.longitude)}`}
              >
                {isSelected ? (
                  <circle r="9" fill={station.slug === "juan_carlos_i" ? "rgba(2,132,199,0.25)" : "rgba(249,115,22,0.25)"} stroke={station.slug === "juan_carlos_i" ? "#0284c7" : "#f97316"} strokeWidth="1.5" />
                ) : (
                  <circle r="7" fill="transparent" stroke="rgba(148, 163, 184, 0.4)" strokeWidth="1" className="pin-halo-ring" />
                )}

                <circle r="4.5" fill={station.slug === "juan_carlos_i" ? "#0284c7" : "#f97316"} filter="url(#pinShadow)" />
                <circle r="1.8" fill="#ffffff" />
                <title>{`${station.name} · ${formatDmsPair(station.latitude, station.longitude)}`}</title>

                {/* Clean non-overlapping Label block: JCI above, GdC below */}
                <g
                  transform={
                    station.slug === "juan_carlos_i"
                      ? "translate(14, -20)"
                      : "translate(14, 16)"
                  }
                >
                  <text
                    x="0"
                    y="0"
                    className={`pin-short-label font-tabular ${isSelected ? "active" : ""}`}
                  >
                    {station.name} <tspan className="pin-wmo-inline">· WMO {station.wmoId}</tspan>
                  </text>
                  <text
                    x="0"
                    y="15"
                    className="pin-dms-label font-tabular pin-dms-large"
                  >
                    {formatDmsPair(station.latitude, station.longitude)}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
