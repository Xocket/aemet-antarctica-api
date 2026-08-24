/** Thin typed client for the backend API v1. */

import type { ObservationsResponse, QueryFilters, Station } from "../types/api";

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

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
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
  if (filters.types.length > 0 && filters.types.length < 3) {
    filters.types.forEach((type) => params.append("types", type));
  }
  if (format === "csv") params.set("format", "csv");
  return `${BASE}/observations?${params.toString()}`;
}

export async function fetchStations(): Promise<Station[]> {
  const body = await getJson<{ stations: Station[] }>(`${BASE}/stations`);
  return body.stations;
}

export async function fetchObservations(
  filters: QueryFilters,
): Promise<ObservationsResponse> {
  return getJson<ObservationsResponse>(observationsPath(filters, "json"));
}
