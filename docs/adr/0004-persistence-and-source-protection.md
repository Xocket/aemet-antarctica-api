# ADR-0004: Persistence & protection of the upstream AEMET API

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

Part 2: thousands of internal requests; the source updates only a few times per day;
the service must be highly available in business hours and must not overload AEMET.
The challenge mandates **SQLite** storage with DB best practices and proper logging.

## Decision

A **cache-first read path with controlled synchronisation**:

1. **Schema / DB best practices** (FR-14): single `measurements` table, natural key
   `(station_id, datetime_utc)`, `NOT NULL` metric columns allowing NULL values,
   index on the key; batched idempotent upserts
   (`INSERT … ON CONFLICT(station_id, datetime_utc) DO UPDATE`) in transactions;
   WAL journal mode + `busy_timeout` + `foreign_keys=ON`; all access via SQLAlchemy
   2.0 (async engine + aiosqlite) — parametrized statements only; Alembic migration
   for the initial revision.
2. **Coverage model**: the repository answers *"which sub-windows of [start,end) do
   I already cover for station X?"* from a small `sync_windows` bookkeeping table +
   staleness timestamps, instead of probing row-by-row.
3. **Staleness policy** (FR-15): closed historical windows are fresh for a long TTL
   (default 24 h — historical data never changes, only re-published); windows touching
   "now" use a short TTL (default 15 min) matching AEMET's few-updates-per-day cadence.
   Both configurable via env.
4. **Single-flight** (FR-16): per-`(station, window)` `asyncio` locks; concurrent
   identical fetches coalesce — one upstream call, shared result. This is the core
   stampede protection for "thousands of requests".
5. **Upstream etiquette** (FR-17): token-bucket limiter in front of every AEMET call;
   `429`/`Retry-After` and transient 5xx retried with exponential backoff + jitter
   (tenacity); hard timeouts; upstream 401 → config error surfaced as 503 (never the key).
6. **Background incremental sync** (FR-18): APScheduler job (default every 30 min,
   last 48 h per station) keeps recent data warm so request paths rarely fetch.
7. **Logging** (FR-19): structured logs with request IDs, upstream timings, cache
   hit/miss, sync summaries; JSON formatter switchable via env; secrets filtered.

## Alternatives rejected

- *Always-forward proxy + write-through*: violates "avoid overloading the source API".
- *Full pre-load of all history at startup*: long cold start, hammers upstream in one
  burst, unnecessary for typical queries.
- *Postgres*: challenge says SQLite; swap path documented in the report (SQLAlchemy
  makes the engine a config string).

## Consequences

- Under load, P99 latency is bounded by SQLite reads (µs–ms), not by AEMET (seconds).
- Single-writer limitation of SQLite is acceptable at this scale and documented with
  the Postgres migration path (NFR-4).
- Operational surface grows (scheduler, TTLs, locks) — paid for with tests:
  cache-hit-makes-no-upstream-call asserted with respx.
