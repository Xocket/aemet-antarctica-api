/** Thin typed client for the backend API v1. */

import type { ObservationsResponse, QueryFilters, Row, Station } from "../types/api";

const BASE = "/api/v1";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly detail: string,
  ) {
    super(detail ? `${title}: ${detail}` : title);
    this.name = "ApiError";
  }
}

async function getJson<T>(path: string, signal?: AbortSignal, token?: string): Promise<T> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const response = await fetch(path, { signal, headers });
  if (!response.ok) {
    let title = `HTTP ${response.status}`;
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { title?: string; detail?: string };
      title = body.title ?? title;
      detail = body.detail ?? detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(response.status, title, detail);
  }
  return (await response.json()) as T;
}

export function observationsPath(filters: QueryFilters, format: "json" | "csv"): string {
  const params = new URLSearchParams({
    station: filters.station,
    start: filters.start,
    end: filters.end,
    aggregation: filters.aggregation,
  });
  const tz = filters.tz.trim();
  if (tz) params.set("tz", tz);
  params.set("limit", "100000");
  if (filters.types.length > 0 && filters.types.length < 3) {
    filters.types.forEach((type) => params.append("types", type));
  }
  if (format === "csv") params.set("format", "csv");
  return `${BASE}/observations?${params.toString()}`;
}

/** Path of the SSE streaming variant of the observations query. */
export function observationsStreamPath(filters: QueryFilters): string {
  return observationsPath(filters, "json").replace("/observations?", "/observations/stream?");
}

export async function fetchStations(): Promise<Station[]> {
  const body = await getJson<{ stations: Station[] }>(`${BASE}/stations`);
  return body.stations;
}

export async function fetchObservations(
  filters: QueryFilters,
  signal?: AbortSignal,
): Promise<ObservationsResponse> {
  return getJson<ObservationsResponse>(observationsPath(filters, "json"), signal);
}

/** One parsed SSE event from the streaming endpoint. */
export interface StreamEvent {
  event: "progress" | "data" | "done" | "error";
  payload: unknown;
}

export interface StreamProgress {
  station: string;
  days_done: number;
  days_total: number;
  chunk_records: number;
  records_so_far: number;
  elapsed_ms: number;
  eta_seconds: number | null;
  cache_hit: boolean;
}

/**
 * Consume the observations SSE stream.
 *
 * The generator yields each decoded event as it arrives; it exits early on
 * ``done``/``error`` and propagates ``AbortError`` when the caller aborts
 * the supplied signal (user cancellation).
 */
export async function* streamObservations(
  filters: QueryFilters,
  signal: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const response = await fetch(observationsStreamPath(filters), { signal });
  if (!response.ok || !response.body) {
    let title = `HTTP ${response.status}`;
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { title?: string; detail?: string };
      title = body.title ?? title;
      detail = body.detail ?? detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(response.status, title, detail);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let separator = buffer.indexOf("\n\n");
      while (separator !== -1) {
        const block = buffer.slice(0, separator);
        buffer = buffer.slice(separator + 2);
        separator = buffer.indexOf("\n\n");

        const eventName = /^event: (.+)$/m.exec(block)?.[1] ?? "message";
        const dataMatch = /^data: (.+)$/m.exec(block);
        if (!dataMatch) continue;
        try {
          yield {
            event: eventName as StreamEvent["event"],
            payload: JSON.parse(dataMatch[1]) as unknown,
          };
        } catch {
          /* skip malformed block */
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** Narrow an unknown stream payload to a preview rows array. */
export function asPreviewRows(payload: unknown): Row[] {
  if (payload && typeof payload === "object" && "rows" in payload) {
    const rows = (payload as { rows: unknown }).rows;
    return Array.isArray(rows) ? (rows as Row[]) : [];
  }
  return [];
}

/* ------------------------------------------------------------------ */
/* Operator: service log tail (ring buffer behind /admin/logs)         */
/* ------------------------------------------------------------------ */

export interface LogRecord {
  timestamp: string;
  level: string;
  logger: string;
  message: string;
  request_id: string | null;
}

export function serviceLogsPath(level: string | null, limit: number, format: "json" | "csv"): string {
  const params = new URLSearchParams({ limit: String(limit), format });
  if (level && level !== "ALL") params.set("level", level);
  return `${BASE}/admin/logs?${params.toString()}`;
}

export async function fetchServiceLogs(
  level: string | null,
  limit = 200,
  token?: string,
): Promise<LogRecord[]> {
  const body = await getJson<{ records: LogRecord[]; count: number }>(
    serviceLogsPath(level, limit, "json"),
    undefined,
    token,
  );
  return body.records;
}

export async function fetchServiceLogsCsv(
  level: string | null,
  limit = 500,
  token?: string,
): Promise<Blob> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const response = await fetch(serviceLogsPath(level, limit, "csv"), { headers });
  if (!response.ok) {
    throw new ApiError(response.status, `HTTP ${response.status}`, response.statusText);
  }
  return response.blob();
}

export interface CacheStats {
  station_id: string;
  slug: string | null;
  label: string | null;
  days: number;
  records: number;
  windows: number;
}

export async function fetchCacheStats(token?: string): Promise<CacheStats[]> {
  const body = await getJson<{ stations: CacheStats[] }>(`${BASE}/admin/stats`, undefined, token);
  return body.stations;
}

export async function clearCache(
  token: string,
  station?: string,
): Promise<{ measurements: number; sync_windows: number }> {
  const response = await fetch(`${BASE}/admin/cache/clear`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(station ? { station } : {}),
  });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = (await response.json()) as { detail?: string };
      detail = body.detail ?? detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(response.status, `HTTP ${response.status}`, detail);
  }
  return (await response.json()) as { measurements: number; sync_windows: number };
}
