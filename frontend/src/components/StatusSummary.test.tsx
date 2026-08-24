import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Meta, Row } from "../types/api";
import { StatusSummary } from "./StatusSummary";

const META: Meta = {
  station: "juan_carlos_i",
  station_label: "Meteo Station Juan Carlos I",
  station_aemet_id: "89064",
  start_utc: "2026-02-10T00:00:00+00:00",
  end_utc: "2026-02-12T00:00:00+00:00",
  input_timezone: "UTC",
  output_timezone: "Europe/Madrid",
  aggregation: "hourly",
  types: ["temperature", "pressure", "speed"],
  count: 48,
  limit: 10_000,
  offset: 0,
  malformed_source_records: 2,
  cache: { hit: true, fetched_at_utc: "2026-08-24T12:00:00+00:00" },
};

const ROWS: Row[] = [
  {
    station: null,
    datetime: "2026-02-10T01:00:00+01:00",
    count: 6,
    temperature: -1.35,
    pressure: 980.4,
    speed: 8.5,
  },
];

describe("StatusSummary", () => {
  it("renders dataset size chip, aggregation, range, and timezone", () => {
    render(
      <StatusSummary
        meta={META}
        rows={ROWS}
        queryDurationMs={12}
        onOpenStationModal={vi.fn()}
      />,
    );

    expect(screen.getByTestId("chip-count")).toHaveTextContent("48");
    expect(screen.getByTestId("chip-aggregation")).toHaveTextContent("HOURLY");
    expect(screen.getByTestId("chip-timezone")).toHaveTextContent("Europe/Madrid");
    expect(screen.getByTestId("chip-duration")).toHaveTextContent("12 ms");
    expect(screen.getByTestId("cache-state")).toHaveTextContent("HIT");
    expect(screen.getByRole("alert")).toHaveTextContent(/2 incomplete or unparseable source records/i);
  });

  it("renders cache MISS when cache.hit is false", () => {
    render(
      <StatusSummary
        meta={{ ...META, cache: { hit: false, fetched_at_utc: null } }}
        rows={ROWS}
        onOpenStationModal={vi.fn()}
      />,
    );

    expect(screen.getByTestId("cache-state")).toHaveTextContent("MISS");
  });
});
