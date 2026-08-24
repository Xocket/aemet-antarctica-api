/** Metric Type Toggle-Chips component with 0-selected indicator. */

import type { Metric } from "../types/api";
import { IconGauge, IconThermometer, IconWind } from "./Icons";

interface TypeChipsProps {
  selectedTypes: Metric[];
  onChange: (types: Metric[]) => void;
  disabled?: boolean;
}

const ALL_METRICS: Array<{ id: Metric; label: string; unit: string; icon: typeof IconThermometer }> = [
  { id: "temperature", label: "Temperature", unit: "°C", icon: IconThermometer },
  { id: "pressure", label: "Pressure", unit: "hPa", icon: IconGauge },
  { id: "speed", label: "Wind Speed", unit: "m/s", icon: IconWind },
];

export function TypeChips({ selectedTypes, onChange, disabled }: TypeChipsProps) {
  const toggleMetric = (metric: Metric) => {
    if (disabled) return;
    if (selectedTypes.includes(metric)) {
      if (selectedTypes.length === 1) {
        onChange(["temperature", "pressure", "speed"]);
      } else {
        onChange(selectedTypes.filter((m) => m !== metric));
      }
    } else {
      onChange([...selectedTypes, metric]);
    }
  };

  const isAllImplicit = selectedTypes.length === 0;

  return (
    <div className="type-chips-wrapper">
      <div className="type-chips-group" role="group" aria-label="Metric Type Filter">
        {ALL_METRICS.map(({ id, label, unit, icon: IconComponent }) => {
          const isActive = selectedTypes.includes(id);
          return (
            <button
              key={id}
              type="button"
              className={`type-chip type-chip-${id} ${isActive ? "active" : ""}`}
              onClick={() => toggleMetric(id)}
              disabled={disabled}
              aria-pressed={isActive}
            >
              <IconComponent size={14} className="type-chip-icon" />
              <span className="type-chip-label">{label}</span>
              <span className="type-chip-unit">{unit}</span>
            </button>
          );
        })}
      </div>

      {isAllImplicit ? (
        <span className="type-chips-hint" role="status">
          No types selected — showing all 3 metrics
        </span>
      ) : null}
    </div>
  );
}
