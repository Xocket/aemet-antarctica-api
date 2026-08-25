"""AEMET OpenData client (FR-2, FR-3, FR-17; ADR-0004).

Implements the two-step HATEOAS flow of the Antarctica endpoint:

1. ``GET {base}/antartida/datos/fechaini/{ini}/fechafin/{fin}/estacion/{id}?api_key=…``
   returns ``{"datos": <url>, "metadatos": <url>, "estado": <int>}``.
2. The actual JSON array is downloaded from the ``datos`` URL — which AEMET
   materialises *asynchronously*, so a transient 404/5xx on step 2 must be
   retried (observed in practice; the official webapp polls for it).

Retries: exponential backoff with jitter, honouring ``Retry-After`` on 429,
bounded attempts, via tenacity. All requests pass the shared token bucket.
The API key is a query parameter only and never logged.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import httpx
from tenacity import (
    AsyncRetrying,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential_jitter,
)

from app.aemet.parser import ParseResult, parse_many
from app.core.config import Settings
from app.core.ratelimit import TokenBucket
from app.domain.models import Observation  # noqa: F401 (re-exported convenience)
from app.domain.stations import Station

logger = logging.getLogger(__name__)

_MAX_RETRY_AFTER_SECONDS = 60.0
_MAX_ATTEMPTS = 8


class AemetError(Exception):
    """Base class for AEMET client failures."""


class AemetAuthError(AemetError):
    """Upstream rejected the API key (HTTP 401/403 or estado 401)."""


class AemetClientError(AemetError):
    """Non-retryable upstream client error (unexpected 4xx)."""


class AemetRetryableError(AemetError):
    """Transient upstream failure worth retrying."""

    def __init__(self, message: str, retry_after: float | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class AemetUnavailableError(AemetError):
    """Upstream still failing after all retry attempts were exhausted."""


class _WaitRetryAfterOrExponential(wait_exponential_jitter):
    """Wait strategy: prefer the server's ``Retry-After``, else backoff."""

    def __call__(self, retry_state: Any) -> float:
        outcome = retry_state.outcome
        if outcome is not None and outcome.failed:
            exc = outcome.exception()
            if isinstance(exc, AemetRetryableError) and exc.retry_after is not None:
                return exc.retry_after
        return super().__call__(retry_state)


def _format_aemet_datetime(dt: datetime) -> str:
    """Render a UTC instant in AEMET's path format ``YYYY-MM-DDTHH:MM:SSUTC``."""
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SUTC")


def _parse_retry_after(response: httpx.Response) -> float | None:
    """Parse ``Retry-After`` as delay seconds (HTTP-date form is capped)."""
    value = response.headers.get("Retry-After")
    if value is None:
        return None
    try:
        return min(max(float(value), 0.0), _MAX_RETRY_AFTER_SECONDS)
    except ValueError:
        return _MAX_RETRY_AFTER_SECONDS


_MAX_CHUNK_DAYS = 30


