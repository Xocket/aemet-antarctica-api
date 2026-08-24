/**
 * Unified Analysis Control Bar.
 * Unifies Station, Time Range, Timezone, Channel Selection, and Primary Fetch Action.
 */

import React from "react";

import type { Metric, QueryFilters } from "../types/api";
import { POLAR_STATIONS } from "../types/stations";
import { IconExternalLink, IconGauge, IconSearch, IconThermometer, IconWikipedia, IconWind } from "./Icons";
import { ModernDateRangePicker } from "./ModernDateRangePicker";
import { TimezoneCombobox } from "./TimezoneCombobox";

interface AnalysisToolbarProps {
  filters: QueryFilters;
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  loading: boolean;
  onOpenMap: () => void;
}

export function AnalysisToolbar({
  filters,
  onChange,
  onSubmit,
  onCancel,
  loading,
  onOpenMap,
}: AnalysisToolbarProps) {
  const currentStation = POLAR_STATIONS[filters.station] || POLAR_STATIONS.juan_carlos_i;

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
      {/* 1. Station Control */}
      <div className="toolbar-segment toolbar-station-segment">
        <label className="toolbar-label">METEOROLOGICAL STATION</label>
        <div className="station-selector-row">
          <div className="station-pills-group" role="radiogroup" aria-label="Select Antarctic Weather Station">
            {Object.values(POLAR_STATIONS).map((st) => {
              const isSelected = filters.station === st.slug;
              const isJci = st.slug === "juan_carlos_i";

              return (
                <button
                  key={st.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={loading}
                  onClick={() => onChange({ ...filters, station: st.slug })}
                  className={`station-select-pill ${isSelected ? "selected" : ""} ${isJci ? "pill-jci" : "pill-gdc"}`}
                >
                  <span className={`station-status-dot ${isJci ? "dot-jci" : "dot-gdc"}`} />
                  <span className="station-pill-name">{st.name}</span>
                  <span className="station-pill-wmo font-tabular">WMO {st.wmoId}</span>
                </button>
              );
            })}
          </div>

          {/* Quick External Knowledge Links & Map Trigger */}
          <div className="station-aux-links">
            <a
              href={currentStation.wikipediaEnUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="station-action-btn"
              title={`Read ${currentStation.name} on English Wikipedia`}
            >
              <IconWikipedia size={13} className="btn-icon" />
              <span>Wikipedia</span>
              <IconExternalLink size={10} className="btn-ext-icon" />
            </a>

            <a
              href={currentStation.wikipediaEsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="station-action-btn"
              title={`Abrir ${currentStation.name} en Wikipedia (Español)`}
            >
              <span className="flag-icon">🇪🇸</span>
              <span>ES</span>
            </a>

            <button
              type="button"
              className="station-action-btn"
              onClick={onOpenMap}
              title="Open Geographic Polar Station Map"
            >
              <span className="map-icon">🗺️</span>
              <span>Map</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Time Window & Timezone */}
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

        {/* 3. Channels Selector */}
        <div className="toolbar-segment toolbar-metrics-segment">
          <label className="toolbar-label">TELEMETRY CHANNELS</label>
          <div className="metric-toggles-row">
            <button
              type="button"
              className={`metric-toggle-chip temp-chip ${isTempChecked ? "active" : ""}`}
              onClick={() => toggleMetric("temperature")}
              disabled={loading}
              role="checkbox"
              aria-checked={isTempChecked}
            >
              <IconThermometer size={14} className="metric-chip-icon" />
              <span className="metric-chip-label">Temperature</span>
              <span className="metric-chip-unit font-tabular">°C</span>
            </button>

            <button
              type="button"
              className={`metric-toggle-chip pres-chip ${isPresChecked ? "active" : ""}`}
              onClick={() => toggleMetric("pressure")}
              disabled={loading}
              role="checkbox"
              aria-checked={isPresChecked}
            >
              <IconGauge size={14} className="metric-chip-icon" />
              <span className="metric-chip-label">Pressure</span>
              <span className="metric-chip-unit font-tabular">hPa</span>
            </button>

            <button
              type="button"
              className={`metric-toggle-chip wind-chip ${isWindChecked ? "active" : ""}`}
              onClick={() => toggleMetric("speed")}
              disabled={loading}
              role="checkbox"
              aria-checked={isWindChecked}
            >
              <IconWind size={14} className="metric-chip-icon" />
              <span className="metric-chip-label">Wind Speed</span>
              <span className="metric-chip-unit font-tabular">m/s</span>
            </button>
          </div>
        </div>

        {/* 4. Primary Fetch Action */}
        <div className="toolbar-action-box">
          {loading && onCancel ? (
            <button
              type="button"
              className="toolbar-cancel-btn"
              onClick={onCancel}
              title="Cancel In-Flight API Query"
            >
              Cancel
            </button>
          ) : null}

          <button
            type="submit"
            className="toolbar-fetch-btn"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner" />
                <span>Fetching…</span>
              </>
            ) : (
              <>
                <IconSearch size={15} />
                <span>Fetch Data</span>
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
