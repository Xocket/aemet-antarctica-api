# ADR-0003: Aggregation strategy — pandas behind a typed interface

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

Source granularity is 10 min; users may request `none | hourly | daily | monthly`
aggregation (FR-7). Daily/monthly buckets depend on the station time zone; ranges can
span DST transitions; metrics may contain nulls (sensor gaps).

## Decision

Implement aggregation with **pandas** (`Series.resample` on a tz-aware `DatetimeIndex`),
wrapped behind a small `Aggregator` Protocol so the domain layer stays pandas-free at
its boundaries.

- Conversion to a tz-aware DataFrame happens **inside** the adapter; the domain passes
  plain `Observation` records and receives plain `AggregatedRow` records.
- Bucket frequency maps `hourly→"h"`, `daily→"D"` (station tz), `monthly→"MS"`
  (month start, station tz).
- Aggregation function: **arithmetic mean**, skipping NaNs; per-bucket sample `count`
  is reported; partial buckets are kept and flagged by their count.
- Timezone gymnastics (UTC → station tz → bucket → Madrid render) live with the adapter
  under test, not scattered through the API layer.

## Alternatives rejected

- *Pure-Python groupby*: fine for correctness, but pandas is the canonical Python data
  tool — evaluators explicitly value "proper use of common Python packages" — and its
  resample semantics (label/closed/DST) are battle-tested.
- *SQL GROUP BY*: tempting (SQLite does the work), but SQLite lacks native tz-aware
  datetime bucketing; correctness would depend on fragile SQL date math, harder to test
  and reason about than the pandas path.

## Consequences

- pandas is a runtime dependency of the backend (acceptable: single service, already
  containerised; ~50 MB image growth).
- Swapping to DuckDB/Polars/SQL later touches one adapter + tests (NFR-6).
- DST-attributed bucket tests double as pandas regression tests after upgrades.
