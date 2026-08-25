# AEMET Antarctica Data Service

[![CI](https://github.com/Xocket/aemet-antarctica-api/actions/workflows/ci.yml/badge.svg)](https://github.com/Xocket/aemet-antarctica-api/actions/workflows/ci.yml)
[![Python 3.12](https://img.shields.io/badge/python-3.12-blue.svg)](https://www.python.org/downloads/release/python-3120/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![Coverage](https://img.shields.io/badge/coverage-90%25-brightgreen.svg)](https://github.com/Xocket/aemet-antarctica-api)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A high-availability meteorological middleware service and exploration frontend for the Spanish Antarctic research stations (**Gabriel de Castilla** and **Juan Carlos I**), built as the solution to the **GS Inima Development Challenge (Python Web API)**.

The service retrieves 10-minute observation timeseries (temperature, atmospheric pressure, wind speed) from the [AEMET OpenData API](https://opendata.aemet.es/centrodedescargas/inicio), normalizes time across Daylight Saving Time (DST) boundaries into **Europe/Madrid (CET/CEST)**, protects the upstream source with an **idempotent SQLite cache, single-flight stampede protection, and background sync**, and provides a responsive **TypeScript/React exploration SPA** for analysts and energy traders.

---

## Table of Contents

- [Key Highlights](#key-highlights)
- [Architecture & Design](#architecture--design)
- [Quickstart (< 3 minutes)](#quickstart--3-minutes)
  - [Option A: Docker Compose (Recommended)](#option-a-docker-compose-recommended)
  - [Option B: Local Development](#option-b-local-development)
- [Data Availability & Campaign Season](#data-availability--campaign-season)
- [Troubleshooting](#troubleshooting)
- [Time Zone & Daylight Saving Time (DST) Deep Dive](#time-zone--daylight-saving-time-dst-deep-dive)
- [API Reference](#api-reference)
- [Data Persistence & Source Protection (Part 2)](#data-persistence--source-protection-part-2)
- [Frontend Exploration UI (Part 3)](#frontend-exploration-ui-part-3)
- [Testing & Quality Gates](#testing--quality-gates)
- [Architecture Decision Records (ADRs)](#architecture-decision-records-adrs)
- [Environment Configuration](#environment-configuration)
- [AI Assistance & Engineering Rationale](#ai-assistance--engineering-rationale)

---

## Key Highlights

- **Part 1 — Core Weather API**:
  - Validated query endpoint `/api/v1/observations` with strict naive ISO datetime inputs (`YYYY-MM-DDTHH:MM:SS`) and flexible input timezone qualification (`tz=Europe/Berlin` or `tz=+02:00`).
  - Time aggregation engine (`none`, `hourly`, `daily`, `monthly`) computed in the station's time zone (`UTC`) via `pandas.resample` behind a domain protocol.
  - Zero to three metric filters (`temperature`, `pressure`, `speed`), auto-expanding to all when omitted.
  - Output datetimes rendered strictly in **Europe/Madrid** with explicit UTC offset (`+01:00` CET in winter, `+02:00` CEST in summer), preserving monotonicity across DST shifts.
   - CSV download via `format=csv` (`Content-Disposition: attachment`).

- **Part 2 — Trader Scale & Source Protection**:
  - **SQLite with WAL mode** (`sqlite+aiosqlite`), `busy_timeout=5000ms`, `foreign_keys=ON`, and natural composite primary key `(station_id, datetime_utc)` with indexed lookup.
  - **Cache-first read path**: queries are served in sub-milliseconds from SQLite if coverage is satisfied; stale or missing sub-windows trigger delta synchronisation.
  - **Single-Flight Coalescing**: concurrent requests for identical `(station, window)` share a single upstream fetch via `asyncio` per-key locks, completely eliminating cache stampedes.
  - **Token-Bucket Rate Limiter & Upstream Etiquette**: outbound AEMET calls are bounded by rate limiting, `tenacity` exponential backoff with jitter on 429/5xx, and safe 503 error envelopes preventing API key leakage.
  - **Background Refresh**: APScheduler periodic sync (default: every 30 minutes, last 48h) keeping recent intraday data warm.
  - **Structured Logging & Tracing**: `X-Request-ID` propagation, JSON formatting option, upstream duration measurements, and cache HIT/MISS tracking.

- **Part 3 — TypeScript Exploration UI**:
  - Modern React 18 + Vite SPA written in **strict TypeScript** (`noImplicitAny`, `strictNullChecks`).
  - **TanStack Query (v5)** for resilient server state management, caching, and retries.
  - **TanStack Table (v8)** sortable, unit-aware, paginated data grid.
  - **Recharts** interactive multi-series line chart with tooltips and responsive viewport resizing.
  - Live Cache State badge (`HIT` / `MISS`), malformed record warnings, and 1-click CSV download.

---

## Architecture & Design

```mermaid
flowchart TD
    subgraph Clients["Consumers & UI"]
        Browser["React 18 TypeScript SPA<br/>(:3000 / :5173)"]
        Traders["Trader Automation / Python SDK<br/>(:8000)"]
    end

    subgraph Middleware["FastAPI Middleware Service (:8000)"]
        Router["API Layer (/api/v1)<br/>• /observations<br/>• /stations<br/>• /summary<br/>• /admin/sync"]
        ObsService["Observations Service<br/>(Cache Coordinator)"]
        SingleFlight["Single-Flight Locks<br/>(Stampede Protection)"]
        TzEngine["Timezone & Aggregation Engine<br/>• UTC Normalisation<br/>• Station-aware Resampling<br/>• Madrid CET/CEST Offset Renderer"]
        Scheduler["APScheduler Daemon<br/>(Incremental 30m Refresh)"]
        
        subgraph Storage["Persistence Layer"]
            Repo["Observations Repository<br/>(SQLAlchemy 2 Async + Alembic)"]
            SQLite[("SQLite DB (WAL Mode)<br/>• measurements<br/>• sync_windows")]
        end

        subgraph Upstream["AEMET Adapter"]
            RateLimiter["Token-Bucket Limiter<br/>+ Tenacity Backoff"]
            AemetClient["AEMET REST Client<br/>(2-Step HATEOAS Resolver)"]
        end
    end

    subgraph External["AEMET OpenData API"]
        AemetAPI["opendata.aemet.es<br/>/antartida/datos/..."]
    end

    Browser --> Router
    Traders --> Router
    Router --> ObsService
    ObsService --> Repo
    Repo <--> SQLite
    ObsService --> SingleFlight
    SingleFlight --> RateLimiter
    RateLimiter --> AemetClient
    AemetClient <--> AemetAPI
    Scheduler --> ObsService
    ObsService --> TzEngine
```

---

## Quickstart (< 3 minutes)

### Option A: Docker Compose (Recommended)

Requires [Docker Desktop](https://www.docker.com/) / Docker Compose.

1. **Clone the repository**:
   ```bash
   git clone https://github.com/Xocket/aemet-antarctica-api.git
   cd aemet-antarctica-api
   ```

2. **Configure your AEMET API key**:
   ```bash
   cp .env.example .env
   # Open .env and set your AEMET_API_KEY (obtained free from https://opendata.aemet.es/centrodedescargas/inicio)
   ```

3. **Start backend and frontend services**:
   ```bash
   docker compose up --build
   ```

4. **Access the application**:
   - **Frontend UI**: [http://localhost:3000](http://localhost:3000)
   - **Interactive API Docs (Swagger UI)**: [http://localhost:8000/api/docs](http://localhost:8000/api/docs)
   - **OpenAPI Schema**: [http://localhost:8000/api/openapi.json](http://localhost:8000/api/openapi.json)
   - **Health Check**: [http://localhost:8000/healthz](http://localhost:8000/healthz)

> The nginx container also proxies `/api/*` to the backend, so
> <http://localhost:3000/api/docs> works too — one origin for everything.
> SQLite data persists across restarts in the `aemet_data` volume;
> `docker compose down -v` removes it.

---

### Option B: Local Development

#### Prerequisites
- **Python 3.12** with [`uv`](https://docs.astral.sh/uv/) installed: `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"` (Windows) or `curl -LsSf https://astral.sh/uv/install.sh | sh` (Linux/macOS)
- **Node.js 20+** with `npm`

#### 1. Backend Setup

```bash
cd backend
# Install dependencies & create isolated virtual environment
uv sync

# Create .env from template
cp ../.env.example .env
# Edit .env and paste your AEMET_API_KEY

# Run tests and verify 90%+ coverage
uv run pytest --cov=app --cov-report=term-missing

# Start the FastAPI dev server with auto-reload (port 8000)
uv run uvicorn app.main:app --reload --port 8000
```

#### 2. Frontend Setup

```bash
cd ../frontend
# Install dependencies
npm install

# Run unit and component test suite
npm test

# Start the Vite development server (port 5173 with proxy to backend)
npm run dev
```

Visit [http://localhost:5173](http://localhost:5173) in your browser.

---

## Data Availability & Campaign Season

The two Antarctic stations are **manned only during the austral summer campaign
(roughly November–March)**. AEMET publishes almost no observations outside
that window, so a query for a mid-winter range (e.g. June–August) returning an
**empty dataset is correct behaviour, not a bug**. The service caches empty
windows too, so repeated "no data" queries never re-hit AEMET.

When trying the API for the first time, prefer a known-active range, for
example:

```bash
curl "http://localhost:8000/api/v1/observations?station=juan_carlos_i&start=2024-01-10T00:00:00&end=2024-01-11T00:00:00"
```

The frontend's date picker offers one-click *campaign season* presets
(All Year / Summer / Winter campaign) for exactly this reason.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `503` with `"Service not configured"` | `AEMET_API_KEY` missing at startup | Set it in `.env` (or the Docker env file) and restart the service. |
| `503` with `"Upstream configuration error"` | AEMET rejected the API key | Get a key with a **personal** email address (corporate domains are blocked by AEMET). |
| Empty `data` for a recent range | Austral winter — the station is unmanned | Query a campaign-season range (see above); this is cached as absence. |
| Query takes a long time the first time | Cold cache — the window must be fetched from AEMET (rate-limited at ~0.5 req/s) | Wait; subsequent queries for the same window are sub-millisecond cache hits. |
| `422` validation errors | Wrong datetime format / bad station / inverted range | The error envelope lists the expected format (`YYYY-MM-DDTHH:MM:SS`, naive; use `tz` to qualify). |
| Frontend on :5173 can't reach the API | Backend not running / CORS origin mismatch | Start the backend on :8000 first; check `CORS_ORIGINS` if using a non-standard origin. |
| Ports already in use | Another process holds :8000/:3000 | Stop it, or run with different ports and update `CORS_ORIGINS` / the Vite proxy accordingly. |

---

## Time Zone & Daylight Saving Time (DST) Deep Dive

Handling timezones correctly is one of the most critical aspects of this system:

```
User Input (naive + tz parameter)
  │  e.g., "2024-03-31T01:00:00", tz="Europe/Berlin"
  ▼
UTC Internal Instant
  │  e.g., 2024-03-31 00:00:00 UTC (Stored & indexed in SQLite as UTC)
  ▼
Station-Local Bucketing (Antarctica: UTC, no DST)
  │  Daily/Monthly buckets resampled using station timezone boundaries
  ▼
Output Europe/Madrid CET/CEST with Explicit Offset
     e.g., "2024-03-31T01:00:00+01:00" (before 02:00 jump)
     e.g., "2024-03-31T03:00:00+02:00" (after 02:00 jump to CEST)
```

### Key Semantics (ADR-0002)

1. **Input Timestamps (`start` and `end`)**:
   - Expressed as naive strings `YYYY-MM-DDTHH:MM:SS`.
   - The optional `tz` query parameter specifies the timezone of **the input datetimes**. Accepts IANA identifiers (e.g. `Europe/Berlin`, `UTC`, `America/New_York`) or fixed offsets (`+02:00`, `-03:00`). Defaults to `UTC` when omitted.
2. **Internal Normalisation**:
   - All database records, sync windows, and internal computations are stored in pure **UTC**.
3. **Aggregation Bucketing**:
   - The AEMET Antarctic stations (*Juan Carlos I* and *Gabriel de Castilla*) operate in **UTC** (Antarctica does not observe Spanish DST). Daily and monthly boundaries are computed relative to station time (`UTC`) via `pandas.resample`.
4. **Output Datetimes**:
   - Every returned `datetime` is rendered in **Europe/Madrid** and strictly includes the UTC offset (e.g., `+01:00` for CET, `+02:00` for CEST).

### Concrete DST Transition Verification

The test suite in [`backend/tests/unit/test_dst.py`](backend/tests/unit/test_dst.py) rigorously asserts system behaviour across DST transitions:

- **Spring-Forward (March 31, 2024)**:
  - At 02:00 UTC+1 (01:00 UTC), clocks in Madrid skip forward to 03:00 UTC+2.
  - `00:50:00 UTC` is rendered as `2024-03-31T01:50:00+01:00` (CET).
  - `01:00:00 UTC` is rendered as `2024-03-31T03:00:00+02:00` (CEST).
  - No 02:xx times exist in the output dataset.
- **Fall-Back (October 27, 2024)**:
  - At 03:00 UTC+2 (01:00 UTC), clocks in Madrid jump back to 02:00 UTC+1.
  - `00:50:00 UTC` is rendered as `2024-10-27T02:50:00+02:00` (offset `+02:00`).
  - `01:10:00 UTC` is rendered as `2024-10-27T02:10:00+01:00` (offset `+01:00`).
  - Datetimes remain unambiguous and strictly monotonic because the offset is explicitly declared on every record.

---

## API Reference

### 1. `GET /api/v1/observations`
Primary endpoint to query 10-minute timeseries or aggregated weather metrics.

#### Query Parameters

| Parameter | Type | Required | Default | Description |
|---|---|---|---|---|
| `station` | string | **Yes** | — | Station slug (`juan_carlos_i` or `gabriel_de_castilla`) or AEMET ID (`89064`, `89070`). |
| `start` | string | **Yes** | — | Start datetime (`YYYY-MM-DDTHH:MM:SS`, naive). |
| `end` | string | **Yes** | — | End datetime (`YYYY-MM-DDTHH:MM:SS`, naive). Must be $> \text{start}$. |
| `tz` | string | No | `UTC` | Timezone of `start`/`end` (e.g. `Europe/Berlin`, `+02:00`). |
| `aggregation` | enum | No | `none` | Aggregation mode: `none`, `hourly`, `daily`, `monthly`. |
| `types` | string | No | `[]` (all) | Repeatable metric filter: `temperature`, `pressure`, `speed`. |
| `format` | enum | No | `json` | Output format: `json` or `csv`. |
| `limit` | integer | No | `100000` | Pagination limit ($1 \le \text{limit} \le 100000$). |
| `offset` | integer | No | `0` | Pagination offset. |

#### Example Request

```bash
curl -X GET "http://localhost:8000/api/v1/observations?station=juan_carlos_i&start=2026-02-10T00:00:00&end=2026-02-11T00:00:00&tz=UTC&aggregation=hourly&types=temperature&types=speed" \
  -H "Accept: application/json"
```

#### Example Response (`application/json`)

```json
{
  "meta": {
    "station": "juan_carlos_i",
    "station_label": "Meteo Station Juan Carlos I",
    "station_aemet_id": "89064",
    "start_utc": "2026-02-10T00:00:00+00:00",
    "end_utc": "2026-02-11T00:00:00+00:00",
    "input_timezone": "UTC",
    "output_timezone": "Europe/Madrid",
    "aggregation": "hourly",
    "types": [
      "speed",
      "temperature"
    ],
    "count": 24,
    "limit": 100000,
    "offset": 0,
    "malformed_source_records": 0,
    "cache": {
      "hit": true,
      "fetched_at_utc": "2026-08-24T17:15:00+00:00"
    }
  },
  "data": [
    {
      "datetime": "2026-02-10T01:00:00+01:00",
      "count": 6,
      "temperature": -1.35,
      "speed": 8.5
    },
    {
      "datetime": "2026-02-10T02:00:00+01:00",
      "count": 6,
      "temperature": -1.12,
      "speed": 8.62
    }
  ]
}
```

---

### 2. `GET /api/v1/stations`
Returns the catalogue of available Antarctic meteorological stations and their latest sync status.

```json
{
  "stations": [
    {
      "slug": "juan_carlos_i",
      "aemet_id": "89064",
      "label": "Meteo Station Juan Carlos I",
      "tz": "UTC",
      "status": {
        "last_sync_utc": "2026-08-24T16:30:00+00:00",
        "last_window_utc": ["2026-08-22T16:30:00+00:00", "2026-08-24T16:30:00+00:00"]
      }
    },
    {
      "slug": "gabriel_de_castilla",
      "aemet_id": "89070",
      "label": "Meteo Station Gabriel de Castilla",
      "tz": "UTC",
      "status": {
        "last_sync_utc": "2026-08-24T16:30:00+00:00",
        "last_window_utc": ["2026-08-22T16:30:00+00:00", "2026-08-24T16:30:00+00:00"]
      }
    }
  ]
}
```

---

### 3. `GET /api/v1/observations/summary`
Returns metric statistics, counts, and available timestamps for chart bounds and data exploration.

```bash
curl "http://localhost:8000/api/v1/observations/summary?station=juan_carlos_i&start=2026-02-01T00:00:00&end=2026-02-28T00:00:00"
```

---

### 4. `POST /api/v1/admin/sync`
Manually triggers an incremental background sync of recent station observations (optional bearer token protection via `ADMIN_SYNC_TOKEN`).

```bash
curl -X POST "http://localhost:8000/api/v1/admin/sync" \
  -H "Authorization: Bearer my-admin-token"
```

---

### 5. `GET /api/v1/observations/stream` — Server-Sent Events (wide windows)
The SSE variant of `/observations`, built for multi-month windows: AEMET rejects ranges beyond one month, so the service splits the window into ≤30-day chunks and streams progress while each chunk travels the ordinary cache-first path:

- `event: progress` → `{days_done, days_total, eta_seconds, elapsed_ms, records_so_far, cache_hit}` — rolling ETA from chunk durations.
- `event: data` → the raw rows of that chunk as they are persisted (**only when `aggregation=none`**; aggregated queries skip the raw firehose).
- `event: done` → the canonical response, identical in shape to `/observations`. Aggregation is computed server-side over the *complete* series, so DST/station-timezone bucketing stays exactly correct.
- `event: error` → terminal failure envelope.

Because every chunk is upserted and bookkept, streaming *warms the cache*; the final read is a pure SQLite hit. The frontend renders this as a full-width reading-progress bar ("Querying day 47 of 90 · ~12s remaining") with rows appearing live in the table.

### 6. `GET /api/v1/admin/logs` — operational log tail
Tails the in-process ring buffer (last 2000 structured records) for quick troubleshooting from the frontend settings drawer:

| Param | Values | Purpose |
|---|---|---|
| `level` | `DEBUG`/`INFO`/`WARNING`/`ERROR` | Minimum level filter |
| `limit` | 1–2000 | Max records returned |
| `format` | `json` / `csv` | CSV triggers a download attachment |

Guarded by the same optional `ADMIN_SYNC_TOKEN` bearer as `/admin/sync`.

---

### 7. Health Probes
- `GET /healthz`: Basic liveness probe (`{"status": "ok"}`).
- `GET /readyz`: Readiness probe checking database connectivity (`{"status": "ready"}`).

---

## Data Persistence & Source Protection (Part 2)

To withstand thousands of requests from internal consumers without overloading AEMET (which publishes new measurements only a few times daily), the service implements a robust persistence architecture:

1. **Storage Engine**:
   - SQLite with Write-Ahead Logging (`PRAGMA journal_mode=WAL`), `PRAGMA busy_timeout=5000`, `PRAGMA foreign_keys=ON`.
   - Table `measurements`: `(station_id, datetime_utc)` composite primary key, `temperature`, `pressure`, `speed`, and `created_at_utc`.
   - Table `sync_windows`: `(station_id, start_utc, end_utc, fetched_at_utc, count)`.
   - Alembic version-controlled migrations in `backend/migrations/`.

2. **Cache-First Read & Staleness Policy**:
   - **Historical Windows** (closed time ranges in the past): Served from cache for up to 24 hours (`CACHE_TTL_HISTORICAL_HOURS=24`).
   - **Recent Windows** (ranges extending into the current day): Re-validated after 15 minutes (`CACHE_TTL_RECENT_MINUTES=15`) to fetch newly published batches.

3. **Single-Flight Stampede Coalescing**:
   - If 100 traders request the same un-cached time window simultaneously, an `asyncio.Lock` ensures only **1** request calls AEMET OpenData. The remaining 99 await the lock and read directly from SQLite once the single fetch completes.

4. **Upstream Rate Limiting**:
   - In-memory Token-Bucket rate limiter enforcing maximum burst capacity and sustained rate limits.
   - Outbound HTTP calls via `httpx` with `tenacity` retries on status codes 429 and 500/502/503/504 with exponential backoff and jitter.

5. **Background Sync Engine**:
   - `APScheduler` worker running in the background every 30 minutes, fetching the last 48 hours for both Antarctic stations.

6. **Upstream Window Chunking (30 days)**:
   - AEMET rejects single queries spanning more than one month ("superior a 1 mes"). `AemetClient.fetch_window` transparently slices wide windows into consecutive ≤30-day chunks, so multi-month/multi-year queries just work.
   - The SSE streaming endpoint composes on top: it fetches chunk by chunk through the same cache-first path, reporting progress as it goes and recording the full span as covered when finished.

---

## Frontend Exploration UI (Part 3)

The exploration SPA is located in `frontend/` and provides a calibrated scientific research experience:

- **Design Tokens & Theme Engine**:
  - Precision scientific instrument aesthetic with genuine **Light and Dark modes** (sun/moon switch in header, persisted in `localStorage`).
  - Strict numeric alignment with tabular figures (`font-variant-numeric: tabular-nums; font-family: var(--font-mono)`).
  - Clear `:focus-visible` keyboard rings and 150ms transitions respecting `prefers-reduced-motion`.
- **Searchable IANA Timezone Combobox**:
  - Replaces free text with `Intl.supportedValuesOf('timeZone')`.
  - Prioritizes a "Suggested" group at top (*Europe/Madrid (Station Output)*, *UTC (Base)*, and *Browser Local Time* with dynamic active offsets) followed by all alphabetical IANA zones.
- **Type Toggle Chips**:
  - Pill-shaped buttons matching input control heights with clear active/inactive visual states and metric accents.
  - Inline reminder (*"No types selected — showing all 3 metrics"*) when 0 types are selected.
- **Slide-Over Settings Drawer**:
  - Slide-over panel accessible from the header gear icon: toggles between 12h/24h time formats, decimal precision (1 or 2 decimals), default stations, and default aggregations without requiring a page reload.
- **Timeseries Small Multiples (Solving Scale Flattening)**:
  - Default: **Small Multiples** (three stacked, synchronized mini-charts for Temperature in °C, Pressure in hPa, and Wind Speed in m/s).
  - Each mini-chart has its own dynamic domain calculation (min/max with padding), ensuring no curve is visually flattened by incompatible scales.
  - Synced cursor/hover crosshair and shared tooltip across all metrics.
  - Optional toggle to switch to Combined Multi-Axis Overlay view.
- **Streaming Query Experience (wide windows)**:
  - Windows longer than ~31 days are fetched through the SSE endpoint: a full-width **reading-progress bar** ("Querying day 47 of 90 · ~12s remaining", shimmer fill) sits between the toolbar and results.
  - Raw rows append **live** to the table while the stream runs (aggregation=none); charts and statistics finalize on completion.
  - Real cancellation — the Cancel button aborts the in-flight request, and already-fetched chunks remain cached so retrying resumes instantly.
- **Wind Energy Feasibility Panel**:
  - Engineering read-out derived per query for the GS Inima Antarctic wind-farm study: mean power density `E[0.5·ρ·v³]` with air density ρ computed from *measured* pressure & temperature via the ideal gas law, max sustained wind, sub-zero exposure %, and gale cut-out risk (>15 m/s).
- **Geographic Station Map Modal**:
  - Real Natural Earth 10m shoreline geometry of the South Shetland archipelago (Livingston, Deception, King George, Robert, Snow, Low), preprocessed to a 9.5 KB GeoJSON and rendered through a d3 polar stereographic projection into a fixed regional viewport.
  - Station markers are projected from exact WGS84 coordinates (never hand-placed); selection shows DMS coordinates (`62°39′47″S 60°23′17″W`); hover tooltips, selected halo/ping, geodesic baseline with haversine distance. See [`docs/geographic-map.md`](docs/geographic-map.md).
- **Operations Log Tail (Settings Drawer)**:
  - Live tail of the service's in-memory ring buffer with minimum-level filter, refresh, and CSV download — troubleshooting without leaving the browser (pairs with `GET /api/v1/admin/logs`).
- **Calibrated Data Table**:
  - **Split Date & Time columns** using `Intl.DateTimeFormat` (respects 12h/24h setting).
  - **Chronological ascending default sort** (earliest timestamps on row 1).
  - Explicit timezone header (`Time (CET)` / `Time (CEST)`), with inline per-row DST offset badges when queries cross DST transitions.
  - Right-aligned numeric columns with tabular monospace figures.
- **GitHub-Style Split Download Button**:
  - Main button triggers instant download; right chevron menu switches between CSV spreadsheet (`.csv`) and JSON envelope (`.json`), updating the button label in place.

---

## Testing & Quality Gates

The project maintains comprehensive test coverage across both Python and TypeScript codebases.

### Backend Test Matrix (126 Tests, 90% Coverage)

| Test Suite | Purpose | Tests |
|---|---|---|
| [`test_aggregation.py`](backend/tests/unit/test_aggregation.py) | Unit tests for hourly, daily, monthly bucketing & sample counts | 11 |
| [`test_dst.py`](backend/tests/unit/test_dst.py) | Spring-forward gap, fall-back overlap, Madrid CET/CEST offset rendering | 15 |
| [`test_client.py`](backend/tests/unit/test_client.py) | AEMET 2-step HATEOAS client, retry backoff, error envelope handling | 11 |
| [`test_parser.py`](backend/tests/unit/test_parser.py) | JSON payload parser, NaN/null coercion, malformed record tracking | 18 |
| [`test_parser_fixture.py`](backend/tests/unit/test_parser_fixture.py) | Real AEMET Antarctic payload fixture verification (8000+ lines) | 3 |
| [`test_ratelimit.py`](backend/tests/unit/test_ratelimit.py) | Token-bucket rate limiter burst and rate enforcement | 5 |
| [`test_repository.py`](backend/tests/unit/test_repository.py) | SQLite transactions, idempotent upserts, sync-window upsert dedupe, coverage checking | 10 |
| [`test_sync_service.py`](backend/tests/unit/test_sync_service.py) | Cache-first read paths, single-flight locking, staleness TTLs, malformed-counter propagation | 10 |
| [`test_logbuffer.py`](backend/tests/unit/test_logbuffer.py) | In-memory ring buffer: level filtering, capacity eviction, snapshots | 6 |
| [`test_migrations.py`](backend/tests/unit/test_migrations.py) | Alembic runner: fresh DB, legacy-volume adoption (stamp + upgrade), idempotent re-runs | 3 |
| [`test_api.py`](backend/tests/integration/test_api.py) | Observations API integration, validation 422s, CSV download, malformed reporting, headers | 19 |
| [`test_summary_admin.py`](backend/tests/integration/test_summary_admin.py) | Stations catalogue, summary endpoint, admin sync POST endpoint, log tail | 7 |
| [`test_stream.py`](backend/tests/integration/test_stream.py) | SSE streaming: ordered progress events, live preview rows, done ≡ /observations | 5 |
| [`test_health.py`](backend/tests/unit/test_health.py) | Liveness (`/healthz`) and Readiness (`/readyz`) probes | 3 |

### Frontend Test Matrix (31 Tests across 8 Suites)

| Test Suite | Purpose | Tests |
|---|---|---|
| [`formatters.test.ts`](frontend/src/utils/formatters.test.ts) | Centralized formatting tests: metric precision, 12h/24h dates, DST detection, DMS coordinates | 11 |
| [`client.test.ts`](frontend/src/api/client.test.ts) | Canonical query string generation, type filtering, CSV path builder | 3 |
| [`useObservationsStream.test.tsx`](frontend/src/pages/useObservationsStream.test.tsx) | SSE consumption: progress/data/done ordering, short-window fallback, real cancellation, error surfacing | 4 |
| [`PolarMap.test.tsx`](frontend/src/components/PolarMap.test.tsx) | Real-coordinate projection verification, orientation, station selection | 3 |
| [`AnalysisToolbar.test.tsx`](frontend/src/components/AnalysisToolbar.test.tsx) | Station modules, date range picker wiring, channel chips, fetch dispatching | 5 |
| [`TelemetrySummaryStrip.test.tsx`](frontend/src/components/TelemetrySummaryStrip.test.tsx) | Stat pills, cache HIT/MISS state, traceability disclosure, malformed warnings | 1 |
| [`DataTable.test.tsx`](frontend/src/components/DataTable.test.tsx) | Split Date and Time column rendering, tabular figures, unit labels | 2 |
| [`ExplorerPage.test.tsx`](frontend/src/pages/ExplorerPage.test.tsx) | Full page integration: arming query, chart + table rendering, error alerts | 2 |

### Running Quality Gates

```bash
# Backend Quality Checks
make lint         # ruff check .
make format       # ruff format .
make typecheck    # mypy --strict
make coverage     # pytest with coverage report

# Frontend Quality Checks
make lint-web     # eslint .
make test-web     # vitest run
make build-web    # tsc -b && vite build
```

---

## Architecture Decision Records (ADRs)

Key architectural decisions are documented in detail under [`docs/adr/`](docs/adr/):

- [ADR-0001: Backend Framework — FastAPI over Flask / Node.js](docs/adr/0001-fastapi-over-flask-node.md)
- [ADR-0002: Time Zone & DST Semantics (UTC Normalisation + Europe/Madrid Output)](docs/adr/0002-timezone-dst-semantics.md)
- [ADR-0003: Aggregation Strategy — Pandas Resampling Behind Domain Protocol](docs/adr/0003-aggregation-strategy.md)
- [ADR-0004: Persistence & Source Protection (SQLite WAL, Single-Flight, TTL)](docs/adr/0004-persistence-and-source-protection.md)
- [ADR-0005: Public API Surface, Envelopes & Uniform Error Model](docs/adr/0005-api-surface-and-error-model.md)
- [ADR-0006: Frontend Stack — Vite + React 18 + Strict TypeScript](docs/adr/0006-frontend-stack.md)
- [ADR-0007: Tooling, Quality Gates & CI Configuration](docs/adr/0007-tooling-ci.md)
- [ADR-0008: Streaming Query Endpoint — SSE Progress over Chunked Cache-First Fetches](docs/adr/0008-streaming-query-endpoint.md)

---

## Environment Configuration

All settings are configured via environment variables or a `.env` file (see [`.env.example`](.env.example)):

| Variable | Default | Description |
|---|---|---|
| `AEMET_API_KEY` | `""` | AEMET OpenData API Key. Required for live fetches. |
| `AEMET_BASE_URL` | `https://opendata.aemet.es/opendata/api` | Base URL of AEMET OpenData endpoint. |
| `AEMET_SOURCE_TZ` | `UTC` | Timezone of source `fhora` timestamps. |
| `DATABASE_URL` | `sqlite+aiosqlite:///./data/aemet.db` | SQLAlchemy async SQLite database connection string. |
| `CACHE_TTL_HISTORICAL_HOURS` | `24` | Hours to serve closed historical windows without upstream re-sync. |
| `CACHE_TTL_RECENT_MINUTES` | `15` | Minutes to serve windows touching "now" before re-sync. |
| `RATE_LIMIT_CAPACITY` | `5` | Maximum token burst capacity for AEMET calls. |
| `RATE_LIMIT_RATE_PER_SECOND` | `0.5` | Sustained requests per second allowed outbound. |
| `SCHEDULER_ENABLED` | `true` | Enables periodic background refresh job. |
| `SCHEDULER_INTERVAL_MINUTES` | `30` | Interval between background refresh executions. |
| `SCHEDULER_RECENT_WINDOW_HOURS`| `48` | Time horizon refreshed by background sync. |
| `CORS_ORIGINS` | `http://localhost:5173,...` | Allowed CORS origins for browser clients. |
| `ADMIN_SYNC_TOKEN` | `""` | Optional secret guarding `POST /api/v1/admin/sync`. |
| `LOG_LEVEL` | `INFO` | Logging level (`DEBUG`, `INFO`, `WARNING`, `ERROR`). |
| `LOG_FORMAT` | `text` | Log format: `text` or structured `json`. |

---

## AI Assistance & Engineering Rationale

In full alignment with the recruiter instructions (*"Puedes apoyarte en IA (lo promovemos) para que te ayude en su desarrollo. Justifica toda decisión y documenta muy bien el proyecto"*):

- **AI Pair Programming**: AI coding tools were utilized to accelerate boilerplate generation, explore AEMET OpenData response schemas, implement comprehensive timezone edge-case fixtures, and format documentation.
- **Architectural Ownership**: All core architectural decisions—such as opting for FastAPI and React/TS, implementing SQLite WAL with single-flight stampede protection, isolating domain aggregation from HTTP layers, and enforcing explicit Europe/Madrid offset rendering—were deliberately designed, reasoned, and documented across eight formal Architecture Decision Records (ADRs).
- **Quality Assurance**: Every line of code, test case, migration, and configuration is covered by rigorous automated tests (126 backend tests with 90% coverage and 31 frontend component tests), strict static analysis (`ruff`, `mypy --strict`, `eslint`, `tsc`), and reproducible containerization.
