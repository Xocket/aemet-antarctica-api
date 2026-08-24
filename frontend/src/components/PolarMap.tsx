/**
 * Custom Scientific Meteorological Station Map Component.
 * Uses real preprocessed GSHHG shoreline geometry for South Shetland Islands
 * and D3 Polar Stereographic Projection (EPSG:3031-aligned).
 */

import * as d3 from "d3-geo";
import type { ExtendedFeatureCollection } from "d3-geo";
import { useMemo, useState } from "react";

import southShetlandData from "../data/south-shetland-islands.json";
import { POLAR_STATIONS } from "../types/stations";

interface PolarMapProps {
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  disabled?: boolean;
}

const MAP_WIDTH = 640;
const MAP_HEIGHT = 260;

export function PolarMap({
  selectedStation,
  onSelectStation,
  disabled,
}: PolarMapProps) {
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);

  const geojson = southShetlandData as unknown as ExtendedFeatureCollection;

  // D3 Polar Stereographic Projection tailored for South Shetland Islands (~63° S, ~60.5° W)
  const { projection, pathGenerator, graticulePath } = useMemo(() => {
    const proj = d3
      .geoStereographic()
      .rotate([60.5, 0, 0])
      .fitExtent(
        [
          [30, 25],
          [MAP_WIDTH - 30, MAP_HEIGHT - 25],
        ],
        geojson,
      );

    const path = d3.geoPath().projection(proj);
    const graticule = d3.geoGraticule().step([1.0, 0.5]);
    const gratPath = path(graticule());

    return { projection: proj, pathGenerator: path, graticulePath: gratPath };
  }, [geojson]);

  // Project authoritative coordinates through the same D3 projection
  const stationsProjected = useMemo(() => {
    return Object.values(POLAR_STATIONS).map((st) => {
      const coords: [number, number] = [st.longitude, st.latitude];
      const projected = projection(coords) ?? [0, 0];
      return {
        ...st,
        x: projected[0],
        y: projected[1],
      };
    });
  }, [projection]);

  return (
    <div
      className={`polar-map-container ${isMinimized ? "minimized" : ""}`}
      data-testid="polar-geographic-map"
      onMouseLeave={() => setHoveredStation(null)}
    >
      {/* Header Bar */}
      <div className="polar-map-bar">
        <div className="map-title-row">
          <span className="radar-status-dot" />
          <span className="map-title-text">South Shetland Islands Geographic Network</span>
          <span className="map-proj-badge">GSHHG 10m · Polar Stereographic</span>
        </div>

        <div className="map-bar-actions">
          <button
            type="button"
            className="map-toggle-collapse-btn"
            onClick={() => setIsMinimized((prev) => !prev)}
            title={isMinimized ? "Expand Map View" : "Minimize Map View"}
          >
            {isMinimized ? "▸ Expand Map" : "▾ Collapse Map"}
          </button>
        </div>
      </div>

      {!isMinimized ? (
        <div className="polar-map-svg-wrap">
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="polar-geographic-svg"
            preserveAspectRatio="xMidYMid meet"
            aria-label="Geographic map of the South Shetland Islands with Spanish Antarctic meteorological stations"
          >
            <defs>
              {/* Radial glow filter for active station */}
              <filter id="stationGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* 1. Ocean Background Canvas */}
            <rect width={MAP_WIDTH} height={MAP_HEIGHT} className="ocean-bg" />

            {/* 2. Graticule Lines (Parallels & Meridians) */}
            {graticulePath ? (
              <path d={graticulePath} className="graticule-grid-line" />
            ) : null}

            {/* Geographic Coordinates Annotations */}
            <text x="35" y="45" className="grid-label">62°30′ S</text>
            <text x="35" y="150" className="grid-label">63°00′ S</text>
            <text x="35" y="240" className="grid-label">63°30′ S</text>

            <text x="180" y="250" className="grid-label">62° W</text>
            <text x="320" y="250" className="grid-label">60°30′ W</text>
            <text x="460" y="250" className="grid-label">59° W</text>

            {/* Strait Label */}
            <text x="320" y="200" textAnchor="middle" className="strait-label">
              BRANSFIELD STRAIT
            </text>

            {/* 3. Real GSHHG Island Shoreline Polygons */}
            <g className="islands-group">
              {geojson.features.map((feature, idx) => {
                const pathData = pathGenerator(feature);
                if (!pathData) return null;
                const islandName = (feature.properties as { name?: string })?.name || "Island";

                return (
                  <path
                    key={`island-${idx}-${islandName}`}
                    d={pathData}
                    className="island-polygon"
                  >
                    <title>{islandName}</title>
                  </path>
                );
              })}
            </g>

            {/* 4. Station Markers and Interactive Pins */}
            {stationsProjected.map((st) => {
              const isSelected = selectedStation === st.slug;
              const isHovered = hoveredStation === st.slug;
              const isJci = st.slug === "juan_carlos_i";

              return (
                <g
                  key={st.id}
                  className={`station-geo-marker ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                  transform={`translate(${st.x}, ${st.y})`}
                  onClick={() => !disabled && onSelectStation(st.slug)}
                  onMouseEnter={() => setHoveredStation(st.slug)}
                  onMouseLeave={() => setHoveredStation(null)}
                  cursor={disabled ? "default" : "pointer"}
                  role="button"
                  tabIndex={0}
                  aria-label={`${st.name} (${st.island})`}
                >
                  {/* Selected Outer Pulse Ring */}
                  {isSelected ? (
                    <>
                      <circle
                        r="14"
                        className="marker-radar-ring"
                        stroke={isJci ? "#38bdf8" : "#f97316"}
                      />
                      <circle
                        r="8"
                        className="marker-halo"
                        fill={isJci ? "rgba(56, 189, 248, 0.25)" : "rgba(249, 115, 22, 0.25)"}
                      />
                    </>
                  ) : null}

                  {/* Core Marker Pin */}
                  <circle
                    r="5"
                    className="marker-core"
                    fill={isJci ? "#38bdf8" : "#f97316"}
                    filter={isSelected ? "url(#stationGlow)" : undefined}
                  />
                  <circle r="2" fill="#ffffff" />

                  {/* Station Label */}
                  <text
                    x={isJci ? 12 : -12}
                    y={isJci ? 4 : -4}
                    textAnchor={isJci ? "start" : "end"}
                    className={`station-map-label ${isJci ? "jci-text" : "gdc-text"}`}
                  >
                    {st.shortName} ({st.wmoId})
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : null}

      {/* Interactive Bottom Station Cards Selector */}
      <div className="map-station-footer">
        {stationsProjected.map((st) => {
          const isSelected = selectedStation === st.slug;
          const isJci = st.slug === "juan_carlos_i";

          return (
            <div
              key={st.id}
              role="button"
              tabIndex={0}
              className={`station-quick-card ${isSelected ? "selected" : ""}`}
              onClick={() => !disabled && onSelectStation(st.slug)}
              onKeyDown={(e) => e.key === "Enter" && !disabled && onSelectStation(st.slug)}
            >
              <div className="quick-card-left">
                <span className={`quick-dot ${isJci ? "jci-dot" : "gdc-dot"}`} />
                <div className="quick-info">
                  <div className="quick-title-row">
                    <strong className="quick-name">{st.name}</strong>
                    <span className="quick-wmo font-tabular">WMO {st.wmoId}</span>
                  </div>
                  <div className="quick-meta font-tabular">
                    <span>{st.island}</span> · <span>{st.coordinatesDisplay}</span> · <span>{st.elevation} m</span>
                  </div>
                </div>
              </div>

              <div className="quick-actions" onClick={(e) => e.stopPropagation()}>
                <a
                  href={st.wikipediaEsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="quick-wiki-link"
                  title={`Abrir ${st.name} en Wikipedia en Español`}
                >
                  <span>🇪🇸 Wikipedia</span>
                  <span className="arrow">↗</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
