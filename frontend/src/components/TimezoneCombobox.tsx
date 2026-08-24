import { useEffect, useMemo, useRef, useState } from "react";

import { getTimezoneOptions } from "../utils/timezones";
import { IconCheck, IconChevronDown } from "./Icons";

interface TimezoneComboboxProps {
  value: string;
  onChange: (tz: string) => void;
  disabled?: boolean;
}

export function TimezoneCombobox({ value, onChange, disabled }: TimezoneComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const allOptions = useMemo(() => getTimezoneOptions(), []);

  // Filtered options
  const filteredOptions = useMemo(() => {
    if (!query.trim()) return allOptions;
    const lower = query.toLowerCase();
    return allOptions.filter(
      (opt) =>
        opt.value.toLowerCase().includes(lower) ||
        opt.label.toLowerCase().includes(lower) ||
        opt.offsetFormatted.toLowerCase().includes(lower),
    );
  }, [allOptions, query]);

  // Selected option display text
  const selectedOption = useMemo(() => {
    return allOptions.find((opt) => opt.value === value);
  }, [allOptions, value]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (tzValue: string) => {
    onChange(tzValue);
    setIsOpen(false);
    setQuery("");
  };

  const groupedOptions = useMemo(() => {
    const suggested = filteredOptions.filter((o) => o.group === "Suggested");
    const others = filteredOptions.filter((o) => o.group === "All Time Zones");
    return { suggested, others };
  }, [filteredOptions]);

  return (
    <div className="tz-combobox" ref={containerRef}>
      <div
        className={`tz-combobox-control ${isOpen ? "open" : ""} ${disabled ? "disabled" : ""}`}
        onClick={() => {
          if (!disabled) {
            setIsOpen((prev) => !prev);
            if (!isOpen) {
              setTimeout(() => inputRef.current?.focus(), 50);
            }
          }
        }}
      >
        <div className="tz-combobox-value">
          <span className="tz-value-main">{value || "UTC"}</span>
          {selectedOption?.offsetFormatted ? (
            <span className="tz-value-offset">{selectedOption.offsetFormatted}</span>
          ) : null}
        </div>
        <IconChevronDown size={14} className="tz-chevron" />
      </div>

      {isOpen ? (
        <div className="tz-dropdown" role="listbox">
          <div className="tz-search-wrapper" onClick={(e) => e.stopPropagation()}>
            <input
              ref={inputRef}
              type="text"
              className="tz-search-input"
              placeholder="Search IANA zone (e.g. Berlin, Madrid, UTC)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsOpen(false);
                  setQuery("");
                }
              }}
            />
          </div>

          <div className="tz-options-list">
            {filteredOptions.length === 0 ? (
              <div className="tz-empty">No matching timezones found</div>
            ) : null}

            {groupedOptions.suggested.length > 0 ? (
              <div className="tz-group">
                <div className="tz-group-title">Suggested Zones</div>
                {groupedOptions.suggested.map((opt) => (
                  <button
                    key={`suggested-${opt.value}`}
                    type="button"
                    className={`tz-option ${opt.value === value ? "selected" : ""}`}
                    onClick={() => handleSelect(opt.value)}
                    role="option"
                    aria-selected={opt.value === value}
                  >
                    <div className="tz-option-text">
                      <span className="tz-option-val">{opt.value}</span>
                      <span className="tz-option-desc">{opt.label}</span>
                    </div>
                    {opt.value === value ? <IconCheck size={14} className="tz-check" /> : null}
                  </button>
                ))}
              </div>
            ) : null}

            {groupedOptions.others.length > 0 ? (
              <div className="tz-group">
                <div className="tz-group-title">All IANA Zones</div>
                {groupedOptions.others.map((opt) => (
                  <button
                    key={`all-${opt.value}`}
                    type="button"
                    className={`tz-option ${opt.value === value ? "selected" : ""}`}
                    onClick={() => handleSelect(opt.value)}
                    role="option"
                    aria-selected={opt.value === value}
                  >
                    <div className="tz-option-text">
                      <span className="tz-option-val">{opt.value}</span>
                      <span className="tz-option-offset">{opt.offsetFormatted}</span>
                    </div>
                    {opt.value === value ? <IconCheck size={14} className="tz-check" /> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
