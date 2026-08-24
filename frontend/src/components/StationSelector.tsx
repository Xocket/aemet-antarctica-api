/** High-precision Station Selector Cards with coordinates and Spanish Wikipedia links. */

import { STATION_DETAILS } from "../types/stations";

interface StationSelectorProps {
  selectedStation: string;
  onSelectStation: (stationSlug: string) => void;
  disabled?: boolean;
}

export function StationSelector({
  selectedStation,
  onSelectStation,
  disabled,
}: StationSelectorProps) {
  const jci = STATION_DETAILS.juan_carlos_i;
  const gdc = STATION_DETAILS.gabriel_de_castilla;

  return (
    <div className="station-cards-grid" data-testid="station-selector">
      {/* 1. Base Juan Carlos I */}
      <div
        role="button"
        tabIndex={0}
        className={`station-select-card ${selectedStation === "juan_carlos_i" ? "selected" : ""}`}
        onClick={() => !disabled && onSelectStation("juan_carlos_i")}
        onKeyDown={(e) => e.key === "Enter" && !disabled && onSelectStation("juan_carlos_i")}
      >
        <div className="station-card-top">
          <div className="station-badge-group">
            <span className="station-radio-indicator" />
            <span className="station-id-tag">WMO 89064</span>
          </div>
          <span className="station-active-badge">Livingston Island</span>
        </div>

        <h3 className="station-card-title">{jci.officialName}</h3>
        <p className="station-card-operator">{jci.operator}</p>

        <div className="station-card-meta-row">
          <span className="station-meta-coord font-tabular">
            📍 {jci.coordinates.lat}, {jci.coordinates.lon}
          </span>
          <span className="station-meta-elev">⛰️ {jci.elevation}</span>
        </div>

        <div className="station-card-links" onClick={(e) => e.stopPropagation()}>
          <a
            href={jci.wikipediaEsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="station-link-btn"
            title="Abrir artículo de la Base Juan Carlos I en Wikipedia en Español"
          >
            <span>🇪🇸 Wikipedia (Español)</span>
            <span className="link-arrow">↗</span>
          </a>
          <a
            href={jci.aemetOpenDataUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="station-link-btn subtle"
            title="Ver documentación en AEMET OpenData"
          >
            <span>🛰️ AEMET OpenData</span>
            <span className="link-arrow">↗</span>
          </a>
        </div>
      </div>

      {/* 2. Base Gabriel de Castilla */}
      <div
        role="button"
        tabIndex={0}
        className={`station-select-card ${selectedStation === "gabriel_de_castilla" ? "selected" : ""}`}
        onClick={() => !disabled && onSelectStation("gabriel_de_castilla")}
        onKeyDown={(e) => e.key === "Enter" && !disabled && onSelectStation("gabriel_de_castilla")}
      >
        <div className="station-card-top">
          <div className="station-badge-group">
            <span className="station-radio-indicator gdc-indicator" />
            <span className="station-id-tag">WMO 89070</span>
          </div>
          <span className="station-active-badge volcanic-badge">Deception Volcano</span>
        </div>

        <h3 className="station-card-title">{gdc.officialName}</h3>
        <p className="station-card-operator">{gdc.operator}</p>

        <div className="station-card-meta-row">
          <span className="station-meta-coord font-tabular">
            📍 {gdc.coordinates.lat}, {gdc.coordinates.lon}
          </span>
          <span className="station-meta-elev">⛰️ {gdc.elevation}</span>
        </div>

        <div className="station-card-links" onClick={(e) => e.stopPropagation()}>
          <a
            href={gdc.wikipediaEsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="station-link-btn"
            title="Abrir artículo de la Base Gabriel de Castilla en Wikipedia en Español"
          >
            <span>🇪🇸 Wikipedia (Español)</span>
            <span className="link-arrow">↗</span>
          </a>
          <a
            href={gdc.aemetOpenDataUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="station-link-btn subtle"
            title="Ver documentación en AEMET OpenData"
          >
            <span>🛰️ AEMET OpenData</span>
            <span className="link-arrow">↗</span>
          </a>
        </div>
      </div>
    </div>
  );
}
