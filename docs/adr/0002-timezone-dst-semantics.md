# ADR-0002: Time zone & DST semantics

- **Status:** Accepted
- **Date:** 2026-08-24
- **Deciders:** Daniel Bostan

## Context

The challenge's time handling is the subtlest part:

- inputs are naive datetimes `YYYY-MM-DDTHH:MM:SS`;
- an optional *location* (IANA zone) **or** a fixed offset (e.g. `+02:00`) qualifies
  "the datetimes you passed" (FR-5, AMB-1);
- daily/monthly aggregation must consider the **station's** time zone (FR-7, AMB-3);
- output datetimes must be **CET/CEST (Europe/Madrid) including the offset** (FR-10);
- DST behaviour must be explicitly confirmed (FR-11).

## Decision

A single, explicit pipeline, implemented once in `domain/timezones.py`:

```
input (naive, tz param) ──▶ aware ──▶ UTC ──▶ store/bucket ──▶ Europe/Madrid (+hh:mm) out
```

1. **Input**: parse `start`/`end` as naive; attach `tz` (IANA *or* `±HH:MM`); default `UTC`.
   Invalid zone → 422. Ambiguous/nonexistent local times (possible for IANA zones with
   DST) are resolved with `fold=0` semantics and documented.
2. **Normalisation**: all internal instants and storage are **UTC** (AEMET publishes
   UTC; `SOURCE_TZ` centralises the assumption — verified in live test P7).
3. **Aggregation buckets**: computed in the **station's zone** — both Antarctic
   stations are effectively UTC (no DST in Antarctica); per-station config anyway.
   Hourly buckets are tz-invariant; daily/monthly use the station zone's boundaries.
4. **Output**: every `datetime` rendered in `Europe/Madrid` with explicit ISO-8601
   offset (`+01:00` winter, `+02:00` summer) — never a naive string, never implicit UTC.
5. **stdlib `zoneinfo`** (no third-party tz libs); transition dates come from the IANA
   database shipped with Python.

## Alternatives rejected

- *Bucket in Madrid time*: contradicts the spec (station tz required for day/month).
- *Output in UTC with `+00:00`*: fails "CET/CEST … e.g. +02:00" wording (AMB-2).
- `pytz`: legacy; `zoneinfo` is the modern stdlib answer.

## Consequences

- DST correctness is testable: dedicated suite for spring-forward/fall-back in Madrid
  output, input-zone gaps/overlaps, and bucket attribution near transitions (FR-11).
- Docstrings + README carry a worked DST example so evaluators can verify in 30 seconds.
