/**
 * Interactive High-Resolution Polar Stereographic Geographic Map
 * with natural GSHHG coastline curves, hover expansion, zoom controls, and instant 0ms selection.
 */

import * as d3 from "d3-geo";
import type { ExtendedFeatureCollection } from "d3-geo";
import React, { useMemo, useState } from "react";

import southShetlandData from "../data/south-shetland-islands.json";
import { POLAR_STATIONS } from "../types/stations";
import { IconMaximize, IconMinus, IconPlus } from "./Icons";

interface PolarMapProps {
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  disabled?: boolean;
}

const BASE_WIDTH = 700;
const BASE_HEIGHT = 220;

export const PolarMap = React.memo(function PolarMap({
  selectedStation,
  onSelectStation,
  disabled,
}: PolarMapProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);

  const geojson = southShetlandData as unknown as ExtendedFeatureCollection;

  // D3 Polar Stereographic Projection with dynamic zoom scaling
  const { projection, pathGenerator, graticulePath } = useMemo(() => {
    const proj = d3
      .geoStereographic()
      .rotate([60.5, 0, 0])
      .fitExtent(
        [
          [35 / zoomLevel, 20 / zoomLevel],
          [BASE_WIDTH - 35 / zoomLevel, BASE_HEIGHT - 20 / zoomLevel],
        ],
        geojson,
      );

    if (zoomLevel !== 1) {
      proj.scale(proj.scale() * zoomLevel);
    }

    const path = d3.geoPath().projection(proj);
    const graticule = d3.geoGraticule().step([0.5, 0.25]);
    const gratPath = path(graticule());

    return { projection: proj, pathGenerator: path, graticulePath: gratPath };
  }, [geojson, zoomLevel]);

  // Project authoritative coordinates through the projection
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

  const handleZoomIn = () => setZoomLevel((z) => Math.min(z + 0.25, 2.5));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(z - 0.25, 0.75));
  const handleResetZoom = () => setZoomLevel(1);

  return (
    <div className="antarctic-map-card interactive-hover-expand" data-testid="polar-geographic-map">
      {/* Top Header Row with Zoom Controls */}
      <div className="map-card-header">
        <div className="map-heading-group">
          <h2 className="map-heading-title">Antarctic Stations</h2>
          <p className="map-heading-subtitle">Click on a station or island to instantly select it.</p>
        </div>

        <div className="map-zoom-toolbar">
          <button
            type="button"
            className="map-tool-btn"
            onClick={handleResetZoom}
            title="Reset Zoom"
            aria-label="Reset Zoom"
          >
            <IconMaximize size={13} />
          </button>
          <button
            type="button"
            className="map-tool-btn"
            onClick={handleZoomOut}
            title="Zoom Out"
            aria-label="Zoom Out"
            disabled={zoomLevel <= 0.75}
          >
            <IconMinus size={13} />
          </button>
          <button
            type="button"
            className="map-tool-btn"
            onClick={handleZoomIn}
            title="Zoom In"
            aria-label="Zoom In"
            disabled={zoomLevel >= 2.5}
          >
            <IconPlus size={13} />
          </button>
        </div>
      </div>

      {/* SVG Canvas with GSHHG Shorelines */}
      <div className="map-canvas-container">
        <svg
          viewBox={`0 0 ${BASE_WIDTH} ${BASE_HEIGHT}`}
          className="antarctic-svg"
          preserveAspectRatio="xMidYMid meet"
          aria-label="Geographic map of Spanish Antarctic meteorological stations"
        >
          <defs>
            <filter id="radarPinGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 1. Ocean Canvas */}
          <rect width={BASE_WIDTH} height={BASE_HEIGHT} className="map-ocean-canvas" />

          {/* 2. Graticule Lines (Parallels & Meridians) */}
          {graticulePath ? (
            <path d={graticulePath} className="map-graticule-line" />
          ) : null}

          {/* Watermark Geographic Labels */}
          <text x="80" y="60" className="sea-watermark-label">
            Drake Passage
          </text>
          <text x="540" y="160" className="sea-watermark-label">
            Bransfield Strait
          </text>

          {/* 3. Real GSHHG Island Shoreline Polygons */}
          <g className="island-landmasses-group">
            {geojson.features.map((feature, idx) => {
              const pathData = pathGenerator(feature);
              if (!pathData) return null;
              const islandName = (feature.properties as { name?: string })?.name || "Island";
              const isLivingston = islandName.includes("Livingston");
              const isDeception = islandName.includes("Deception");

              const handleClickIsland = () => {
                if (disabled) return;
                if (isLivingston) onSelectStation("juan_carlos_i");
                if (isDeception) onSelectStation("gabriel_de_castilla");
              };

              return (
                <path
                  key={`island-${idx}-${islandName}`}
                  d={pathData}
                  className={`island-contour ${isLivingston ? "island-liv" : ""} ${isDeception ? "island-dec" : ""}`}
                  onClick={handleClickIsland}
                  style={{ cursor: isLivingston || isDeception ? "pointer" : "default" }}
                >
                  <title>{islandName}</title>
                </path>
              );
            })}
          </g>

          {/* 4. Station Markers and Interactive Radar Pins */}
          {stationsProjected.map((st) => {
            const isSelected = selectedStation === st.slug;
            const isHovered = hoveredStation === st.slug;
            const isJci = st.slug === "juan_carlos_i";
            const pinColor = isJci ? "#0284c7" : "#f97316";

            return (
              <g
                key={st.id}
                className={`station-map-pin ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                transform={`translate(${st.x}, ${st.y})`}
                onClick={() => !disabled && onSelectStation(st.slug)}
                onMouseEnter={() => setHoveredStation(st.slug)}
                onMouseLeave={() => setHoveredStation(null)}
                cursor={disabled ? "default" : "pointer"}
                role="button"
                tabIndex={0}
                aria-label={`${st.name} (${st.island})`}
              >
                {/* Outer Radar Glow Ring */}
                {isSelected ? (
                  <>
                    <circle
                      r="16"
                      className="radar-ping-ring"
                      stroke={pinColor}
                    />
                    <circle
                      r="8"
                      className="radar-halo-core"
                      fill={isJci ? "rgba(2, 132, 199, 0.25)" : "rgba(249, 115, 22, 0.25)"}
                    />
                  </>
                ) : null}

                {/* Core Marker Dot */}
                <circle
                  r="6"
                  className="pin-core-circle"
                  fill={pinColor}
                  filter={isSelected ? "url(#radarPinGlow)" : undefined}
                />
                <circle r="2.5" fill="#ffffff" />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
