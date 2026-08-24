/** Interactive Austral Campaign Timeline & Month Strip Range Picker. */

import { useState } from "react";

interface TimelinePickerProps {
  start: string;
  end: string;
  onChangeRange: (start: string, end: string) => void;
  disabled?: boolean;
}

interface CampaignPreset {
  id: string;
  label: string;
  badge: string;
  start: string;
  end: string;
  description: string;
}

const CAMPAIGN_PRESETS: CampaignPreset[] = [
  {
    id: "camp-2025-2026",
    label: "2025–2026 Summer Campaign",
    badge: "Active Telemetry",
    start: "2025-11-15T00:00:00",
    end: "2026-03-31T23:59:59",
    description: "Latest complete Austral Summer season (Nov 2025 – Mar 2026)",
  },
  {
    id: "camp-feb-2026",
    label: "Feb 2026 Focus Window",
    badge: "Verified 100%",
    start: "2026-02-10T00:00:00",
    end: "2026-02-12T00:00:00",
    description: "48-hour continuous 10-min baseline dataset",
  },
  {
    id: "camp-2024-2025",
    label: "2024–2025 Summer Campaign",
    badge: "Historical Season",
    start: "2024-11-15T00:00:00",
    end: "2025-03-31T23:59:59",
    description: "Previous full Austral Summer season",
  },
  {
    id: "camp-2023-2024",
    label: "2023–2024 Summer Campaign",
    badge: "Historical Season",
    start: "2023-11-15T00:00:00",
    end: "2024-03-31T23:59:59",
    description: "Full season with 17,500+ raw observations",
  },
  {
    id: "camp-multi-year",
    label: "Multi-Year Full Archive (2022–2026)",
    badge: "Long-term Study",
    start: "2022-01-01T00:00:00",
    end: "2026-03-31T23:59:59",
    description: "Comprehensive multi-year wind feasibility dataset",
  },
];

const MONTHS = [
  { num: "01", name: "Jan", season: "summer", isOpen: true },
  { num: "02", name: "Feb", season: "summer", isOpen: true },
  { num: "03", name: "Mar", season: "summer", isOpen: true },
  { num: "04", name: "Apr", season: "winter", isOpen: false },
  { num: "05", name: "May", season: "winter", isOpen: false },
  { num: "06", name: "Jun", season: "winter", isOpen: false },
  { num: "07", name: "Jul", season: "winter", isOpen: false },
  { num: "08", name: "Aug", season: "winter", isOpen: false },
  { num: "09", name: "Sep", season: "winter", isOpen: false },
  { num: "10", name: "Oct", season: "winter", isOpen: false },
  { num: "11", name: "Nov", season: "summer", isOpen: true },
  { num: "12", name: "Dec", season: "summer", isOpen: true },
];

const YEARS = ["2022", "2023", "2024", "2025", "2026"];

