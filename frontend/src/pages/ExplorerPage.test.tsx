import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsProvider } from "../context/SettingsContext";
import type { Meta, Row, Station } from "../types/api";
import { ExplorerPage } from "./ExplorerPage";

const STATIONS: Station[] = [
  {
    slug: "juan_carlos_i",
    label: "Base Antártica Española Juan Carlos I",
    aemet_id: "89064",
    tz: "UTC",
  },
];

const META: Meta = {
  station: "juan_carlos_i",
  station_label: "Base Antártica Española Juan Carlos I",
  station_aemet_id: "89064",
  start_utc: "2026-02-10T00:00:00Z",
  end_utc: "2026-02-12T00:00:00Z",
  input_timezone: "UTC",
  output_timezone: "UTC",
  aggregation: "hourly",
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

const OBSERVATIONS: Row[] = [
  {
    station: "juan_carlos_i",
    datetime: "2026-02-10T00:00:00",
    count: 1,
    temperature: -3.2,
    pressure: 995.1,
    speed: 11.5,
  },
  {
    station: "juan_carlos_i",
    datetime: "2026-02-10T01:00:00",
    count: 1,
    temperature: -2.8,
    pressure: 994.8,
    speed: 14.2,
  },
];

function fakeFetch() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/stations")) {
      return new Response(JSON.stringify({ stations: STATIONS }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/observations")) {
      return new Response(
        JSON.stringify({ meta: META, data: OBSERVATIONS }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response("not found", { status: 404 });
  });
}

describe("ExplorerPage", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders analysis toolbar and loads telemetry data upon clicking Fetch Data", async () => {
    vi.stubGlobal("fetch", fakeFetch());
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <SettingsProvider>
        <QueryClientProvider client={queryClient}>
          <ExplorerPage />
        </QueryClientProvider>
      </SettingsProvider>,
    );

    // Verify unified analysis toolbar is present
    expect(screen.getByTestId("analysis-toolbar")).toBeInTheDocument();
    expect(screen.getByTestId("modern-date-range-picker")).toBeInTheDocument();

    // Pick a short window so the plain JSON path is exercised (the default
    // window spans a year, which streams over SSE instead).
    fireEvent.click(screen.getByLabelText("Select Observation Date and Time Range"));
    fireEvent.click(screen.getByRole("button", { name: /Feb 2026 Benchmark/i }));
    fireEvent.click(screen.getByRole("button", { name: /Apply Window/i }));

    // Click Fetch Data to stream observation records
    fireEvent.click(screen.getByRole("button", { name: /Fetch Data/i }));

    await waitFor(() => {
      expect(screen.getByTestId("telemetry-summary-strip")).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Base Antártica Española Juan Carlos I/i)[0]).toBeInTheDocument();
    expect(screen.getByText(/CACHE HIT/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("metric-charts")).toBeInTheDocument();
    });

    expect(screen.getByText(/Download CSV/i)).toBeInTheDocument();
    expect(screen.getByText(/Observation Log/i)).toBeInTheDocument();
  });

  it("surfaces API errors as a friendly alert banner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/stations")) {
          return new Response(JSON.stringify({ stations: STATIONS }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            title: "Invalid time zone",
            detail: "Unknown time zone 'Mars/Olympus'.",
          }),
          { status: 422 },
        );
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <SettingsProvider>
        <QueryClientProvider client={queryClient}>
          <ExplorerPage />
        </QueryClientProvider>
      </SettingsProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Fetch Data/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Invalid time zone/i);
    });
  });
});
