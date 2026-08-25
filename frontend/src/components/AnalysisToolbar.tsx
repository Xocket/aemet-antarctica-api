/**
 * Unified Analysis Control Bar.
 * Features dual dedicated station modules with integrated Wikipedia (EN/ES)
 * and Google Maps, alongside observation window, timezone selector,
 * telemetry channels, and primary fetch action.
 */

import React from "react";

import type { Aggregation, Metric, QueryFilters } from "../types/api";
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
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  hasData?: boolean;
}

export function AnalysisToolbar({
  filters,
  onChange,
  onSubmit,
  onCancel,
  loading,
  onOpenMap,
  isCollapsed = false,
  onToggleCollapse,
  hasData = false,
}: AnalysisToolbarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  const toggleMetric = (m: Metric) => {
    const exists = filters.types.includes(m);
    let next: Metric[];
    if (exists) {
      if (filters.types.length === 1) {
        // Per challenge requirements: unselecting all 3 resets to select all 3 back
        next = ["temperature", "pressure", "speed"];
      } else {
        next = filters.types.filter((t) => t !== m);
      }
    } else {
      next = [...filters.types, m];
    }
    onChange({ ...filters, types: next });
  };

  const isTempChecked = filters.types.includes("temperature");
  const isPresChecked = filters.types.includes("pressure");
  const isWindChecked = filters.types.includes("speed");

  return (
    <form className={`analysis-toolbar-form ${isCollapsed ? "is-collapsed" : ""}`} onSubmit={handleSubmit} data-testid="analysis-toolbar">
      {/* 1. Meteorological Stations Section (Smooth Collapsible Animated Wrapper) */}
      <div className={`stations-section-collapsible-wrapper ${isCollapsed ? "is-collapsed" : ""}`}>
        <div className="stations-section-container">
          <div className="stations-section-header">
            <span className="stations-section-title">METEOROLOGICAL RESEARCH STATIONS</span>
            {onOpenMap ? (
              <button
                type="button"
                className="toolbar-map-btn"
                onClick={onOpenMap}
                disabled={loading}
                title="Open Antarctic Meteorological Network Polar Map"
              >
                <span className="btn-icon">🗺️</span>
                <span>Polar Map</span>
              </button>
            ) : null}
          </div>

          <div className="stations-dual-grid" role="radiogroup" aria-label="Antarctic Meteorological Stations">
            {Object.values(POLAR_STATIONS).map((st) => {
              const isSelected = filters.station === st.slug;

              return (
                <div
                  key={st.id}
                  className={`station-card-module ${isSelected ? "selected" : ""}`}
                  onClick={() => !loading && onChange({ ...filters, station: st.slug })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (!loading) onChange({ ...filters, station: st.slug });
                    }
                  }}
                  aria-pressed={isSelected}
                  title={`Select ${st.name}`}
                >
                  {/* Station Selection Trigger (Left Side) */}
                  <div className="station-card-select-trigger">
                    <div className="station-card-identity">
                      <div className="station-card-name-row">
                        <span className="station-card-name">{st.name}</span>
                        <span className="station-wmo-badge font-tabular">WMO {st.wmoId}</span>
                      </div>
                      <div className="station-card-submeta">
                        <span className="station-island-tag">{st.island} · Elevation {st.elevation}m</span>
                      </div>
                    </div>
                  </div>

                  {/* Knowledge & External Map Links (Right Side) */}
                  <div className="station-card-actions">
                    <a
                      href={st.wikipediaEnUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="station-sub-btn"
                      title={`Read ${st.name} on English Wikipedia`}
                      onClick={(e) => e.stopPropagation()}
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
                      onClick={(e) => e.stopPropagation()}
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
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="map-icon">🗺️</span>
                      <span>Maps</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Observation Window, Timezone, Channels & Primary Actions Row */}
      <div className={`toolbar-row-secondary ${isCollapsed ? "is-collapsed-row" : ""}`}>
        {/* Compact Vertically Stacked Station Switcher (when collapsed) */}
        {isCollapsed && (
          <div className="toolbar-segment toolbar-station-compact-segment">
            <label className="toolbar-label">STATION</label>
            <div className="compact-station-pill-group vertical-stack">
              {Object.values(POLAR_STATIONS).map((st) => {
                const isSelected = filters.station === st.slug;
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`compact-station-pill ${isSelected ? "active" : ""}`}
                    onClick={() => onChange({ ...filters, station: st.slug })}
                    disabled={loading}
                    title={`${st.name} (WMO ${st.wmoId})`}
                  >
                    <span className="station-pill-indicator" />
                    <span className="compact-station-name-text">{st.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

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

        <div className="toolbar-segment toolbar-aggregation-segment">
          <label className="toolbar-label">AGGREGATION</label>
          <select
            className="toolbar-select font-tabular"
            value={filters.aggregation}
            onChange={(e) => onChange({ ...filters, aggregation: e.target.value as Aggregation })}
            disabled={loading}
            aria-label="Temporal Aggregation"
          >
            <option value="none">Raw (10-Min)</option>
            <option value="hourly">Hourly Mean</option>
            <option value="daily">Daily Mean</option>
            <option value="monthly">Monthly Mean</option>
          </select>
        </div>

        {/* 3. Channels Selector with SVG Background Landscape */}
        <div className="toolbar-segment toolbar-metrics-segment">
          <label className="toolbar-label">TELEMETRY CHANNELS</label>
          <div className="metric-toggles-row" role="group" aria-label="Toggle telemetry metrics">
            <button
              type="button"
              className={`metric-toggle-chip temp-chip ${isTempChecked ? "active" : ""} ${isCollapsed ? "icon-only" : ""}`}
              onClick={() => toggleMetric("temperature")}
              disabled={loading}
              aria-pressed={isTempChecked}
              title="Air Temperature (°C) — Unselecting all 3 resets to select all"
            >
              <svg className="chip-bg-landscape" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,30 L0,18 Q25,5 50,16 T100,10 L100,30 Z" fill="currentColor" opacity="0.2" />
              </svg>
              <IconThermometer size={16} />
              {!isCollapsed ? (
                <>
                  <span>Temperature</span>
                  <span className="metric-chip-unit font-tabular">°C</span>
                </>
              ) : (
                <span className="icon-only-metric-badge font-tabular">°C</span>
              )}
            </button>

            <button
              type="button"
              className={`metric-toggle-chip pres-chip ${isPresChecked ? "active" : ""} ${isCollapsed ? "icon-only" : ""}`}
              onClick={() => toggleMetric("pressure")}
              disabled={loading}
              aria-pressed={isPresChecked}
              title="Atmospheric Pressure (hPa) — Unselecting all 3 resets to select all"
            >
              <svg className="chip-bg-landscape" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,30 L0,22 Q30,10 60,19 T100,12 L100,30 Z" fill="currentColor" opacity="0.2" />
              </svg>
              <IconGauge size={16} />
              {!isCollapsed ? (
                <>
                  <span>Pressure</span>
                  <span className="metric-chip-unit font-tabular">hPa</span>
                </>
              ) : (
                <span className="icon-only-metric-badge font-tabular">hPa</span>
              )}
            </button>

            <button
              type="button"
              className={`metric-toggle-chip wind-chip ${isWindChecked ? "active" : ""} ${isCollapsed ? "icon-only" : ""}`}
              onClick={() => toggleMetric("speed")}
              disabled={loading}
              aria-pressed={isWindChecked}
              title="Wind Velocity (m/s) — Unselecting all 3 resets to select all"
            >
              <svg className="chip-bg-landscape" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,30 L0,15 Q35,8 70,20 T100,8 L100,30 Z" fill="currentColor" opacity="0.2" />
              </svg>
              <IconWind size={16} />
              {!isCollapsed ? (
                <>
                  <span>Wind Speed</span>
                  <span className="metric-chip-unit font-tabular">m/s</span>
                </>
              ) : (
                <span className="icon-only-metric-badge font-tabular">m/s</span>
              )}
            </button>
          </div>
        </div>

        {/* 4. Action Box & Collapse Chevron (Same vertical row) */}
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

          {/* Upward Collapse / Expand Chevron Trigger */}
          {hasData && onToggleCollapse ? (
            <button
              type="button"
              className="toolbar-collapse-btn"
              onClick={onToggleCollapse}
              title={isCollapsed ? "Expand Station Cards and Header" : "Collapse Station Cards and Header to maximize space"}
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? "Expand Station Cards and Header" : "Collapse Station Cards and Header"}
            >
              <span className="collapse-chevron-icon font-tabular">{isCollapsed ? "▼" : "▲"}</span>
              <span className="collapse-btn-text">{isCollapsed ? "Expand" : "Collapse"}</span>
            </button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
