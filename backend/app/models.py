"""The database tables from Deliverable 4, Section 5.3 (Table 12).

Each class is named after its entity in the ER diagrams, and its table is the plural:
Indicator is `indicators`. ROLE, ROLE_PERMISSION and USER are not here yet, because the
roles are not confirmed. Columns that will point to a user are marked `user_ref()`.

Changing a table here does not change a real database. Add a migration too (see the README).
Places where a column differs from Table 12 say why in a comment.
"""

from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    ARRAY,
    CHAR,
    JSON,
    BigInteger,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, column_property, mapped_column

from app.db import Base

# The API tests run on SQLite, which has no JSONB and no array type.
# none_as_null: saving None empties the column, instead of storing the JSON word null.
Json = JSON(none_as_null=True).with_variant(JSONB(none_as_null=True), "postgresql")
TextList = JSON(none_as_null=True).with_variant(ARRAY(Text), "postgresql")
Confidence = Numeric(4, 3)


# ---- Fixed lists of allowed values. The database refuses anything else. ----


class InputMethod(StrEnum):
    MANUAL = "manual"
    CSV = "csv"
    TEXT = "text"
    STIX = "stix"


class IndicatorType(StrEnum):
    IPV4 = "ipv4"
    IPV6 = "ipv6"  # not in Table 12, but app/ioc.py already accepts it
    DOMAIN = "domain"
    URL = "url"
    MD5 = "md5"
    SHA1 = "sha1"  # not in Table 12, but app/ioc.py already accepts it
    SHA256 = "sha256"
    EMAIL = "email"


class IndicatorOrigin(StrEnum):
    ANALYST = "analyst"
    OSINT = "osint"


class EnrichmentProvider(StrEnum):
    VIRUSTOTAL = "virustotal"
    ABUSEIPDB = "abuseipdb"
    SHODAN = "shodan"
    OTX = "otx"
    WHOIS = "whois"
    URLSCAN = "urlscan"
    IPINFO = "ipinfo"


class EnrichmentStatus(StrEnum):
    OK = "ok"
    NOT_FOUND = "not_found"  # not in Table 12: the provider answered, but has no record
    NOT_APPLICABLE = "not_applicable"
    RATE_LIMITED = "rate_limited"
    ERROR = "error"


class ThreatCategory(StrEnum):
    MALWARE_C2 = "malware_c2"
    PHISHING = "phishing"
    BOTNET = "botnet"
    RANSOMWARE = "ransomware"
    BENIGN = "benign"
    UNCLASSIFIED = "unclassified"


