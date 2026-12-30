"""The endpoints behind the OSINT Feed page (UC-22)."""

from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy import func, select, tuple_

from app import models as m
from app.ioc import InvalidIOC, IOCType, parse_ioc
from app.osint.base import as_utc
from app.osint.runner import CollectorRunner

router = APIRouter(prefix="/api/v1/osint")

# no_key: its key is not in .env, so it is never asked. waiting: it has a key but has not run yet.
SourceState = Literal["no_key", "waiting", "healthy", "rate_limited", "failing"]
EntityTypeName = Literal["threat_actor", "malware", "cve", "indicator"]


class RunSummary(BaseModel):
    started_at: datetime
    seconds: float
    received: int
    added: int
    duplicates: int
    unreadable: int
    detail: str | None  # why it failed


class OsintSourceStatus(BaseModel):
    source_id: int
    name: str
    state: SourceState
    running: bool
    key_name: str | None  # the name of its key in .env, never the key
    interval_minutes: int
    next_run_at: datetime | None
    item_count: int
    last_run: RunSummary | None


class OsintEntity(BaseModel):
    type: EntityTypeName
    name: str
    ioc_type: IOCType | None  # only for indicators
    confidence: float


class OsintItemOut(BaseModel):
    item_id: UUID
    source: str
    title: str
    url: str
    body: str | None
    published_at: datetime | None
    collected_at: datetime
    entities: list[OsintEntity]


class OsintPage(BaseModel):
    items: list[OsintItemOut]
    # Send it as `after` to get the next page. Empty on the last page.
    next: str | None


@router.get("/sources", response_model=list[OsintSourceStatus])
async def list_sources(request: Request) -> list[OsintSourceStatus]:
    """Every source we collect from, with the result of its last run."""
    runner: CollectorRunner = request.app.state.collectors
    # Read before the database: a run that ends in between then still shows as running, never as an old result.
    running = set(runner.tasks)
    async with request.app.state.sessions() as session:
        sources = {s.source_id: s for s in await session.scalars(select(m.OsintSource))}
        counted = select(m.OsintItem.source_id, func.count()).group_by(m.OsintItem.source_id)
        counts = dict((await session.execute(counted)).tuples().all())
        newest = select(m.CollectionRun).order_by(m.CollectionRun.started_at.desc()).limit(1)
        runs = {c.source_id: await session.scalar(newest.where(m.CollectionRun.source_id == c.source_id)) for c in runner.collectors}

    result = []
    for c in runner.collectors:
        source, run = sources[c.source_id], runs[c.source_id]
        # Taken from the run and not from osint_sources, so that the two cannot differ in one answer.
        last = as_utc(run.started_at) if run else None
        result.append(
            OsintSourceStatus(
                source_id=c.source_id,
                name=c.name,
                state="no_key" if not c.ready else run.health.value if run else "waiting",
                running=c.source_id in running,
                key_name=c.key_setting.upper() if c.key_setting else None,
                interval_minutes=source.interval_minutes,
                next_run_at=last + runner.interval if last and c.ready and runner.settings.osint_schedule else None,
                item_count=counts.get(c.source_id, 0),
                last_run=_run_summary(run) if run else None,
            )
        )
    return result


def _run_summary(run: m.CollectionRun) -> RunSummary:
    return RunSummary(
        started_at=as_utc(run.started_at),
        seconds=(run.finished_at - run.started_at).total_seconds(),
        received=run.received,
        added=run.added,
        duplicates=run.received - run.added,
        unreadable=run.unreadable,
        detail=run.detail,
    )


@router.post("/collect", response_model=list[OsintSourceStatus], status_code=202)
async def collect_now(request: Request) -> list[OsintSourceStatus]:
    """Collect now instead of waiting for the next cycle. A source is asked at most every 5 minutes."""
    runner: CollectorRunner = request.app.state.collectors
    if not any(c.ready for c in runner.collectors):
        raise HTTPException(status_code=409, detail="no source has a key yet; add ABUSECH_AUTH_KEY to .env and restart the API")
    if not await runner.collect_now() and not runner.tasks:
        raise HTTPException(status_code=409, detail="every source was asked less than 5 minutes ago; try again later")
    return await list_sources(request)


@router.get("/items", response_model=OsintPage)
async def list_items(
    request: Request,
    source_id: int | None = None,
    entity_type: EntityTypeName | None = None,
    after: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
) -> OsintPage:
    """The collected items, newest first."""
    shown_at = m.OsintItem.shown_at
    query = select(m.OsintItem, m.OsintSource.name, shown_at).join(m.OsintSource)
    if source_id is not None:
        query = query.where(m.OsintItem.source_id == source_id)
    if entity_type is not None:
        mentions = select(m.ItemEntity.item_id).join(m.Entity).where(m.Entity.entity_type == m.EntityType(entity_type))
        query = query.where(mentions.where(m.ItemEntity.item_id == m.OsintItem.item_id).exists())
    if after is not None:
        query = query.where(tuple_(shown_at, m.OsintItem.item_id) < tuple_(*_read_cursor(after)))

    async with request.app.state.sessions() as session:
        # One more than asked, to know whether there is a next page.
        rows = (
            await session.execute(query.order_by(shown_at.desc(), m.OsintItem.item_id.desc()).limit(limit + 1))
        ).all()
        page = rows[:limit]
        entities: dict[UUID, list[OsintEntity]] = {item.item_id: [] for item, _, _ in page}
        found = await session.execute(
            select(m.ItemEntity.item_id, m.Entity.entity_type, m.Entity.canonical_name, m.ItemEntity.confidence)
            .join(m.Entity)
            .where(m.ItemEntity.item_id.in_(entities))
            .order_by(m.Entity.canonical_name)
        )
        for item_id, kind, name, confidence in found:
            entities[item_id].append(
                OsintEntity(type=kind.value, name=name, ioc_type=_ioc_type(kind, name), confidence=confidence)
            )

    return OsintPage(
        items=[_item(item, source, entities[item.item_id]) for item, source, _ in page],
        next=f"{as_utc(page[-1][2]).isoformat()}_{page[-1][0].item_id}" if len(rows) > limit else None,
    )


def _item(item: m.OsintItem, source: str, entities: list[OsintEntity]) -> OsintItemOut:
    fields: dict[str, Any] = {name: getattr(item, name) for name in ("item_id", "title", "url", "body")}
    return OsintItemOut(
        **fields,
        source=source,
        published_at=as_utc(item.published_at),
        collected_at=as_utc(item.collected_at),
        entities=entities,
    )


def _read_cursor(after: str) -> tuple[datetime, UUID]:
    time, _, item_id = after.partition("_")
    try:
        cursor = datetime.fromisoformat(time), UUID(item_id)
        if cursor[0].tzinfo is None:
            raise ValueError("no time zone")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="`after` must be the `next` value of an earlier page") from exc
    return cursor


def _ioc_type(kind: m.EntityType, name: str) -> IOCType | None:
    if kind != m.EntityType.INDICATOR:
        return None
    try:
        return parse_ioc(name).type
    except InvalidIOC:
        return None
