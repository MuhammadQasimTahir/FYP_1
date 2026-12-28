"""Collect threat reports from open sources on a schedule (Module 3, UC-17)."""

import httpx

from app.config import Settings
from app.osint.base import Collector
from app.osint.malwarebazaar import MalwareBazaar
from app.osint.threatfox import ThreatFox
from app.osint.urlhaus import URLhaus

# To add a source: write its class in a new file here, and add it to this list.
COLLECTORS: tuple[type[Collector], ...] = (ThreatFox, URLhaus, MalwareBazaar)


def build_collectors(settings: Settings, client: httpx.AsyncClient) -> list[Collector]:
    return [cls(settings, client) for cls in COLLECTORS]
