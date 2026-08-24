"""Background incremental sync (FR-18; ADR-0004).

An APScheduler interval job keeps the recent window warm for both
stations so that read paths rarely need to touch AEMET during business
hours. The scheduler is owned by the application lifespan.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

if TYPE_CHECKING:
    from app.sync.service import ObservationsService

logger = logging.getLogger(__name__)

JOB_ID = "refresh_recent"


def build_scheduler(service: ObservationsService, interval_minutes: int) -> AsyncIOScheduler:
    """Create (but do not start) the scheduler with its refresh job."""
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        service.refresh_recent,
        trigger=IntervalTrigger(minutes=interval_minutes),
        id=JOB_ID,
        max_instances=1,
        coalesce=True,
        name="Incremental refresh of recent observations",
    )
    return scheduler


def start_scheduler(scheduler: AsyncIOScheduler) -> None:
    scheduler.start()
    logger.info("scheduler.started jobs=%s", scheduler.get_jobs())


def stop_scheduler(scheduler: AsyncIOScheduler) -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("scheduler.stopped")
