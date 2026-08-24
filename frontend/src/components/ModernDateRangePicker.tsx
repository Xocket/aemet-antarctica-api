/**
 * High-Fidelity Multi-Month Date Range Picker Popover.
 * Developer-tool aesthetic (Linear / Vercel design system).
 * Features:
 * - Floating modal card with clean hairline border & soft shadow.
 * - Calendar header with month range and compact Year Dropdown Selector.
 * - Left-aligned campaign presets with generous spacing.
 * - Modern smooth toggle switch for Austral Summer Highlights (Nov–Mar).
 * - Contemporary styled Start / End time selectors.
 * - Crisp dark charcoal primary action button.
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

const AVAILABLE_YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020];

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
    id: "archive-all",
    label: "2020–2026 Archive",
    getRange: () => ({
      start: new Date(2020, 0, 1),
      end: new Date(2026, 1, 12),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
];

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function parseIso(isoStr: string): { date: Date; time: string } {
  if (!isoStr) {
    const now = new Date();
    return { date: now, time: "00:00" };
  }
  const [datePart, timePart] = isoStr.split("T");
  const [y, m, d] = (datePart || "").split("-").map(Number);
  const date = new Date(y || 2026, (m || 1) - 1, d || 1);
  const time = (timePart || "00:00:00").slice(0, 5);
  return { date, time };
}

function formatIso(date: Date, timeStr: string): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const t = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  return `${y}-${m}-${d}T${t}`;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isBetweenDays(target: Date, start: Date, end: Date): boolean {
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const e = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  return t >= s && t <= e;
}

function isBeforeDay(a: Date, b: Date): boolean {
  const tA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const tB = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return tA < tB;
}

function formatDateDisplay(d: Date, time: string): string {
  const day = d.getDate();
  const month = d.toLocaleString("en-GB", { month: "short" });
  const year = d.getFullYear();
  return `${day} ${month} ${year}, ${time}`;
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

  const handleChangeYear = (newYear: number) => {
    setViewMonth((prev) => new Date(newYear, prev.getMonth(), 1));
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
    if (!tempStart) return 1;
    const effectiveEnd = tempEnd ?? tempStart;
    const diffMs = Math.abs(effectiveEnd.getTime() - tempStart.getTime());
    return Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1);
  }, [tempStart, tempEnd]);

  // Helper to generate a single month grid
  const renderCalendarMonth = (baseDate: Date) => {
    const year = baseDate.getFullYear();
    const month = baseDate.getMonth();
    const monthName = baseDate.toLocaleString("en-GB", { month: "long" });

    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days: Array<{ date: Date; isCurrentMonth: boolean; dayNum: number }> = [];

    // Trailing days from previous month
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        date: new Date(year, month - 1, prevMonthDays - i),
        isCurrentMonth: false,
        dayNum: prevMonthDays - i,
      });
    }

    // Days of the current month
    for (let i = 1; i <= totalDaysInMonth; i++) {
      days.push({
        date: new Date(year, month, i),
        isCurrentMonth: true,
        dayNum: i,
      });
    }

    // Next month filling days up to complete weeks (multiple of 7)
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        date: new Date(year, month + 1, i),
        isCurrentMonth: false,
        dayNum: i,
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
                <span className="day-number font-tabular">{item.dayNum}</span>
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

  const monthRangeStr = `${viewMonth.toLocaleString("en-GB", { month: "long" })} – ${nextMonth.toLocaleString("en-GB", { month: "long" })}`;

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
          <IconCalendar size={16} className="calendar-icon" />
          <div className="trigger-text-group">
            <span className="trigger-label">OBSERVATION WINDOW</span>
            <span className="trigger-value font-tabular">
              {formatDateDisplay(parsedStart.date, parsedStart.time)} — {formatDateDisplay(parsedEnd.date, parsedEnd.time)}
            </span>
          </div>
        </div>

        <div className="trigger-badge-group">
          <span className="trigger-span-tag font-tabular">{totalDays} days selected</span>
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
            </aside>

            {/* Right Main Panel: Calendars & Time Controls */}
            <div className="popover-calendar-section">
              {/* Calendar Navigation Bar with Month Range & Compact Year Dropdown */}
              <div className="calendar-nav-bar">
                <button
                  type="button"
                  className="nav-arrow-btn"
                  onClick={handlePrevMonth}
                  title="Previous Month"
                  aria-label="Previous Month"
                >
                  <IconChevronLeft size={15} />
                </button>

                <div className="nav-display-range">
                  <span className="nav-months-text">{monthRangeStr}</span>
                  <div className="nav-year-select-wrap">
                    <select
                      className="nav-year-select font-tabular"
                      value={viewMonth.getFullYear()}
                      onChange={(e) => handleChangeYear(Number(e.target.value))}
                      aria-label="Select Year"
                    >
                      {AVAILABLE_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <span className="nav-year-chevron">⌄</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="nav-arrow-btn"
                  onClick={handleNextMonth}
                  title="Next Month"
                  aria-label="Next Month"
                >
                  <IconChevronRight size={15} />
                </button>
              </div>

              {/* Responsive Dual-Month Calendar Grid */}
              <div className="calendar-months-grid">
                {renderCalendarMonth(viewMonth)}
                {renderCalendarMonth(nextMonth)}
              </div>

              {/* Bottom Controls: Smooth Toggle Switch, Time Pickers & Actions */}
              <div className="popover-footer-bar">
                {/* Modern Smooth Toggle Switch */}
                <div className="footer-switch-wrap">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={highlightCoverage}
                    className={`modern-toggle-switch ${highlightCoverage ? "checked" : ""}`}
                    onClick={() => setHighlightCoverage((prev) => !prev)}
                    id="coverage-switch"
                  >
                    <span className="toggle-switch-thumb" />
                  </button>
                  <label htmlFor="coverage-switch" className="switch-text-label">
                    Campaign Highlights: Summer (Nov–Mar)
                  </label>
                </div>

                <div className="footer-right-controls">
                  <div className="time-controls-group">
                    <div className="time-field font-tabular">
                      <IconClock size={13} className="time-icon" />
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

                    <div className="time-field font-tabular">
                      <IconClock size={13} className="time-icon" />
                      <label htmlFor="popover-end-time">End:</label>
                      <input
                        id="popover-end-time"
                        type="time"
                        className="time-input font-tabular"
                        value={tempEndTime}
                        onChange={(e) => setTempEndTime(e.target.value)}
                      />
                    </div>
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
        </div>
      ) : null}
    </div>
  );
}
