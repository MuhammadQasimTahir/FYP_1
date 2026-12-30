"""The migrations and the database's own rules, on a real PostgreSQL.

Skipped unless TEST_DATABASE_URL points to a PostgreSQL server. Each test gets a new
temporary database there, so nothing already on the server is touched.
"""

import asyncio
import os
import random
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import fakeredis
import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app import models as m
from app.config import Settings
from app.db import Base
from app.ioc import MAX_IOC_BYTES, parse_ioc
from app.main import create_app
from tests.conftest import wait_for_batch
from tests.test_osint import collect, mock_sources

SERVER = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not SERVER, reason="TEST_DATABASE_URL is not set")

ALEMBIC = Config(Path(__file__).parents[1] / "alembic.ini")
NOW = datetime(2026, 12, 28, tzinfo=UTC)


def on_database(url, work, **options):
    """Open a connection, run work(connection) and commit."""

    async def go():
        engine = create_async_engine(url, poolclass=NullPool, **options)
        try:
            async with engine.connect() as conn:
                result = await conn.run_sync(work)
                await conn.commit()
                return result
        finally:
            await engine.dispose()

    return asyncio.run(go())


@pytest.fixture
def db(monkeypatch):
    name = f"threatlens_test_{uuid4().hex}"
    on_database(SERVER, lambda c: c.execute(text(f"CREATE DATABASE {name}")), isolation_level="AUTOCOMMIT")
    url = make_url(SERVER).set(database=name).render_as_string(hide_password=False)
    monkeypatch.setenv("DATABASE_URL", url)
    yield url
    on_database(SERVER, lambda c: c.execute(text(f"DROP DATABASE {name} WITH (FORCE)")), isolation_level="AUTOCOMMIT")


def tables(url):
    return set(on_database(url, lambda c: inspect(c).get_table_names())) - {"alembic_version"}


def checks_and_enums(conn):
    checks = conn.execute(
        text(
            "SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE contype = 'c'"
        )
    )
    enums = conn.execute(text("SELECT enumtypid::regtype::text, enumsortorder, enumlabel FROM pg_enum"))
    return set(map(tuple, checks)), set(map(tuple, enums))


def test_migrations_build_exactly_the_tables_in_models(db):
    command.upgrade(ALEMBIC, "head")

    assert tables(db) == set(Base.metadata.tables)
    # lookups, batch_indicators, collection_runs, and the 26 in Deliverable 4 without its 3 user and role tables
    assert len(tables(db)) == 26
    assert on_database(db, lambda c: compare_metadata(MigrationContext.configure(c), Base.metadata)) == []

    # compare_metadata does not look at check rules or enum values, so compare those here.
    migrated = on_database(db, checks_and_enums)
    command.downgrade(ALEMBIC, "0001")
    on_database(db, Base.metadata.create_all)
    assert on_database(db, checks_and_enums) == migrated


def test_an_old_database_keeps_its_lookups(db):
    def old_app_start(conn):
        # What the app did before migrations: create this one table when it started.
        Base.metadata.tables["lookups"].create(conn)
        conn.execute(
            text(
                "INSERT INTO lookups (ioc, ioc_type, verdict, score, result, created_at)"
                """ VALUES ('185.220.101.1', 'ipv4', 'malicious', 100, '{"id": 1}', now())"""
            )
        )

    def saved(conn):
        return conn.execute(text("SELECT id, ioc, score, result FROM lookups")).all()

    on_database(db, old_app_start)
    before = on_database(db, saved)

    command.upgrade(ALEMBIC, "head")
    assert on_database(db, saved) == before
    assert len(before) == 1

    command.downgrade(ALEMBIC, "base")
    assert on_database(db, saved) == before
    assert tables(db) == {"lookups"}

    command.upgrade(ALEMBIC, "head")
    assert on_database(db, saved) == before


