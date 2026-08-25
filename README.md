# AEMET Antarctica Data Service

[![CI](https://github.com/Xocket/aemet-antarctica-api/actions/workflows/ci.yml/badge.svg)](https://github.com/Xocket/aemet-antarctica-api/actions/workflows/ci.yml)
[![Python 3.12](https://img.shields.io/badge/python-3.12-blue.svg)](https://www.python.org/downloads/release/python-3120/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A weather data service for the two Spanish Antarctic research stations, **Gabriel de Castilla** and **Juan Carlos I**.

The service reads weather data from the free AEMET OpenData API. It stores the data in a local database. It protects the AEMET API from repeated requests. It also has a web app to see the data in a table and in charts.

This project is the solution to the **GS Inima Development Challenge (Python Web API)**.

**Engineering quality.** The code is clean, optimized and easy to maintain:

- **Clean.** Strict layering, mypy strict, ruff clean, small modules, no secrets.
- **Optimized.** Cache-first reads, single-flight merging, rate limiting, WAL mode, batched upserts. Verified live in Docker: a 37-row AEMET fetch, then an instant cache hit.
- **Maintainable.** Every seam is a real boundary, 8 ADRs justify every choice, 126 backend + 31 frontend tests as a safety net.

Every challenge requirement is mapped to its implementation in [docs/COMPLIANCE.md](docs/COMPLIANCE.md), with the full traceability matrix in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

---

## What the service does

### Part 1: Weather data API

- The API gives data for temperature, pressure and wind speed.
- Data comes every 10 minutes.
- You can get raw data, or data grouped by hour, day or month.
- All dates use the time zone Europe/Madrid, with the correct summer and winter offset.
- You can download the data as JSON or CSV.

### Part 2: Cache and source protection

- The service stores all fetched data in SQLite.
- A second request for the same period does not call AEMET again. It uses the cache.
- Many parallel requests for the same period cause only one AEMET call.
- The service limits its own speed when it talks to AEMET.
- A background job refreshes the most recent data every 30 minutes.
- The design supports adding more stations and more load. The path is in Section 10 of the technical report.

### Part 3: Web app

- A web app to query, plot and download the data.
- Charts for the three weather values.
- A map of the stations.
- A wind energy panel that computes power density from the measured data.
- Light and dark themes.

### Service layout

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

## How to run the project

Three ways to run the project:

- **Live instance** (Option A): already running, nothing to install.
- **Docker** (Option B): the full stack in containers.
- **Python 3.12 and Node.js 20+** (Option C): each part in a terminal.

Options B and C need a free AEMET API key. The live instance already has one.

**Get the key first (Options B and C).** Go to <https://opendata.aemet.es/centrodedescargas/inicio> and register. Use a **personal** email address. AEMET blocks corporate email addresses.

### Option A: Live instance

Open <https://aemet.dbostan.com>. The web app is already running, with both stations, sample data and live AEMET data on demand. No setup, no API key.

The live instance runs the exact code from this repository. It ships with a full day of real sample data for both stations (1 March 2026), so the first query is instant, and every other window is fetched from AEMET and cached. The admin endpoints are protected by a token.

#### How updates reach the live instance

Every push to `main` runs the CI pipeline (tests, type checks, lint) on GitHub. A watcher on the server checks the repository every two minutes, and when a new commit arrives it pulls the code, rebuilds the backend and frontend containers and restarts them. The backend must pass its health check, otherwise the server rolls back to the previous commit and rebuilds. The whole cycle takes about four minutes from push to live site.

### Option B: Docker (recommended for local development)

1. Clone the repository.

   ```bash
   git clone https://github.com/Xocket/aemet-antarctica-api.git
   cd aemet-antarctica-api
   ```

2. Set your API key.

   ```bash
   cp .env.example .env
   ```

   Open the `.env` file. Paste your key next to `AEMET_API_KEY=`.

3. Start the services.

   ```bash
   docker compose up --build
   ```

4. Open the web app.

   - Web app: <http://localhost:3000>
   - API docs (Swagger): <http://localhost:8000/api/docs>
   - Health check: <http://localhost:8000/healthz>

The database is stored in a Docker volume. Your data stays after a restart. Use `docker compose down -v` to delete the database.

### Option C: Run without Docker (terminal)

First install the tools:

- Python 3.12 and [`uv`](https://docs.astral.sh/uv/): `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"` (Windows) or `curl -LsSf https://astral.sh/uv/install.sh | sh` (Linux/macOS)
- Node.js 20+ with npm

#### 1. Start the backend

```bash
cd backend
uv sync
cp ../.env.example .env        # paste your AEMET_API_KEY into .env
uv run uvicorn app.main:app --reload --port 8000
```

Optional: run the tests first.

```bash
uv run pytest --cov=app
```

#### 2. Start the frontend

Open a second terminal.

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173> in your browser.

---

## How to use the service

The API has one main endpoint.

```bash
curl "http://localhost:8000/api/v1/observations?station=juan_carlos_i&start=2024-01-10T00:00:00&end=2024-01-11T00:00:00&aggregation=hourly&types=temperature&types=speed"
```

The response has a `meta` block and a `data` block. The `meta` block tells you if the data came from the cache.

Open <http://localhost:8000/api/docs> to try the API in the browser.

### Main query parameters

| Parameter | Meaning | Values |
|---|---|---|
| `station` | The station. | `juan_carlos_i` or `gabriel_de_castilla` |
| `start`, `end` | Start and end time. | `YYYY-MM-DDTHH:MM:SS` |
| `tz` | Time zone of the start and end times. | IANA name or offset, for example `Europe/Berlin` or `+02:00`. Default: `UTC` |
| `aggregation` | Group the data. | `none`, `hourly`, `daily`, `monthly` |
| `types` | The weather values to return. Repeat for each one. | `temperature`, `pressure`, `speed`. Empty = all three |
| `format` | The output format. | `json` or `csv` |
| `limit`, `offset` | Pagination. | Default limit: `100000` |

Output times always use **Europe/Madrid** with the summer (`+02:00`) or winter (`+01:00`) offset.

---

## Configuration

All settings live in `.env`. See [`.env.example`](.env.example) for the full list.

| Variable | Default | Meaning |
|---|---|---|
| `AEMET_API_KEY` | none | Your AEMET API key. Required. |
| `AEMET_BASE_URL` | `https://opendata.aemet.es/opendata/api` | The AEMET API address. |
| `DATABASE_URL` | `sqlite+aiosqlite:///./data/aemet.db` | The local database location. |
| `CACHE_TTL_HISTORICAL_HOURS` | `24` | Hours that old data stays cached. |
| `CACHE_TTL_RECENT_MINUTES` | `15` | Minutes that recent data stays cached. |
| `SCHEDULER_ENABLED` | `true` | Turn the background refresh on or off. |
| `SCHEDULER_INTERVAL_MINUTES` | `30` | How often the background refresh runs. |
| `RATE_LIMIT_CAPACITY` / `RATE_LIMIT_RATE_PER_SECOND` | `5` / `0.5` | Limit for AEMET calls. |
| `CORS_ORIGINS` | dev origins | Origins that may call the API. |
| `ADMIN_SYNC_TOKEN` | none | Optional token for the admin endpoints. |
| `LOG_LEVEL` / `LOG_FORMAT` | `INFO` / `text` | Logging level and format (`text` or `json`). |

---

## Data availability

The Antarctic stations are manned only during the **austral summer campaign, about November to March**. Outside this period, AEMET has almost no data.

A query for a winter period that returns an empty list is correct behaviour, not an error. Use a campaign season range for your first test:

```bash
curl "http://localhost:8000/api/v1/observations?station=juan_carlos_i&start=2024-01-10T00:00:00&end=2024-01-11T00:00:00"
```

---

## Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| `503`: "Service not configured" | No `AEMET_API_KEY` in `.env`. | Add the key and restart the service. |
| `503`: "Upstream configuration error" | AEMET rejected the key. | Get a key with a personal email address. |
| Empty data for recent dates | Austral winter. The station is closed. | Query a campaign season range. |
| The first query is slow | Cold cache. The service must fetch from AEMET (limited to ~0.5 calls per second). | Wait. The next query for the same period is fast. |
| `422` validation error | Wrong date format, station or range. | Use the formats from the table above. |
| Frontend cannot reach the API | Backend is not running, or wrong `CORS_ORIGINS`. | Start the backend on port 8000 first. |
| Port already in use | Another program uses port 8000 or 3000. | Stop it or change the ports. |

---

## Project documents

- [Challenge compliance checklist](docs/COMPLIANCE.md)
- [Requirements and traceability matrix](docs/REQUIREMENTS.md)
- [Architecture Decision Records](docs/adr/)
- [Technical report (PDF)](report.pdf)
- [Geographic map documentation](docs/geographic-map.md)

### AI assistance

This project was developed as an AI-assisted pair-programming exercise. The challenge brief allows and encourages this. The full tool chain, the method and the division of work are described in **Section 1 of the technical report**.

### License

[MIT](LICENSE)
