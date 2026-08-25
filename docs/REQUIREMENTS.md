# Requirements Specification — AEMET Antarctica Data Service

> Formal extraction and analysis of the GS Inima *Development Challenge — Python Web API*,
> Part 1 (core API), Part 2 (persistence & source protection), Part 3 (frontend),
> plus delivery constraints from the accompanying email and evaluator guidance
> ("Important Tips"). Every implemented requirement carries a stable ID used
> throughout the code, tests, ADRs and the technical report.

Requirement IDs: **FR-x** functional, **NFR-x** non-functional, **CON-x** delivery constraints,
**AMB-x** ambiguities with their resolved interpretation.

---

## 1. Scope and context

The Analytical team of GS Inima's Business Development department is assessing a wind
farm in Antarctica and needs historical weather data from AEMET (Spanish Meteorological
Agency). AEMET exposes a free REST API (OpenData). We build an intermediate web service
that the team (and, in Part 2, other internal consumers) can query conveniently.

Source endpoint (verified):

```
GET https://opendata.aemet.es/opendata/api/antartida/datos/fechaini/{fechaIniStr}/fechafin/{fechaFinStr}/estacion/{identificacion}?api_key={key}
```

- `{fechaIniStr}` / `{fechaFinStr}` format: `YYYY-MM-DDTHH:MM:SSUTC` (literal `UTC` suffix).
- Two-step HATEOAS response: first call returns `{"datos": <url>, "metadatos": <url>}`;
  the actual JSON array of measurements is fetched from `datos`.
- Stations (official `xml/antartida.xml`): `89064` — Juan Carlos I (meteorological),
  `89070` — Gabriel de Castilla (meteorological). Radiometric variants excluded.
- Source granularity: 10-minute samples.

---

## 2. Part 1 — Functional requirements

### FR-1 Web service framework
The service **shall** be a web API built with FastAPI or Flask.
→ Decision: FastAPI (ADR-0001).

### FR-2 Source endpoint usage
The service **shall** retrieve data through the AEMET
`/api/antartida/datos/fechaini/{...}/fechafin/{...}/estacion/{...}` endpoint and **shall**
follow the two-step HATEOAS resolution (query → `datos` URL → download).

### FR-3 API key handling
The AEMET API key **shall** be provided via environment variable. It **shall never** be
hard-coded, logged, or committed.
→ `AEMET_API_KEY`; validation at startup (fail fast with clear message if absent).

### FR-4 Query parameters — time range
The user **shall** specify:
- `start`: datetime, format `YYYY-MM-DDTHH:MM:SS` (naive).
- `end`: datetime, same format; `end > start` (validation error otherwise).
- Maximum span guard: reject ranges whose fetch would explode (e.g. > 5 years per request)
  with an explicit 422 and explanatory message (documented; extensible).

### FR-5 Query parameters — location / timezone of inputs
Optional parameter `tz` indicating the timezone **in which `start`/`end` are expressed**.
Accepted forms:
- IANA zone name, e.g. `Europe/Berlin` (case-insensitive lookup, invalid → 422 with list hint), or
- fixed offset, e.g. `+02:00` / `-03:30` (±HH:MM).
Default when omitted: `UTC`.
→ Rationale: the challenge offers either mechanism; we accept both. (ADR-0002)

### FR-6 Query parameters — station
Exactly two selectable stations:
- `juan_carlos_i` → AEMET id `89064` ("Meteo Station Juan Carlos I")
- `gabriel_de_castilla` → AEMET id `89070` ("Meteo Station Gabriel de Castilla")
Any other value → 422. Station names expose both friendly label and AEMET id in responses.

### FR-7 Query parameters — time aggregation
`aggregation ∈ {none, hourly, daily, monthly}`:
- `none` → output raw 10-minute series.
- `hourly` / `daily` / `monthly` → output one row per bucket with the **mean** of each
  selected metric over the bucket's samples.
- Daily and monthly bucketing **shall** be computed in the **station's timezone**
  (both Antarctic stations: `UTC`, no DST — see AMB-3).
- Partial buckets (range boundaries falling inside a bucket) are included; sample
  `count` per bucket is reported so consumers can filter.

### FR-8 Query parameters — data types
`types ⊆ {temperature, pressure, speed}`, 0–3 items:
- 0 items (omitted) → return **all three**.
- Duplicates → deduplicated. Unknown type → 422.

### FR-9 Field mapping
Output dataset fields (source → output):

| AEMET field | Output field | Meaning | Unit |
|---|---|---|---|
| `nombre` | `station` | Station name | — |
| `fhora` | `datetime` | Measurement instant | ISO-8601, `Europe/Madrid`, with offset |
| `temp` | `temperature` | Temperature | °C |
| `pres` | `pressure` | Pressure | hPa |
| `vel` | `speed` | Wind speed | m/s |

Missing/unparseable source values become `null` (never dropped silently; counted
per fetched window and reported in response `meta.malformed_source_records`).
Non-numeric sentinels (e.g. `""`) treated as missing.

