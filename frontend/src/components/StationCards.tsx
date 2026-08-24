/**
 * Squircle Station Selector Cards with Full Official Names,
 * Dual English/Spanish Wikipedia Actions, and instant zero-lag switching.
 */

import { POLAR_STATIONS } from "../types/stations";
import { IconExternalLink, IconWikipedia } from "./Icons";

interface StationCardsProps {
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  disabled?: boolean;
}

export function StationCards({
  selectedStation,
  onSelectStation,
  disabled,
}: StationCardsProps) {
  return (
    <div className="squircle-stations-list" data-testid="station-selector-cards">
      {Object.values(POLAR_STATIONS).map((st) => {
        const isSelected = selectedStation === st.slug;
        const isJci = st.slug === "juan_carlos_i";

        return (
          <div
            key={st.id}
            role="radio"
            aria-checked={isSelected}
            tabIndex={0}
            className={`squircle-station-card ${isSelected ? "selected" : ""} ${isJci ? "station-jci" : "station-gdc"}`}
            onClick={() => !disabled && onSelectStation(st.slug)}
            onKeyDown={(e) => e.key === "Enter" && !disabled && onSelectStation(st.slug)}
          >
            {/* Top Row: Dot + Full Name + Radio Indicator */}
            <div className="card-header-row">
              <div className="station-identity-group">
                <span className={`station-dot ${isJci ? "dot-jci" : "dot-gdc"}`} />
                <div className="station-name-stack">
                  <strong className="station-name-text">{st.name}</strong>
                  <span className="station-wmo-tag font-tabular">WMO {st.wmoId} · {st.island}</span>
                </div>
              </div>

              {/* Radio Indicator */}
              <div className={`radio-circle ${isSelected ? "checked" : ""}`}>
                {isSelected ? <div className="radio-inner-dot" /> : null}
              </div>
            </div>

            {/* Bottom Row: GPS Coordinates + Dual Wikipedia Button */}
            <div className="card-footer-row">
              <div className="station-geo-coords font-tabular">
                <span>{st.coordinatesDisplay}</span>
                <span className="coord-elev">{st.elevation} m</span>
              </div>

              {/* Squircle Wikipedia Pill with Dual EN / 🇪🇸 ESP Actions */}
              <div className="wiki-pill-container" onClick={(e) => e.stopPropagation()}>
                <div className="squircle-wiki-split-pill">
                  {/* English Wikipedia Link */}
                  <a
                    href={st.wikipediaEnUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wiki-split-left"
                    title={`Open ${st.name} on English Wikipedia`}
                  >
                    <IconWikipedia size={12} className="wiki-icon" />
                    <span className="wiki-text">Wikipedia</span>
                    <IconExternalLink size={10} className="wiki-arrow" />
                  </a>

                  {/* Spanish Wikipedia Flag Link */}
                  <a
                    href={st.wikipediaEsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wiki-split-flag"
                    title={`Abrir ${st.name} en Wikipedia (Español)`}
                  >
                    <span>🇪🇸 ESP</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
