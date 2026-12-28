"""Which indicators each submission contains

An indicator is stored once but can be in many submissions, and indicators.batch_id can
only name one of them.

Revision: 0003
Follows: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "batch_indicators",
        sa.Column("batch_id", sa.Uuid(), nullable=False),
        sa.Column("ioc_id", sa.Uuid(), nullable=False),
        sa.Column("row_no", sa.Integer(), nullable=False),
        sa.Column("lookup_id", sa.Integer(), nullable=True),
        sa.Column("waiting_for", sa.ARRAY(sa.Text()), nullable=True),
        sa.CheckConstraint("row_no >= 1", name=op.f("ck_batch_indicators_row_no_from_one")),
        sa.ForeignKeyConstraint(
            ["batch_id"],
            ["submission_batches.batch_id"],
            name=op.f("fk_batch_indicators_batch_id"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["ioc_id"], ["indicators.ioc_id"], name=op.f("fk_batch_indicators_ioc_id"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["lookup_id"], ["lookups.id"], name=op.f("fk_batch_indicators_lookup_id")),
        sa.PrimaryKeyConstraint("batch_id", "ioc_id"),
    )
    op.create_index("ix_batch_indicators_ioc_id", "batch_indicators", ["ioc_id"])
    op.create_index("ix_batch_indicators_lookup_id", "batch_indicators", ["lookup_id"])


def downgrade() -> None:
    op.drop_table("batch_indicators")