### FR-10 Output datetime contract
Every output `datetime` **shall** be rendered in **Europe/Madrid (CET/CEST)** and
**shall include the UTC offset** (e.g. `2024-03-31T04:10:00+02:00`), including across
DST transitions.

### FR-11 DST behaviour confirmation
The service's DST behaviour **shall** be explicitly confirmed by automated tests:
- spring-forward gap (Madrid, last Sunday of March, 02:00→03:00 local),
- fall-back overlap (last Sunday of October, 03:00→02:00 local),
- offset correctness `+01:00` (winter) / `+02:00` (summer) across a transition window,
- bucket attribution around transitions for daily aggregation.
→ `tests/unit/test_dst.py`; README §"Time zones & DST".

### FR-12 Tests
Appropriate automated tests **shall** be provided (unit + integration at minimum),
even if not exhaustive. Live-API tests are opt-in and excluded from CI default run.

### FR-13 Version control
Code **shall** live in a Git repository (see CON-1 for hosting).

---

## 3. Part 2 — Functional requirements (scaling scenario)

Context: thousands of internal requests; source updates only a few times per day;
service is business-critical (trader intraday operations) → high availability in
business hours, minimal upstream load.

### FR-14 Persistence
Measurements read from AEMET **shall** be stored in **SQLite** to avoid re-hitting the
source. Best practices **shall** be followed:
- schema with natural key `(station_id, datetime_utc)` + rowid;
- batched idempotent upserts (INSERT … ON CONFLICT DO UPDATE) inside transactions;
- WAL journal mode, `busy_timeout`, foreign keys ON;
- parametrized statements only (no string interpolation);
- indexes supporting the main query path `(station_id, datetime_utc)`;
- lightweight migrations (Alembic) with a single reviewed initial revision.

### FR-15 Cache-first read path & staleness control
Reads **shall** be served from SQLite when coverage is satisfied. Because the source
publishes only a few times per day, cached data is served while "fresh enough"
(configurable TTL, default e.g. 6h for closed historical windows; shorter, e.g. 15 min,
for windows touching "now"). Stale-or-missing windows trigger synchronisation.

### FR-16 Stampede protection (single-flight)
Concurrent requests for the same `(station, window)` **shall** be coalesced: one
upstream fetch, all waiters share the result (asyncio per-key locks).

### FR-17 Upstream rate protection
Outbound calls **shall** pass a token-bucket limiter (default ≈ sustainable for AEMET
free tier) **and** honour `429`/`Retry-After` with exponential backoff + jitter;
timeouts and transient 5xx retried (bounded); upstream 401 surfaced as configuration
error (503 to caller, no key leakage).

### FR-18 Background incremental sync
A scheduled job **shall** incrementally refresh recent data (default: every 30 min,
window = last 48 h) so frequent consumers get fresh data without per-request fetches.
Manual trigger endpoint provided for operators (`POST /api/v1/admin/sync`, guarded by
a simple bearer token env var; off by default in demo profile).

### FR-19 Logging
Proper logging for troubleshooting **shall** be included: structured (JSON option),
request IDs, upstream call/resolution timings, sync summaries, cache hit/miss ratios,
SQLite operation counters. No secrets in logs ever.

---

## 4. Part 3 — Frontend requirements

### FR-20 Data exploration UI
A frontend **shall** allow querying the data in a **table** and a **chart**:
- filters: station, start/end (datetime-local inputs), tz, aggregation, types;
- results table: sortable, paginated (client-side), unit-aware columns;
- line chart of selected metrics over time (multi-series, timezone axis labels);
- loading/error/empty states; CSV download button reusing the API's CSV endpoint.

### FR-21 Supporting endpoints
The backend **may** expose additional endpoints for the frontend (they are part of the
design): `GET /api/v1/stations`, `GET /api/v1/observations/summary`, `GET /healthz`,
`GET /readyz`.

### FR-22 Frontend constraints
No framework restriction from the challenge; evaluated on concepts, code organization
and **use of TypeScript**. → React + Vite + TS strict (ADR-0006).

---

## 5. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 | Language: everything (code, comments, docs, commit messages) in English. |
| NFR-2 | Maintainability: typed Python (mypy strict), lint-clean (ruff), modular layers (api / domain / aemet / db / sync). |
| NFR-3 | Testability: unit + integration; HTTP layer tested via ASGI transport; upstream mocked (respx); ≥85% backend coverage target. |
| NFR-4 | Scalability path: stateless API + swappable storage interface; sync engine isolated; horizontal scale notes in report (single-writer SQLite → Postgres swap rationale). |
| NFR-5 | Readability: consistent naming, docstrings on public APIs, small modules. |
| NFR-6 | Refactor-friendliness: interfaces (`Protocol`s) at boundaries (upstream client, repository, aggregator). |
| NFR-7 | Operability: `/healthz`, `/readyz`, structured logs, config via env with `.env.example`. |
| NFR-8 | Security: API key only in env; no key in logs/errors; CORS restricted to frontend origin (configurable). |
| NFR-9 | Reproducibility: pinned deps (lockfiles), Docker, one-command local run (`docker compose up`). |
| NFR-10 | Documentation: README quickstart (<5 min to first data), examples, DST explainer; ADRs; LaTeX report. |

