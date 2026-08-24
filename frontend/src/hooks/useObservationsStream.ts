/**
 * Streaming observations query hook.
 *
 * Windows longer than ~31 days are fetched through the SSE streaming
 * endpoint: progress events drive the reading-progress bar, raw preview
 * rows append live to the table (aggregation=none), and the final `done`
 * event carries the canonical response. Shorter windows use the plain
 * JSON endpoint (single chunk — streaming would be theater).
 *
 * Cancellation is real: the AbortController kills the in-flight request.
 */

import { useCallback, useRef, useState } from "react";

import {
  ApiError,
  asPreviewRows,
  fetchObservations,
  streamObservations,
  type StreamProgress,
} from "../api/client";
import type { ObservationsResponse, QueryFilters, Row } from "../types/api";

/** Windows beyond this span stream; shorter ones take the plain path. */
const STREAM_THRESHOLD_DAYS = 31;

export type StreamStatus = "idle" | "loading" | "done" | "error" | "cancelled";

export interface ObservationsStreamState {
  status: StreamStatus;
  /** Canonical final response (null until `done`). */
  response: ObservationsResponse | null;
  /** Live raw rows while streaming (aggregation=none only). */
  previewRows: Row[];
  progress: StreamProgress | null;
  error: Error | null;
  queryDurationMs: number | null;
  /** Whether this particular query is using the streaming path. */
  isStreaming: boolean;
}

const INITIAL_STATE: ObservationsStreamState = {
  status: "idle",
  response: null,
  previewRows: [],
  progress: null,
  error: null,
  queryDurationMs: null,
  isStreaming: false,
};

export function useObservationsStream() {
  const [state, setState] = useState<ObservationsStreamState>(INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState((previous) => ({
      ...previous,
      status: "cancelled",
      previewRows: [],
      progress: null,
    }));
  }, []);

  const run = useCallback(async (filters: QueryFilters) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const startedAt = performance.now();
    const spanDays =
      (new Date(filters.end).getTime() - new Date(filters.start).getTime()) / 86_400_000;
    const willStream = spanDays > STREAM_THRESHOLD_DAYS;

    setState({
      ...INITIAL_STATE,
      status: "loading",
      isStreaming: willStream,
    });

    try {
      if (!willStream) {
        const response = await fetchObservations(filters, controller.signal);
        setState({
          ...INITIAL_STATE,
          status: "done",
          response,
          queryDurationMs: Math.round(performance.now() - startedAt),
        });
        return;
      }

      let lastProgress: StreamProgress | null = null;
      let previewRows: Row[] = [];

      for await (const event of streamObservations(filters, controller.signal)) {
        switch (event.event) {
          case "progress": {
            lastProgress = event.payload as StreamProgress;
            setState((previous) => ({
              ...previous,
              progress: lastProgress,
              previewRows,
            }));
            break;
          }
          case "data": {
            previewRows = [...previewRows, ...asPreviewRows(event.payload)];
            setState((previous) => ({ ...previous, previewRows }));
            break;
          }
          case "done": {
            setState({
              ...INITIAL_STATE,
              status: "done",
              response: event.payload as ObservationsResponse,
              queryDurationMs: Math.round(performance.now() - startedAt),
            });
            return;
          }
          case "error": {
            const detail =
              event.payload && typeof event.payload === "object" && "detail" in event.payload
                ? String((event.payload as { detail: unknown }).detail)
                : "stream failed";
            throw new Error(detail);
          }
        }
      }
      // Stream ended without a terminal event — treat as protocol error.
      throw new Error("Stream closed unexpectedly");
    } catch (error) {
      if (controller.signal.aborted) {
        // cancel() already set the state; nothing more to do.
        return;
      }
      const wrapped =
        error instanceof Error ? error : new Error(String(error ?? "unknown error"));
      setState({
        ...INITIAL_STATE,
        status: "error",
        error: wrapped instanceof ApiError ? wrapped : wrapped,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, []);

  return { state, run, cancel };
}