export function TimelinePicker({
  start,
  end,
  onChangeRange,
  disabled,
}: TimelinePickerProps) {
  const [selectedYear, setSelectedYear] = useState<string>("2026");
  const [isCustomExpanded, setIsCustomExpanded] = useState<boolean>(false);

  const handleSelectPreset = (preset: CampaignPreset) => {
    onChangeRange(preset.start, preset.end);
  };

  const handleSelectMonth = (year: string, monthNum: string) => {
    const nextMonth = Number.parseInt(monthNum, 10) === 12 ? "01" : String(Number.parseInt(monthNum, 10) + 1).padStart(2, "0");
    const nextYear = Number.parseInt(monthNum, 10) === 12 ? String(Number.parseInt(year, 10) + 1) : year;

    const startIso = `${year}-${monthNum}-01T00:00:00`;
    const endIso = `${nextYear}-${nextMonth}-01T00:00:00`;
    onChangeRange(startIso, endIso);
  };

  const handleSelectFullSeason = (year: string) => {
    const prevYear = Number.parseInt(year, 10) - 1;
    const startIso = `${prevYear}-11-15T00:00:00`;
    const endIso = `${year}-03-31T23:59:59`;
    onChangeRange(startIso, endIso);
  };

  const startDateObj = new Date(start);
  const startMonthStr = String(startDateObj.getUTCMonth() + 1).padStart(2, "0");
  const startYearStr = String(startDateObj.getUTCFullYear());

  return (
    <div className="timeline-picker-card" data-testid="timeline-picker">
      <div className="timeline-header">
        <div className="timeline-title-row">
          <span className="timeline-icon">📅</span>
          <div>
            <h4 className="timeline-heading">Antarctic Campaign Timeline &amp; Range Selector</h4>
            <span className="timeline-subheading">
              Select verified Austral Summer campaigns (Nov–Mar) or explore historical seasons
            </span>
          </div>
        </div>
      </div>

      {/* 1. Fast Campaign Season Presets */}
      <div className="campaign-presets-row">
        {CAMPAIGN_PRESETS.map((preset) => {
          const isActive = start.startsWith(preset.start.slice(0, 10));
          return (
            <button
              key={preset.id}
              type="button"
              className={`preset-chip ${isActive ? "active" : ""}`}
              onClick={() => handleSelectPreset(preset)}
              disabled={disabled}
              title={preset.description}
            >
              <span className="preset-chip-title">{preset.label}</span>
              <span className="preset-chip-badge">{preset.badge}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Interactive Year & 12-Month Strip Matrix */}
      <div className="month-matrix-container">
        <div className="year-selector-tabs">
          <span className="year-tabs-label">CAMPAIGN YEAR:</span>
          {YEARS.map((year) => (
            <button
              key={year}
              type="button"
              className={`year-tab-btn ${selectedYear === year ? "active" : ""}`}
              onClick={() => setSelectedYear(year)}
              disabled={disabled}
            >
              {year}
            </button>
          ))}
          <button
            type="button"
            className="season-all-btn"
            onClick={() => handleSelectFullSeason(selectedYear)}
            disabled={disabled}
          >
            ⚡ Select {Number.parseInt(selectedYear, 10) - 1}–{selectedYear} Summer Campaign
          </button>
        </div>

        <div className="month-strip-grid">
          {MONTHS.map((m) => {
            const isSelected = startYearStr === selectedYear && startMonthStr === m.num;
            return (
              <button
                key={`${selectedYear}-${m.num}`}
                type="button"
                className={`month-tile ${m.isOpen ? "open-summer" : "closed-winter"} ${isSelected ? "selected" : ""}`}
                onClick={() => handleSelectMonth(selectedYear, m.num)}
                disabled={disabled}
                title={
                  m.isOpen
                    ? `${m.name} ${selectedYear}: Station Open (Austral Summer Scientific Campaign)`
                    : `${m.name} ${selectedYear}: Station Closed (Austral Polar Winter — Unmanned)`
                }
              >
                <span className="month-name">{m.name}</span>
                <span className="month-status-pill">
                  {m.isOpen ? "● OPEN" : "❄ CLOSED"}
                </span>
              </button>
            );
          })}
        </div>

        <div className="timeline-legend">
          <div className="legend-item">
            <span className="legend-dot open-dot" />
            <span><strong>Austral Summer (Nov–Mar):</strong> Station Crewed &amp; Continuous Telemetry</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot closed-dot" />
            <span><strong>Polar Winter (Apr–Oct):</strong> Base Winterized &amp; Automated Shutdown</span>
          </div>
        </div>
      </div>

      {/* 3. Custom Date/Time Expandable Override */}
      <div className="custom-datetime-disclosure">
        <button
          type="button"
          className="custom-disclosure-btn"
          onClick={() => setIsCustomExpanded((prev) => !prev)}
        >
          <span>{isCustomExpanded ? "▾ Hide Precise Timestamps" : "▸ Custom Precise Timestamp Override"}</span>
          <span className="custom-current-range">
            Current: {start.slice(0, 16)} → {end.slice(0, 16)}
          </span>
        </button>

        {isCustomExpanded ? (
          <div className="custom-inputs-row">
            <div className="custom-field">
              <label htmlFor="custom-start-input">Start Timestamp:</label>
              <input
                id="custom-start-input"
                type="datetime-local"
                className="custom-date-control"
                value={start.slice(0, 16)}
                onChange={(e) => onChangeRange(`${e.target.value}:00`, end)}
                disabled={disabled}
              />
            </div>
            <div className="custom-field">
              <label htmlFor="custom-end-input">End Timestamp:</label>
              <input
                id="custom-end-input"
                type="datetime-local"
                className="custom-date-control"
                value={end.slice(0, 16)}
                onChange={(e) => onChangeRange(start, `${e.target.value}:00`)}
                disabled={disabled}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