---

## 6. Delivery constraints (email, 2026-08-19)

| ID | Constraint |
|---|---|
| CON-1 | Deliverable **in English**. |
| CON-2 | Ideally a **link to the repository** with the code. |
| CON-3 | Sent **as a reply to the same email thread**. |
| CON-4 | **Justify every decision** and **document the project very well**. |
| CON-5 | AI assistance is explicitly allowed and encouraged → acknowledged transparently in README/report. |
| CON-6 | Deadline: 1 week nominal (we target ~2 days; honest about it). |
| CON-7 | Tech stack is flexible (Node.js offered) → we stay with Python/FastAPI; justification in ADR-0001. |

---

## 7. Ambiguity register (interpretations & rationale)

| ID | Ambiguity | Resolution |
|---|---|---|
| AMB-1 | "Location … should indicate the location of the datetimes you passed" | `tz` qualifies **the input datetimes' timezone**, not the output. Output tz is fixed by FR-10. |
| AMB-2 | Output "CET/CEST … include the time zone offset" | Render ISO-8601 with explicit `+01:00`/`+02:00` (Europe/Madrid). UTC would technically include offset `+00:00` but fails the CET/CEST wording. |
| AMB-3 | "daily/monthly aggregation requires considering the time zone location of the meteo station" | Stations are in Antarctica (no DST; AEMET publishes UTC). Buckets computed in station tz = `UTC` by default, configurable per station (`STATION_TZ`), verified against live data (P7). |
| AMB-4 | Which mean for aggregation (arithmetic, min/max)? | Arithmetic mean (most natural for temp/pres/wind-speed averaging over intervals); reported with sample counts; min/max left as documented extension. |
| AMB-5 | `fhora` timezone of the source | Assumed UTC (AEMET convention, "UTC" literal in endpoint). Verified in P7 live test; parser centralizes the assumption (`SOURCE_TZ`). |
| AMB-6 | Station selection values ("two possible selections") | Expose friendly slugs mapped to official ids `89064`/`89070`; radiometric stations excluded. |
| AMB-7 | "thousands of requests" — do we need auth? | Internal service per challenge; no auth required, but rate-limit notes + bearer-guarded admin sync included. Documented as production consideration. |
| AMB-8 | Range limits | None stated; we impose a generous guard (5 years) to protect both upstream and SQLite, documented + overridable. |

---

## 8. Traceability matrix (maintained; final version in report)

| Req | Implementation | Tests | Docs |
|---|---|---|---|
| FR-1 | `backend/app/main.py` | — | ADR-0001 |
| FR-2 | `backend/app/aemet/client.py` | `tests/unit/test_client.py` | README |
| FR-3 | `backend/app/core/config.py` | `tests/unit/test_config.py` | README, NFR-8 |
| FR-4/5 | `backend/app/api/v1/observations.py`, `domain/timezones.py` | `tests/unit/test_timezones.py`, `tests/integration/test_api.py` | ADR-0002 |
| FR-6 | `domain/stations.py` | `tests/unit/test_stations.py` | README |
| FR-7 | `domain/aggregation.py` | `tests/unit/test_aggregation.py` | ADR-0003 |
| FR-8/9 | `aemet/parser.py`, `api/v1/schemas.py` | `tests/unit/test_parser.py` | README |
| FR-10/11 | `domain/timezones.py` | `tests/unit/test_dst.py` | README §DST, report |
| FR-12 | `tests/**` | CI | ADR-0007 |
| FR-13 | repo itself | CI | CON-2 |
| FR-14 | `db/*` | `tests/unit/test_repository.py` | ADR-0004 |
| FR-15/16 | `sync/service.py` | `tests/unit/test_sync_service.py` | ADR-0004 |
| FR-17 | `aemet/client.py`, `core/ratelimit.py` | `tests/unit/test_ratelimit.py` | ADR-0004 |
| FR-18 | `sync/scheduler.py` | `tests/unit/test_scheduler.py` | ADR-0004 |
| FR-19 | `core/logging.py` | `test_logbuffer.py` | README |
| FR-20/21 | `frontend/*`, `api/v1/*` | vitest | ADR-0006 |
| FR-22 | `frontend/*` | `npm run build` | ADR-0006 |
| CON-1..7 | repo-wide | CI | docs/COMPLIANCE.md |

---

## 9. Out of scope (documented, not silently dropped)

- Authentication/authorization for end users (internal tool; noted as future work).
- Horizontal multi-instance SQLite write coordination (single-writer documented;
  Postgres migration path described in report).
- Min/max/percentile aggregations (interface ready, mean implemented).
- Deployment to a public cloud URL (compose-provided local run; screenshots in README).
