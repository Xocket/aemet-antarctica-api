"""Async token-bucket rate limiter (FR-17, ADR-0004).

Every outbound call to AEMET passes through a shared bucket so the service
can never exceed a sustainable request rate, no matter how many internal
consumers hammer it. `capacity` tokens can burst; the bucket refills at
`rate_per_second`. Set `capacity <= 0` to disable (used in tests).
"""

from __future__ import annotations

import asyncio
import time
from collections.abc import Awaitable, Callable


class TokenBucket:
    """Classic token bucket with injectable clock and sleep for testing."""

    def __init__(
        self,
        capacity: int,
        rate_per_second: float,
        *,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self._capacity = capacity
        self._rate = rate_per_second
        self._clock = clock
        self._sleep = sleep
        self._tokens = float(capacity)
        self._last_refill = clock()
        self._lock = asyncio.Lock()

    @property
    def enabled(self) -> bool:
        """Whether the limiter actually limits."""
        return self._capacity > 0 and self._rate > 0

    def _refill(self, now: float) -> None:
        """Refill tokens proportional to elapsed time since last refill."""
        elapsed = max(0.0, now - self._last_refill)
        self._tokens = min(float(self._capacity), self._tokens + elapsed * self._rate)
        self._last_refill = now

    async def acquire(self) -> None:
        """Wait until one token is available, then consume it."""
        if not self.enabled:
            return
        while True:
            async with self._lock:
                self._refill(self._clock())
                if self._tokens >= 1.0:
                    self._tokens -= 1.0
                    return
                wait_for = (1.0 - self._tokens) / self._rate
            await self._sleep(wait_for)
