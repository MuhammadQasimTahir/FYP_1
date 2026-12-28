"""Placeholder verdict rules for the vertical slice.

Every provider turns its raw answer into one 0-100 score (higher is worse). The same
thresholds turn any score into a label, and the overall verdict takes the worst score.
Module 4's severity scorer replaces this; keep the rules simple enough to defend in a viva.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Literal

if TYPE_CHECKING:
    from app.schemas import OsintReport, ProviderResult

Label = Literal["malicious", "suspicious", "clean", "unknown"]

MALICIOUS_AT = 60
SUSPICIOUS_AT = 10
# The score of an indicator that is in our own OSINT feed. It makes the verdict at least suspicious.
# It stays below malicious however many reports there are, because reports can be wrong or out of date.
REPORTED_SCORE = 30


def label_for(score: int | None) -> Label:
    if score is None:
        return "unknown"
    if score >= MALICIOUS_AT:
        return "malicious"
    if score >= SUSPICIOUS_AT:
        return "suspicious"
    return "clean"


def combine(results: list[ProviderResult], reports: list[OsintReport]) -> tuple[Label, int | None, list[str]]:
    """`results` is what the services say now, `reports` what our own OSINT feed has on the indicator."""
    reasons = [f"osint: {r.reason}" for r in reports]
    reasons += [f"{r.provider}: {r.reason}" for r in results if r.status in ("ok", "not_found")]
    scores = [r.score for r in results if r.score is not None]
    if reports:
        scores.append(REPORTED_SCORE)
    score = max(scores) if scores else None
    return label_for(score), score, reasons
