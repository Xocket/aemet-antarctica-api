/** Scientific Query Filter Bar with interactive timeline picker, map trigger, and fast controls. */

import React, { useState } from "react";

import type { Aggregation, Metric, QueryFilters } from "../types/api";
import { AntarcticaMap } from "./AntarcticaMap";
import { TimelinePicker } from "./TimelinePicker";
import { TimezoneCombobox } from "./TimezoneCombobox";
import { TypeChips } from "./TypeChips";

interface FilterBarProps {
  filters: QueryFilters;
  stations: { slug: string; label: string }[];
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  onOpenStationModal: (slug: string) => void;
  loading: boolean;
  isOfflineOnly: boolean;
  onToggleOfflineOnly: (offline: boolean) => void;
}

const AGGREGATIONS: Array<{ value: Aggregation; label: string }> = [
  { value: "none", label: "None (Raw 10-Min Telemetry)" },
  { value: "hourly", label: "Hourly Mean" },
  { value: "daily", label: "Daily Mean" },
  { value: "monthly", label: "Monthly Mean" },
];

export function FilterBar({
  filters,
  stations: _stations,
  onChange,
  onSubmit,
  onCancel,
  onOpenStationModal,
  loading,
  isOfflineOnly,
  onToggleOfflineOnly,
}: FilterBarProps) {
  const [showMap, setShowMap] = useState(true);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form className="filter-card" onSubmit={handleSubmit} data-testid="filter-bar">
      {/* Interactive Antarctica Map */}
      <div className="filter-map-wrapper">
        <div className="map-toggle-row">
          <span className="map-toggle-title">🗺️ Geographic Station Network</span>
          <button
            type="button"
            className="secondary-btn btn-sm"
            onClick={() => setShowMap((prev) => !prev)}
          >
            {showMap ? "Hide Polar Map" : "Show Polar Map"}
          </button>
        </div>

        {showMap ? (
          <AntarcticaMap
            selectedStation={filters.station}
            onSelectStation={(stationSlug) => onChange({ ...filters, station: stationSlug })}
            onOpenStationModal={onOpenStationModal}
          />
        ) : null}
      </div>

      {/* Interactive Campaign Timeline & Month Range Selector */}
      <TimelinePicker
        start={filters.start}
        end={filters.end}
        onChangeRange={(start, end) => onChange({ ...filters, start, end })}
        disabled={loading}
      />

      {/* Controls Grid */}
      <div className="filter-grid">
        {/* Timezone (Searchable IANA Combobox) */}
        <div className="form-field">
          <label className="field-label">
            Input Time Zone <span className="field-tag">Applies to Start &amp; End</span>
          </label>
          <TimezoneCombobox
            value={filters.tz}
            onChange={(tz) => onChange({ ...filters, tz })}
            disabled={loading}
          />
        </div>

        {/* Aggregation Select */}
        <div className="form-field">
          <label htmlFor="aggregation-select" className="field-label">
            Time Aggregation
          </label>
          <div className="select-wrapper">
            <select
              id="aggregation-select"
              className="field-control"
              value={filters.aggregation}
              onChange={(e) =>
                onChange({
                  ...filters,
                  aggregation: e.target.value as Aggregation,
                })
              }
              disabled={loading}
            >
              {AGGREGATIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Metric Channels (Pill Chips) */}
        <div className="form-field form-field-wide">
          <label className="field-label">Metric Channels</label>
          <TypeChips
            selectedTypes={filters.types}
            onChange={(types: Metric[]) => onChange({ ...filters, types })}
            disabled={loading}
          />
        </div>
      </div>

      {/* Action Bar with Offline Toggle and Run/Cancel Buttons */}
      <div className="filter-actions-bar">
        <label className="offline-mode-toggle" title="When enabled, serves instantly from local SQLite cache without calling upstream AEMET">
          <input
            type="checkbox"
            checked={isOfflineOnly}
            onChange={(e) => onToggleOfflineOnly(e.target.checked)}
            disabled={loading}
          />
          <span className="offline-toggle-label">
            ⚡ <strong>Offline / Cache-Only Mode</strong> (Instant SQLite reads &lt;5ms)
          </span>
        </label>

        <div className="action-buttons-group">
          {loading && onCancel ? (
            <button
              type="button"
              className="cancel-query-btn"
              onClick={onCancel}
              title="Abort in-flight request"
            >
              <span>✕ Stop Query</span>
            </button>
          ) : null}

          <button
            type="submit"
            className="query-submit-btn"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner" />
                <span>Synchronizing AEMET Telemetry…</span>
              </>
            ) : (
              <span>Run Timeseries Query</span>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
