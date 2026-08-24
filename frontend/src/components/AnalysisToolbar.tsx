/**
 * Unified Analysis Control Bar.
 * Features dual dedicated station modules with integrated Wikipedia (EN/ES)
 * and Google Maps, alongside observation window, timezone selector,
 * telemetry channels, and primary fetch action.
 */

import React from "react";

import type { Metric, QueryFilters } from "../types/api";
import { POLAR_STATIONS } from "../types/stations";
import { IconGauge, IconThermometer, IconWikipedia, IconWind } from "./Icons";
import { ModernDateRangePicker } from "./ModernDateRangePicker";
import { TimezoneCombobox } from "./TimezoneCombobox";

interface AnalysisToolbarProps {
  filters: QueryFilters;
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  loading: boolean;
  onOpenMap?: () => void;
}

export function AnalysisToolbar({
  filters,
  onChange,
  onSubmit,
  onCancel,
  loading,
}: AnalysisToolbarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  const toggleMetric = (m: Metric) => {
    const exists = filters.types.includes(m);
    let next: Metric[];
    if (exists) {
      if (filters.types.length === 1) return; // Maintain at least 1 channel
      next = filters.types.filter((t) => t !== m);
    } else {
      next = [...filters.types, m];
    }
    onChange({ ...filters, types: next });
  };

  const isTempChecked = filters.types.includes("temperature");
  const isPresChecked = filters.types.includes("pressure");
  const isWindChecked = filters.types.includes("speed");

  return (
    <form className="analysis-toolbar-form" onSubmit={handleSubmit} data-testid="analysis-toolbar">
      {/* 1. Dual Meteorological Station Modules */}
      <div className="stations-dual-grid" role="radiogroup" aria-label="Antarctic Meteorological Stations">
        {Object.values(POLAR_STATIONS).map((st) => {
          const isSelected = filters.station === st.slug;

          return (
            <div
              key={st.id}
              className={`station-card-module ${isSelected ? "selected" : ""}`}
            >
              {/* Station Selection Trigger Header */}
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={loading}
                onClick={() => onChange({ ...filters, station: st.slug })}
                className="station-card-select-trigger"
              >
                <div className="station-card-header-top">
                  <span className="station-card-name">{st.name}</span>
                  <span className="station-wmo-tag font-tabular">WMO {st.wmoId}</span>
                </div>
                <div className="station-card-submeta">
                  <span className="station-island-tag">{st.island} · Elevation {st.elevation}m</span>
                </div>
              </button>

              {/* Station Specific Knowledge & Map Links (Always separated by clean divider) */}
              <div className="station-card-actions">
                <a
                  href={st.wikipediaEnUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="station-sub-btn"
                  title={`Read ${st.name} on English Wikipedia`}
                >
                  <IconWikipedia size={13} className="btn-icon" />
                  <span>Wikipedia</span>
                </a>

                <a
                  href={st.wikipediaEsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="station-sub-btn"
                  title={`Abrir ${st.name} en Wikipedia (Español)`}
                >
                  <span className="flag-icon">🇪🇸</span>
                  <span>ES</span>
                </a>

                <a
                  href={st.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="station-sub-btn"
                  title={`Open ${st.name} on Google Maps`}
                >
                  <span className="map-icon">🗺️</span>
                  <span>Maps</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Secondary Row: Observation Window, Timezone, Channels & Fetch Data Action */}
      <div className="toolbar-row-secondary">
        <div className="toolbar-segment toolbar-timerange-segment">
          <label className="toolbar-label">OBSERVATION WINDOW</label>
          <ModernDateRangePicker
            start={filters.start}
            end={filters.end}
            onChange={(start, end) => onChange({ ...filters, start, end })}
            disabled={loading}
          />
        </div>

        <div className="toolbar-segment toolbar-timezone-segment">
          <label className="toolbar-label">TIMEZONE</label>
          <TimezoneCombobox
            value={filters.tz}
            onChange={(tz) => onChange({ ...filters, tz })}
            disabled={loading}
          />
        </div>

        {/* 3. Channels Selector with Restored Color Tags */}
        <div className="toolbar-segment toolbar-metrics-segment">
          <label className="toolbar-label">TELEMETRY CHANNELS</label>
          <div className="metric-toggles-row" role="group" aria-label="Toggle telemetry metrics">
            <button
              type="button"
              className={`metric-toggle-chip temp-chip ${isTempChecked ? "active" : ""}`}
              onClick={() => toggleMetric("temperature")}
              disabled={loading}
              aria-pressed={isTempChecked}
              title="Air Temperature (°C)"
            >
              <IconThermometer size={16} />
              <span>Temperature</span>
              <span className="metric-chip-unit font-tabular">°C</span>
            </button>

            <button
              type="button"
              className={`metric-toggle-chip pres-chip ${isPresChecked ? "active" : ""}`}
              onClick={() => toggleMetric("pressure")}
              disabled={loading}
              aria-pressed={isPresChecked}
              title="Atmospheric Pressure (hPa)"
            >
              <IconGauge size={16} />
              <span>Pressure</span>
              <span className="metric-chip-unit font-tabular">hPa</span>
            </button>

            <button
              type="button"
              className={`metric-toggle-chip wind-chip ${isWindChecked ? "active" : ""}`}
              onClick={() => toggleMetric("speed")}
              disabled={loading}
              aria-pressed={isWindChecked}
              title="Wind Velocity (m/s)"
            >
              <IconWind size={16} />
              <span>Wind Speed</span>
              <span className="metric-chip-unit font-tabular">m/s</span>
            </button>
          </div>
        </div>

        {/* 4. Action Box */}
        <div className="toolbar-action-box">
          {loading && onCancel ? (
            <button
              type="button"
              className="toolbar-cancel-btn"
              onClick={onCancel}
            >
              Cancel
            </button>
          ) : null}

          <button
            type="submit"
            className="toolbar-fetch-btn"
            disabled={loading}
            aria-busy={loading}
          >
            {loading ? (
              <>
                <span className="spinner-indicator" />
                <span>Streaming...</span>
              </>
            ) : (
              <span>Fetch Data</span>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
