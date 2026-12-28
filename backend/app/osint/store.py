"""Save collected entries, and leave out the ones we already have (FR-10)."""

import re
from collections.abc import Iterator, Sequence
from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import models as m
from app.ioc import IOC
from app.osint.base import Entry
from app.store import insert_into, save_indicators

_CHUNK = 500  # PostgreSQL takes at most 32,767 values in one statement
_TITLE_CHARS = 500

type Name = tuple[m.EntityType, str]


async def save_entries(session: AsyncSession, source_id: int, entries: Sequence[Entry]) -> int:
    """Returns how many were new. An entry whose text or address is already stored is a duplicate."""
    now = datetime.now(UTC)
    new: dict[UUID, Entry] = {}
    for chunk in _chunks(entries):
        by_id = {uuid4(): entry for entry in chunk}
        rows = [
            {
                "item_id": item_id,
                "source_id": source_id,
                "title": e.title if len(e.title) <= _TITLE_CHARS else e.title[: _TITLE_CHARS - 1] + "…",
                "url": e.url,
                "body": e.body,
                "content_hash": e.content_hash,
                "published_at": e.published_at,
                "collected_at": now,
            }
            for item_id, e in by_id.items()
        ]
        # The database itself refuses a repeated text or address, also inside one statement.
        insert = insert_into(session, m.OsintItem).values(rows).on_conflict_do_nothing()
        saved = await session.scalars(insert.returning(m.OsintItem.item_id))
        new |= {item_id: by_id[item_id] for item_id in saved}

    await _save_iocs(session, [ioc for e in new.values() for ioc in e.iocs], now)
    await _link_entities(session, new)
    return len(new)


async def _save_iocs(session: AsyncSession, iocs: list[IOC], now: datetime) -> None:
    for chunk in _chunks(sorted(set(iocs), key=lambda ioc: (ioc.value, ioc.type))):
        await save_indicators(session, chunk, m.IndicatorOrigin.OSINT, now)


async def _link_entities(session: AsyncSession, items: dict[UUID, Entry]) -> None:
    known = await session.scalars(select(m.Entity.canonical_name).where(m.Entity.entity_type == m.EntityType.MALWARE))
    # One source writes "Cobalt Strike" and another "CobaltStrike". The first spelling we saw is kept.
    spelling = {_key(name): name for name in known}

    links: dict[tuple[UUID, Name], float] = {}
    for item_id, entry in items.items():
        for ioc in entry.iocs:
            links[item_id, (m.EntityType.INDICATOR, ioc.value)] = 1.0
        for cve in entry.cves:
            links[item_id, (m.EntityType.CVE, cve)] = 1.0
        for name, confidence in entry.malware.items():
            links[item_id, (m.EntityType.MALWARE, spelling.setdefault(_key(name), name))] = confidence

    ids: dict[Name, UUID] = {}
    for chunk in _chunks(sorted({name for _, name in links})):
        insert = insert_into(session, m.Entity).values(
            [{"entity_id": uuid4(), "entity_type": kind, "canonical_name": name} for kind, name in chunk]
        )
        # This update changes nothing. It makes the database return the id of a name it already has.
        saved = await session.execute(
            insert.on_conflict_do_update(
                index_elements=["canonical_name", "entity_type"],
                set_={"canonical_name": insert.excluded.canonical_name},
            ).returning(m.Entity.entity_id, m.Entity.entity_type, m.Entity.canonical_name)
        )
        ids |= {(kind, name): entity_id for entity_id, kind, name in saved}

    for chunk in _chunks(list(links.items())):
        await session.execute(
            insert_into(session, m.ItemEntity).values(
                [
                    {"item_id": item_id, "entity_id": ids[name], "confidence": confidence}
                    for (item_id, name), confidence in chunk
                ]
            )
        )


def _key(name: str) -> str:
    return re.sub(r"[\W_]", "", name.casefold()) or name


def _chunks[T](values: Sequence[T]) -> Iterator[Sequence[T]]:
    for start in range(0, len(values), _CHUNK):
        yield values[start : start + _CHUNK]
