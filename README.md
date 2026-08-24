# AEMET Antarctica Data Service

A meteorological data middleware service for the Spanish Antarctic research
stations — solution to the **GS Inima Development Challenge (Python Web API)**.

It retrieves 10-minute observation series (temperature, pressure, wind speed)
from the [AEMET OpenData API](https://opendata.aemet.es/centrodedescargas/inicio)
for the *Juan Carlos I* and *Gabriel de Castilla* stations, and exposes them
through a clean REST API with timezone/DST-correct aggregation, a SQLite
cache that protects the upstream service, and a TypeScript frontend for quick
exploration.

> **Status: work in progress** — full documentation (setup, API reference,
> DST behaviour, architecture) is being finalised. See `docs/` for the
> requirements specification and architecture decision records.
