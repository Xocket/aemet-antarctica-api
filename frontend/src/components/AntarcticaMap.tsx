/** Interactive Polar Map of South Shetland Islands (Livingston & Deception Islands). */

import { STATION_DETAILS } from "../types/stations";
import { IconInfo } from "./Icons";

interface AntarcticaMapProps {
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  onOpenStationModal: (stationSlug: string) => void;
}

export function AntarcticaMap({
  selectedStation,
  onSelectStation,
  onOpenStationModal,
}: AntarcticaMapProps) {
  const jci = STATION_DETAILS.juan_carlos_i;
  const gdc = STATION_DETAILS.gabriel_de_castilla;

  return (
    <div className="polar-map-card" data-testid="polar-map">
      <div className="polar-map-header">
        <div className="polar-map-title-group">
          <span className="polar-radar-indicator" />
          <h3 className="polar-map-title">South Shetland Islands Geographic Network</h3>
        </div>
        <div className="polar-map-badge">
          <span>62°S Polar Coordinates</span>
        </div>
      </div>

      <div className="polar-map-viewport">
        <svg
          viewBox="0 0 700 240"
          className="polar-svg-map"
          preserveAspectRatio="xMidYMid meet"
          aria-label="Interactive map of Livingston and Deception Islands"
        >
          <defs>
            <linearGradient id="oceanGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--color-bg-base)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--color-bg-surface)" stopOpacity="0.9" />
            </linearGradient>

            <linearGradient id="islandLivingston" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.15" />
            </linearGradient>

            <linearGradient id="islandDeception" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f97316" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#c2410c" stopOpacity="0.15" />
            </linearGradient>

            {/* Radar glow filter */}
            <filter id="glowJCI" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Grid lines */}
          <line x1="50" y1="40" x2="650" y2="40" stroke="var(--color-border-subtle)" strokeDasharray="4 4" />
          <line x1="50" y1="120" x2="650" y2="120" stroke="var(--color-border-subtle)" strokeDasharray="4 4" />
          <line x1="50" y1="200" x2="650" y2="200" stroke="var(--color-border-subtle)" strokeDasharray="4 4" />
          <text x="60" y="35" className="map-coord-text">62°30' S</text>
          <text x="60" y="115" className="map-coord-text">62°45' S</text>
          <text x="60" y="195" className="map-coord-text">63°00' S</text>

          {/* Strait Label */}
          <text x="350" y="125" textAnchor="middle" className="map-strait-text">
            BRANSFIELD STRAIT (MAR DE LA FLOTA)
          </text>

          {/* 1. LIVINGSTON ISLAND (Contour) */}
          <g
            className={`map-island ${selectedStation === "juan_carlos_i" ? "selected" : ""}`}
            onClick={() => onSelectStation("juan_carlos_i")}
            cursor="pointer"
          >
            <path
              d="M 160 50 Q 220 30, 310 40 Q 380 50, 420 70 Q 400 95, 340 90 Q 290 105, 240 85 Q 180 80, 160 50 Z"
              fill="url(#islandLivingston)"
              stroke="#38bdf8"
              strokeWidth="1.5"
            />
            {/* Hurd Peninsula */}
            <path
              d="M 280 85 Q 300 110, 315 125 Q 310 135, 295 130 Q 285 110, 275 88 Z"
              fill="url(#islandLivingston)"
              stroke="#38bdf8"
              strokeWidth="1.5"
            />
            <text x="290" y="65" className="island-label">LIVINGSTON ISLAND</text>
            <text x="290" y="77" className="island-sub">Glaciated Hurd Peninsula</text>

            {/* Station JCI Pin */}
            <g transform="translate(305, 122)">
              <circle r="12" className="radar-ring" fill="none" stroke="#38bdf8" strokeWidth="1" opacity="0.6" />
              <circle r="6" fill="#38bdf8" filter="url(#glowJCI)" />
              <circle r="2.5" fill="#ffffff" />
            </g>
            <text x="325" y="126" className="station-pin-label jci-label">
              BAE Juan Carlos I (89064)
            </text>
          </g>

          {/* 2. DECEPTION ISLAND (Iconic Volcanic Caldera Ring) */}
          <g
            className={`map-island ${selectedStation === "gabriel_de_castilla" ? "selected" : ""}`}
            onClick={() => onSelectStation("gabriel_de_castilla")}
            cursor="pointer"
          >
            {/* C-shaped ring of Deception Volcano */}
            <path
              d="M 480 145 C 440 145, 430 185, 460 215 C 490 235, 535 225, 545 195 C 555 165, 525 145, 480 145 Z 
                 M 485 165 C 505 165, 520 180, 515 195 C 510 205, 485 210, 470 195 C 460 185, 465 165, 485 165 Z"
              fill="url(#islandDeception)"
              stroke="#f97316"
              strokeWidth="1.5"
              fillRule="evenodd"
            />
            {/* Entrance: Neptune's Bellows */}
            <line x1="535" y1="205" x2="550" y2="200" stroke="var(--color-bg-base)" strokeWidth="3" />

            <text x="490" y="140" className="island-label dec-label">DECEPTION ISLAND</text>
            <text x="490" y="190" className="island-sub caldera-sub">Active Caldera (Port Foster)</text>

            {/* Station GdC Pin */}
            <g transform="translate(470, 185)">
              <circle r="12" className="radar-ring dec-ring" fill="none" stroke="#f97316" strokeWidth="1" opacity="0.6" />
              <circle r="6" fill="#f97316" filter="url(#glowJCI)" />
              <circle r="2.5" fill="#ffffff" />
            </g>
            <text x="350" y="188" className="station-pin-label gdc-label" textAnchor="end">
              BAE Gabriel de Castilla (89070)
            </text>
          </g>
        </svg>
      </div>

      {/* Selected Station Quick Summary Strip */}
      <div className="map-station-pills">
        <div
          role="button"
          tabIndex={0}
          className={`station-pill-card ${selectedStation === "juan_carlos_i" ? "active" : ""}`}
          onClick={() => onSelectStation("juan_carlos_i")}
          onKeyDown={(e) => e.key === "Enter" && onSelectStation("juan_carlos_i")}
        >
          <div className="pill-dot jci-dot" />
          <div className="pill-info">
            <span className="pill-name">{jci.name}</span>
            <span className="pill-meta">{jci.island} · {jci.coordinates.lat}</span>
          </div>
          <button
            type="button"
            className="pill-inspect-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenStationModal("juan_carlos_i");
            }}
            title="Geological & Wikipedia Info"
            aria-label={`Inspect ${jci.name} details`}
          >
            <IconInfo size={14} />
          </button>
        </div>

        <div
          role="button"
          tabIndex={0}
          className={`station-pill-card ${selectedStation === "gabriel_de_castilla" ? "active" : ""}`}
          onClick={() => onSelectStation("gabriel_de_castilla")}
          onKeyDown={(e) => e.key === "Enter" && onSelectStation("gabriel_de_castilla")}
        >
          <div className="pill-dot gdc-dot" />
          <div className="pill-info">
            <span className="pill-name">{gdc.name}</span>
            <span className="pill-meta">{gdc.island} (Volcano) · {gdc.coordinates.lat}</span>
          </div>
          <button
            type="button"
            className="pill-inspect-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenStationModal("gabriel_de_castilla");
            }}
            title="Geological & Wikipedia Info"
            aria-label={`Inspect ${gdc.name} details`}
          >
            <IconInfo size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
