import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Meta } from "../types/api";
import { StatusBanner } from "./StatusBanner";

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

describe("StatusBanner", () => {
  it("renders row count, cache HIT, timezones, and malformed warning", () => {
    render(<StatusBanner meta={META} />);

    expect(screen.getByTestId("status-banner")).toHaveTextContent("48 rows");
    expect(screen.getByTestId("cache-state")).toHaveTextContent("HIT");
    expect(screen.getByText(/output tz: Europe\/Madrid/i)).toBeInTheDocument();
    expect(screen.getByText(/2 malformed source records skipped/i)).toBeInTheDocument();
  });

  it("renders cache MISS when cache.hit is false", () => {
    render(<StatusBanner meta={{ ...META, cache: { hit: false, fetched_at_utc: null } }} />);

    expect(screen.getByTestId("cache-state")).toHaveTextContent("MISS");
  });
});