def test_the_longest_url_we_accept_fits_in_the_database(db):
    command.upgrade(ALEMBIC, "head")
    letters = random.Random(1).choices([chr(c) for c in range(0x4E00, 0x9F00)], k=674)  # random, so it cannot be compressed
    longest = parse_ioc("http://evil.example.com/" + "".join(letters) + "ab").value
    assert len(longest.encode()) == MAX_IOC_BYTES

    def save(conn):
        row = {"ioc": longest, "ioc_type": "url", "verdict": "unknown", "result": {}, "created_at": NOW}
        conn.execute(Base.metadata.tables["lookups"].insert(), row)

    on_database(db, save)


def test_an_import_on_postgresql(db, api):
    """The same steps as in test_import.py, which runs on SQLite."""
    command.upgrade(ALEMBIC, "head")
    settings = Settings(_env_file=None, database_url=db)  # no API keys; the api fixture answers for the rest
    content = "ioc\n8.8.8.8\nevil.example.com\nbilling@example.com\n8.8.8.8\n"

    with TestClient(create_app(settings, redis=fakeredis.FakeAsyncRedis(decode_responses=True))) as client:
        assert client.post("/api/v1/lookup", json={"ioc": "8.8.8.8"}).status_code == 200
        batches = [client.post("/api/v1/import", json={"method": "csv", "content": content}).json() for _ in range(2)]
        for batch in batches:
            detail = wait_for_batch(client, batch["batch_id"])
            assert (detail["state"], detail["rejected_count"]) == ("done", 1)
            assert [r["ioc"] for r in detail["rows"]] == ["8.8.8.8", "evil.example.com", "billing@example.com"]
        assert len(client.get("/api/v1/batches").json()) == 2

    def count(table):
        return on_database(db, lambda c: c.execute(text(f"SELECT count(*) FROM {table}")).scalar())

    assert (count("indicators"), count("submission_batches"), count("batch_indicators")) == (3, 3, 7)
    assert (count("lookups"), count("assessments")) == (7, 7)


def test_collecting_on_postgresql(db, api):
    """The same steps as in test_osint.py, which runs on SQLite."""
    command.upgrade(ALEMBIC, "head")
    mock_sources(api)
    settings = Settings(_env_file=None, database_url=db, abusech_auth_key="key", osint_schedule=False)

    with TestClient(create_app(settings, redis=fakeredis.FakeAsyncRedis(decode_responses=True))) as client:
        assert [s["last_run"]["added"] for s in collect(client)] == [2, 2, 2]
        first = client.get("/api/v1/osint/items?limit=4").json()
        rest = client.get("/api/v1/osint/items", params={"limit": 4, "after": first["next"]}).json()
        assert len({i["item_id"] for i in first["items"] + rest["items"]}) == 6
        assert rest["next"] is None
        assert len(client.get("/api/v1/osint/items?entity_type=cve").json()["items"]) == 1
        # No service has a key here, so the verdict comes from the feed alone.
        body = client.post("/api/v1/lookup", json={"ioc": "185.220.101.1"}).json()
        assert (body["verdict"], body["score"]) == ("suspicious", 30)
        assert [(r["source"], r["reported_at"]) for r in body["osint"]] == [("ThreatFox", "2026-12-28T08:00:00Z")]

    def again(conn):
        conn.execute(text("UPDATE osint_sources SET last_run_at = now() - interval '1 hour'"))

    on_database(db, again)
    with TestClient(create_app(settings, redis=fakeredis.FakeAsyncRedis(decode_responses=True))) as client:
        assert [(s["last_run"]["added"], s["last_run"]["duplicates"]) for s in collect(client)] == [(0, 2)] * 3


def indicator(value="185.220.101.1", ioc_type=m.IndicatorType.IPV4, **extra):
    fields = {"ioc_id": uuid4(), "origin": m.IndicatorOrigin.ANALYST, "first_seen": NOW, "last_seen": NOW}
    return m.Indicator(value=value, ioc_type=ioc_type, **(fields | extra))


SECTIONS = {"summary": "", "ioc_breakdown": "", "narrative": "", "attack_mapping": "", "actions": ""}


