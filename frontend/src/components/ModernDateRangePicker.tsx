/**
 * High-End Interactive Multi-Month Date Range Picker Popover.
 * Features:
 * - Slide-down dual-month responsive calendar (matching modern design systems).
 * - Range selection with start/end caps and connecting hover ribbons.
 * - Sidebar with 1-click Quick Presets.
 * - Start/End time inputs (00:00 - 23:59).
 * - Total duration badge.
 * - Optional "Highlight Known Coverage" toggle to visually shade active vs sparse dates.
 * - Apply and Cancel action triggers.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { IconCalendar, IconChevronLeft, IconChevronRight, IconClock } from "./Icons";

interface ModernDateRangePickerProps {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  disabled?: boolean;
}

interface PresetItem {
  id: string;
  label: string;
  getRange: () => { start: Date; end: Date; startTime: string; endTime: string };
}

const PRESETS: PresetItem[] = [
  {
    id: "feb-2026",
    label: "Feb 2026 Focus",
    getRange: () => ({
      start: new Date(2026, 1, 10),
      end: new Date(2026, 1, 12),
      startTime: "00:00",
      endTime: "00:00",
    }),
  },
  {
    id: "full-2025",
    label: "2025 Full Year",
    getRange: () => ({
      start: new Date(2025, 0, 1),
      end: new Date(2025, 11, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
  {
    id: "full-2024",
    label: "2024 Full Year",
    getRange: () => ({
      start: new Date(2024, 0, 1),
      end: new Date(2024, 11, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
  {
    id: "full-2023",
    label: "2023 Full Year",
    getRange: () => ({
      start: new Date(2023, 0, 1),
      end: new Date(2023, 11, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
  {
    id: "summer-25-26",
    label: "2025–2026 Summer",
    getRange: () => ({
      start: new Date(2025, 10, 15),
      end: new Date(2026, 2, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
  {
    id: "archive-20-26",
    label: "2020–2026 Archive",
    getRange: () => ({
      start: new Date(2020, 0, 1),
      end: new Date(2026, 2, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
];

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function parseIso(iso: string): { date: Date; time: string } {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      const now = new Date();
      return { date: now, time: "00:00" };
    }
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth();
    const day = d.getUTCDate();
    const hours = String(d.getUTCHours()).padStart(2, "0");
    const minutes = String(d.getUTCMinutes()).padStart(2, "0");
    return {
      date: new Date(year, month, day),
      time: `${hours}:${minutes}`,
    };
  } catch {
    const now = new Date();
    return { date: now, time: "00:00" };
  }
}

function formatDateDisplay(d: Date, time: string): string {
  const day = d.getDate();
  const month = d.toLocaleString("en-GB", { month: "short" });
  const year = d.getFullYear();
  return `${day} ${month} ${year}, ${time}`;
}

function formatIso(d: Date, time: string): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}T${time}:00`;
}

function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function isBeforeDay(d1: Date, d2: Date): boolean {
  const t1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate()).getTime();
  const t2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate()).getTime();
  return t1 < t2;
}

function isBetweenDays(target: Date, start: Date, end: Date): boolean {
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const e = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  return t > s && t < e;
}

export function ModernDateRangePicker({
  start,
  end,
  onChange,
  disabled,
}: ModernDateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse external props
  const parsedStart = useMemo(() => parseIso(start), [start]);
  const parsedEnd = useMemo(() => parseIso(end), [end]);

  // Working state while picker is open
  const [tempStart, setTempStart] = useState<Date>(parsedStart.date);
  const [tempEnd, setTempEnd] = useState<Date | null>(parsedEnd.date);
  const [tempStartTime, setTempStartTime] = useState<string>(parsedStart.time);
  const [tempEndTime, setTempEndTime] = useState<string>(parsedEnd.time);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const [viewMonth, setViewMonth] = useState<Date>(
    new Date(parsedStart.date.getFullYear(), parsedStart.date.getMonth(), 1),
  );
  const [highlightCoverage, setHighlightCoverage] = useState<boolean>(true);

  // Sync state when opened
  useEffect(() => {
    if (isOpen) {
      setTempStart(parsedStart.date);
      setTempEnd(parsedEnd.date);
      setTempStartTime(parsedStart.time);
      setTempEndTime(parsedEnd.time);
      setViewMonth(new Date(parsedStart.date.getFullYear(), parsedStart.date.getMonth(), 1));
    }
  }, [isOpen, parsedStart, parsedEnd]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Second month displayed side-by-side
  const nextMonth = useMemo(() => {
    return new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1);
  }, [viewMonth]);

  const handlePrevMonth = () => {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleDayClick = (clickedDate: Date) => {
    if (!tempEnd) {
      // Second click: completing the range
      if (isBeforeDay(clickedDate, tempStart)) {
        setTempEnd(tempStart);
        setTempStart(clickedDate);
      } else {
        setTempEnd(clickedDate);
      }
    } else {
      // First click: starting a new range
      setTempStart(clickedDate);
      setTempEnd(null);
    }
  };

  const handleSelectPreset = (preset: PresetItem) => {
    const r = preset.getRange();
    setTempStart(r.start);
    setTempEnd(r.end);
    setTempStartTime(r.startTime);
    setTempEndTime(r.endTime);
    setViewMonth(new Date(r.start.getFullYear(), r.start.getMonth(), 1));
  };

  const handleApply = () => {
    if (!tempStart) return;
    const finalEnd = tempEnd ?? tempStart;
    const startIso = formatIso(tempStart, tempStartTime);
    const endIso = formatIso(finalEnd, tempEndTime);
    onChange(startIso, endIso);
    setIsOpen(false);
  };

  // Selected range duration calculation
  const totalDays = useMemo(() => {
    if (!tempStart) return 0;
    const e = tempEnd ?? tempStart;
    const diffMs = Math.abs(e.getTime() - tempStart.getTime());
    return Math.round(diffMs / (1000 * 3600 * 24)) + 1;
  }, [tempStart, tempEnd]);

  // Renders a single calendar month table
  const renderCalendarMonth = (monthDate: Date) => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const monthName = monthDate.toLocaleString("en-GB", { month: "long", year: "numeric" });

    // Days in month
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days: Array<{
      date: Date;
      isCurrentMonth: boolean;
      dayNum: number;
    }> = [];

    // Preceding month filler days
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        date: new Date(year, month - 1, prevMonthDays - i),
        isCurrentMonth: false,
        dayNum: prevMonthDays - i,
      });
    }

    // Current month days
    for (let d = 1; d <= totalDaysInMonth; d++) {
      days.push({
        date: new Date(year, month, d),
        isCurrentMonth: true,
        dayNum: d,
      });
    }

    // Trailing month filler days to complete 6 rows (42 cells)
    const remaining = 42 - days.length;
    for (let d = 1; d <= remaining; d++) {
      days.push({
        date: new Date(year, month + 1, d),
        isCurrentMonth: false,
        dayNum: d,
      });
    }

    return (
      <div className="picker-month-card" key={`${year}-${month}`}>
        <div className="picker-month-title">{monthName}</div>
        <div className="picker-weekdays-row">
          {WEEKDAYS.map((w) => (
            <span key={w} className="picker-weekday-label">
              {w}
            </span>
          ))}
        </div>

        <div className="picker-days-grid">
          {days.map((item) => {
            const isStart = tempStart && isSameDay(item.date, tempStart);
            const isEnd = tempEnd && isSameDay(item.date, tempEnd);
            const effectiveEnd = tempEnd ?? hoverDate;

            const isInRange =
              tempStart &&
              effectiveEnd &&
              !isBeforeDay(effectiveEnd, tempStart) &&
              isBetweenDays(item.date, tempStart, effectiveEnd);

            const isHoverEnd =
              !tempEnd && hoverDate && isSameDay(item.date, hoverDate);

            // Active Austral Summer (Nov-Mar) vs Winter (Apr-Oct)
            const m = item.date.getMonth() + 1;
            const isSummerSeason = m === 11 || m === 12 || m === 1 || m === 2 || m === 3;

            return (
              <button
                key={item.date.toISOString()}
                type="button"
                className={`picker-day-cell 
                  ${!item.isCurrentMonth ? "other-month" : ""} 
                  ${isStart ? "range-start" : ""} 
                  ${isEnd || isHoverEnd ? "range-end" : ""} 
                  ${isInRange ? "in-range" : ""}
                  ${highlightCoverage && !isSummerSeason ? "coverage-sparse" : "coverage-active"}`}
                onClick={() => handleDayClick(item.date)}
                onMouseEnter={() => !tempEnd && setHoverDate(item.date)}
                disabled={disabled}
              >
                <span className="day-number">{item.dayNum}</span>
                {highlightCoverage && isSummerSeason && item.isCurrentMonth ? (
                  <span className="data-dot" title="Active Campaign Telemetry" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="modern-datepicker-wrapper" ref={containerRef} data-testid="modern-date-range-picker">
      {/* 1. Main Unified Trigger Input */}
      <div
        role="button"
        tabIndex={0}
        className={`datepicker-trigger-btn ${isOpen ? "open" : ""}`}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={(e) => e.key === "Enter" && !disabled && setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Select Date and Time Range"
      >
        <div className="trigger-icon-group">
          <IconCalendar size={18} className="calendar-icon" />
          <div className="trigger-text-group">
            <span className="trigger-label">TIME WINDOW RANGE</span>
            <span className="trigger-value font-tabular">
              {formatDateDisplay(parsedStart.date, parsedStart.time)} — {formatDateDisplay(parsedEnd.date, parsedEnd.time)}
            </span>
          </div>
        </div>

        <div className="trigger-badge-group">
          <span className="trigger-span-tag">{totalDays} days selected</span>
          <span className="trigger-chevron">{isOpen ? "▲" : "▼"}</span>
        </div>
      </div>

      {/* 2. Slide-Down Popover Container */}
      {isOpen ? (
        <div className="datepicker-popover-card" role="dialog" aria-modal="true">
          <div className="popover-main-layout">
            {/* Left Sidebar: Quick Presets */}
            <aside className="popover-sidebar">
              <span className="sidebar-heading">CAMPAIGN PRESETS</span>
              <div className="sidebar-presets-list">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="sidebar-preset-btn"
                    onClick={() => handleSelectPreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Data Coverage Legend / Checkbox */}
              <div className="sidebar-coverage-toggle">
                <label className="coverage-checkbox-label">
                  <input
                    type="checkbox"
                    checked={highlightCoverage}
                    onChange={(e) => setHighlightCoverage(e.target.checked)}
                  />
                  <span>Highlight Summer Campaigns (Nov–Mar)</span>
                </label>
              </div>
            </aside>

            {/* Right Main Panel: Calendars & Time Controls */}
            <div className="popover-calendar-section">
              {/* Calendar Navigation Bar */}
              <div className="calendar-nav-bar">
                <button
                  type="button"
                  className="nav-arrow-btn"
                  onClick={handlePrevMonth}
                  title="Previous Month"
                  aria-label="Previous Month"
                >
                  <IconChevronLeft size={16} />
                </button>

                <div className="nav-display-range">
                  <span>
                    {viewMonth.toLocaleString("en-GB", { month: "short", year: "numeric" })} —{" "}
                    {nextMonth.toLocaleString("en-GB", { month: "short", year: "numeric" })}
                  </span>
                </div>

                <button
                  type="button"
                  className="nav-arrow-btn"
                  onClick={handleNextMonth}
                  title="Next Month"
                  aria-label="Next Month"
                >
                  <IconChevronRight size={16} />
                </button>
              </div>

              {/* Responsive Dual-Month Calendar Grid */}
              <div className="calendar-months-grid">
                {renderCalendarMonth(viewMonth)}
                {renderCalendarMonth(nextMonth)}
              </div>

              {/* Bottom Time & Action Controls */}
              <div className="popover-footer-bar">
                <div className="time-controls-group">
                  <div className="time-field">
                    <IconClock size={14} className="time-icon" />
                    <label htmlFor="popover-start-time">Start:</label>
                    <input
                      id="popover-start-time"
                      type="time"
                      className="time-input font-tabular"
                      value={tempStartTime}
                      onChange={(e) => setTempStartTime(e.target.value)}
                    />
                  </div>

                  <span className="time-separator">→</span>

                  <div className="time-field">
                    <IconClock size={14} className="time-icon" />
                    <label htmlFor="popover-end-time">End:</label>
                    <input
                      id="popover-end-time"
                      type="time"
                      className="time-input font-tabular"
                      value={tempEndTime}
                      onChange={(e) => setTempEndTime(e.target.value)}
                    />
                  </div>

                  <span className="selection-summary-text">
                    Total Span: <strong>{totalDays} days</strong>
                  </span>
                </div>

                <div className="popover-actions-group">
                  <button
                    type="button"
                    className="secondary-btn btn-sm"
                    onClick={() => setIsOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="primary-btn btn-sm"
                    onClick={handleApply}
                  >
                    Apply Window
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
