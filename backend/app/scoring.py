"""The verdict rule of Deliverable 4, Section 5.3, Table 13.

Every provider turns its raw answer into one 0-100 score (higher is worse), and the overall score is
the worst one. The verdict also needs to know which services *flag* the indicator, which means a
strong warning. Module 4's severity scorer will replace the score; the verdict rule stays.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Literal, NamedTuple

from app.ioc import IOC, IP_TYPES
from app.known_safe import is_known_safe

if TYPE_CHECKING:
    from app.schemas import OsintReport, ProviderResult

Label = Literal["malicious", "suspicious", "clean", "unknown"]

MALICIOUS_AT = 60
SUSPICIOUS_AT = 30
# How many services must agree before we say malicious, and how many must answer before we say clean.
MIN_SERVICES = 2

VIRUSTOTAL_FLAGS_AT = 5  # malicious engines
ABUSEIPDB_FLAGS_AT = 75  # percent confidence

# The score of an indicator that is in our own OSINT feed. It makes the verdict at least suspicious.
# The feed is not one of Table 13's services, so it never counts as a flag: reports can be wrong or out of date.
REPORTED_SCORE = 30

# The services that can flag. Shodan, WHOIS and ipinfo.io only give background information.
_NAMES = {"virustotal": "VirusTotal", "abuseipdb": "AbuseIPDB", "otx": "AlienVault OTX", "urlscan": "URLScan.io"}


class Verdict(NamedTuple):
    label: Label
    score: int | None
    explanation: str  # one or two sentences that say why
    reasons: list[str]  # what each source said


def flags(result: ProviderResult) -> bool:
    """Whether this service gives a strong warning, as Table 13 defines it for each service."""
    # Read from the saved answer, so that answers cached before this rule existed work too.
    score = result.score or 0
    match result.provider:
        case "virustotal":
            return result.data.get("last_analysis_stats", {}).get("malicious", 0) >= VIRUSTOTAL_FLAGS_AT
        case "abuseipdb":
            return score >= ABUSEIPDB_FLAGS_AT
        case "otx":
            return score > 0  # in a pulse, and not on OTX's own list of known good addresses
        case "urlscan":
            return score >= MALICIOUS_AT
    return False


def provider_label(result: ProviderResult) -> Label:
    """The label on one service's own card."""
    if result.score is None:
        return "unknown"
    if result.score >= MALICIOUS_AT and flags(result):
        return "malicious"
    return "suspicious" if result.score >= SUSPICIOUS_AT or flags(result) else "clean"


def _answered(result: ProviderResult, ioc: IOC) -> bool:
    """Whether this service could have flagged the indicator and looked at it. "No record" is not an opinion."""
    if result.status != "ok" or result.provider not in _NAMES:
        return False
    if result.provider == "otx":
        return True  # "not in any pulse" is an answer, although it gives no score
    if result.provider == "urlscan" and ioc.type not in IP_TYPES:
        return bool(result.data.get("pages"))  # scans were read, and no malicious verdict also gives no score
    return result.score is not None


def decide(ioc: IOC, results: list[ProviderResult], reports: list[OsintReport]) -> Verdict:
    """`results` is what the services say now, `reports` what our own OSINT feed has on the indicator."""
    reasons = [f"osint: {r.reason}" for r in reports]
    reasons += [f"{r.provider}: {r.reason}" for r in results if r.status in ("ok", "not_found")]

    # On a known safe address only strong evidence counts. OTX scores 50 at most, so it never does.
    safe = is_known_safe(ioc)
    ignored = [r for r in results if safe and 0 < (r.score or 0) < MALICIOUS_AT]
    counted = [r for r in results if r not in ignored]

    scores = [r.score for r in counted if r.score is not None] + [0] * len(ignored)
    if reports:
        scores.append(REPORTED_SCORE)
    score = max(scores, default=None)
    flagged = [r for r in counted if flags(r)]
    answered = [r for r in results if _answered(r, ioc)]

    # Table 13, from top to bottom: the first row that fits wins.
    if score is not None and score >= MALICIOUS_AT and len(flagged) >= MIN_SERVICES:
        return Verdict("malicious", score, f"Flagged by {_names(flagged)}.", reasons)

    if flagged or (score is not None and score >= SUSPICIOUS_AT):
        why = []
        if flagged:
            why.append(f"Only {_names(flagged)} flags it, and Malicious needs at least {MIN_SERVICES} services.")
        elif worst := max((r for r in counted if (r.score or 0) >= SUSPICIOUS_AT), key=lambda r: r.score, default=None):
            why.append(f"{_names([worst])} gives it a score of {worst.score}, which is too weak to count as a flag.")
        if reports:
            sources = _join(sorted({r.source for r in reports}))
            why.append(f"{sources} reported it in our own OSINT feed.")
        return Verdict("suspicious", score, " ".join(why), reasons)

    if len(answered) >= MIN_SERVICES:
        why = f"{_names(answered)} answered, and none of them flags it."
        if ignored:
            why = f"This is a known safe address, so the weak warning from {_names(ignored)} does not count."
        return Verdict("clean", score or 0, why, reasons)

    who = f"Only {_names(answered)}" if answered else "No service that can flag it"
    return Verdict("unknown", score, f"{who} has an answer, and Clean needs at least {MIN_SERVICES}.", reasons)


def _names(results: list[ProviderResult]) -> str:
    return _join([_NAMES[r.provider] for r in results])


def _join(names: list[str]) -> str:
    return " and ".join(filter(None, [", ".join(names[:-1]), names[-1]]))