class AemetClient:
    """Thin async adapter for the AEMET OpenData Antarctica endpoint."""

    def __init__(
        self,
        settings: Settings,
        *,
        http: httpx.AsyncClient | None = None,
        limiter: TokenBucket | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self._settings = settings
        self._key = settings.aemet_api_key.get_secret_value()
        self._source_tz = ZoneInfo(settings.aemet_source_tz)
        self._http = http
        self._limiter = limiter
        self._sleep = sleep
        # Global cool-down after any HTTP 429: retries and later chunks must
        # not pile back onto the same upstream limit before it lifts.
        self._cooldown_until = 0.0

    async def _wait_cooldown(self) -> None:
        """Wait out a 429 cool-down, if one is active."""
        remaining = self._cooldown_until - time.monotonic()
        if remaining > 0:
            await self._sleep(remaining)

    @classmethod
    def build(cls, settings: Settings) -> AemetClient:
        """Create a client with its own HTTP session and rate limiter."""
        limiter = TokenBucket(
            capacity=settings.rate_limit_capacity,
            rate_per_second=settings.rate_limit_rate_per_second,
        )
        http = httpx.AsyncClient(
            base_url=settings.aemet_base_url,
            timeout=settings.aemet_timeout_seconds,
            follow_redirects=True,
        )
        return cls(settings, http=http, limiter=limiter)

    async def aclose(self) -> None:
        """Close the underlying HTTP session (owned sessions only)."""
        if self._http is not None:
            await self._http.aclose()

    async def fetch_window(
        self, station: Station, start_utc: datetime, end_utc: datetime
    ) -> ParseResult:
        """Fetch and parse all observations in ``[start_utc, end_utc]``.

        AEMET OpenData limits single queries to at most 1 month (30 days).
        Wide windows are automatically sliced into consecutive <= 30-day chunks.
        """
        all_observations = []
        total_malformed = 0

        current_start = start_utc
        while current_start < end_utc:
            current_end = min(current_start + timedelta(days=_MAX_CHUNK_DAYS), end_utc)
            raw = await self._fetch_raw(station.aemet_id, current_start, current_end)
            result = parse_many(raw, station, self._source_tz)
            all_observations.extend(result.observations)
            total_malformed += result.malformed
            current_start = current_end

        logger.info(
            "aemet.window.fetched",
            extra={
                "station": station.slug,
                "start": start_utc.isoformat(),
                "end": end_utc.isoformat(),
                "parsed": len(all_observations),
                "malformed": total_malformed,
            },
        )
        return ParseResult(observations=all_observations, malformed=total_malformed)

    # ------------------------------------------------------------------ #
    # internals                                                          #
    # ------------------------------------------------------------------ #

    async def _fetch_raw(
        self, station_id: str, start_utc: datetime, end_utc: datetime
    ) -> list[dict[str, Any]]:
        try:
            return await AsyncRetrying(
                retry=retry_if_exception_type(AemetRetryableError),
                stop=stop_after_attempt(_MAX_ATTEMPTS),
                wait=_WaitRetryAfterOrExponential(initial=0.5, max=15.0, jitter=1.0),
                sleep=self._sleep,
                reraise=True,
                before_sleep=self._log_retry,
            )(
                self._fetch_raw_once,
                station_id,
                start_utc,
                end_utc,
            )
        except AemetRetryableError as exc:
            raise AemetUnavailableError(
                f"AEMET unavailable after {_MAX_ATTEMPTS} attempts: {exc}"
            ) from exc

    def _log_retry(self, retry_state: Any) -> None:
        exc = retry_state.outcome.exception() if retry_state.outcome else None
        wait = retry_state.next_action.sleep if retry_state.next_action else None
        logger.warning(
            "aemet.retry",
            extra={
                "attempt": retry_state.attempt_number,
                "wait": wait,
                "error": repr(exc),
            },
        )

    async def _fetch_raw_once(
        self, station_id: str, start_utc: datetime, end_utc: datetime
    ) -> list[dict[str, Any]]:
        path = (
            f"/antartida/datos/fechaini/{_format_aemet_datetime(start_utc)}"
            f"/fechafin/{_format_aemet_datetime(end_utc)}/estacion/{station_id}"
        )
        resolution = await self._request_json(path, not_found="empty")
        estado = resolution.get("estado", 200)
        if estado in (401, 403):
            raise AemetAuthError(f"AEMET rejected the API key (estado {estado})")
        datos_url = resolution.get("datos")
        if estado == 404 or not datos_url:
            desc = resolution.get("descripcion", "")
            if "superior a 1 mes" in desc:
                raise AemetClientError(f"AEMET rejected range: {desc}")
            logger.info("aemet.window.empty", extra={"station": station_id})
            return []
        # Step 2: the download URL materialises asynchronously on AEMET's side,
        # so a 404 here is transient ("not generated yet"), not "no data".
        payload = await self._request_json(datos_url, not_found="retryable")
        if not isinstance(payload, list):
            raise AemetClientError(
                f"Unexpected payload shape at datos URL: {type(payload).__name__}"
            )
        return payload

    async def _request_json(
        self,
        url: str,
        *,
        not_found: str,
    ) -> Any:
        assert self._http is not None, "client built without HTTP session"
        params = {"api_key": self._key} if url.startswith("/") else None
        await self._wait_cooldown()
        if self._limiter is not None:
            await self._limiter.acquire()
        try:
            response = await self._http.get(url, params=params)
        except httpx.TimeoutException as exc:
            raise AemetRetryableError(f"timeout: {exc}") from exc
        except httpx.TransportError as exc:
            raise AemetRetryableError(f"transport error: {exc}") from exc

        if response.status_code in (401, 403):
            raise AemetAuthError(f"AEMET rejected the API key (HTTP {response.status_code})")
        if response.status_code == 404:
            if not_found == "empty":
                return {"estado": 404}
            raise AemetRetryableError("datos URL not yet materialised (HTTP 404)")
        if response.status_code == 429:
            retry_after = _parse_retry_after(response) or 2.5
            self._cooldown_until = max(self._cooldown_until, time.monotonic() + retry_after)
            raise AemetRetryableError("upstream HTTP 429", retry_after=retry_after)
        if response.status_code >= 500:
            raise AemetRetryableError(
                f"upstream HTTP {response.status_code}",
                retry_after=_parse_retry_after(response),
            )
        if response.status_code >= 400:
            raise AemetClientError(f"upstream HTTP {response.status_code}")

        try:
            return response.json()
        except ValueError as exc:  # HTML error pages under load, etc.
            raise AemetRetryableError("non-JSON response") from exc
