"""Save submissions, indicators and lookup results in the Deliverable 4 tables."""

import re
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import case
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.ext.asyncio import AsyncSession

from app import models as m
from app.db import Base, Lookup
from app.ioc import IOC
from app.osint.reports import find_reports
from app.schemas import LookupResponse, ProviderResult
from app.scoring import Verdict, decide

# Our "unsupported" is Table 12's "not_applicable". "skipped" (no API key) is not saved, because nothing was asked.
_STATUS = {
    "ok": m.EnrichmentStatus.OK,
    "not_found": m.EnrichmentStatus.NOT_FOUND,
    "unsupported": m.EnrichmentStatus.NOT_APPLICABLE,
    "rate_limited": m.EnrichmentStatus.RATE_LIMITED,
    "error": m.EnrichmentStatus.ERROR,
}

# assessments.model_version. Change it when the rules in app/scoring.py change.
_RULES_VERSION = "table-13-rules-1"


async def save_batch(
    session: AsyncSession, method: m.InputMethod, iocs: Sequence[tuple[int, IOC]], rejected: int = 0
) -> tuple[UUID, dict[IOC, UUID]]:
    """Save one submission. `iocs` holds each indicator once, with its row number."""
    now = datetime.now(UTC)
    batch = m.SubmissionBatch(input_method=method, valid_count=len(iocs), rejected_count=rejected, submitted_at=now)
    session.add(batch)
    await session.flush()

    by_ioc = await save_indicators(session, [ioc for _, ioc in iocs], m.IndicatorOrigin.ANALYST, now, batch.batch_id)
    session.add_all(m.BatchIndicator(batch_id=batch.batch_id, ioc_id=by_ioc[ioc], row_no=row) for row, ioc in iocs)
    await session.flush()
    return batch.batch_id, by_ioc


def insert_into(session: AsyncSession, table: type[Base]) -> postgresql.Insert | sqlite.Insert:
    """An insert that can say what to do with a row that already exists. The API tests run on SQLite."""
    dialect = postgresql if session.get_bind().dialect.name == "postgresql" else sqlite
    return dialect.insert(table)


async def save_indicators(
    session: AsyncSession, iocs: Sequence[IOC], origin: m.IndicatorOrigin, now: datetime, batch_id: UUID | None = None
) -> dict[IOC, UUID]:
    """Save each indicator once. One we already have keeps its id, and only its last_seen moves forward."""
    # Sorted, so that two imports at the same time cannot wait for each other forever.
    insert = insert_into(session, m.Indicator).values(
        [
            {
                "value": ioc.value,
                "ioc_type": m.IndicatorType(ioc.type),
                "batch_id": batch_id,
                "origin": origin,
                "first_seen": now,
                "last_seen": now,
            }
            for ioc in sorted(iocs, key=lambda ioc: (ioc.value, ioc.type))
        ]
    )
    newer = case((insert.excluded.last_seen > m.Indicator.last_seen, insert.excluded.last_seen), else_=m.Indicator.last_seen)
    saved = await session.execute(
        insert.on_conflict_do_update(index_elements=["value", "ioc_type"], set_={"last_seen": newer}).returning(
            m.Indicator.ioc_id, m.Indicator.value, m.Indicator.ioc_type
        )
    )
    ids = {(value, str(ioc_type)): ioc_id for ioc_id, value, ioc_type in saved}
    return {ioc: ids[ioc.value, str(ioc.type)] for ioc in iocs}


async def save_result(
    session: AsyncSession, batch_id: UUID, ioc_id: UUID, ioc: IOC, results: list[ProviderResult], cache_ttl: int
) -> LookupResponse:
    """Save what the providers and our own OSINT feed say about one indicator of a batch, and our verdict on it."""
    reports = await find_reports(session, ioc)
    verdict = decide(ioc, results, reports)
    lookup = Lookup(ioc=ioc.value, ioc_type=ioc.type, verdict=verdict.label, score=verdict.score)
    session.add(lookup)
    await session.flush()
    response = LookupResponse(
        id=lookup.id,
        ioc=ioc.value,
        ioc_type=ioc.type,
        verdict=verdict.label,
        score=verdict.score,
        explanation=verdict.explanation,
        reasons=verdict.reasons,
        providers=results,
        osint=reports,
        created_at=lookup.created_at,
    )
    lookup.result = response.model_dump(mode="json")

    now = datetime.now(UTC)
    # A cached answer was already saved on the day it was asked for.
    session.add_all(_enrichment(ioc_id, r, now, cache_ttl) for r in results if r.status in _STATUS and not r.cached)
    session.add(_assessment(ioc_id, verdict, now))

    link = await session.get_one(m.BatchIndicator, (batch_id, ioc_id))
    link.lookup_id = lookup.id
    link.waiting_for = [r.provider for r in results if r.status == "rate_limited"] or None
    return response


def _enrichment(ioc_id: UUID, result: ProviderResult, now: datetime, cache_ttl: int) -> m.EnrichmentResult:
    country = result.data.get("country") or result.data.get("countryCode")
    asn = result.data.get("asn")
    return m.EnrichmentResult(
        ioc_id=ioc_id,
        provider=m.EnrichmentProvider(result.provider),
        status=_STATUS[result.status],
        reputation=result.score,
        country=country if isinstance(country, str) and re.fullmatch("[A-Z]{2}", country) else None,
        asn=asn if isinstance(asn, int) and 0 < asn < 2**32 else None,
        raw_response=result.data or None,
        queried_at=now,
        expires_at=now + timedelta(seconds=cache_ttl) if result.status in ("ok", "not_found") else None,
    )


def _assessment(ioc_id: UUID, verdict: Verdict, now: datetime) -> m.Assessment:
    return m.Assessment(
        ioc_id=ioc_id,
        category=m.ThreatCategory.UNCLASSIFIED,
        severity_score=verdict.score,
        severity_band=_band(verdict.score),
        verdict=m.Verdict(verdict.label),
        factors=verdict.reasons,
        model_version=_RULES_VERSION,
        assessed_at=now,
    )


def _band(score: int | None) -> m.SeverityBand | None:
    """Table 13."""
    if score is None:
        return None
    if score >= 85:
        return m.SeverityBand.CRITICAL
    if score >= 60:
        return m.SeverityBand.HIGH
    if score >= 30:
        return m.SeverityBand.MEDIUM
    return m.SeverityBand.LOW
