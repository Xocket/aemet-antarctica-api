# Challenge Compliance Checklist

Every requirement of the GS Inima Development Challenge (`DevelopmentChallenge_-_PythonWebAPI_FULL.md`)
and of the accompanying email, mapped to its implementation, tests and documentation.

- [Requirement IDs and full traceability matrix](REQUIREMENTS.md)
- [Technical report (PDF)](../report.pdf)

---

## Part 1 — Core weather API

| # | Requirement (challenge) | Implementation | Evidence |
|---|---|---|---|
| 1 | Web service in FastAPI or Flask | FastAPI application factory | `backend/app/main.py`, [ADR-0001](adr/0001-fastapi-over-flask-node.md) |
| 2 | Use the endpoint `/api/antartida/datos/fechaini/{ini}/fechafin/{fin}/estacion/{id}` | Two-step HATEOAS client | `backend/app/aemet/client.py`, `tests/unit/test_client.py` |
| 3 | API key via environment variable | `AEMET_API_KEY` (SecretStr, never logged) | `backend/app/core/config.py`, `.env.example`, `tests/unit/test_config.py` |
| 4 | `start` parameter, format `YYYY-MM-DDTHH:MM:SS` | Strict naive-datetime parser (422 otherwise) | `backend/app/api/v1/schemas.py`, `tests/integration/test_api.py` |
| 5 | `end` parameter, same format | Same parser; `end > start` enforced | `backend/app/api/v1/schemas.py` |
| 6 | Optional location: IANA zone (`Europe/Berlin`) **or** offset (`+02:00`) | `tz` parameter accepts both forms, default UTC | `backend/app/domain/timezones.py`, [ADR-0002](adr/0002-timezone-dst-semantics.md) |
| 7 | Exactly two stations: Gabriel de Castilla, Juan Carlos I | Challenge-exact labels, official AEMET ids (89070/89064), radiometric variants excluded | `backend/app/domain/stations.py`, `tests/integration/test_api.py` |
| 8 | Aggregation: None, Hourly, Daily, Monthly; day/month in station timezone | `pandas.resample` behind a typed interface, generic DST-correct engine | `backend/app/domain/aggregation.py`, [ADR-0003](adr/0003-aggregation-strategy.md) |
| 9 | Data types: temperature, pressure, speed; 0–3 selected, 0 = all | `Metric` enum + dedup validation | `backend/app/domain/models.py`, `backend/app/api/v1/schemas.py` |
| 10 | 10-minute granularity | Raw series passed through unmodified | `backend/app/aemet/parser.py` |
| 11 | Output aggregated per selection | Arithmetic mean per bucket with sample `count` | `backend/app/domain/aggregation.py` |
| 12 | Not aggregated when `None` | Aggregation bypass path (tested) | `backend/app/domain/aggregation.py`, `tests/unit/test_aggregation.py` |
| 13 | Field mapping: `nombre→Station`, `fhora→Datetime`, `temp→Temperature (ºC)`, `pres→Pressure (hpa)`, `vel→Speed (m/s)` | Parser + response rows, units in UI/docs | `backend/app/aemet/parser.py`, `backend/app/api/v1/schemas.py` |
| 14 | Output datetimes in CET/CEST (Europe/Madrid) **with** offset | `render_madrid`: ISO-8601 with explicit `+01:00`/`+02:00` | `backend/app/domain/timezones.py`, [ADR-0002](adr/0002-timezone-dst-semantics.md) |
| 15 | Confirm DST behaviour | 15 dedicated tests: spring-forward gap, fall-back overlap, 2020–2030 sweep, DST-aware bucketing | `backend/tests/unit/test_dst.py`, README §DST |
| 16 | Appropriate tests | 126 backend + 31 frontend, enforced in CI | `backend/tests/`, CI workflow |
| 17 | Code in a Git repository | Public GitHub repository, CI badge green | <https://github.com/Xocket/aemet-antarctica-api> |

## Part 2 — Trader scale & source protection

| # | Requirement (challenge) | Implementation | Evidence |
|---|---|---|---|
| 18 | Store read data in SQLite | SQLAlchemy async + aiosqlite, `measurements` table | `backend/app/db/`, [ADR-0004](adr/0004-persistence-and-source-protection.md) |
| 19 | DB best practices | WAL, `busy_timeout`, FKs ON, batched idempotent upserts in transactions, natural key + indexes, Alembic migrations | `backend/app/db/database.py`, `backend/app/db/repository.py`, `backend/migrations/` |
| 20 | Proper logging for troubleshooting | Structured (text/JSON), request IDs, cache HIT/MISS, ring buffer + `/admin/logs` | `backend/app/core/logging.py`, `backend/app/core/logbuffer.py`, `backend/app/api/v1/admin.py` |

## Part 3 — Frontend

| # | Requirement (challenge) | Implementation | Evidence |
|---|---|---|---|
| 21 | Query the data in a table | Sortable, paginated, unit-aware data table | `frontend/src/components/DataTable.tsx` |
| 22 | …and a chart | Small-multiples timeseries + combined overlay | `frontend/src/components/MetricCharts.tsx` |
| 23 | Supporting endpoints | `/stations`, `/observations/summary`, `/admin/sync`, `/admin/logs`, SSE `/observations/stream` | `backend/app/api/v1/` |
| 24 | TypeScript | Strict TS everywhere (`noImplicitAny`, `strictNullChecks`), `tsc` in CI | `frontend/tsconfig.json`, CI workflow |

## Evaluator focus points ("Important Tips")

| # | Focus | Where it is addressed |
|---|---|---|
| 25 | Proper use of common Python packages | FastAPI, Pydantic, httpx, tenacity, pandas, SQLAlchemy, Alembic, APScheduler, stdlib `zoneinfo` — pinned in `backend/pyproject.toml` + `uv.lock` |
| 26 | Potential scalability | Cache-first reads, single-flight, token-bucket, window chunking; station expansion and load tiers documented in the report (§10) | 
| 27 | Testing practices | Unit + integration + frontend, mocked upstream (respx), fake clocks, real fixture |
| 28 | Maintainability, readability, clarity | Strict layering, small modules, docstrings, lint/type gates |
| 29 | Ease of refactoring | Real seams at every boundary (Protocols); ADRs record the reasoning |
| 30 | Clear README instructions | Two run options (Docker / terminal), troubleshooting, data-availability notes — plain language |
| 31 | Frontend usability (bonus) | Themes, IANA timezone combobox, wind-energy panel, polar map, streaming progress, CSV/JSON download |
| 32 | Unimplemented items pointed out in README/TODOs | Known-limitations section (report §10) + README |

## Email delivery constraints

| # | Constraint (email) | Status |
|---|---|---|
| CON-1 | Deliverable in English | All code, docs, report, commits in English |
| CON-2 | Link to the repository | Public repo with CI badge |
| CON-3 | Reply on the same email thread | Handled at delivery time |
| CON-4 | Justify every decision, document well | 8 ADRs + this checklist + report |
| CON-5 | AI assistance allowed and encouraged | Transparently documented (report §1) |
| CON-6 | Nominal deadline: 1 week | Delivered in ~2 working days |
| CON-7 | Stack flexible (Node.js allowed) | Python/FastAPI chosen and justified (ADR-0001) |

---

*Maintained alongside `REQUIREMENTS.md` (FR/NFR/CON/AMB traceability).*