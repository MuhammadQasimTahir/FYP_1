"""The lookups table

Before migrations existed, the app created this table itself when it started. So on an
older database it is already there, and this step leaves it and its rows as they are.

Revision: 0001
Follows: nothing
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "lookups",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ioc", sa.Text(), nullable=False),
        sa.Column("ioc_type", sa.String(16), nullable=False),
        sa.Column("verdict", sa.String(16), nullable=False),
        sa.Column("score", sa.Integer(), nullable=True),
        sa.Column("result", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        if_not_exists=True,
    )
    op.create_index("ix_lookups_ioc", "lookups", ["ioc"], if_not_exists=True)


def downgrade() -> None:
    """Keep the table: it may be older than this migration, and it holds the saved lookups."""
