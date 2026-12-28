from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, DateTime, MetaData, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# lookups.id is a 32-bit INTEGER column, so no row can have a larger id.
MAX_LOOKUP_ID = 2**31 - 1


class Base(DeclarativeBase):
    # Fixed names for rules and links, so a later migration can find and change them.
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_N_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
        }
    )


class Lookup(Base):
    """One row per enrichment request, with the full JSON answer the analyst saw."""

    __tablename__ = "lookups"

    id: Mapped[int] = mapped_column(primary_key=True)
    ioc: Mapped[str] = mapped_column(Text, index=True)
    ioc_type: Mapped[str] = mapped_column(String(16))
    verdict: Mapped[str] = mapped_column(String(16))
    score: Mapped[int | None]
    result: Mapped[dict[str, Any]] = mapped_column(JSON().with_variant(JSONB, "postgresql"), default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
