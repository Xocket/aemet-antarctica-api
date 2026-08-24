"""Live probe for the AEMET Antarctica endpoint.

Development/diagnostic utility: calls the real two-step HATEOAS flow for a
few windows and prints the raw response shapes. Also persists a small raw
fixture used by the offline test-suite.

Usage::

    uv run python scripts/probe_api.py [--save]

Requires ``AEMET_API_KEY`` in the environment or ``backend/.env``.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from app.core.config import get_settings

FIXTURE_PATH = Path("tests/fixtures/aemet_raw_sample.json")


def _aemet_dt(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SUTC")


async def _resolve(
    http: httpx.AsyncClient, base: str, key: str, station: str, start: datetime, end: datetime
) -> dict[str, object]:
    path = (
        f"/antartida/datos/fechaini/{_aemet_dt(start)}/fechafin/{_aemet_dt(end)}/estacion/{station}"
    )
    response = await http.get(path, params={"api_key": key})
    print(f"[{station}] {start:%Y-%m-%d}..{end:%Y-%m-%d} resolution HTTP {response.status_code}")
    resolution: dict[str, object] = response.json()
    estado = resolution.get("estado")
    print(f"    estado={estado} datos={'yes' if resolution.get('datos') else 'no'}")
    return resolution


async def _download(http: httpx.AsyncClient, datos_url: str) -> list[dict[str, object]] | None:
    for attempt in range(5):
        response = await http.get(datos_url)
        if response.status_code == 200:
            payload = response.json()
            if isinstance(payload, list):
                return payload
        print(f"    datos attempt {attempt + 1}: HTTP {response.status_code}, retrying...")
        await asyncio.sleep(2.0)
    return None


async def main() -> dict[str, list[dict[str, object]]]:
    settings = get_settings()
    key = settings.aemet_api_key.get_secret_value()
    if not key:
        print("AEMET_API_KEY is not set — cannot probe.", file=sys.stderr)
        return 1

    now = datetime.now(UTC)
    windows: list[tuple[str, datetime, datetime]] = [
        ("89064", now - timedelta(days=7), now),  # recent (Antarctic winter)
        ("89064", datetime(2026, 2, 10, tzinfo=UTC), datetime(2026, 2, 17, tzinfo=UTC)),
        ("89070", datetime(2026, 2, 10, tzinfo=UTC), datetime(2026, 2, 17, tzinfo=UTC)),
        ("89064", datetime(2026, 3, 1, tzinfo=UTC), datetime(2026, 3, 8, tzinfo=UTC)),
        ("89070", datetime(2026, 3, 1, tzinfo=UTC), datetime(2026, 3, 8, tzinfo=UTC)),
    ]

    collected: dict[str, list[dict[str, object]]] = {}
    async with httpx.AsyncClient(
        base_url=settings.aemet_base_url, timeout=30.0, follow_redirects=True
    ) as http:
        for station, start, end in windows:
            resolution = await _resolve(http, settings.aemet_base_url, key, station, start, end)
            datos_url = resolution.get("datos")
            if not isinstance(datos_url, str) or not datos_url:
                print("    -> empty window")
                continue
            records = await _download(http, datos_url)
            if records is None:
                print("    -> datos never materialised")
                continue
            print(f"    -> {len(records)} records")
            for record in records[:3]:
                print(f"      {json.dumps(record, ensure_ascii=False)}")
            collected[station] = records
    return collected


def _save_fixture(collected: dict[str, list[dict[str, object]]]) -> None:
    """Trim each window to one day of samples and persist for offline tests."""
    trimmed = {station: records[:144] for station, records in collected.items()}
    FIXTURE_PATH.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE_PATH.write_text(json.dumps(trimmed, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"fixture saved -> {FIXTURE_PATH}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--save", action="store_true", help="persist a raw fixture for tests")
    result = asyncio.run(main())
    if parser.parse_args().save and result:
        _save_fixture(result)
