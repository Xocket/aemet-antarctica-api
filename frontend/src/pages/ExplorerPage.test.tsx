/** Component test: Explorer renders filters, fetches, and shows results. */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsProvider } from "../context/SettingsContext";
import type { ObservationsResponse, Station } from "../types/api";
import { ExplorerPage } from "./ExplorerPage";

const STATIONS: Station[] = [
  { slug: "juan_carlos_i", aemet_id: "89064", label: "Meteo Station Juan Carlos I", tz: "UTC" },
  {
    slug: "gabriel_de_castilla",
    aemet_id: "89070",
    label: "Meteo Station Gabriel de Castilla",
    tz: "UTC",
  },
];

const OBSERVATIONS: ObservationsResponse = {
  meta: {
    station: "juan_carlos_i",
    station_label: "Meteo Station Juan Carlos I",
    station_aemet_id: "89064",
    start_utc: "2026-02-10T00:00:00+00:00",
    end_utc: "2026-02-11T00:00:00+00:00",
    input_timezone: "UTC",
    output_timezone: "Europe/Madrid",
    aggregation: "hourly",
    types: ["temperature", "pressure", "speed"],
    count: 2,
    limit: 10_000,
    offset: 0,
    malformed_source_records: 0,
    cache: { hit: true, fetched_at_utc: "2026-08-24T12:00:00+00:00" },
  },
  data: [
    {
      station: null,
      datetime: "2026-02-10T01:00:00+01:00",
      count: 6,
      temperature: -1.35,
      pressure: 980.4,
      speed: 8.5,
    },
    {
      station: null,
      datetime: "2026-02-10T02:00:00+01:00",
      count: 6,
      temperature: -1.1,
      pressure: 980.8,
      speed: 8.6,
    },
  ],
};

function fakeFetch() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/stations")) {
      return new Response(JSON.stringify({ stations: STATIONS }), { status: 200 });
    }
    if (url.includes("/observations")) {
      return new Response(JSON.stringify(OBSERVATIONS), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  });
}

describe("ExplorerPage", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads stations, auto-queries and renders chart + table + cache state", async () => {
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

    // Stations populate the selector.
    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: "Meteo Station Gabriel de Castilla" }),
      ).toBeInTheDocument();
    });

    // Press Run Query to arm the request.
    fireEvent.click(screen.getByRole("button", { name: /Run Query/i }));

    await waitFor(() => {
      expect(screen.getByTestId("status-summary")).toBeInTheDocument();
    });
    expect(screen.getByTestId("cache-state")).toHaveTextContent("HIT");
    expect(screen.getByTestId("chip-count")).toHaveTextContent("2");

    await waitFor(() => {
      expect(screen.getByText("01:00")).toBeInTheDocument();
    });
    expect(screen.getByTestId("metric-charts")).toBeInTheDocument();
    expect(screen.getByText(/Download CSV/i)).toBeInTheDocument();
  });

  it("surfaces API errors as a friendly banner", async () => {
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

    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: "Meteo Station Gabriel de Castilla" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Run Query/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Invalid time zone/i);
    });
  });
});
