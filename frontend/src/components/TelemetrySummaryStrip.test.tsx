import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SettingsProvider } from "../context/SettingsContext";
import type { Meta, Row } from "../types/api";
import { TelemetrySummaryStrip } from "./TelemetrySummaryStrip";

const SAMPLE_META: Meta = {
  station: "juan_carlos_i",
  station_label: "Base Antártica Española Juan Carlos I",
  station_aemet_id: "89064",
  aggregation: "hourly",
  start_utc: "2026-02-10T00:00:00Z",
  end_utc: "2026-02-12T00:00:00Z",
  input_timezone: "UTC",
  output_timezone: "UTC",
  types: ["temperature", "pressure", "speed"],
  count: 2,
  limit: 5000,
  offset: 0,
  malformed_source_records: 0,
  cache: {
    hit: true,
    fetched_at_utc: "2026-02-12T00:05:00Z",
  },
};

const SAMPLE_ROWS: Row[] = [
  {
    station: "juan_carlos_i",
    datetime: "2026-02-10T00:00:00",
    count: 1,
    temperature: -2.5,
    pressure: 990.2,
    speed: 12.4,
  },
  {
    station: "juan_carlos_i",
    datetime: "2026-02-10T01:00:00",
    count: 1,
    temperature: -1.0,
    pressure: 992.0,
    speed: 8.0,
  },
];

describe("TelemetrySummaryStrip", () => {
  it("renders factual station metadata, aggregates, and cache indicator", () => {
    render(
      <SettingsProvider>
        <TelemetrySummaryStrip
          meta={SAMPLE_META}
          rows={SAMPLE_ROWS}
          queryDurationMs={12}
        />
      </SettingsProvider>,
    );

    expect(screen.getByTestId("telemetry-summary-strip")).toBeInTheDocument();
    expect(screen.getByText(/Base Antártica Española Juan Carlos I/i)).toBeInTheDocument();
    expect(screen.getByText(/WMO 89064/i)).toBeInTheDocument();
    expect(screen.getByText(/CACHE HIT/i)).toBeInTheDocument();
    expect(screen.getByText(/12 ms/i)).toBeInTheDocument();

    // Check statistical aggregates
    expect(screen.getByText(/TEMPERATURE/i)).toBeInTheDocument();
    expect(screen.getByText(/PRESSURE/i)).toBeInTheDocument();
    expect(screen.getByText(/WIND SPEED/i)).toBeInTheDocument();
  });
});
