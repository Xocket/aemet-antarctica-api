/**
 * Master Multi-Month Date & Time Range Picker Popover.
 * Features:
 * - Rich hierarchical campaign presets for all historical years (1988–2026) with indented seasonal campaigns.
 * - Custom interactive Time Selector with ONE single clock icon (no browser native clock duplicates).
 * - 20-30% scaled up typography and touch targets.
 * - Smooth month transition animation.
 * - Perfectly aligned action buttons.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { IconCalendar, IconChevronDown, IconChevronLeft, IconChevronRight, IconClock } from "./Icons";

interface ModernDateRangePickerProps {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  disabled?: boolean;
}

interface PresetEntry {
  id: string;
  label: string;
  isIndented?: boolean;
  isHeader?: boolean;
  getRange: () => { start: Date; end: Date; startTime: string; endTime: string };
}

// Generate hierarchical presets for ALL historical years (1988–2026)
const CURRENT_YEAR = new Date().getFullYear();
const AVAILABLE_YEARS = Array.from({ length: CURRENT_YEAR - 1988 + 1 }, (_, i) => CURRENT_YEAR - i);

const GENERATED_PRESETS: PresetEntry[] = [
  {
    id: "feb-2026-bench",
    label: "Feb 2026 Benchmark (10–12 Feb)",
    getRange: () => ({
      start: new Date(2026, 1, 10),
      end: new Date(2026, 1, 12),
      startTime: "00:00",
      endTime: "00:00",
    }),
  },
  {
    id: "archive-all-time",
    label: "All-Time Archive (1988–2026)",
    getRange: () => ({
      start: new Date(1988, 0, 1),
      end: new Date(2026, 1, 24),
      startTime: "00:00",
      endTime: "23:59",
    }),
  },
];

// Add each historical year with its indented Austral Summer (Nov-Mar) and Austral Winter (Apr-Oct)
AVAILABLE_YEARS.forEach((year) => {
  // Full Year
  GENERATED_PRESETS.push({
    id: `full-${year}`,
    label: `${year} Full Year`,
    getRange: () => ({
      start: new Date(year, 0, 1),
      end: new Date(year, 11, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  });

  // Indented Austral Summer Campaign (Nov of prev year to Mar of this year)
  GENERATED_PRESETS.push({
    id: `summer-${year}`,
    label: `↳ ${year - 1}–${String(year).slice(2)} Summer (Nov–Mar)`,
    isIndented: true,
    getRange: () => ({
      start: new Date(year - 1, 10, 1),
      end: new Date(year, 2, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  });

  // Indented Austral Winter Campaign (Apr-Oct)
  GENERATED_PRESETS.push({
    id: `winter-${year}`,
    label: `↳ ${year} Winter (Apr–Oct)`,
    isIndented: true,
    getRange: () => ({
      start: new Date(year, 3, 1),
      end: new Date(year, 9, 31),
      startTime: "00:00",
      endTime: "23:59",
    }),
  });
});

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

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
  const [slideDirection, setSlideDirection] = useState<"left" | "right" | null>(null);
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
    setSlideDirection("right");
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    setTimeout(() => setSlideDirection(null), 200);
  };

  const handleNextMonth = () => {
    setSlideDirection("left");
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    setTimeout(() => setSlideDirection(null), 200);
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

  const handleSelectPreset = (preset: PresetEntry) => {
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

            return (
              <button
                key={item.date.toISOString()}
                type="button"
                className={`picker-day-cell 
                  ${!item.isCurrentMonth ? "other-month" : ""} 
                  ${isStart ? "range-start" : ""} 
                  ${isEnd || isHoverEnd ? "range-end" : ""} 
                  ${isInRange ? "in-range" : ""}`}
                onClick={() => handleDayClick(item.date)}
                onMouseEnter={() => !tempEnd && setHoverDate(item.date)}
                disabled={disabled}
              >
                <span className="day-number font-tabular">{item.dayNum}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const [startH, startM] = tempStartTime.split(":");
  const [endH, endM] = tempEndTime.split(":");

  return (
    <div className="modern-datepicker-wrapper" ref={containerRef} data-testid="modern-date-range-picker">
      {/* 1. Main Unified Trigger Input (20-30% larger, high-density) */}
      <div
        role="button"
        tabIndex={0}
        className={`datepicker-trigger-btn ${isOpen ? "open" : ""}`}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={(e) => e.key === "Enter" && !disabled && setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Select Observation Date and Time Range"
      >
        <div className="trigger-icon-group">
          <IconCalendar size={18} className="calendar-icon" />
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
            {/* Left Sidebar: Complete Hierarchical Campaign Presets */}
            <aside className="popover-sidebar">
              <span className="sidebar-heading">CAMPAIGN PRESETS</span>
              <div className="sidebar-presets-list">
                {GENERATED_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`sidebar-preset-btn ${p.isIndented ? "indented-preset" : ""}`}
                    onClick={() => handleSelectPreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </aside>

            {/* Right Main Panel: Calendars & Custom Time Selectors */}
            <div className="popover-calendar-section">
              {/* Calendar Navigation Bar with Centered Year Dropdown */}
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

                {/* Clean Centered Compact Year Dropdown Selector */}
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
                  <IconChevronDown size={14} className="nav-year-chevron-icon" />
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

              {/* Responsive Dual-Month Calendar Grid with Slide Animation */}
              <div className={`calendar-months-grid ${slideDirection ? `slide-${slideDirection}` : ""}`}>
                {renderCalendarMonth(viewMonth)}
                {renderCalendarMonth(nextMonth)}
              </div>

              {/* Bottom Controls: Single Clock Icon, Custom Drum Time Pickers & Actions */}
              <div className="popover-footer-bar">
                {/* Custom Time Selector with ONE Single Clock Icon */}
                <div className="custom-time-range-group font-tabular">
                  <IconClock size={16} className="custom-time-main-icon" />

                  {/* Start Time Selector */}
                  <div className="custom-time-picker-block">
                    <span className="time-picker-tag">Start:</span>
                    <div className="custom-time-inputs-row">
                      <select
                        aria-label="Start Hour"
                        value={startH}
                        onChange={(e) => setTempStartTime(`${e.target.value}:${startM}`)}
                        className="custom-time-drum-select"
                      >
                        {HOURS_24.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                      <span className="time-colon">:</span>
                      <select
                        aria-label="Start Minute"
                        value={startM}
                        onChange={(e) => setTempStartTime(`${startH}:${e.target.value}`)}
                        className="custom-time-drum-select"
                      >
                        {MINUTES_60.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <span className="time-arrow-separator">→</span>

                  {/* End Time Selector */}
                  <div className="custom-time-picker-block">
                    <span className="time-picker-tag">End:</span>
                    <div className="custom-time-inputs-row">
                      <select
                        aria-label="End Hour"
                        value={endH}
                        onChange={(e) => setTempEndTime(`${e.target.value}:${endM}`)}
                        className="custom-time-drum-select"
                      >
                        {HOURS_24.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                      <span className="time-colon">:</span>
                      <select
                        aria-label="End Minute"
                        value={endM}
                        onChange={(e) => setTempEndTime(`${endH}:${e.target.value}`)}
                        className="custom-time-drum-select"
                      >
                        {MINUTES_60.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Primary & Secondary Actions aligned to calendar width */}
                <div className="popover-actions-group">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setIsOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="primary-btn"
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
