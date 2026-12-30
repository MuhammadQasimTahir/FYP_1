from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, computed_field

from app.extract import MAX_CONTENT_CHARS
from app.ioc import IOCType
from app.scoring import Label, provider_label

# ok: the provider answered. not_found: it has no record. skipped: no API key.
# unsupported: it does not cover this indicator type. rate_limited: its free limit is used up
# for now. error: the call failed.
Status = Literal["ok", "not_found", "skipped", "unsupported", "rate_limited", "error"]


class ProviderResult(BaseModel):
    provider: str
    status: Status
    score: int | None = None
    reason: str = ""
    data: dict[str, Any] = Field(default_factory=dict)
    cached: bool = False

    @computed_field
    @property
    def label(self) -> Label:
        return provider_label(self)


class OsintReport(BaseModel):
    """What one source in our own OSINT feed says about an indicator."""

    source: str
    what: str  # what it was reported as, such as "Cobalt Strike, control server"
    count: int  # how many times this source reported it as this, for example once for each port
    url: str  # the source's page about the newest of these reports
    reported_at: datetime  # when the newest was published, or collected if the source gives no date

    @property
    def reason(self) -> str:
        return f"reported by {self.source} as: {self.what}" + (f" ({self.count} reports)" if self.count > 1 else "")


class LookupRequest(BaseModel):
    ioc: str = Field(min_length=1, max_length=2048, examples=["185.220.101.1"])


class LookupResponse(BaseModel):
    id: int
    ioc: str
    ioc_type: IOCType
    verdict: Label
    score: int | None
    # Why this verdict, in one or two sentences. Empty for lookups saved before the Deliverable 4 rule was used.
    explanation: str = ""
    reasons: list[str]
    providers: list[ProviderResult]
    # Empty when the indicator is not in our feed, and for lookups saved before the feed was checked.
    osint: list[OsintReport] = Field(default_factory=list)
    created_at: datetime


ImportMethod = Literal["csv", "text", "stix"]


class ImportRequest(BaseModel):
    method: ImportMethod
    content: str = Field(min_length=1, max_length=MAX_CONTENT_CHARS, examples=["ioc\n185.220.101.1\nhxxp://example[.]com/a"])


class PreviewRow(BaseModel):
    row: int
    raw: str
    # Both empty when the row is rejected.
    ioc: str | None
    ioc_type: IOCType | None
    reason: str


class ImportPreview(BaseModel):
    method: ImportMethod
    column: str | None  # the CSV column the indicators came from
    valid_count: int
    rejected_count: int
    rows: list[PreviewRow]


class BatchSummary(BaseModel):
    batch_id: UUID
    method: ImportMethod
    submitted_at: datetime
    valid_count: int
    rejected_count: int
    finished_count: int
    # running: working on it, or waiting for a provider's free limit. done: every indicator is finished.
    # stopped: some are not finished and nothing is running; ask for /enrich to continue.
    state: Literal["running", "done", "stopped"]


class BatchRow(BaseModel):
    row: int
    ioc: str
    ioc_type: IOCType
    # Empty until the indicator has been looked up.
    lookup_id: int | None
    verdict: Label | None
    score: int | None
    waiting_for: list[str]


class BatchDetail(BatchSummary):
    rows: list[BatchRow]
