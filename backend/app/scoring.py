"""Placeholder verdict rules for the vertical slice.

Every provider turns its raw answer into one 0-100 score (higher is worse). The same
thresholds turn any score into a label, and the overall verdict takes the worst score.
Module 4's severity scorer replaces this; keep the rules simple enough to defend in a viva.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Literal

if TYPE_CHECKING:
    from app.schemas import ProviderResult

Label = Literal["malicious", "suspicious", "clean", "unknown"]

MALICIOUS_AT = 60
SUSPICIOUS_AT = 10


def label_for(score: int | None) -> Label:
    if score is None:
        return "unknown"
    if score >= MALICIOUS_AT:
        return "malicious"
    if score >= SUSPICIOUS_AT:
        return "suspicious"
    return "clean"


def combine(results: list[ProviderResult]) -> tuple[Label, int | None, list[str]]:
    reasons = [f"{r.provider}: {r.reason}" for r in results if r.status in ("ok", "not_found")]
    scores = [r.score for r in results if r.score is not None]
    score = max(scores) if scores else None
    return label_for(score), score, reasons
