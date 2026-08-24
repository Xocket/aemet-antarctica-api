# ADR-0008: Streaming query endpoint — SSE progress over chunked cache-first fetches

- **Status:** Accepted
- **Date:** 2026-08-25
- **Deciders:** Daniel Bostan

## Context

AEMET rejects single queries spanning more than one month, so wide windows
are fetched as consecutive ≤30-day chunks (handled inside `AemetClient`).
For a one-year query that is 12 sequential upstream round-trips through the
token-bucket rate limiter — potentially minutes of spinner with zero
feedback. Traders watching the intraday market will not tolerate a blind
wait, and "thousands of internal requests" means blind retries on top of
stuck queries would multiply upstream load.

## Decision

Add `GET /api/v1/observations/stream`, a Server-Sent Events variant of the
main query:

1. The endpoint splits the (day-aligned) window into ≤30-day chunks.
2. Each chunk travels the **ordinary cache-first path** — TTL freshness,
   single-flight coalescing, idempotent upserts — so streaming warms the
   cache exactly like any other query.
3. After each chunk the endpoint emits:
   - `progress`: days done / total, rolling ETA (`elapsed / days_done ×
     days_remaining`), records so far, per-chunk cache-hit flag;
   - `data`: the chunk's raw rows — **only when `aggregation=none`**.
     Aggregated queries skip the raw firehose: shipping tens of thousands
     of preview rows that the final response discards is waste.
4. When all chunks are persisted, the full span is recorded as covered
   (`mark_window_synced`) and the canonical response is computed by the
   regular read path (pure cache hit) and emitted as `done`.
5. Failures mid-stream emit an `error` event; validation failures happen
   synchronously before the stream starts (standard 422 envelope).

### Why aggregate only at `done`

Daily/monthly buckets can straddle chunk boundaries. Aggregating
independently per chunk would split those buckets and corrupt means. By
deferring aggregation to the complete series (computed server-side over
SQLite data), all semantics from ADR-0002/0003 apply unchanged, and the
`done` payload is byte-equivalent to `GET /observations` for the same
query — asserted by test.

### Frontend contract

Windows ≤31 days use the plain JSON endpoint (a single chunk needs no
theatre). Longer ones stream via a `ReadableStream` parser in
`useObservationsStream`: partial rows append live to the table, a
full-width reading-progress bar reports days/ETA, and Cancel aborts the
underlying request for real (`AbortSignal` end-to-end).

## Alternatives rejected

- *Client-side month-by-month fan-out*: no backend change, but N requests,
  no shared ETA computation, and each consumer reimplements chunk logic.
- *WebSocket*: bidirectional capability we do not need; SSE is simpler,
  HTTP-native and auto-reconnects.
- *Polling*: chatty, laggy, and multiplies cache checks.

## Consequences

- One new endpoint + generator; no changes to the domain or sync layers.
- Long streams hold a request open; uvicorn handles this natively and nginx
  requires `X-Accel-Buffering: no` (set).
- The `mark_window_synced` bookkeeping means repeated wide queries are
  served entirely from SQLite after the first successful stream.
