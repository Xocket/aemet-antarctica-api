/** Centralized formatting utilities (single source of truth for numeric and temporal data). */

import type { Metric, Row } from "../types/api";
import type { DecimalPrecision, DecimalSeparator, TimeFormat } from "../types/settings";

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
  precision: DecimalPrecision | number = 2,
  separator: DecimalSeparator = "dot",
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const formatted = value.toFixed(precision);
  return separator === "comma" ? formatted.replace(".", ",") : formatted;
}

/** Format metric with unit appended (e.g. "-4.25 °C" or "-4,25 °C"). */
export function formatMetricWithUnit(
  value: number | null | undefined,
  metric: Metric,
  precision: DecimalPrecision | number = 2,
  separator: DecimalSeparator = "dot",
): string {
  const formatted = formatMetric(value, metric, precision, separator);
  if (formatted === "—") return "—";
  return `${formatted} ${METRIC_UNITS[metric]}`;
}

/** Parse an ISO-8601 string safely into a Date object. */
export function parseIsoDate(isoString: string): Date | null {
  if (!isoString) return null;
  const parsed = new Date(isoString);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format a decimal degree as Degrees-Minutes-Seconds with hemisphere letter,
 * e.g. -62.6630556 → "62°39′47″S". Computed from the full-precision value so
 * displayed coordinates never drift from the underlying data.
 */
export function formatDms(decimal: number, isLatitude: boolean): string {
  const hemisphere = isLatitude
    ? decimal < 0
      ? "S"
      : "N"
    : decimal < 0
      ? "W"
      : "E";
  const abs = Math.abs(decimal);
  let degrees = Math.floor(abs);
  const minutesFloat = (abs - degrees) * 60;
  let minutes = Math.floor(minutesFloat);
  const secondsFloat = (minutesFloat - minutes) * 60;
  const seconds = Math.round(secondsFloat);

  // Rounding edge cases: 60″ rolls into the next minute/degree.
  let finalSeconds = seconds;
  if (finalSeconds === 60) {
    finalSeconds = 0;
    minutes += 1;
  }
  if (minutes === 60) {
    minutes = 0;
    degrees += 1;
  }

  return `${degrees}°${String(minutes).padStart(2, "0")}′${String(finalSeconds).padStart(2, "0")}″${hemisphere}`;
}

/** Format both coordinates of a station position as DMS, e.g. "62°39′47″S 60°23′17″W". */
export function formatDmsPair(latitude: number, longitude: number): string {
  return `${formatDms(latitude, true)} ${formatDms(longitude, false)}`;
}

/** Great-circle distance between two points in kilometres (haversine). */
export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const radius = 6371.0088;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(a));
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
