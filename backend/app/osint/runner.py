"""Run the collectors on a schedule, inside the API process."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app import models as m
from app.config import Settings
from app.osint.base import Collector, RateLimited, SourceError
from app.osint.store import save_entries

log = logging.getLogger(__name__)

# NFR-03: a cycle stays under 2 minutes. The sources are asked at the same time, each for at most this long.
_FETCH_SECONDS = 60
_CHECK_EVERY_SECONDS = 15
# abuse.ch asks not to fetch its lists more often than every 5 minutes.
MIN_GAP = timedelta(minutes=5)


def as_utc(time: datetime | None) -> datetime | None:
    """PostgreSQL gives times with their zone. SQLite, used by the tests, drops it."""
    return time.replace(tzinfo=UTC) if time and time.tzinfo is None else time


class CollectorRunner:
    def __init__(self, settings: Settings, sessions: async_sessionmaker[AsyncSession], collectors: list[Collector]):
        self.settings = settings
        self.sessions = sessions
        self.collectors = collectors
        self.interval = timedelta(minutes=settings.osint_interval_minutes)
        self.tasks: dict[int, asyncio.Task[None]] = {}
        self.saving = asyncio.Lock()  # one source at a time, so two of them cannot add the same name twice
        self.timer: asyncio.Task[None] | None = None

    async def start(self) -> None:
        """Write our sources into osint_sources, then start the timer."""
        async with self.sessions() as session:
            for c in self.collectors:
                source = await session.get(m.OsintSource, c.source_id) or m.OsintSource(source_id=c.source_id)
                source.name, source.kind, source.endpoint = c.name, c.kind, c.endpoint
                source.interval_minutes = self.settings.osint_interval_minutes
                session.add(source)
            await session.commit()
        if self.settings.osint_schedule and any(c.ready for c in self.collectors):
            self.timer = asyncio.create_task(self._timer())

    async def stop(self) -> None:
        tasks = [t for t in (self.timer, *self.tasks.values()) if t]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async def collect_now(self) -> int:
        """Start every source that may be asked again already. Returns how many were started."""
        return await self._start_due(MIN_GAP, retry_failed=True)

    async def _timer(self) -> None:
        while True:
            try:
                await self._start_due(self.interval)
            except Exception:
                log.exception("the collection schedule could not be checked")  # for example, the database is restarting
            await asyncio.sleep(_CHECK_EVERY_SECONDS)

    async def _start_due(self, gap: timedelta, retry_failed: bool = False) -> int:
        async with self.sessions() as session:
            sources = {s.source_id: s for s in await session.scalars(select(m.OsintSource))}
        now, started = datetime.now(UTC), 0
        for c in self.collectors:
            source = sources[c.source_id]
            last = as_utc(source.last_run_at)
            due = last is None or now - last >= gap or (retry_failed and source.health == m.SourceHealth.FAILING)
            if c.ready and due and c.source_id not in self.tasks:
                task = asyncio.create_task(self._collect(c))
                self.tasks[c.source_id] = task
                task.add_done_callback(lambda _, source_id=c.source_id: self.tasks.pop(source_id, None))
                started += 1
        return started

    async def _collect(self, collector: Collector) -> None:
        """One run of one source. It never raises, so a failing source cannot stop the others."""
        run = m.CollectionRun(source_id=collector.source_id, started_at=datetime.now(UTC), received=0, added=0, unreadable=0)
        try:
            async with asyncio.timeout(_FETCH_SECONDS):
                fetched = await collector.fetch(await self._last_success(collector.source_id))
            async with self.saving, self.sessions() as session:
                added = await save_entries(session, collector.source_id, fetched.entries)
                await session.commit()
            run.received, run.added, run.unreadable = len(fetched.entries), added, fetched.unreadable
            run.health = m.SourceHealth.HEALTHY
        except RateLimited as exc:
            run.health, run.detail = m.SourceHealth.RATE_LIMITED, str(exc)
        except SourceError as exc:
            run.health, run.detail = m.SourceHealth.FAILING, str(exc)
        except TimeoutError:
            run.health, run.detail = m.SourceHealth.FAILING, "it took too long to answer"
        except Exception as exc:
            log.exception("collecting from %s failed", collector.name)
            run.health, run.detail = m.SourceHealth.FAILING, f"its entries could not be saved ({type(exc).__name__})"
        if run.detail:
            log.warning("%s: %s", collector.name, run.detail)
        try:
            await self._save_run(run)
        except Exception:
            log.exception("the result of collecting from %s could not be saved", collector.name)

    async def _last_success(self, source_id: int) -> datetime | None:
        async with self.sessions() as session:
            latest = select(func.max(m.CollectionRun.started_at)).where(
                m.CollectionRun.source_id == source_id, m.CollectionRun.health == m.SourceHealth.HEALTHY
            )
            return as_utc(await session.scalar(latest))

    async def _save_run(self, run: m.CollectionRun) -> None:
        run.finished_at = datetime.now(UTC)
        async with self.sessions() as session:
            source = await session.get_one(m.OsintSource, run.source_id)
            source.health, source.last_run_at = run.health, run.started_at
            session.add(run)
            await session.commit()