class SeverityBand(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class Verdict(StrEnum):
    MALICIOUS = "malicious"
    SUSPICIOUS = "suspicious"
    CLEAN = "clean"
    UNKNOWN = "unknown"


class SourceKind(StrEnum):
    STRUCTURED_FEED = "structured_feed"
    TEXT_SOURCE = "text_source"


class SourceHealth(StrEnum):
    HEALTHY = "healthy"
    RATE_LIMITED = "rate_limited"
    FAILING = "failing"


class EntityType(StrEnum):
    THREAT_ACTOR = "threat_actor"
    MALWARE = "malware"
    CVE = "cve"
    INDICATOR = "indicator"


class MappingMethod(StrEnum):
    KEYWORD = "keyword"
    SEMANTIC = "semantic"
    ENTITY_RULE = "entity_rule"
    LLM_CHECK = "llm_check"


class MappingStatus(StrEnum):
    CONFIRMED = "confirmed"
    UNCONFIRMED = "unconfirmed"


class LinkType(StrEnum):
    SHARED_ASN = "shared_asn"
    SHARED_REGISTRAR = "shared_registrar"
    WHOIS_MATCH = "whois_match"
    OTX_PULSE = "otx_pulse"
    RESOLVES_TO = "resolves_to"


class RiskLevel(StrEnum):
    """Used for a report's risk level and an asset alert's severity."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class EvidenceType(StrEnum):
    ENRICHMENT = "enrichment"
    OSINT_ITEM = "osint_item"
    MAPPING = "mapping"
    ASSESSMENT = "assessment"


class RuleFormat(StrEnum):
    SNORT = "snort"
    YARA = "yara"


class RuleStatus(StrEnum):
    PASSED = "passed"
    FAILED = "failed"
    SUPPRESSED = "suppressed"
    APPROVED = "approved"


class RuleCheck(StrEnum):
    SYNTAX = "syntax"
    BENIGN_CORPUS = "benign_corpus"
    DUPLICATE = "duplicate"


class AssetType(StrEnum):
    DOMAIN = "domain"
    IP_RANGE = "ip_range"
    BRAND_KEYWORD = "brand_keyword"


class AlertStatus(StrEnum):
    NEW = "new"
    ESCALATED = "escalated"
    DISMISSED_FALSE_POSITIVE = "dismissed_false_positive"


class CaseStatus(StrEnum):
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    CLOSED = "closed"


class CaseItemType(StrEnum):
    INDICATOR = "indicator"
    REPORT = "report"
    ALERT = "alert"


# ---- Helpers ----


def _enum(cls: type[StrEnum], name: str) -> Enum:
    return Enum(cls, name=name, values_callable=lambda members: [m.value for m in members])


risk_level_enum = _enum(RiskLevel, "risk_level")
source_health_enum = _enum(SourceHealth, "source_health")
case_status_enum = _enum(CaseStatus, "case_status")


def _now() -> datetime:
    return datetime.now(UTC)


def uuid_pk() -> Mapped[UUID]:
    return mapped_column(primary_key=True, default=uuid4)


def set_now() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), default=_now)


def user_ref() -> Mapped[UUID | None]:
    """The id of a user. Empty for now: the link to the users table is added together with login."""
    return mapped_column()


def pg_check(rule: str, name: str) -> CheckConstraint:
    """A rule written with PostgreSQL-only functions, so SQLite skips it."""
    return CheckConstraint(rule, name=name).ddl_if(dialect="postgresql")


def confidence_check() -> CheckConstraint:
    return CheckConstraint("confidence BETWEEN 0 AND 1", name="confidence_range")


# ---- Threat intelligence ----


class SubmissionBatch(Base):
    """One submission by an analyst: a typed indicator, a file or a block of text."""

    __tablename__ = "submission_batches"
    __table_args__ = (CheckConstraint("valid_count >= 0 AND rejected_count >= 0", name="counts_not_negative"),)

    batch_id: Mapped[UUID] = uuid_pk()
    user_id: Mapped[UUID | None] = user_ref()
    input_method: Mapped[InputMethod] = mapped_column(_enum(InputMethod, "input_method"))
    valid_count: Mapped[int] = mapped_column(default=0)
    rejected_count: Mapped[int] = mapped_column(default=0)
    submitted_at: Mapped[datetime] = set_now()


class Indicator(Base):
    """An IP, domain, URL, hash or email address. Each one is stored once."""

    __tablename__ = "indicators"
    __table_args__ = (
        UniqueConstraint("value", "ioc_type"),
        CheckConstraint("value <> ''", name="value_not_empty"),
        # PostgreSQL cannot index a value over about 2,700 bytes, and one non-English letter can take 4 bytes.
        pg_check("octet_length(value) <= 2048", "value_fits_index"),
        CheckConstraint("last_seen >= first_seen", name="seen_order"),
    )

    ioc_id: Mapped[UUID] = uuid_pk()
    value: Mapped[str] = mapped_column(String(2048))
    ioc_type: Mapped[IndicatorType] = mapped_column(_enum(IndicatorType, "ioc_type"))
    # The first batch it came in with. Empty for indicators found in OSINT.
    batch_id: Mapped[UUID | None] = mapped_column(ForeignKey("submission_batches.batch_id"), index=True)
    origin: Mapped[IndicatorOrigin] = mapped_column(_enum(IndicatorOrigin, "indicator_origin"))
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class BatchIndicator(Base):
    """Which indicators a batch contains, and the newest lookup of each one made for that batch.

    Not in Table 12. An indicator is stored once but can be in many batches, and
    indicators.batch_id can only name one of them.
    """

    __tablename__ = "batch_indicators"
    __table_args__ = (CheckConstraint("row_no >= 1", name="row_no_from_one"),)

    batch_id: Mapped[UUID] = mapped_column(
        ForeignKey("submission_batches.batch_id", ondelete="CASCADE"), primary_key=True
    )
    ioc_id: Mapped[UUID] = mapped_column(
        ForeignKey("indicators.ioc_id", ondelete="CASCADE"), primary_key=True, index=True
    )
    row_no: Mapped[int]
    # Empty until the indicator has been looked up.
    lookup_id: Mapped[int | None] = mapped_column(ForeignKey("lookups.id"), index=True)
    # Providers that were out of free requests, so they still have to be asked. Empty when there are none.
    waiting_for: Mapped[list[str] | None] = mapped_column(TextList)


class EnrichmentResult(Base):
    """What one provider said about one indicator at one time."""

    __tablename__ = "enrichment_results"
    __table_args__ = (
        UniqueConstraint("ioc_id", "provider", "queried_at"),
        CheckConstraint("expires_at > queried_at", name="expires_after_query"),
        CheckConstraint("asn > 0", name="asn_positive"),
        pg_check("country ~ '^[A-Z]{2}$'", "country_code"),
    )

    result_id: Mapped[UUID] = uuid_pk()
    ioc_id: Mapped[UUID] = mapped_column(ForeignKey("indicators.ioc_id", ondelete="CASCADE"))
    provider: Mapped[EnrichmentProvider] = mapped_column(_enum(EnrichmentProvider, "enrichment_provider"))
    status: Mapped[EnrichmentStatus] = mapped_column(_enum(EnrichmentStatus, "enrichment_status"))
    reputation: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    country: Mapped[str | None] = mapped_column(CHAR(2))
    # Table 12 says INTEGER, but AS numbers go up to 4,294,967,295, twice what INTEGER holds.
    asn: Mapped[int | None] = mapped_column(BigInteger)
    # Emptied after 90 days (Table 16).
    raw_response: Mapped[dict[str, Any] | None] = mapped_column(Json)
    queried_at: Mapped[datetime] = set_now()
    # Empty when the answer is not cached, such as an error.
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Assessment(Base):
    """Our own result for an indicator: category, severity and verdict (Table 13)."""

    __tablename__ = "assessments"
    __table_args__ = (
        Index("ix_assessments_ioc_id_assessed_at", "ioc_id", "assessed_at"),
        confidence_check(),
        CheckConstraint("severity_score BETWEEN 0 AND 100", name="severity_score_range"),
        CheckConstraint("(severity_score IS NULL) = (severity_band IS NULL)", name="score_and_band_together"),
    )

    assessment_id: Mapped[UUID] = uuid_pk()
    ioc_id: Mapped[UUID] = mapped_column(ForeignKey("indicators.ioc_id", ondelete="CASCADE"))
    category: Mapped[ThreatCategory] = mapped_column(_enum(ThreatCategory, "threat_category"))
    # Empty when the model did not classify the indicator, such as a hash or an email address.
    confidence: Mapped[Decimal | None] = mapped_column(Confidence)
    # Score and band are both empty when no source had data to score.
    severity_score: Mapped[int | None] = mapped_column(SmallInteger)
    severity_band: Mapped[SeverityBand | None] = mapped_column(_enum(SeverityBand, "severity_band"))
    verdict: Mapped[Verdict] = mapped_column(_enum(Verdict, "verdict"))
    factors: Mapped[list[Any]] = mapped_column(Json, default=list)
    model_version: Mapped[str] = mapped_column(String(40))
    assessed_at: Mapped[datetime] = set_now()


class OsintSource(Base):
    """One of the ten places the collectors read from (Table 15)."""

    __tablename__ = "osint_sources"
    __table_args__ = (
        CheckConstraint("source_id BETWEEN 1 AND 10", name="source_id_range"),
        CheckConstraint("endpoint LIKE 'https://%'", name="endpoint_https"),
        CheckConstraint("interval_minutes > 0", name="interval_positive"),
    )

    source_id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, autoincrement=False)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    kind: Mapped[SourceKind] = mapped_column(_enum(SourceKind, "source_kind"))
    endpoint: Mapped[str] = mapped_column(String(2048))
    interval_minutes: Mapped[int]
    health: Mapped[SourceHealth] = mapped_column(source_health_enum, default=SourceHealth.HEALTHY)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CollectionRun(Base):
    """One time that we asked one source for new items.

    Not in Table 12, which has no place for the number of duplicates in each cycle (US-22).
    """

    __tablename__ = "collection_runs"
    __table_args__ = (
        Index("ix_collection_runs_source_id_started_at", "source_id", "started_at"),
        CheckConstraint("added >= 0 AND received >= added AND unreadable >= 0", name="counts_add_up"),
        CheckConstraint("finished_at >= started_at", name="run_order"),
    )

    run_id: Mapped[UUID] = uuid_pk()
    source_id: Mapped[int] = mapped_column(ForeignKey("osint_sources.source_id"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    health: Mapped[SourceHealth] = mapped_column(source_health_enum)
    # received - added is the number of duplicates.
    received: Mapped[int]
    added: Mapped[int]
    unreadable: Mapped[int]
    detail: Mapped[str | None] = mapped_column(Text)


class OsintItem(Base):
    """One article, post or feed entry. The same text or address is stored only once."""

    __tablename__ = "osint_items"
    __table_args__ = (
        CheckConstraint("url LIKE 'http://%' OR url LIKE 'https://%'", name="url_http"),
        pg_check("octet_length(url) <= 2048", "url_fits_index"),
        pg_check("content_hash ~ '^[0-9a-f]{64}$'", "content_hash_sha256"),
    )

    item_id: Mapped[UUID] = uuid_pk()
    source_id: Mapped[int] = mapped_column(ForeignKey("osint_sources.source_id"), index=True)
    title: Mapped[str] = mapped_column(String(500))
    url: Mapped[str] = mapped_column(String(2048), unique=True)
    # Emptied after 90 days (Table 16).
    body: Mapped[str | None] = mapped_column(Text)
    content_hash: Mapped[str] = mapped_column(CHAR(64), unique=True)
    # Empty when the source gives no date.
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)

    # When it was published, or collected if the source gives no date. The feed is sorted by this.
    shown_at = column_property(func.coalesce(published_at, collected_at), deferred=True)


Index("ix_osint_items_shown_at", OsintItem.shown_at.expression, OsintItem.item_id)


class Entity(Base):
    """A threat actor, malware family, CVE or indicator named in OSINT."""

    __tablename__ = "entities"
    __table_args__ = (
        UniqueConstraint("canonical_name", "entity_type"),
        CheckConstraint("canonical_name <> ''", name="name_not_empty"),
        pg_check("octet_length(canonical_name) <= 2048", "name_fits_index"),
        pg_check("entity_type <> 'cve' OR canonical_name ~ '^CVE-[0-9]{4}-[0-9]{4,}$'", "cve_format"),
    )

    entity_id: Mapped[UUID] = uuid_pk()
    entity_type: Mapped[EntityType] = mapped_column(_enum(EntityType, "entity_type"))
    # Table 12 says 200, but an indicator can be a URL, so this is as long as indicators.value.
    canonical_name: Mapped[str] = mapped_column(String(2048))
    created_at: Mapped[datetime] = set_now()


class ItemEntity(Base):
    """Which entities an OSINT item mentions."""

    __tablename__ = "item_entities"
    __table_args__ = (confidence_check(),)

    item_id: Mapped[UUID] = mapped_column(ForeignKey("osint_items.item_id", ondelete="CASCADE"), primary_key=True)
    entity_id: Mapped[UUID] = mapped_column(
        ForeignKey("entities.entity_id", ondelete="CASCADE"), primary_key=True, index=True
    )
    confidence: Mapped[Decimal] = mapped_column(Confidence)


class AttackTechnique(Base):
    """A MITRE ATT&CK technique, such as T1566.002."""

    __tablename__ = "attack_techniques"
    __table_args__ = (pg_check("technique_id ~ '^T[0-9]{4}([.][0-9]{3})?$'", "technique_id_format"),)

    technique_id: Mapped[str] = mapped_column(String(12), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    tactic_ids: Mapped[list[str]] = mapped_column(TextList, default=list)


class TechniqueMapping(Base):
    """Links an indicator or an OSINT item (never both) to an ATT&CK technique."""

    __tablename__ = "technique_mappings"
    __table_args__ = (CheckConstraint("(ioc_id IS NULL) <> (item_id IS NULL)", name="one_subject"), confidence_check())

    mapping_id: Mapped[UUID] = uuid_pk()
    ioc_id: Mapped[UUID | None] = mapped_column(ForeignKey("indicators.ioc_id", ondelete="CASCADE"), index=True)
    item_id: Mapped[UUID | None] = mapped_column(ForeignKey("osint_items.item_id", ondelete="CASCADE"), index=True)
    technique_id: Mapped[str] = mapped_column(ForeignKey("attack_techniques.technique_id"), index=True)
    method: Mapped[MappingMethod] = mapped_column(_enum(MappingMethod, "mapping_method"))
    confidence: Mapped[Decimal] = mapped_column(Confidence)
    status: Mapped[MappingStatus] = mapped_column(_enum(MappingStatus, "mapping_status"))
    created_at: Mapped[datetime] = set_now()


class IndicatorLink(Base):
    """Why two indicators are related, such as a shared network or registrar."""

    __tablename__ = "indicator_links"
    __table_args__ = (CheckConstraint("source_ioc <> target_ioc", name="different_indicators"),)

    link_id: Mapped[UUID] = uuid_pk()
    source_ioc: Mapped[UUID] = mapped_column(ForeignKey("indicators.ioc_id", ondelete="CASCADE"), index=True)
    target_ioc: Mapped[UUID] = mapped_column(ForeignKey("indicators.ioc_id", ondelete="CASCADE"), index=True)
    link_type: Mapped[LinkType] = mapped_column(_enum(LinkType, "link_type"))
    evidence: Mapped[dict[str, Any]] = mapped_column(Json)
    created_at: Mapped[datetime] = set_now()


class Cluster(Base):
    """A group of related indicators, shown as a campaign."""

    __tablename__ = "clusters"
    __table_args__ = (CheckConstraint("size >= 2", name="size_at_least_two"),)

    cluster_id: Mapped[UUID] = uuid_pk()
    label: Mapped[str] = mapped_column(String(20), unique=True)
    size: Mapped[int]
    created_at: Mapped[datetime] = set_now()


class ClusterMember(Base):
    __tablename__ = "cluster_members"

    cluster_id: Mapped[UUID] = mapped_column(ForeignKey("clusters.cluster_id", ondelete="CASCADE"), primary_key=True)
    ioc_id: Mapped[UUID] = mapped_column(
        ForeignKey("indicators.ioc_id", ondelete="CASCADE"), primary_key=True, index=True
    )


# ---- Generated outputs ----


class Report(Base):
    __tablename__ = "reports"
    __table_args__ = (
        pg_check(
            "sections ?& ARRAY['summary', 'ioc_breakdown', 'narrative', 'attack_mapping', 'actions']",
            "all_sections_present",
        ),
        CheckConstraint("generation_ms >= 0", name="generation_ms_not_negative"),
    )

    report_id: Mapped[UUID] = uuid_pk()
    created_by: Mapped[UUID | None] = user_ref()
    cluster_id: Mapped[UUID | None] = mapped_column(ForeignKey("clusters.cluster_id"), index=True)
    sections: Mapped[dict[str, Any]] = mapped_column(Json)
    executive_summary: Mapped[str] = mapped_column(Text)
    risk_level: Mapped[RiskLevel] = mapped_column(risk_level_enum)
    llm_model: Mapped[str] = mapped_column(String(60))
    generation_ms: Mapped[int]
    created_at: Mapped[datetime] = set_now()


class ReportEvidence(Base):
    """The numbered sources a report cites."""

    __tablename__ = "report_evidence"
    __table_args__ = (CheckConstraint("ref_no >= 1", name="ref_no_from_one"),)

    report_id: Mapped[UUID] = mapped_column(ForeignKey("reports.report_id", ondelete="CASCADE"), primary_key=True)
    ref_no: Mapped[int] = mapped_column(SmallInteger, primary_key=True, autoincrement=False)
    evidence_type: Mapped[EvidenceType] = mapped_column(_enum(EvidenceType, "evidence_type"))
    # Points to a different table for each evidence_type, so the code must check that the row exists.
    evidence_id: Mapped[UUID]


class HuntingLead(Base):
    __tablename__ = "hunting_leads"
    __table_args__ = (confidence_check(), CheckConstraint("priority >= 1", name="priority_from_one"))

    lead_id: Mapped[UUID] = uuid_pk()
    cluster_id: Mapped[UUID] = mapped_column(ForeignKey("clusters.cluster_id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    rationale: Mapped[str] = mapped_column(Text)
    next_step: Mapped[str] = mapped_column(Text)
    confidence: Mapped[Decimal] = mapped_column(Confidence)
    priority: Mapped[int] = mapped_column(SmallInteger)
    created_at: Mapped[datetime] = set_now()


class DetectionRule(Base):
    """A Snort or YARA rule. The code must check that the indicator's latest verdict is malicious."""

    __tablename__ = "detection_rules"
    __table_args__ = (CheckConstraint("rule_text <> ''", name="rule_text_not_empty"),)

    rule_id: Mapped[UUID] = uuid_pk()
    ioc_id: Mapped[UUID] = mapped_column(ForeignKey("indicators.ioc_id"), index=True)
    format: Mapped[RuleFormat] = mapped_column(_enum(RuleFormat, "rule_format"))
    rule_ref: Mapped[str] = mapped_column(String(40), unique=True)
    rule_text: Mapped[str] = mapped_column(Text)
    status: Mapped[RuleStatus] = mapped_column(_enum(RuleStatus, "rule_status"))
    approved_by: Mapped[UUID | None] = user_ref()
    created_at: Mapped[datetime] = set_now()


class RuleValidation(Base):
    """The result of one check on one rule."""

    __tablename__ = "rule_validations"
    __table_args__ = (
        UniqueConstraint("rule_id", "check_type"),
        CheckConstraint("passed OR (detail IS NOT NULL AND detail <> '')", name="failure_has_detail"),
    )

    validation_id: Mapped[UUID] = uuid_pk()
    rule_id: Mapped[UUID] = mapped_column(ForeignKey("detection_rules.rule_id", ondelete="CASCADE"))
    check_type: Mapped[RuleCheck] = mapped_column(_enum(RuleCheck, "rule_check"))
    passed: Mapped[bool]
    detail: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = set_now()


# ---- Monitoring and cases ----


class WatchedAsset(Base):
    """A domain, IP range or brand name of ours to look for in OSINT."""

    __tablename__ = "watched_assets"
    __table_args__ = (UniqueConstraint("value", "asset_type"), CheckConstraint("value <> ''", name="value_not_empty"))

    asset_id: Mapped[UUID] = uuid_pk()
    asset_type: Mapped[AssetType] = mapped_column(_enum(AssetType, "asset_type"))
    value: Mapped[str] = mapped_column(String(253))
    added_by: Mapped[UUID | None] = user_ref()
    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = set_now()


class AssetAlert(Base):
    """A watched asset was mentioned in an OSINT item. One alert per pair."""

    __tablename__ = "asset_alerts"
    __table_args__ = (UniqueConstraint("asset_id", "item_id"),)

    alert_id: Mapped[UUID] = uuid_pk()
    asset_id: Mapped[UUID] = mapped_column(ForeignKey("watched_assets.asset_id"))
    item_id: Mapped[UUID] = mapped_column(ForeignKey("osint_items.item_id"), index=True)
    severity: Mapped[RiskLevel] = mapped_column(risk_level_enum)
    matched_text: Mapped[str] = mapped_column(Text)
    status: Mapped[AlertStatus] = mapped_column(_enum(AlertStatus, "alert_status"), default=AlertStatus.NEW)
    reviewed_by: Mapped[UUID | None] = user_ref()
    created_at: Mapped[datetime] = set_now()


class Case(Base):
    """An investigation."""

    __tablename__ = "cases"
    __table_args__ = (CheckConstraint("closed_at IS NULL OR status = 'closed'", name="closed_at_only_when_closed"),)

    case_id: Mapped[UUID] = uuid_pk()
    case_ref: Mapped[str] = mapped_column(String(12), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    owner_id: Mapped[UUID | None] = user_ref()
    status: Mapped[CaseStatus] = mapped_column(case_status_enum, default=CaseStatus.OPEN)
    created_at: Mapped[datetime] = set_now()
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CaseItem(Base):
    __tablename__ = "case_items"

    case_id: Mapped[UUID] = mapped_column(ForeignKey("cases.case_id", ondelete="CASCADE"), primary_key=True)
    item_type: Mapped[CaseItemType] = mapped_column(_enum(CaseItemType, "case_item_type"), primary_key=True)
    # Points to a different table for each item_type, so the code must check that the row exists.
    item_ref: Mapped[UUID] = mapped_column(primary_key=True)
    added_by: Mapped[UUID | None] = user_ref()
    added_at: Mapped[datetime] = set_now()


class CaseEvent(Base):
    """One status change of a case, with a note."""

    __tablename__ = "case_events"
    __table_args__ = (CheckConstraint("note <> ''", name="note_not_empty"),)

    event_id: Mapped[UUID] = uuid_pk()
    case_id: Mapped[UUID] = mapped_column(ForeignKey("cases.case_id", ondelete="CASCADE"), index=True)
    user_id: Mapped[UUID | None] = user_ref()
    # Empty for the first event, when the case is opened.
    from_status: Mapped[CaseStatus | None] = mapped_column(case_status_enum)
    to_status: Mapped[CaseStatus] = mapped_column(case_status_enum)
    note: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = set_now()
