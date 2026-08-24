/**
 * Query Control Sidebar & Top Filter Controls matching the reference architecture.
 */

import React from "react";

import type { Metric, QueryFilters } from "../types/api";
import { IconGauge, IconSearch, IconThermometer, IconWind } from "./Icons";
import { StationCards } from "./StationCards";

interface FilterBarProps {
  filters: QueryFilters;
  stations: { slug: string; label: string }[];
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  loading: boolean;
  onToggleMap?: () => void;
  isMapOpen?: boolean;
}

export function FilterBar({
  filters,
  stations: _stations,
  onChange,
  onSubmit,
  onCancel,
  loading,
  onToggleMap,
  isMapOpen,
}: FilterBarProps) {
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  const toggleMetric = (m: Metric) => {
    const exists = filters.types.includes(m);
    let next: Metric[];
    if (exists) {
      if (filters.types.length === 1) return; // Keep at least one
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
    <form className="sidebar-control-form" onSubmit={handleSubmit} data-testid="filter-bar">
      {/* 1. Select Stations Header with Open Map Button */}
      <div className="filter-card-section">
        <div className="section-header-flex">
          <div className="header-titles">
            <h3 className="section-title">Select Stations</h3>
            <p className="section-subtitle">Choose a station to view its telemetry.</p>
          </div>

          {onToggleMap ? (
            <button
              type="button"
              className={`toggle-map-pill-btn ${isMapOpen ? "active" : ""}`}
              onClick={onToggleMap}
              title={isMapOpen ? "Hide Geographic Map" : "Open Interactive Geographic Map"}
            >
              <span>{isMapOpen ? "✕ Close Map" : "🗺️ Map View"}</span>
            </button>
          ) : null}
        </div>

        <StationCards
          selectedStation={filters.station}
          onSelectStation={(stationSlug) => onChange({ ...filters, station: stationSlug })}
          disabled={loading}
        />
      </div>

      {/* 2. Metric Units (3 Squircles) */}
      <div className="filter-card-section">
        <div className="section-header-flex">
          <h3 className="section-title">Metric Units</h3>
          <span className="section-tag font-tabular">Channels</span>
        </div>

        <div className="squircles-metric-grid">
          {/* Temperature */}
          <button
            type="button"
            className={`metric-squircle-box ${isTempChecked ? "checked temp-active" : ""}`}
            onClick={() => toggleMetric("temperature")}
            disabled={loading}
            role="checkbox"
            aria-checked={isTempChecked}
          >
            <div className="box-top">
              <IconThermometer size={16} className="box-icon temp-color" />
              <div className={`box-check-indicator ${isTempChecked ? "checked" : ""}`}>
                {isTempChecked ? "✓" : ""}
              </div>
            </div>
            <div className="box-bottom">
              <span className="box-name">Temperature</span>
              <strong className="box-unit font-tabular">°C</strong>
            </div>
          </button>

          {/* Pressure */}
          <button
            type="button"
            className={`metric-squircle-box ${isPresChecked ? "checked pres-active" : ""}`}
            onClick={() => toggleMetric("pressure")}
            disabled={loading}
            role="checkbox"
            aria-checked={isPresChecked}
          >
            <div className="box-top">
              <IconGauge size={16} className="box-icon pres-color" />
              <div className={`box-check-indicator ${isPresChecked ? "checked" : ""}`}>
                {isPresChecked ? "✓" : ""}
              </div>
            </div>
            <div className="box-bottom">
              <span className="box-name">Pressure</span>
              <strong className="box-unit font-tabular">hPa</strong>
            </div>
          </button>

          {/* Wind Speed */}
          <button
            type="button"
            className={`metric-squircle-box ${isWindChecked ? "checked wind-active" : ""}`}
            onClick={() => toggleMetric("speed")}
            disabled={loading}
            role="checkbox"
            aria-checked={isWindChecked}
          >
            <div className="box-top">
              <IconWind size={16} className="box-icon wind-color" />
              <div className={`box-check-indicator ${isWindChecked ? "checked" : ""}`}>
                {isWindChecked ? "✓" : ""}
              </div>
            </div>
            <div className="box-bottom">
              <span className="box-name">Wind Speed</span>
              <strong className="box-unit font-tabular">m/s</strong>
            </div>
          </button>
        </div>
      </div>

      {/* 3. Fetch Data Action Button (Radar / Search Icon) */}
      <div className="filter-action-section">
        {loading && onCancel ? (
          <button
            type="button"
            className="cancel-query-btn"
            onClick={onCancel}
          >
            ✕ Cancel Query
          </button>
        ) : null}

        <button
          type="submit"
          className="fetch-data-btn"
          disabled={loading}
        >
          {loading ? (
            <>
              <span className="spinner" />
              <span>Fetching Telemetry…</span>
            </>
          ) : (
            <>
              <IconSearch size={16} className="fetch-icon" />
              <span>Fetch Data</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
