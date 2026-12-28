"""The 23 threat intelligence, output and case tables from Deliverable 4

The user and role tables are not here yet. Columns such as cases.owner_id will point to a
user, so they exist now without that link. A later migration can add it with
op.create_foreign_key, and no table has to be rebuilt.

Revision: 0002
Follows: 0001
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

ENUMS = {
    "alert_status": ("new", "escalated", "dismissed_false_positive"),
    "asset_type": ("domain", "ip_range", "brand_keyword"),
    "case_item_type": ("indicator", "report", "alert"),
    "case_status": ("open", "in_progress", "closed"),
    "enrichment_provider": ("virustotal", "abuseipdb", "shodan", "otx", "whois", "urlscan", "ipinfo"),
    "enrichment_status": ("ok", "not_found", "not_applicable", "rate_limited", "error"),
    "entity_type": ("threat_actor", "malware", "cve", "indicator"),
    "evidence_type": ("enrichment", "osint_item", "mapping", "assessment"),
    "indicator_origin": ("analyst", "osint"),
    "input_method": ("manual", "csv", "text", "stix"),
    "ioc_type": ("ipv4", "ipv6", "domain", "url", "md5", "sha1", "sha256", "email"),
    "link_type": ("shared_asn", "shared_registrar", "whois_match", "otx_pulse", "resolves_to"),
    "mapping_method": ("keyword", "semantic", "entity_rule", "llm_check"),
    "mapping_status": ("confirmed", "unconfirmed"),
    "risk_level": ("low", "medium", "high"),
    "rule_check": ("syntax", "benign_corpus", "duplicate"),
    "rule_format": ("snort", "yara"),
    "rule_status": ("passed", "failed", "suppressed", "approved"),
    "severity_band": ("low", "medium", "high", "critical"),
    "source_health": ("healthy", "rate_limited", "failing"),
    "source_kind": ("structured_feed", "text_source"),
    "threat_category": ("malware_c2", "phishing", "botnet", "ransomware", "benign", "unclassified"),
    "verdict": ("malicious", "suspicious", "clean", "unknown"),
}


def enum(name: str) -> postgresql.ENUM:
    # create_type=False: some lists are used by two tables, so upgrade() creates each one once.
    return postgresql.ENUM(*ENUMS[name], name=name, create_type=False)


def upgrade() -> None:
    for name in ENUMS:
        enum(name).create(op.get_bind(), checkfirst=False)

    op.create_table(
        "attack_techniques",
        sa.Column("technique_id", sa.String(length=12), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("tactic_ids", sa.ARRAY(sa.Text()), nullable=False),
        sa.CheckConstraint(
            "technique_id ~ '^T[0-9]{4}([.][0-9]{3})?$'", name=op.f("ck_attack_techniques_technique_id_format")
        ),
        sa.PrimaryKeyConstraint("technique_id"),
    )
    op.create_table(
        "cases",
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("case_ref", sa.String(length=12), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=True),
        sa.Column("status", enum("case_status"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("closed_at IS NULL OR status = 'closed'", name=op.f("ck_cases_closed_at_only_when_closed")),
        sa.PrimaryKeyConstraint("case_id"),
        sa.UniqueConstraint("case_ref", name=op.f("uq_cases_case_ref")),
    )
    op.create_table(
        "clusters",
        sa.Column("cluster_id", sa.Uuid(), nullable=False),
        sa.Column("label", sa.String(length=20), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("size >= 2", name=op.f("ck_clusters_size_at_least_two")),
        sa.PrimaryKeyConstraint("cluster_id"),
        sa.UniqueConstraint("label", name=op.f("uq_clusters_label")),
    )
    op.create_table(
        "entities",
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("entity_type", enum("entity_type"), nullable=False),
        sa.Column("canonical_name", sa.String(length=2048), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("canonical_name <> ''", name=op.f("ck_entities_name_not_empty")),
        sa.CheckConstraint(
            "entity_type <> 'cve' OR canonical_name ~ '^CVE-[0-9]{4}-[0-9]{4,}$'", name=op.f("ck_entities_cve_format")
        ),
        sa.CheckConstraint("octet_length(canonical_name) <= 2048", name=op.f("ck_entities_name_fits_index")),
        sa.PrimaryKeyConstraint("entity_id"),
        sa.UniqueConstraint("canonical_name", "entity_type", name=op.f("uq_entities_canonical_name_entity_type")),
    )
    op.create_table(
        "osint_sources",
        sa.Column("source_id", sa.SmallInteger(), autoincrement=False, nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("kind", enum("source_kind"), nullable=False),
        sa.Column("endpoint", sa.String(length=2048), nullable=False),
        sa.Column("interval_minutes", sa.Integer(), nullable=False),
        sa.Column("health", enum("source_health"), nullable=False),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("endpoint LIKE 'https://%'", name=op.f("ck_osint_sources_endpoint_https")),
        sa.CheckConstraint("interval_minutes > 0", name=op.f("ck_osint_sources_interval_positive")),
        sa.CheckConstraint("source_id BETWEEN 1 AND 10", name=op.f("ck_osint_sources_source_id_range")),
        sa.PrimaryKeyConstraint("source_id"),
        sa.UniqueConstraint("name", name=op.f("uq_osint_sources_name")),
    )
    op.create_table(
        "submission_batches",
        sa.Column("batch_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("input_method", enum("input_method"), nullable=False),
        sa.Column("valid_count", sa.Integer(), nullable=False),
        sa.Column("rejected_count", sa.Integer(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "valid_count >= 0 AND rejected_count >= 0", name=op.f("ck_submission_batches_counts_not_negative")
        ),
        sa.PrimaryKeyConstraint("batch_id"),
    )
    op.create_table(
        "watched_assets",
        sa.Column("asset_id", sa.Uuid(), nullable=False),
        sa.Column("asset_type", enum("asset_type"), nullable=False),
        sa.Column("value", sa.String(length=253), nullable=False),
        sa.Column("added_by", sa.Uuid(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("value <> ''", name=op.f("ck_watched_assets_value_not_empty")),
        sa.PrimaryKeyConstraint("asset_id"),
        sa.UniqueConstraint("value", "asset_type", name=op.f("uq_watched_assets_value_asset_type")),
    )
    op.create_table(
        "case_events",
        sa.Column("event_id", sa.Uuid(), nullable=False),
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("from_status", enum("case_status"), nullable=True),
        sa.Column("to_status", enum("case_status"), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("note <> ''", name=op.f("ck_case_events_note_not_empty")),
        sa.ForeignKeyConstraint(
            ["case_id"], ["cases.case_id"], name=op.f("fk_case_events_case_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("event_id"),
    )
    op.create_index(op.f("ix_case_events_case_id"), "case_events", ["case_id"])
    op.create_table(
        "case_items",
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("item_type", enum("case_item_type"), nullable=False),
        sa.Column("item_ref", sa.Uuid(), nullable=False),
        sa.Column("added_by", sa.Uuid(), nullable=True),
        sa.Column("added_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["case_id"], ["cases.case_id"], name=op.f("fk_case_items_case_id"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("case_id", "item_type", "item_ref"),
    )
    op.create_table(
        "hunting_leads",
        sa.Column("lead_id", sa.Uuid(), nullable=False),
        sa.Column("cluster_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("rationale", sa.Text(), nullable=False),
        sa.Column("next_step", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Numeric(precision=4, scale=3), nullable=False),
        sa.Column("priority", sa.SmallInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("confidence BETWEEN 0 AND 1", name=op.f("ck_hunting_leads_confidence_range")),
        sa.CheckConstraint("priority >= 1", name=op.f("ck_hunting_leads_priority_from_one")),
        sa.ForeignKeyConstraint(["cluster_id"], ["clusters.cluster_id"], name=op.f("fk_hunting_leads_cluster_id")),
        sa.PrimaryKeyConstraint("lead_id"),
    )
    op.create_index(op.f("ix_hunting_leads_cluster_id"), "hunting_leads", ["cluster_id"])
    op.create_table(
        "indicators",
        sa.Column("ioc_id", sa.Uuid(), nullable=False),
        sa.Column("value", sa.String(length=2048), nullable=False),
        sa.Column("ioc_type", enum("ioc_type"), nullable=False),
        sa.Column("batch_id", sa.Uuid(), nullable=True),
        sa.Column("origin", enum("indicator_origin"), nullable=False),
        sa.Column("first_seen", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("value <> ''", name=op.f("ck_indicators_value_not_empty")),
        sa.CheckConstraint("last_seen >= first_seen", name=op.f("ck_indicators_seen_order")),
        sa.CheckConstraint("octet_length(value) <= 2048", name=op.f("ck_indicators_value_fits_index")),
        sa.ForeignKeyConstraint(["batch_id"], ["submission_batches.batch_id"], name=op.f("fk_indicators_batch_id")),
        sa.PrimaryKeyConstraint("ioc_id"),
        sa.UniqueConstraint("value", "ioc_type", name=op.f("uq_indicators_value_ioc_type")),
    )
    op.create_index(op.f("ix_indicators_batch_id"), "indicators", ["batch_id"])
    op.create_table(
        "osint_items",
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("source_id", sa.SmallInteger(), nullable=False),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("url", sa.String(length=2048), nullable=False),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("content_hash", sa.CHAR(length=64), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("collected_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("content_hash ~ '^[0-9a-f]{64}$'", name=op.f("ck_osint_items_content_hash_sha256")),
        sa.CheckConstraint("url LIKE 'http://%' OR url LIKE 'https://%'", name=op.f("ck_osint_items_url_http")),
        sa.ForeignKeyConstraint(["source_id"], ["osint_sources.source_id"], name=op.f("fk_osint_items_source_id")),
        sa.PrimaryKeyConstraint("item_id"),
        sa.UniqueConstraint("content_hash", name=op.f("uq_osint_items_content_hash")),
    )
    op.create_index(op.f("ix_osint_items_collected_at"), "osint_items", ["collected_at"])
    op.create_index(op.f("ix_osint_items_source_id"), "osint_items", ["source_id"])
    op.create_table(
        "reports",
        sa.Column("report_id", sa.Uuid(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("cluster_id", sa.Uuid(), nullable=True),
        sa.Column("sections", postgresql.JSONB(), nullable=False),
        sa.Column("executive_summary", sa.Text(), nullable=False),
        sa.Column("risk_level", enum("risk_level"), nullable=False),
        sa.Column("llm_model", sa.String(length=60), nullable=False),
        sa.Column("generation_ms", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "sections ?& ARRAY['summary', 'ioc_breakdown', 'narrative', 'attack_mapping', 'actions']",
            name=op.f("ck_reports_all_sections_present"),
        ),
        sa.CheckConstraint("generation_ms >= 0", name=op.f("ck_reports_generation_ms_not_negative")),
        sa.ForeignKeyConstraint(["cluster_id"], ["clusters.cluster_id"], name=op.f("fk_reports_cluster_id")),
        sa.PrimaryKeyConstraint("report_id"),
    )
    op.create_index(op.f("ix_reports_cluster_id"), "reports", ["cluster_id"])
    op.create_table(
        "assessments",
        sa.Column("assessment_id", sa.Uuid(), nullable=False),
        sa.Column("ioc_id", sa.Uuid(), nullable=False),
        sa.Column("category", enum("threat_category"), nullable=False),
        sa.Column("confidence", sa.Numeric(precision=4, scale=3), nullable=True),
        sa.Column("severity_score", sa.SmallInteger(), nullable=True),
        sa.Column("severity_band", enum("severity_band"), nullable=True),
        sa.Column("verdict", enum("verdict"), nullable=False),
        sa.Column("factors", postgresql.JSONB(), nullable=False),
        sa.Column("model_version", sa.String(length=40), nullable=False),
        sa.Column("assessed_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(severity_score IS NULL) = (severity_band IS NULL)", name=op.f("ck_assessments_score_and_band_together")
        ),
        sa.CheckConstraint("confidence BETWEEN 0 AND 1", name=op.f("ck_assessments_confidence_range")),
        sa.CheckConstraint("severity_score BETWEEN 0 AND 100", name=op.f("ck_assessments_severity_score_range")),
        sa.ForeignKeyConstraint(
            ["ioc_id"], ["indicators.ioc_id"], name=op.f("fk_assessments_ioc_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("assessment_id"),
    )
    op.create_index("ix_assessments_ioc_id_assessed_at", "assessments", ["ioc_id", "assessed_at"])
    op.create_table(
        "asset_alerts",
        sa.Column("alert_id", sa.Uuid(), nullable=False),
        sa.Column("asset_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("severity", enum("risk_level"), nullable=False),
        sa.Column("matched_text", sa.Text(), nullable=False),
        sa.Column("status", enum("alert_status"), nullable=False),
        sa.Column("reviewed_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["asset_id"], ["watched_assets.asset_id"], name=op.f("fk_asset_alerts_asset_id")),
        sa.ForeignKeyConstraint(["item_id"], ["osint_items.item_id"], name=op.f("fk_asset_alerts_item_id")),
        sa.PrimaryKeyConstraint("alert_id"),
        sa.UniqueConstraint("asset_id", "item_id", name=op.f("uq_asset_alerts_asset_id_item_id")),
    )
    op.create_index(op.f("ix_asset_alerts_item_id"), "asset_alerts", ["item_id"])
    op.create_table(
        "cluster_members",
        sa.Column("cluster_id", sa.Uuid(), nullable=False),
        sa.Column("ioc_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["cluster_id"], ["clusters.cluster_id"], name=op.f("fk_cluster_members_cluster_id"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["ioc_id"], ["indicators.ioc_id"], name=op.f("fk_cluster_members_ioc_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("cluster_id", "ioc_id"),
    )
    op.create_index(op.f("ix_cluster_members_ioc_id"), "cluster_members", ["ioc_id"])
    op.create_table(
        "detection_rules",
        sa.Column("rule_id", sa.Uuid(), nullable=False),
        sa.Column("ioc_id", sa.Uuid(), nullable=False),
        sa.Column("format", enum("rule_format"), nullable=False),
        sa.Column("rule_ref", sa.String(length=40), nullable=False),
        sa.Column("rule_text", sa.Text(), nullable=False),
        sa.Column("status", enum("rule_status"), nullable=False),
        sa.Column("approved_by", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("rule_text <> ''", name=op.f("ck_detection_rules_rule_text_not_empty")),
        sa.ForeignKeyConstraint(["ioc_id"], ["indicators.ioc_id"], name=op.f("fk_detection_rules_ioc_id")),
        sa.PrimaryKeyConstraint("rule_id"),
        sa.UniqueConstraint("rule_ref", name=op.f("uq_detection_rules_rule_ref")),
    )
    op.create_index(op.f("ix_detection_rules_ioc_id"), "detection_rules", ["ioc_id"])
    op.create_table(
        "enrichment_results",
        sa.Column("result_id", sa.Uuid(), nullable=False),
        sa.Column("ioc_id", sa.Uuid(), nullable=False),
        sa.Column("provider", enum("enrichment_provider"), nullable=False),
        sa.Column("status", enum("enrichment_status"), nullable=False),
        sa.Column("reputation", sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column("country", sa.CHAR(length=2), nullable=True),
        sa.Column("asn", sa.BigInteger(), nullable=True),
        sa.Column("raw_response", postgresql.JSONB(), nullable=True),
        sa.Column("queried_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("country ~ '^[A-Z]{2}$'", name=op.f("ck_enrichment_results_country_code")),
        sa.CheckConstraint("asn > 0", name=op.f("ck_enrichment_results_asn_positive")),
        sa.CheckConstraint("expires_at > queried_at", name=op.f("ck_enrichment_results_expires_after_query")),
        sa.ForeignKeyConstraint(
            ["ioc_id"], ["indicators.ioc_id"], name=op.f("fk_enrichment_results_ioc_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("result_id"),
        sa.UniqueConstraint(
            "ioc_id", "provider", "queried_at", name=op.f("uq_enrichment_results_ioc_id_provider_queried_at")
        ),
    )
    op.create_table(
        "indicator_links",
        sa.Column("link_id", sa.Uuid(), nullable=False),
        sa.Column("source_ioc", sa.Uuid(), nullable=False),
        sa.Column("target_ioc", sa.Uuid(), nullable=False),
        sa.Column("link_type", enum("link_type"), nullable=False),
        sa.Column("evidence", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("source_ioc <> target_ioc", name=op.f("ck_indicator_links_different_indicators")),
        sa.ForeignKeyConstraint(
            ["source_ioc"], ["indicators.ioc_id"], name=op.f("fk_indicator_links_source_ioc"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["target_ioc"], ["indicators.ioc_id"], name=op.f("fk_indicator_links_target_ioc"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("link_id"),
    )
    op.create_index(op.f("ix_indicator_links_source_ioc"), "indicator_links", ["source_ioc"])
    op.create_index(op.f("ix_indicator_links_target_ioc"), "indicator_links", ["target_ioc"])
    op.create_table(
        "item_entities",
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("confidence", sa.Numeric(precision=4, scale=3), nullable=False),
        sa.CheckConstraint("confidence BETWEEN 0 AND 1", name=op.f("ck_item_entities_confidence_range")),
        sa.ForeignKeyConstraint(
            ["entity_id"], ["entities.entity_id"], name=op.f("fk_item_entities_entity_id"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["item_id"], ["osint_items.item_id"], name=op.f("fk_item_entities_item_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("item_id", "entity_id"),
    )
    op.create_index(op.f("ix_item_entities_entity_id"), "item_entities", ["entity_id"])
    op.create_table(
        "report_evidence",
        sa.Column("report_id", sa.Uuid(), nullable=False),
        sa.Column("ref_no", sa.SmallInteger(), autoincrement=False, nullable=False),
        sa.Column("evidence_type", enum("evidence_type"), nullable=False),
        sa.Column("evidence_id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("ref_no >= 1", name=op.f("ck_report_evidence_ref_no_from_one")),
        sa.ForeignKeyConstraint(
            ["report_id"], ["reports.report_id"], name=op.f("fk_report_evidence_report_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("report_id", "ref_no"),
    )
    op.create_table(
        "technique_mappings",
        sa.Column("mapping_id", sa.Uuid(), nullable=False),
        sa.Column("ioc_id", sa.Uuid(), nullable=True),
        sa.Column("item_id", sa.Uuid(), nullable=True),
        sa.Column("technique_id", sa.String(length=12), nullable=False),
        sa.Column("method", enum("mapping_method"), nullable=False),
        sa.Column("confidence", sa.Numeric(precision=4, scale=3), nullable=False),
        sa.Column("status", enum("mapping_status"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("(ioc_id IS NULL) <> (item_id IS NULL)", name=op.f("ck_technique_mappings_one_subject")),
        sa.CheckConstraint("confidence BETWEEN 0 AND 1", name=op.f("ck_technique_mappings_confidence_range")),
        sa.ForeignKeyConstraint(
            ["ioc_id"], ["indicators.ioc_id"], name=op.f("fk_technique_mappings_ioc_id"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["item_id"], ["osint_items.item_id"], name=op.f("fk_technique_mappings_item_id"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["technique_id"], ["attack_techniques.technique_id"], name=op.f("fk_technique_mappings_technique_id")
        ),
        sa.PrimaryKeyConstraint("mapping_id"),
    )
    op.create_index(op.f("ix_technique_mappings_ioc_id"), "technique_mappings", ["ioc_id"])
    op.create_index(op.f("ix_technique_mappings_item_id"), "technique_mappings", ["item_id"])
    op.create_index(op.f("ix_technique_mappings_technique_id"), "technique_mappings", ["technique_id"])
    op.create_table(
        "rule_validations",
        sa.Column("validation_id", sa.Uuid(), nullable=False),
        sa.Column("rule_id", sa.Uuid(), nullable=False),
        sa.Column("check_type", enum("rule_check"), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("detail", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "passed OR (detail IS NOT NULL AND detail <> '')", name=op.f("ck_rule_validations_failure_has_detail")
        ),
        sa.ForeignKeyConstraint(
            ["rule_id"], ["detection_rules.rule_id"], name=op.f("fk_rule_validations_rule_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("validation_id"),
        sa.UniqueConstraint("rule_id", "check_type", name=op.f("uq_rule_validations_rule_id_check_type")),
    )


def downgrade() -> None:
    op.drop_table("rule_validations")
    op.drop_table("technique_mappings")
    op.drop_table("report_evidence")
    op.drop_table("item_entities")
    op.drop_table("indicator_links")
    op.drop_table("enrichment_results")
    op.drop_table("detection_rules")
    op.drop_table("cluster_members")
    op.drop_table("asset_alerts")
    op.drop_table("assessments")
    op.drop_table("reports")
    op.drop_table("osint_items")
    op.drop_table("indicators")
    op.drop_table("hunting_leads")
    op.drop_table("case_items")
    op.drop_table("case_events")
    op.drop_table("watched_assets")
    op.drop_table("submission_batches")
    op.drop_table("osint_sources")
    op.drop_table("entities")
    op.drop_table("clusters")
    op.drop_table("cases")
    op.drop_table("attack_techniques")

    for name in ENUMS:
        enum(name).drop(op.get_bind(), checkfirst=False)
