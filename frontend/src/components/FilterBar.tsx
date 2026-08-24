/** Scientific Query Filter Bar with interactive PolarMap, modern date picker, and type chips. */

import React from "react";

import type { Aggregation, Metric, QueryFilters } from "../types/api";
import { ModernDateRangePicker } from "./ModernDateRangePicker";
import { PolarMap } from "./PolarMap";
import { TimezoneCombobox } from "./TimezoneCombobox";
import { TypeChips } from "./TypeChips";

interface FilterBarProps {
  filters: QueryFilters;
  stations: { slug: string; label: string }[];
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  loading: boolean;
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
  loading,
}: FilterBarProps) {
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form className="filter-card" onSubmit={handleSubmit} data-testid="filter-bar">
      {/* 1. Interactive Geographic Map of South Shetland Islands (GSHHG Shorelines) */}
      <div className="filter-section">
        <PolarMap
          selectedStation={filters.station}
          onSelectStation={(stationSlug) => onChange({ ...filters, station: stationSlug })}
          disabled={loading}
        />
      </div>

      {/* 2. Modern Slide-Down Date Range Picker */}
      <div className="filter-section">
        <label className="field-label" style={{ marginBottom: 6 }}>
          Time Window
        </label>
        <ModernDateRangePicker
          start={filters.start}
          end={filters.end}
          onChange={(start, end) => onChange({ ...filters, start, end })}
          disabled={loading}
        />
      </div>

      {/* 3. Controls Grid: Timezone & Aggregation */}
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

      {/* 4. Action Bar */}
      <div className="filter-actions-bar">
        <div className="filter-hint-text">
          <span>Continuous 10-minute meteorological series · Automatic multi-chunk sync</span>
        </div>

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
