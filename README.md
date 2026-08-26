# AEMET Antarctica Data Service

[![CI](https://github.com/Xocket/aemet-antarctica-api/actions/workflows/ci.yml/badge.svg)](https://github.com/Xocket/aemet-antarctica-api/actions/workflows/ci.yml)
[![Python 3.12](https://img.shields.io/badge/python-3.12-blue.svg)](https://www.python.org/downloads/release/python-3120/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![Coverage](https://img.shields.io/badge/coverage-91%25-brightgreen.svg)](backend/tests)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Weather data for the two Spanish Antarctic research stations (**Gabriel de Castilla** and **Juan Carlos I**), read from AEMET OpenData, cached in SQLite, and shown in a web app with tables, charts and a wind-energy panel.

> **Try it live:** <https://aemet.dbostan.com>, nothing to install, no API key needed.

---

## How to run the project

### Option A: Live instance

Open <https://aemet.dbostan.com>. The app runs the exact code from this repository, with one full day of real sample data for both stations (1 March 2026) and live AEMET data on demand. Every push to `main` runs CI, then a watcher on the server rebuilds and restarts the containers within about four minutes (with automatic rollback if the health check fails).

### Option B: Docker (recommended for local development)

Run these commands from the project root after cloning. You need Docker installed.

```bash
git clone https://github.com/Xocket/aemet-antarctica-api.git
cd aemet-antarctica-api
cp .env.example .env        # paste your AEMET_API_KEY
docker compose up --build
```

- Web app: <http://localhost:3000> · API docs: <http://localhost:8000/api/docs> · Health: <http://localhost:8000/healthz>

The database lives in a Docker volume named `aemet_data`. It stays between runs, so a restarted stack keeps its cache. To start completely fresh, stop the stack and delete the volume: `docker compose down -v`, then `docker compose up --build`. The repository itself contains no data.

### Option C: Python + Node (terminal)

Run these from the project root after cloning. You need **Python 3.12 with [`uv`](https://docs.astral.sh/uv/)** and **Node.js 20+ with npm**. The `.env` file lives in `backend/`, and both the backend and the frontend start from inside their own folders. You can also start the backend from the root, it finds the key either way.

```bash
# backend (port 8000) - run from the project root
cd backend && uv sync && cp ../.env.example .env && uv run uvicorn app.main:app --reload --port 8000
# frontend (port 5173), in a second terminal - also from the project root
cd frontend && npm install && npm run dev
```

**Get an API key first (Options B and C):** register at <https://opendata.aemet.es/centrodedescargas/inicio> with a personal email address (AEMET blocks corporate ones).

---

## What it does

- **API** for temperature, pressure and wind speed, 10-minute granularity, raw or aggregated (hourly / daily / monthly), times in Europe/Madrid with the correct DST offset.
- **Cache** in SQLite: cache-first reads, single-flight merging, token-bucket rate limiting, batched upserts, WAL mode. Cache stats are public (stations list); the log tail and the cache clear are admin tools, protected by a token on the public instance and open locally.
- **Web app**: table (sortable, paginated, CSV/JSON download), timeseries charts, wind-energy feasibility panel, polar station map, streaming progress for long queries.

## API reference

One main endpoint:

```bash
curl "http://localhost:8000/api/v1/observations?station=juan_carlos_i&start=2024-01-10T00:00:00&end=2024-01-11T00:00:00&aggregation=hourly&types=temperature&types=speed"
```

| Parameter | Meaning | Values |
|---|---|---|
| `station` | The station. | `juan_carlos_i`, `gabriel_de_castilla` |
| `start`, `end` | Window, naive datetime. | `YYYY-MM-DDTHH:MM:SS` |
| `tz` | Time zone of `start`/`end`. | IANA name or offset, e.g. `Europe/Berlin`, `+02:00`. Default `UTC` |
| `aggregation` | Group the data. | `none`, `hourly`, `daily`, `monthly` |
| `types` | Metrics to return (repeat). | `temperature`, `pressure`, `speed`. Empty = all |
| `format` | Output format. | `json`, `csv` |
| `limit`, `offset` | Pagination. | Default limit `100000` |

Output times always carry the explicit Madrid offset (`+01:00` winter, `+02:00` summer). Long windows stream over SSE (`/observations/stream`) with live progress.

## Configuration

All settings live in `.env` (see [`.env.example`](.env.example)).

| Variable | Default | Meaning |
|---|---|---|
| `AEMET_API_KEY` | none | Your AEMET API key. Required. |
| `DATABASE_URL` | `sqlite+aiosqlite:///./data/aemet.db` | Local database location. |
| `CACHE_TTL_HISTORICAL_HOURS` / `CACHE_TTL_RECENT_MINUTES` | `24` / `15` | Cache freshness for old and recent data. |
| `RATE_LIMIT_CAPACITY` / `RATE_LIMIT_RATE_PER_SECOND` | `5` / `0.5` | Limit for AEMET calls. |
| `SCHEDULER_ENABLED` / `SCHEDULER_INTERVAL_MINUTES` | `true` / `30` | Background refresh of recent windows. |
| `ADMIN_SYNC_TOKEN` | none | Bearer token for `/admin/*`. Leave empty to open them. |

## Data availability

The stations are manned only during the **austral summer campaign (about November to March)**. Queries over winter may legitimately return zero rows (some years have data all year, most do not). Use a campaign period for your first test.

## Troubleshooting

| Problem | Fix |
|---|---|
| `503` "Service not configured" | Add `AEMET_API_KEY` to `.env` and restart. |
| `503` "Upstream configuration error" | The key was rejected. Get one with a personal email. |
| Empty data for recent dates | Austral winter, the station is closed. Query a campaign period. |
| First query is slow | Cold cache, the upstream is rate-limited. The next query for the same window is instant. |
| Frontend cannot reach the API | Start the backend first, or check `CORS_ORIGINS`. |

## Project documents

- [Challenge compliance checklist](docs/COMPLIANCE.md) (every requirement mapped, all 32 marked done)
- [Requirements and traceability matrix](docs/REQUIREMENTS.md)
- [Architecture Decision Records](docs/adr/)
- [Technical report (PDF)](report.pdf)

This project was developed as an AI-assisted pair-programming exercise, as allowed by the challenge brief; the method and division of work are described in Section 1 of the technical report. Licensed under [MIT](LICENSE).