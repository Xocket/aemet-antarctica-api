/** Scientific Query Filter Bar with precision instrument controls. */

import React from "react";

import type { Aggregation, Metric, QueryFilters } from "../types/api";
import { TimezoneCombobox } from "./TimezoneCombobox";
import { TypeChips } from "./TypeChips";

interface FilterBarProps {
  filters: QueryFilters;
  stations: { slug: string; label: string }[];
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  loading: boolean;
}

const AGGREGATIONS: Array<{ value: Aggregation; label: string }> = [
  { value: "none", label: "None (Raw 10-Min)" },
  { value: "hourly", label: "Hourly Mean" },
  { value: "daily", label: "Daily Mean" },
  { value: "monthly", label: "Monthly Mean" },
];

function toDatetimeLocal(value: string): string {
  return value.slice(0, 16);
}

function fromDatetimeLocal(value: string): string {
  return value.length === 16 ? `${value}:00` : value;
}

export function FilterBar({
  filters,
  stations,
  onChange,
  onSubmit,
  loading,
}: FilterBarProps) {
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form className="filter-card" onSubmit={handleSubmit}>
      <div className="filter-grid">
        {/* Station Select */}
        <div className="form-field">
          <label htmlFor="station-select" className="field-label">
            Meteorological Station
          </label>
          <div className="select-wrapper">
            <select
              id="station-select"
              className="field-control"
              value={filters.station}
              onChange={(e) => onChange({ ...filters, station: e.target.value })}
              disabled={loading}
            >
              {stations.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Start DateTime */}
        <div className="form-field">
          <label htmlFor="start-datetime" className="field-label">
            Start Datetime
          </label>
          <input
            id="start-datetime"
            type="datetime-local"
            className="field-control"
            value={toDatetimeLocal(filters.start)}
            onChange={(e) =>
              onChange({ ...filters, start: fromDatetimeLocal(e.target.value) })
            }
            required
            disabled={loading}
          />
        </div>

        {/* End DateTime */}
        <div className="form-field">
          <label htmlFor="end-datetime" className="field-label">
            End Datetime
          </label>
          <input
            id="end-datetime"
            type="datetime-local"
            className="field-control"
            value={toDatetimeLocal(filters.end)}
            onChange={(e) =>
              onChange({ ...filters, end: fromDatetimeLocal(e.target.value) })
            }
            required
            disabled={loading}
          />
        </div>

        {/* Input Time Zone (Searchable Combobox) */}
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

        {/* Metrics Filter (Pill Chips) */}
        <div className="form-field form-field-wide">
          <label className="field-label">Metric Channels</label>
          <TypeChips
            selectedTypes={filters.types}
            onChange={(types: Metric[]) => onChange({ ...filters, types })}
            disabled={loading}
          />
        </div>
      </div>

      {/* Form Action Bar */}
      <div className="filter-actions">
        <button
          type="submit"
          className="query-submit-btn"
          disabled={loading}
        >
          {loading ? (
            <>
              <span className="spinner" />
              <span>Querying Timeseries…</span>
            </>
          ) : (
            <span>Run Query</span>
          )}
        </button>
      </div>
    </form>
  );
}
