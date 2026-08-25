import { useEffect, useRef, useState } from "react";

import type { Aggregation } from "../types/api";
import { IconCheck, IconChevronDown } from "./Icons";

interface AggregationOption {
  value: Aggregation;
  label: string;
}

const AGGREGATION_OPTIONS: AggregationOption[] = [
  { value: "none", label: "Raw (10-Min)" },
  { value: "hourly", label: "Hourly Mean" },
  { value: "daily", label: "Daily Mean" },
  { value: "monthly", label: "Monthly Mean" },
];

interface AggregationComboboxProps {
  value: Aggregation;
  onChange: (agg: Aggregation) => void;
  disabled?: boolean;
}

export function AggregationCombobox({ value, onChange, disabled }: AggregationComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = AGGREGATION_OPTIONS.find((o) => o.value === value) ?? AGGREGATION_OPTIONS[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (val: Aggregation) => {
    onChange(val);
    setIsOpen(false);
  };

  return (
    <div className="tz-combobox agg-combobox" ref={containerRef}>
      <div
        className={`tz-combobox-control ${isOpen ? "open" : ""} ${disabled ? "disabled" : ""}`}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select Aggregation"
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled) {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
      >
        <div className="tz-combobox-value">
          <span className="tz-value-main font-tabular">{selected.label}</span>
        </div>
        <IconChevronDown size={14} className="tz-chevron" />
      </div>

      {isOpen ? (
        <div className="tz-dropdown agg-dropdown" role="listbox">
          <div className="tz-options-list">
            {AGGREGATION_OPTIONS.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <div
                  key={opt.value}
                  className={`tz-option ${isSelected ? "selected" : ""}`}
                  onClick={() => handleSelect(opt.value)}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div className="tz-option-main font-tabular">
                    <span className="tz-option-label">{opt.label}</span>
                  </div>
                  {isSelected ? <IconCheck size={14} className="tz-option-check" /> : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
