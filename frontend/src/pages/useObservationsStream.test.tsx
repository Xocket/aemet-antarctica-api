/** Tests for the streaming observations hook (SSE parsing, progress, cancel). */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ObservationsResponse, QueryFilters } from "../types/api";
import { useObservationsStream } from "../hooks/useObservationsStream";

const DONE_RESPONSE: ObservationsResponse = {
  meta: {
    station: "juan_carlos_i",
    station_label: "Meteo Station Juan Carlos I",
    station_aemet_id: "89064",
    start_utc: "2026-01-01T00:00:00+00:00",
    end_utc: "2026-04-01T00:00:00+00:00",
    input_timezone: "UTC",
    output_timezone: "Europe/Madrid",
    aggregation: "none",
    types: ["temperature", "pressure", "speed"],
    count: 2,
    limit: 10_000,
    offset: 0,
    malformed_source_records: 0,
    cache: { hit: false, fetched_at_utc: "2026-08-24T12:00:00+00:00" },
  },
  data: [
    {
      station: "JCI Estacion meteorologica",
      datetime: "2026-01-01T01:00:00+01:00",
      count: null,
      temperature: 1.0,
      pressure: 990.0,
      speed: 8.0,
    },
    {
      station: "JCI Estacion meteorologica",
      datetime: "2026-01-01T01:10:00+01:00",
      count: null,
      temperature: 1.2,
      pressure: 990.1,
      speed: 8.2,
    },
  ],
};

const STREAM_FILTERS: QueryFilters = {
  station: "juan_carlos_i",
  start: "2026-01-01T00:00:00",
  end: "2026-04-01T00:00:00", // 90 days → streaming path
  tz: "UTC",
  aggregation: "none",
  types: ["temperature", "pressure", "speed"],
};

function sseBody(events: Array<[string, unknown]>): ReadableStream<Uint8Array> {
  const text = events
    .map(([name, payload]) => `event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`)
    .join("");
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
}

function streamResponse(events: Array<[string, unknown]>): Response {
  return new Response(sseBody(events), {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function Harness() {
  const { state, run, cancel } = useObservationsStream();
  useEffect(() => {
    void run(STREAM_FILTERS);
  }, [run]);
  return (
    <div>
      <span data-testid="status">{state.status}</span>
      <span data-testid="count">{state.response?.meta.count ?? "none"}</span>
      <span data-testid="preview-count">{state.previewRows.length}</span>
      <span data-testid="days">
        {state.progress ? `${state.progress.days_done}/${state.progress.days_total}` : "none"}
      </span>
      <span data-testid="eta">{state.progress?.eta_seconds ?? "none"}</span>
      <button type="button" onClick={() => void run(STREAM_FILTERS)}>
        rerun
      </button>
      <button type="button" onClick={cancel}>
        cancel
      </button>
    </div>
  );
}

function renderHarness() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
}

describe("useObservationsStream", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("consumes progress → data → done and lands the canonical response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        streamResponse([
          [
            "progress",
            {
              station: "juan_carlos_i",
              days_done: 30,
              days_total: 90,
              chunk_records: 2,
              records_so_far: 2,
              elapsed_ms: 500,
              eta_seconds: 1.0,
              cache_hit: false,
            },
          ],
          [
            "data",
            { rows: DONE_RESPONSE.data },
          ],
          [
            "done",
            DONE_RESPONSE,
          ],
        ]),
      ),
    );

    renderHarness();

    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("done");
    });
    expect(screen.getByTestId("count").textContent).toBe("2");
    // Progress state is cleared once the stream completes.
    expect(screen.getByTestId("days").textContent).toBe("none");
    expect(screen.getByTestId("eta").textContent).toBe("none");
  });

  it("uses the plain JSON path for short windows", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        expect(String(input)).not.toContain("/observations/stream");
        return new Response(JSON.stringify(DONE_RESPONSE), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const shortFilters: QueryFilters = { ...STREAM_FILTERS, end: "2026-01-02T00:00:00" };
    const queryClient = new QueryClient();
    const ShortHarness = () => {
      const { state, run } = useObservationsStream();
      useEffect(() => {
        void run(shortFilters);
      }, [run]);
      return <span data-testid="status">{state.status}</span>;
    };
    render(
      <QueryClientProvider client={queryClient}>
        <ShortHarness />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("done");
    });
  });

  it("marks the query cancelled when aborted mid-stream", async () => {
    // A stream that never terminates until aborted.
    const encoder = new TextEncoder();
    const endless = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `event: progress\ndata: ${JSON.stringify({
              station: "juan_carlos_i",
              days_done: 30,
              days_total: 90,
              chunk_records: 0,
              records_so_far: 0,
              elapsed_ms: 100,
              eta_seconds: 5,
              cache_hit: false,
            })}\n\n`,
          ),
        );
        // Never close: simulate a long-running fetch.
      },
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(endless, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderHarness();

    await waitFor(() => {
      expect(screen.getByTestId("days").textContent).toBe("30/90");
    });

    await act(async () => {
      screen.getByRole("button", { name: "cancel" }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("cancelled");
    });
  });

  it("surfaces error events as failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        streamResponse([["error", { title: "Stream failed", detail: "boom" }]]),
      ),
    );

    renderHarness();

    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("error");
    });
  });
});