def one_row_per_table():
    """A small, connected example that uses every table, in an order the links allow."""
    batch = m.SubmissionBatch(batch_id=uuid4(), input_method=m.InputMethod.CSV, valid_count=2)
    ip, url = indicator(batch_id=batch.batch_id), indicator("http://evil.example.com/a", m.IndicatorType.URL)
    source = m.OsintSource(
        source_id=1,
        name="CISA advisories",
        kind=m.SourceKind.TEXT_SOURCE,
        endpoint="https://www.cisa.gov/x.xml",
        interval_minutes=60,
    )
    item = m.OsintItem(item_id=uuid4(), source_id=1, title="A", url="https://www.cisa.gov/a", content_hash="a" * 64)
    run = m.CollectionRun(
        source_id=1, started_at=NOW, finished_at=NOW, health=m.SourceHealth.HEALTHY, received=2, added=1, unreadable=0
    )
    entity = m.Entity(entity_id=uuid4(), entity_type=m.EntityType.CVE, canonical_name="CVE-2026-12345")
    technique = m.AttackTechnique(technique_id="T1566.002", name="Spearphishing Link", tactic_ids=["TA0001"])
    cluster = m.Cluster(cluster_id=uuid4(), label="C-07", size=2)
    report = m.Report(
        report_id=uuid4(),
        cluster_id=cluster.cluster_id,
        sections=SECTIONS,
        executive_summary="x",
        risk_level=m.RiskLevel.HIGH,
        llm_model="x",
        generation_ms=900,
    )
    result = m.EnrichmentResult(
        result_id=uuid4(),
        ioc_id=ip.ioc_id,
        provider=m.EnrichmentProvider.VIRUSTOTAL,
        status=m.EnrichmentStatus.OK,
        country="DE",
        asn=4_294_967_295,
        raw_response={"a": 1},
    )
    rule = m.DetectionRule(
        rule_id=uuid4(),
        ioc_id=ip.ioc_id,
        format=m.RuleFormat.SNORT,
        rule_ref="1000001",
        rule_text="alert",
        status=m.RuleStatus.PASSED,
    )
    asset = m.WatchedAsset(asset_id=uuid4(), asset_type=m.AssetType.DOMAIN, value="bnu.example")
    case = m.Case(case_id=uuid4(), case_ref="CS-1041", title="x")
    return [
        [batch, source, entity, technique, cluster, asset, case],
        [ip, url, item, run, report],
        [
            result,
            rule,
            m.Assessment(
                ioc_id=ip.ioc_id,
                category=m.ThreatCategory.BOTNET,
                confidence=0.91,
                severity_score=87,
                severity_band=m.SeverityBand.CRITICAL,
                verdict=m.Verdict.MALICIOUS,
                factors=["flagged by 3 sources"],
                model_version="0",
            ),
            m.ItemEntity(item_id=item.item_id, entity_id=entity.entity_id, confidence=1),
            m.TechniqueMapping(
                ioc_id=ip.ioc_id,
                technique_id="T1566.002",
                method=m.MappingMethod.KEYWORD,
                confidence=0.5,
                status=m.MappingStatus.UNCONFIRMED,
            ),
            m.IndicatorLink(
                source_ioc=ip.ioc_id, target_ioc=url.ioc_id, link_type=m.LinkType.SHARED_ASN, evidence={"asn": 1}
            ),
            m.BatchIndicator(batch_id=batch.batch_id, ioc_id=ip.ioc_id, row_no=1, waiting_for=["virustotal"]),
            m.ClusterMember(cluster_id=cluster.cluster_id, ioc_id=ip.ioc_id),
            m.ReportEvidence(
                report_id=report.report_id,
                ref_no=1,
                evidence_type=m.EvidenceType.ENRICHMENT,
                evidence_id=result.result_id,
            ),
            m.HuntingLead(
                cluster_id=cluster.cluster_id, title="x", rationale="x", next_step="x", confidence=0.7, priority=1
            ),
            m.AssetAlert(asset_id=asset.asset_id, item_id=item.item_id, severity=m.RiskLevel.LOW, matched_text="x"),
            m.CaseItem(case_id=case.case_id, item_type=m.CaseItemType.INDICATOR, item_ref=ip.ioc_id),
            m.CaseEvent(case_id=case.case_id, to_status=m.CaseStatus.OPEN, note="opened"),
        ],
        [m.RuleValidation(rule_id=rule.rule_id, check_type=m.RuleCheck.SYNTAX, passed=True)],
    ]


