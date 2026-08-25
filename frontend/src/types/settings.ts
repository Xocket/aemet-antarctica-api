import type { Aggregation } from "./api";

export type Theme = "dark" | "light";
export type TimeFormat = "24h" | "12h";
export type DecimalPrecision = 1 | 2;
export type DecimalSeparator = "dot" | "comma";
export type DownloadFormat = "csv" | "json";
export type ChartViewMode = "small-multiples" | "overlay";

export interface AppSettings {
  theme: Theme;
  timeFormat: TimeFormat;
  decimalPrecision: DecimalPrecision;
  decimalSeparator: DecimalSeparator;
  defaultStation: string;
  defaultAggregation: Aggregation;
  chartViewMode: ChartViewMode;
  adminToken: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  timeFormat: "24h",
  decimalPrecision: 2,
  decimalSeparator: "dot",
  defaultStation: "juan_carlos_i",
  defaultAggregation: "hourly",
  chartViewMode: "small-multiples",
  adminToken: "",
};
