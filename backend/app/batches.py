"""Look up every indicator of an import in the background."""

import asyncio
import logging
from uuid import UUID

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app import models as m
from app.config import Settings
from app.enrich import enrich
from app.ioc import IOC, IOCType
from app.providers.base import Provider
from app.store import save_result

log = logging.getLogger(__name__)

# Stop asking after this many waits in a row with no new answer: the daily limit is probably used up.
_MAX_IDLE_WAITS = 3


class BatchRunner:
    """Runs inside the API process, so a restart stops it. start() then continues with what is missing."""

    def __init__(self, settings: Settings, sessions: async_sessionmaker[AsyncSession], cache: Redis, providers: list[Provider]):
        self.settings = settings
        self.sessions = sessions
        self.cache = cache
        self.providers = providers
        self.slots = asyncio.Semaphore(settings.import_concurrency)  # shared by all batches
        self.tasks: dict[UUID, asyncio.Task[None]] = {}

    def is_running(self, batch_id: UUID) -> bool:
        return batch_id in self.tasks

    def start(self, batch_id: UUID) -> None:
        if batch_id not in self.tasks:
            task = asyncio.create_task(self._run(batch_id))
            self.tasks[batch_id] = task
            task.add_done_callback(lambda _: self.tasks.pop(batch_id, None))

    async def stop(self) -> None:
        tasks = list(self.tasks.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async def _run(self, batch_id: UUID) -> None:
        try:
            idle_waits = 0
            left = await self._unfinished(batch_id)
            while left:
                paused: set[str] = set()
                progress = await asyncio.gather(*(self._look_up(batch_id, *row, paused) for row in left))
                left = await self._unfinished(batch_id)
                if not paused:
                    return  # nothing to wait for; anything left failed for another reason
                idle_waits = 0 if any(progress) else idle_waits + 1
                if left and idle_waits < _MAX_IDLE_WAITS:
                    await asyncio.sleep(self.settings.import_retry_seconds)
                else:
                    return
        except Exception:
            log.exception("import %s stopped", batch_id)

    async def _unfinished(self, batch_id: UUID) -> list[tuple[UUID, IOC, list[str] | None]]:
        """Indicators never looked up (None), or with providers that still have to be asked."""
        async with self.sessions() as session:
            rows = await session.execute(
                select(m.Indicator, m.BatchIndicator.lookup_id, m.BatchIndicator.waiting_for)
                .join(m.BatchIndicator, m.BatchIndicator.ioc_id == m.Indicator.ioc_id)
                .where(m.BatchIndicator.batch_id == batch_id)
                .order_by(m.BatchIndicator.row_no)
            )
            return [
                (row.ioc_id, IOC(row.value, IOCType(row.ioc_type)), None if lookup_id is None else waiting)
                for row, lookup_id, waiting in rows
                if lookup_id is None or waiting
            ]

    async def _look_up(self, batch_id: UUID, ioc_id: UUID, ioc: IOC, waiting: list[str] | None, paused: set[str]) -> bool:
        """Returns whether we learned something new."""
        async with self.slots:
            if waiting and paused.issuperset(waiting):
                return False
            try:
                ttl = self.settings.cache_ttl_seconds
                results = await enrich(ioc, self.providers, self.cache, ttl, paused)
                if waiting and {r.provider for r in results if r.status == "rate_limited"}.issuperset(waiting):
                    return False
                async with self.sessions() as session:
                    await save_result(session, batch_id, ioc_id, ioc, results, ttl)
                    await session.commit()
                return True
            except Exception:
                # One bad answer must not stop the rest of the import.
                log.exception("could not look up %s", ioc.value)
                return False
