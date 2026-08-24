/** Centralized formatting utilities (single source of truth for numeric and temporal data). */

import type { Metric, Row } from "../types/api";
import type { DecimalPrecision, TimeFormat } from "../types/settings";

export const METRIC_UNITS: Record<Metric, string> = {
  temperature: "°C",
  pressure: "hPa",
  speed: "m/s",
};

export const METRIC_LABELS: Record<Metric, string> = {
  temperature: "Temperature",
  pressure: "Pressure",
  speed: "Wind Speed",
};

export const METRIC_COLORS: Record<Metric, { primary: string; secondary: string }> = {
  temperature: { primary: "#f97316", secondary: "rgba(249, 115, 22, 0.15)" },
  pressure: { primary: "#06b6d4", secondary: "rgba(6, 182, 212, 0.15)" },
  speed: { primary: "#10b981", secondary: "rgba(16, 185, 129, 0.15)" },
};

/** Format a metric value with fixed precision and standard unit handling. */
export function formatMetric(
  value: number | null | undefined,
  _metric?: Metric,
  precision: DecimalPrecision = 1,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return value.toFixed(precision);
}

/** Format metric with unit appended (e.g. "-4.2 °C"). */
export function formatMetricWithUnit(
  value: number | null | undefined,
  metric: Metric,
  precision: DecimalPrecision = 1,
): string {
  const formatted = formatMetric(value, metric, precision);
  if (formatted === "—") return "—";
  return `${formatted} ${METRIC_UNITS[metric]}`;
}

/** Parse an ISO-8601 string safely into a Date object. */
export function parseIsoDate(isoString: string): Date | null {
  if (!isoString) return null;
  const parsed = new Date(isoString);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Extract the raw timezone offset from an ISO-8601 string (e.g., "+01:00" or "+02:00"). */
export function extractOffset(isoString: string): string | null {
  if (!isoString) return null;
  const match = isoString.match(/([+-]\d{2}:\d{2}|Z)$/);
  return match ? match[1] : null;
}

/** Format only the date portion (e.g., "12 Feb 2026") using Intl.DateTimeFormat. */
export function formatDate(isoString: string, locale = "en-GB"): string {
  const date = parseIsoDate(isoString);
  if (!date) return isoString;

  // We format using the timezone offset embedded in the ISO string if present
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Madrid",
  }).format(date);
}

/** Format only the time portion (e.g., "14:00" or "02:00 PM") using Intl.DateTimeFormat. */
export function formatTime(
  isoString: string,
  timeFormat: TimeFormat = "24h",
  locale = "en-GB",
): string {
  const date = parseIsoDate(isoString);
  if (!date) return isoString;

  const is12Hour = timeFormat === "12h";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: is12Hour,
    timeZone: "Europe/Madrid",
  }).format(date);
}

/** Format full date and time for tooltips and accessible labels. */
export function formatDateTime(
  isoString: string,
  timeFormat: TimeFormat = "24h",
  locale = "en-GB",
): string {
  const date = parseIsoDate(isoString);
  if (!date) return isoString;

  const datePart = formatDate(isoString, locale);
  const timePart = formatTime(isoString, timeFormat, locale);
  return `${datePart}, ${timePart}`;
}

export interface DstTransitionInfo {
  hasTransition: boolean;
  message?: string;
  transitions: Array<{ datetime: string; fromOffset: string; toOffset: string }>;
}

/** Detect if a series of rows spans a Daylight Saving Time transition in Europe/Madrid. */
export function detectDstTransition(rows: Row[]): DstTransitionInfo {
  if (rows.length < 2) {
    return { hasTransition: false, transitions: [] };
  }

  const transitions: Array<{ datetime: string; fromOffset: string; toOffset: string }> = [];
  let previousOffset: string | null = null;

  for (const row of rows) {
    const offset = extractOffset(row.datetime);
    if (previousOffset !== null && offset !== null && offset !== previousOffset) {
      transitions.push({
        datetime: row.datetime,
        fromOffset: previousOffset,
        toOffset: offset,
      });
    }
    if (offset !== null) {
      previousOffset = offset;
    }
  }

  if (transitions.length === 0) {
    return { hasTransition: false, transitions: [] };
  }

  const t = transitions[0];
  const isSpringForward = t.fromOffset === "+01:00" && t.toOffset === "+02:00";
  const isFallBack = t.fromOffset === "+02:00" && t.toOffset === "+01:00";

  let message = `Timezone shift detected (${t.fromOffset} → ${t.toOffset}) around ${formatDate(t.datetime)}.`;
  if (isSpringForward) {
    message = `DST Spring-Forward: Clocks shifted from CET (+01:00) to CEST (+02:00) on ${formatDate(t.datetime)}.`;
  } else if (isFallBack) {
    message = `DST Fall-Back: Clocks shifted from CEST (+02:00) to CET (+01:00) on ${formatDate(t.datetime)}.`;
  }

  return {
    hasTransition: true,
    message,
    transitions,
  };
}
