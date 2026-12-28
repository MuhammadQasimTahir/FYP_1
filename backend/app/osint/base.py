import hashlib
import logging
import re
from abc import ABC, abstractmethod
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, ClassVar

import httpx

from app.config import Settings
from app.ioc import IOC, InvalidIOC, parse_ioc
from app.models import SourceKind

log = logging.getLogger(__name__)

# A feed can take a while to send thousands of entries.
_TIMEOUT_SECONDS = 30.0
_CVE = re.compile(r"CVE-\d{4}-\d{4,}", re.IGNORECASE)
_MAX_URL_BYTES = 2048


class SourceError(Exception):
    """The source did not give us its data. The message is shown on the OSINT Feed page."""


class RateLimited(SourceError):
    """The source is out of free requests for now."""


@dataclass(frozen=True)
class Entry:
    """One report from a source, already cleaned."""

    title: str  # "what it is: the indicator or file". Lookups show the part before the first ": "
    url: str  # the source's own page about it, never the malicious address
    body: str
    published_at: datetime | None = None
    iocs: tuple[IOC, ...] = ()
    # Malware names, each with how sure the source is (0 to 1).
    malware: dict[str, float] = field(default_factory=dict)
    cves: frozenset[str] = frozenset()

    @property
    def content_hash(self) -> str:
        return hashlib.sha256(self.body.encode()).hexdigest()


@dataclass(frozen=True)
class Fetched:
    entries: list[Entry]
    unreadable: int = 0  # entries that did not have the expected shape, so they were left out


class Collector(ABC):
    """One OSINT source. Subclasses say where it is and how one of its rows becomes an Entry."""

    source_id: ClassVar[int]  # its row in Deliverable 4, Table 15
    name: ClassVar[str]
    kind: ClassVar[SourceKind]
    endpoint: ClassVar[str]
    # The name of its key in .env, in lower case as in Settings. None when it needs no key.
    key_setting: ClassVar[str | None] = None

    def __init__(self, settings: Settings, client: httpx.AsyncClient):
        self.api_key: str = getattr(settings, self.key_setting).strip() if self.key_setting else ""
        self.client = client

    @property
    def ready(self) -> bool:
        return self.key_setting is None or bool(self.api_key)

    async def fetch(self, since: datetime | None) -> Fetched:
        """Get the newest entries. `since` is when this source last worked, or None the first time.

        Entries we already have may come again; the store leaves them out.
        """
        rows = await self._rows(since)
        entries = []
        for row in rows:
            try:
                entry = self._entry(row)
                if not entry.body or len(entry.url.encode()) > _MAX_URL_BYTES:
                    raise ValueError("no text, or its address is too long")
                entries.append(entry)
            except (ValueError, LookupError, TypeError, AttributeError) as exc:
                log.warning("%s sent an entry that could not be read: %r", self.name, exc)
        if rows and not entries:
            raise SourceError("none of its entries could be read; its format may have changed")
        return Fetched(entries, unreadable=len(rows) - len(entries))

    @abstractmethod
    async def _rows(self, since: datetime | None) -> list[Any]: ...

    @abstractmethod
    def _entry(self, row: Any) -> Entry: ...

    async def _request(self, method: str, url: str, **options: Any) -> httpx.Response:
        try:
            resp = await self.client.request(method, url, timeout=_TIMEOUT_SECONDS, **options)
        except httpx.TimeoutException as exc:
            raise SourceError("it took too long to answer") from exc
        except httpx.HTTPError as exc:
            raise SourceError(f"could not connect to it ({type(exc).__name__})") from exc
        if resp.status_code == 429:
            raise RateLimited("out of free requests for now")
        if resp.status_code in (401, 403) and self.key_setting:
            raise SourceError(f"it refused the key; check {self.key_setting.upper()} in .env")
        if resp.status_code != 200:
            raise SourceError(f"it answered with HTTP {resp.status_code}")
        return resp


class AbuseCh(Collector):
    """The three abuse.ch sources. They share one free key and answer in the same way."""

    kind = SourceKind.STRUCTURED_FEED
    key_setting = "abusech_auth_key"

    async def _query(self, method: str, url: str, list_name: str, **options: Any) -> list[Any]:
        resp = await self._request(method, url, headers={"Auth-Key": self.api_key}, **options)
        try:
            answer = resp.json()
            status = answer["query_status"]
        except (ValueError, LookupError, TypeError) as exc:
            raise SourceError("its answer was not in the expected format") from exc
        if status in ("no_result", "no_results"):
            return []
        if status != "ok":
            raise SourceError(f"it answered: {clean(status)[:100]}")
        rows = answer.get(list_name) or []
        if not isinstance(rows, list):
            raise SourceError("its answer was not in the expected format")
        return rows


# ---- Helpers for turning a row into an Entry ----


def clean(value: Any) -> str:
    """Text that is safe to store: no control characters, no broken Unicode and no repeated spaces."""
    if value is None:
        return ""
    text = re.sub(r"[\x00-\x1f\x7f-\x9f]", " ", str(value)).encode("utf-8", "replace").decode()
    return re.sub(r"\s+", " ", text).strip()


def lines(*pairs: tuple[str, Any]) -> str:
    """One "Name: value" line for each value that is not empty."""
    texts = ((name, ", ".join(filter(None, map(clean, v))) if isinstance(v, list) else clean(v)) for name, v in pairs)
    return "\n".join(f"{name}: {text}" for name, text in texts if text)


def parse_time(value: str | None) -> datetime | None:
    """abuse.ch writes UTC times as "2026-12-28 10:00:00", with or without " UTC" at the end."""
    if not value:
        return None
    time = datetime.fromisoformat(value.removesuffix("UTC").strip())
    time = time.replace(tzinfo=UTC) if time.tzinfo is None else time.astimezone(UTC)
    return min(time, datetime.now(UTC))


def as_utc(time: datetime | None) -> datetime | None:
    """PostgreSQL gives times with their zone. SQLite, used by the tests, drops it."""
    return time.replace(tzinfo=UTC) if time and time.tzinfo is None else time


def find_iocs(*values: str) -> tuple[IOC, ...]:
    """The values that are indicators. Private addresses and the like are left out."""
    found = []
    for value in values:
        try:
            found.append(parse_ioc(value))
        except InvalidIOC:
            continue
    return tuple(found)


def find_cves(tags: Iterable[Any] | None) -> frozenset[str]:
    return frozenset(cve.upper() for tag in tags or () for cve in _CVE.findall(str(tag)))


def malware_name(value: Any) -> str:
    """The name, or nothing when the source does not know which malware it is."""
    name = clean(value)
    return "" if name.lower().startswith(("unknown", "n/a")) or len(name) > 200 else name