def test_every_table_stores_and_returns_a_row(db):
    command.upgrade(ALEMBIC, "head")
    groups = one_row_per_table()
    rows = [row for group in groups for row in group]
    assert {type(row).__tablename__ for row in rows} == set(Base.metadata.tables) - {"lookups"}

    async def go():
        engine = create_async_engine(db, poolclass=NullPool)
        async with AsyncSession(engine) as session:
            for group in groups:
                session.add_all(group)
                await session.flush()
            await session.commit()
            for row in rows:
                await session.refresh(row)
        await engine.dispose()

    asyncio.run(go())
    stored = {type(row): row for row in rows}
    assert stored[m.EnrichmentResult].asn == 4_294_967_295
    assert stored[m.AttackTechnique].tactic_ids == ["TA0001"]
    assert stored[m.Case].status is m.CaseStatus.OPEN


BAD_ROWS = {
    "uq_indicators_value_ioc_type": lambda ioc: indicator(),
    "ck_indicators_value_fits_index": lambda ioc: indicator("http://a.example/" + "\u0627" * 1500, m.IndicatorType.URL),
    "ck_indicators_seen_order": lambda ioc: indicator("8.8.8.8", last_seen=NOW - timedelta(days=1)),
    "fk_indicators_batch_id": lambda ioc: indicator("8.8.8.8", batch_id=uuid4()),
    "ck_enrichment_results_country_code": lambda ioc: m.EnrichmentResult(
        ioc_id=ioc, provider=m.EnrichmentProvider.IPINFO, status=m.EnrichmentStatus.OK, country="de"
    ),
    "ck_assessments_score_and_band_together": lambda ioc: m.Assessment(
        ioc_id=ioc,
        category=m.ThreatCategory.UNCLASSIFIED,
        severity_score=50,
        verdict=m.Verdict.UNKNOWN,
        model_version="0",
    ),
    "ck_entities_cve_format": lambda ioc: m.Entity(entity_type=m.EntityType.CVE, canonical_name="cve-2026-1"),
    "ck_attack_techniques_technique_id_format": lambda ioc: m.AttackTechnique(technique_id="1566", name="x"),
    "ck_indicator_links_different_indicators": lambda ioc: m.IndicatorLink(
        source_ioc=ioc, target_ioc=ioc, link_type=m.LinkType.OTX_PULSE, evidence={}
    ),
    "ck_technique_mappings_one_subject": lambda ioc: m.TechniqueMapping(
        technique_id="T1566", method=m.MappingMethod.KEYWORD, confidence=1, status=m.MappingStatus.CONFIRMED
    ),
    "ck_reports_all_sections_present": lambda ioc: m.Report(
        sections={"summary": "only this"},
        executive_summary="x",
        risk_level=m.RiskLevel.LOW,
        llm_model="x",
        generation_ms=1,
    ),
    "ck_cases_closed_at_only_when_closed": lambda ioc: m.Case(case_ref="CS-1", title="x", closed_at=NOW),
}


def test_the_database_refuses_bad_rows(db):
    command.upgrade(ALEMBIC, "head")

    async def go():
        refused_by = {}
        engine = create_async_engine(db, poolclass=NullPool)
        async with AsyncSession(engine) as session:
            good = indicator()
            ioc_id = good.ioc_id
            session.add(good)
            await session.commit()
        for rule, bad_row in BAD_ROWS.items():
            async with AsyncSession(engine) as session:
                session.add(bad_row(ioc_id))
                try:
                    await session.commit()
                    refused_by[rule] = "nothing"
                except DBAPIError as exc:
                    refused_by[rule] = rule if rule in str(exc.orig) else str(exc.orig)
        await engine.dispose()
        return refused_by

    assert asyncio.run(go()) == {rule: rule for rule in BAD_ROWS}
