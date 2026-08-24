# ADR-0005: Public API surface and error model

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

Part 1 needs a data endpoint with many parameters (FR-4..FR-9); Part 3 explicitly
allows supporting endpoints (FR-21); evaluators value usability and clarity.

## Decision

Versioned, resource-oriented JSON API under `/api/v1`, fully described by the
auto-generated OpenAPI schema:

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/observations` | Main query: `station`, `start`, `end`, `tz`, `aggregation`, `types` (repeatable), `format=json\|csv` |
| `GET /api/v1/stations` | Station catalogue + coverage/last-sync status (frontend bootstraps from this) |
| `GET /api/v1/observations/summary` | Row counts, metric availability, min/max instants for a query (chart metadata) |
| `POST /api/v1/admin/sync` | Operator-triggered refresh (bearer token, optional) |
| `GET /healthz`, `GET /readyz` | Liveness / readiness (ready = DB reachable) |

Design points:

- **Query parameters, not path-encoded datetimes** — readable, cache-friendly URLs;
  station is a friendly slug (`juan_carlos_i` / `gabriel_de_castilla`) per FR-6.
- `types` is a repeatable multi-value parameter (`types=temperature&types=speed`).
- **Envelope**: `{"meta": {station, range, tz, aggregation, quality…}, "data": [...]}`
  so metadata (coverage, cache hit, sample counts) travels with the rows.
- **CSV**: same endpoint via `format=csv` (Content-Disposition attachment) so the
  frontend's "Download" button is one link — no second code path.
- **Errors**: uniform RFC-7807-ish body `{type, title, detail, request_id}`; 422 for
  validation (Pydantic), 503 for upstream unavailability, 500 guarded; 404 unused for
  empty data (empty is a valid answer: `data: []` + meta explains).
- Pagination of raw 10-min series: `limit`/`offset` with sane caps (default 10 000
  rows; aggregation rows are naturally small).

## Alternatives rejected

- *Path-datetime design mirroring AEMET* (`/observations/{start}/{end}/…`): noisy URLs,
  awkward optional params, no benefit over query strings for our own API.
- *Two separate CSV endpoints*: duplicated semantics.

## Consequences

- One schema documents everything (Swagger UI screenshot in README).
- Envelope + meta makes debugging trader complaints trivial (request_id everywhere).
- Additive versioning (`/api/v1`) leaves room for a v2 without breaking consumers.
