/** Geological, Geographic & Wikipedia Reference Modal for Antarctic Stations. */

import { useEffect } from "react";

import { STATION_DETAILS } from "../types/stations";
import { IconX } from "./Icons";

interface StationModalProps {
  stationSlug: string | null;
  onClose: () => void;
}

export function StationModal({ stationSlug, onClose }: StationModalProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && stationSlug) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [stationSlug, onClose]);

  if (!stationSlug) return null;

  const station = STATION_DETAILS[stationSlug];
  if (!station) return null;

  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Geological and operational details for ${station.name}`}
      >
        <div className="modal-header">
          <div>
            <span className="modal-tag">POLAR METEOROLOGICAL OBSERVATORY</span>
            <h2 className="modal-title">{station.officialName}</h2>
            <p className="modal-subtitle">WMO Station ID: {station.aemetId} · {station.archipelago}</p>
          </div>
          <button
            type="button"
            className="icon-button modal-close-btn"
            onClick={onClose}
            aria-label="Close station modal"
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Quick Metrics Grid */}
          <div className="station-metrics-grid">
            <div className="station-metric-item">
              <span className="station-metric-label">COORDINATES</span>
              <span className="station-metric-val font-tabular">{station.coordinates.lat}, {station.coordinates.lon}</span>
            </div>
            <div className="station-metric-item">
              <span className="station-metric-label">ELEVATION</span>
              <span className="station-metric-val">{station.elevation}</span>
            </div>
            <div className="station-metric-item">
              <span className="station-metric-label">OPERATOR</span>
              <span className="station-metric-val">{station.operator}</span>
            </div>
            <div className="station-metric-item">
              <span className="station-metric-label">GEOGRAPHIC LOCATION</span>
              <span className="station-metric-val">{station.island}</span>
            </div>
          </div>

          {/* Geological Setting */}
          <div className="station-section">
            <h4 className="section-heading">🌋 Geological Setting &amp; Topography</h4>
            <p className="section-text">{station.geology}</p>
          </div>

          {/* Operating Season & Why Winter Data is Absent */}
          <div className="station-section">
            <h4 className="section-heading">❄ Operational Schedule &amp; Polar Seasonality</h4>
            <div className="schedule-badge-row">
              <span className="schedule-badge open-badge">
                <strong>Active Season:</strong> {station.operationalSeason.openPeriod}
              </span>
              <span className="schedule-badge closed-badge">
                <strong>Shutdown:</strong> {station.operationalSeason.closedPeriod}
              </span>
            </div>
            <p className="section-text">{station.operationalSeason.description}</p>
          </div>

          {/* Official Research Sources & External Links */}
          <div className="station-section">
            <h4 className="section-heading">📚 Official Sources &amp; Research Documentation</h4>
            <div className="modal-links-row">
              <a
                href={station.wikipediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="modal-ext-link"
              >
                <span>📖 English Wikipedia Article</span>
                <span className="ext-arrow">↗</span>
              </a>
              <a
                href={station.operationalSeason.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="modal-ext-link"
              >
                <span>🏛 Official Scientific Committee ({station.operationalSeason.source})</span>
                <span className="ext-arrow">↗</span>
              </a>
              <a
                href={station.aemetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="modal-ext-link"
              >
                <span>🛰 AEMET Antarctic Meteorological Program</span>
                <span className="ext-arrow">↗</span>
              </a>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="primary-btn" onClick={onClose}>
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
}
