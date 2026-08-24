"""Unit tests for the token-bucket rate limiter (FR-17)."""

from __future__ import annotations

from app.core.ratelimit import TokenBucket


class FakeClock:
    """Manual monotonic clock for deterministic tests."""

    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


class SleepRecorder:
    """Captures sleep requests instead of actually sleeping."""

    def __init__(self) -> None:
        self.waits: list[float] = []
        self._clock: FakeClock | None = None

    def bind(self, clock: FakeClock) -> None:
        self._clock = clock

    async def __call__(self, seconds: float) -> None:
        self.waits.append(seconds)
        if self._clock is not None:
            self._clock.advance(seconds)  # simulated time passes while sleeping


def make_bucket(capacity: int, rate: float) -> tuple[TokenBucket, FakeClock, SleepRecorder]:
    clock = FakeClock()
    sleep = SleepRecorder()
    sleep.bind(clock)
    return TokenBucket(capacity, rate, clock=clock, sleep=sleep), clock, sleep


class TestTokenBucket:
    async def test_burst_up_to_capacity_never_waits(self) -> None:
        bucket, _, sleep = make_bucket(capacity=3, rate=1.0)
        for _ in range(3):
            await bucket.acquire()
        assert sleep.waits == []

    async def test_beyond_capacity_waits_deficit_over_rate(self) -> None:
        bucket, _, sleep = make_bucket(capacity=1, rate=2.0)
        await bucket.acquire()
        await bucket.acquire()
        # Need a full token at 2 tokens/sec → 0.5s wait.
        assert sleep.waits == [0.5]

    async def test_tokens_refill_over_time(self) -> None:
        bucket, clock, sleep = make_bucket(capacity=2, rate=1.0)
        await bucket.acquire()
        await bucket.acquire()
        clock.advance(3.0)  # three tokens refilled (capped at capacity=2)
        await bucket.acquire()
        await bucket.acquire()
        assert sleep.waits == []

    async def test_disabled_bucket_never_waits(self) -> None:
        bucket, _, sleep = make_bucket(capacity=0, rate=0.0)
        for _ in range(100):
            await bucket.acquire()
        assert sleep.waits == []

    async def test_concurrent_acquire_is_serialised(self) -> None:
        bucket, _, sleep = make_bucket(capacity=2, rate=4.0)
        import asyncio

        await asyncio.gather(*(bucket.acquire() for _ in range(4)))
        # 2 immediate + 2 waited (~0.25s and ~0.5s at 4 tokens/sec).
        assert len(sleep.waits) == 2
