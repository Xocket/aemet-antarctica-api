/** Query filter form (controlled by the Explorer page). */

import type { Aggregation, Metric, QueryFilters } from "../types/api";

interface FilterBarProps {
  filters: QueryFilters;
  stations: { slug: string; label: string }[];
  onChange: (next: QueryFilters) => void;
  onSubmit: () => void;
  loading: boolean;
}

const AGGREGATIONS: Aggregation[] = ["none", "hourly", "daily", "monthly"];
const ALL_TYPES: Metric[] = ["temperature", "pressure", "speed"];

function toDatetimeLocal(value: string): string {
  return value.slice(0, 16); // datetime-local wants YYYY-MM-DDTHH:MM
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
  const toggleType = (metric: Metric, checked: boolean) => {
    const next = checked
      ? ALL_TYPES.filter(
          (candidate) => candidate === metric || filters.types.includes(candidate),
        )
      : filters.types.filter((candidate) => candidate !== metric);
    onChange({ ...filters, types: next });
  };

  return (
    <form
      className="filter-bar"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label>
        Station
        <select
          value={filters.station}
          onChange={(event) => onChange({ ...filters, station: event.target.value })}
        >
          {stations.map((station) => (
            <option key={station.slug} value={station.slug}>
              {station.label}
            </option>
          ))}
        </select>
      </label>

      <label>
        Start
        <input
          type="datetime-local"
          value={toDatetimeLocal(filters.start)}
          onChange={(event) =>
            onChange({ ...filters, start: fromDatetimeLocal(event.target.value) })
          }
          required
        />
      </label>

      <label>
        End
        <input
          type="datetime-local"
          value={toDatetimeLocal(filters.end)}
          onChange={(event) =>
            onChange({ ...filters, end: fromDatetimeLocal(event.target.value) })
          }
          required
        />
      </label>

      <label>
        Time zone
        <input
          type="text"
          placeholder="UTC, Europe/Berlin, +02:00…"
          value={filters.tz}
          onChange={(event) => onChange({ ...filters, tz: event.target.value })}
        />
      </label>

      <label>
        Aggregation
        <select
          value={filters.aggregation}
          onChange={(event) =>
            onChange({
              ...filters,
              aggregation: event.target.value as Aggregation,
            })
          }
        >
          {AGGREGATIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="types">
        <legend>Types</legend>
        {ALL_TYPES.map((metric) => (
          <label key={metric} className="checkbox">
            <input
              type="checkbox"
              checked={filters.types.includes(metric)}
              onChange={(event) => toggleType(metric, event.target.checked)}
            />
            {metric}
          </label>
        ))}
      </fieldset>

      <button type="submit" disabled={loading}>
        {loading ? "Querying…" : "Query"}
      </button>
    </form>
  );
}
