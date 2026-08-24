import type { Aggregation } from "./api";

export type Theme = "dark" | "light";
export type TimeFormat = "24h" | "12h";
export type DecimalPrecision = 1 | 2;
export type DownloadFormat = "csv" | "json";
export type ChartViewMode = "small-multiples" | "overlay";

export interface AppSettings {
  theme: Theme;
  timeFormat: TimeFormat;
  decimalPrecision: DecimalPrecision;
  defaultStation: string;
  defaultAggregation: Aggregation;
  chartViewMode: ChartViewMode;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  timeFormat: "24h",
  decimalPrecision: 1,
  defaultStation: "juan_carlos_i",
  defaultAggregation: "hourly",
  chartViewMode: "small-multiples",
};
