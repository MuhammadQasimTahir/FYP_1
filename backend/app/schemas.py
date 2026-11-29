from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, computed_field

from app.ioc import IOCType
from app.scoring import Label, label_for

# ok: the provider answered. not_found: it has no record. skipped: no API key.
# unsupported: it does not cover this indicator type. error: the call failed.
Status = Literal["ok", "not_found", "skipped", "unsupported", "error"]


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
        return label_for(self.score)


class LookupRequest(BaseModel):
    ioc: str = Field(min_length=1, max_length=2048, examples=["185.220.101.1"])


class LookupResponse(BaseModel):
    id: int
    ioc: str
    ioc_type: IOCType
    verdict: Label
    score: int | None
    reasons: list[str]
    providers: list[ProviderResult]
    created_at: datetime
