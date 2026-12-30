"""What our own OSINT feed already says about an indicator."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import models as m
from app.ioc import IOC
from app.osint.base import as_utc
from app.schemas import OsintReport


async def find_reports(session: AsyncSession, ioc: IOC) -> list[OsintReport]:
    """The reports that name exactly this indicator, newest first. Equal ones of one source are counted together.

    Read from the database on every lookup and never cached, so a new report counts at once.
    """
    shown_at = m.OsintItem.shown_at
    rows = await session.execute(
        select(m.OsintSource.name, m.OsintItem.title, m.OsintItem.url, shown_at)
        .select_from(m.Entity)
        .join(m.ItemEntity, m.ItemEntity.entity_id == m.Entity.entity_id)
        .join(m.OsintItem, m.OsintItem.item_id == m.ItemEntity.item_id)
        .join(m.OsintSource, m.OsintSource.source_id == m.OsintItem.source_id)
        .where(m.Entity.entity_type == m.EntityType.INDICATOR, m.Entity.canonical_name == ioc.value)
        .order_by(shown_at.desc(), m.OsintItem.item_id.desc())
    )
    reports: dict[tuple[str, str], OsintReport] = {}
    for source, title, url, time in rows:
        what = title.partition(": ")[0]  # see Entry.title
        if report := reports.get((source, what)):
            report.count += 1
        else:
            reports[source, what] = OsintReport(source=source, what=what, count=1, url=url, reported_at=as_utc(time))
    return list(reports.values())
