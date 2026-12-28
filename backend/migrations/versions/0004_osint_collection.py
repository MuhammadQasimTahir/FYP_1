"""Results of each OSINT collection, and no repeated addresses in osint_items

Nothing was stored in osint_items before this, so the new rules cannot fail on old rows.

Revision: 0004
Follows: 0003
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    health = postgresql.ENUM("healthy", "rate_limited", "failing", name="source_health", create_type=False)
    op.create_table(
        "collection_runs",
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("source_id", sa.SmallInteger(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("health", health, nullable=False),
        sa.Column("received", sa.Integer(), nullable=False),
        sa.Column("added", sa.Integer(), nullable=False),
        sa.Column("unreadable", sa.Integer(), nullable=False),
        sa.Column("detail", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "added >= 0 AND received >= added AND unreadable >= 0", name=op.f("ck_collection_runs_counts_add_up")
        ),
        sa.CheckConstraint("finished_at >= started_at", name=op.f("ck_collection_runs_run_order")),
        sa.ForeignKeyConstraint(
            ["source_id"], ["osint_sources.source_id"], name=op.f("fk_collection_runs_source_id")
        ),
        sa.PrimaryKeyConstraint("run_id"),
    )
    op.create_index("ix_collection_runs_source_id_started_at", "collection_runs", ["source_id", "started_at"])
    op.create_check_constraint(op.f("ck_osint_items_url_fits_index"), "osint_items", "octet_length(url) <= 2048")
    op.create_unique_constraint(op.f("uq_osint_items_url"), "osint_items", ["url"])
    op.create_index(
        "ix_osint_items_shown_at", "osint_items", [sa.text("coalesce(published_at, collected_at)"), "item_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_osint_items_shown_at", "osint_items")
    op.drop_constraint(op.f("uq_osint_items_url"), "osint_items")
    op.drop_constraint(op.f("ck_osint_items_url_fits_index"), "osint_items")
    op.drop_table("collection_runs")
