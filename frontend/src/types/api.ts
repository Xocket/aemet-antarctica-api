/** DTO types mirroring the backend API (single source of truth for the UI). */

export type Metric = "temperature" | "pressure" | "speed";
export type Aggregation = "none" | "hourly" | "daily" | "monthly";

export interface Station {
  slug: string;
  aemet_id: string;
  label: string;
  tz: string;
  status?: {
    last_sync_utc: string | null;
    last_window_utc?: [string, string] | null;
    cached_days?: number;
    cached_records?: number;
    cache_windows?: number;
  } | null;
}

export interface CacheInfo {
  hit: boolean;
  fetched_at_utc: string | null;
}

export interface Meta {
  station: string;
  station_label: string;
  station_aemet_id: string;
  start_utc: string;
  end_utc: string;
  input_timezone: string;
  output_timezone: string;
  aggregation: Aggregation;
  types: Metric[];
  count: number;
  limit: number;
  offset: number;
  malformed_source_records: number;
  cache: CacheInfo | null;
}

export interface Row {
  station: string | null;
  datetime: string;
  count: number | null;
  temperature: number | null;
  pressure: number | null;
  speed: number | null;
}

export interface ObservationsResponse {
  meta: Meta;
  data: Row[];
}

export interface QueryFilters {
  station: string;
  start: string; // naive YYYY-MM-DDTHH:MM:SS
  end: string;
  tz: string;
  aggregation: Aggregation;
  types: Metric[];
}

export const METRIC_UNITS: Record<Metric, string> = {
  temperature: "°C",
  pressure: "hPa",
  speed: "m/s",
};
