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

const WIDTH = 640;
const HEIGHT = 260;

const featureCollection = southShetlandData as unknown as ExtendedFeatureCollection;

function islandClass(name: string): string {
  switch (name) {
    case "Livingston Island":
      return "island-contour island-liv";
    case "Deception Island":
      return "island-contour island-dec";
    default:
      return "island-contour island-context";
  }
}

export const PolarMap = React.memo(function PolarMap({
  selectedStation,
  onSelectStation,
  disabled,
  liveTelemetry,
}: PolarMapProps) {
  // Fixed projection: rotate onto the Antarctic side, fit the whole
  // preprocessed archipelago with margins — deterministic across loads.
  const { projection, graticulePath, islands } = useMemo(() => {
    const proj = geoStereographic()
      .rotate([60.5, 0, 0])
      .fitExtent(
        [
          [26, 20],
          [WIDTH - 26, HEIGHT - 20],
        ],
        featureCollection,
      );
    const generator = geoPath(proj);
    const graticule = geoGraticule()
      .extent([
        [-63.4, -63.6],
        [-56.4, -61.8],
      ])
      .step([1, 1])();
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

  return (
    <div className="antarctic-map-card" data-testid="polar-geographic-map">
      {/* Map Header */}
      <div className="map-card-header">
        <div className="map-heading-group">
          <div className="map-title-row">
            <h2 className="map-heading-title">Antarctic Meteorological Network Map</h2>
            <span className="map-badge font-tabular">Polar Stereographic · NE 10m</span>
          </div>
          <p className="map-heading-subtitle">
            Livingston &amp; Deception Islands · South Shetland archipelago ·{" "}
            {baselineKm ?? "?"} km station baseline across Bransfield Strait
          </p>
        </div>
      </div>

      {/* Interactive Canvas */}
      <div className="map-canvas-container">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="antarctic-svg"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Geographic map of Spanish Antarctic meteorological stations"
        >
          <defs>
            <radialGradient id="oceanGlow" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="rgba(2, 132, 199, 0.10)" />
              <stop offset="100%" stopColor="transparent" />
            </radialGradient>
            <filter id="pinShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="2.5" floodOpacity="0.35" />
            </filter>
          </defs>

          {/* Ocean */}
          <rect width={WIDTH} height={HEIGHT} className="map-ocean-canvas" />
          <rect width={WIDTH} height={HEIGHT} fill="url(#oceanGlow)" />

          {/* Graticule (1° grid) */}
          <path d={graticulePath} className="map-graticule-line" fill="none" />

          {/* Watermark sea labels */}
          <text x="72" y="42" className="sea-watermark-label">
            Drake Passage
          </text>
          <text x={WIDTH - 190} y={HEIGHT - 14} className="sea-watermark-label">
            Bransfield Strait
          </text>

          {/* Real coastline geometry (Natural Earth 10m) */}
          {islands.map((island, index) => (
            <path key={`${island.name}-${index}`} d={island.path} className={islandClass(island.name)}>
              <title>{island.name}</title>
            </path>
          ))}

          {/* Island captions for the two station hosts only */}
          {islands
            .filter((island) => island.name === "Livingston Island")
            .map((island) => (
              <text
                key={`caption-${island.name}`}
                x={island.centroid[0] - 44}
                y={island.centroid[1] - 12}
                className="island-caption-text"
              >
                Livingston Island
              </text>
            ))}
          {islands
            .filter((island) => island.name === "Deception Island")
            .map((island) => (
              <text
                key={`caption-${island.name}`}
                x={island.centroid[0] - 40}
                y={island.centroid[1] + 22}
                className="island-caption-text"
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
                  <>
                    <circle r="15" className="radar-ping-ring" stroke={station.slug === "juan_carlos_i" ? "#0284c7" : "#f97316"} />
                    <circle r="7" fill={station.slug === "juan_carlos_i" ? "rgba(2,132,199,0.22)" : "rgba(249,115,22,0.22)"} />
                  </>
                ) : (
                  <circle r="8" fill="transparent" stroke="rgba(148, 163, 184, 0.35)" strokeWidth="1" className="pin-halo-ring" />
                )}

                <circle r="4.5" fill={station.slug === "juan_carlos_i" ? "#0284c7" : "#f97316"} filter="url(#pinShadow)" />
                <circle r="1.8" fill="#ffffff" />
                <title>{`${station.name} · ${formatDmsPair(station.latitude, station.longitude)}`}</title>

                {/* Label block */}
                <g transform="translate(10, 16)">
                  <text
                    x="0"
                    y="0"
                    className={`pin-short-label font-tabular ${isSelected ? "active" : ""}`}
                  >
                    {station.shortName}
                  </text>
                  {isSelected ? (
                    <>
                      <text x="0" y="13" className="pin-dms-label font-tabular">
                        {formatDmsPair(station.latitude, station.longitude)}
                      </text>
                      <text x="0" y="25" className="pin-meta-label font-tabular">
                        WMO {station.wmoId} · {station.elevation} m
                        {isSelected &&
                        station.slug === "juan_carlos_i" &&
                        liveTelemetry?.temperature !== undefined &&
                        liveTelemetry.temperature !== null
                          ? ` · ${liveTelemetry.temperature.toFixed(1)}°C`
                          : " · operational"}
                      </text>
                    </>
                  ) : null}
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
