import asyncio
import logging
from typing import Any
from urllib.parse import quote

import httpx

from app.ioc import IOC, IOCType
from app.providers.base import Provider
from app.schemas import ProviderResult

log = logging.getLogger(__name__)

_SECTION_TYPE = {
    IOCType.IPV4: "IPv4",
    IOCType.IPV6: "IPv6",
    IOCType.DOMAIN: "domain",
    IOCType.URL: "url",
    IOCType.MD5: "file",
    IOCType.SHA1: "file",
    IOCType.SHA256: "file",
}

# Being in a pulse means someone shared it, not that it is bad (8.8.8.8 is in thousands),
# so OTX alone can raise an indicator to suspicious but never to malicious.
_MAX_SCORE = 50

# OTX puts Tor exit nodes in the same "validation" list as its whitelists. Being a Tor exit is a
# fact about the address, not a sign that it is safe, so it must not count as known good.
_TOR_SOURCE = "tor_exits"


class OTX(Provider):
    """AlienVault OTX indicator API, 'general' section."""

    name = "otx"
    supports = frozenset(_SECTION_TYPE)
    base_url = "https://otx.alienvault.com/api/v1/indicators"

    def __init__(self, api_key: str, client: httpx.AsyncClient, *, try_seconds: float, total_seconds: float):
        super().__init__(api_key, client)
        self.try_seconds = try_seconds
        self.total_seconds = total_seconds

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        value = quote(ioc.value, safe=":/")
        body = await self._get_with_retry(f"{self.base_url}/{_SECTION_TYPE[ioc.type]}/{value}/general")
        pulse_info = body.get("pulse_info") or {}
        count = int(pulse_info.get("count", 0))
        validation = body.get("validation") or []
        is_tor = any(v.get("source") == _TOR_SOURCE for v in validation)
        notes = [v.get("name") or v.get("message") or v.get("source") for v in validation]
        data = {
            "pulse_count": count,
            "pulses": [p.get("name") for p in (pulse_info.get("pulses") or [])[:5]],
            "validation": notes,
            "tor_exit": is_tor,
        }
        # A Tor exit is scored on its pulses even when it also sits in a whitelisted network range.
        if notes and not is_tor:
            return self._result("ok", score=0, reason="known good: " + "; ".join(map(str, notes)), data=data)
        prefix = "Tor exit node, " if is_tor else ""
        if count == 0:
            return self._result("ok", reason=f"{prefix}not in any OTX pulse", data=data)
        reason = f"{prefix}appears in {count} OTX pulses"
        return self._result("ok", score=min(_MAX_SCORE, 10 * count), reason=reason, data=data)

    async def _get_with_retry(self, url: str) -> Any:
        """Try once more after a timeout, but never spend more than total_seconds on both tries."""
        headers = {"X-OTX-API-KEY": self.api_key}
        try:
            async with asyncio.timeout(self.total_seconds):
                try:
                    return await self._get_json(url, headers=headers, timeout=self.try_seconds)
                except httpx.TimeoutException as exc:
                    log.warning("otx timed out (%s), trying once more", type(exc).__name__)
                    return await self._get_json(url, headers=headers, timeout=self.try_seconds)
        except TimeoutError as exc:
            # Report running out of total time the same way as any other slow answer.
            raise httpx.ReadTimeout(f"no answer within {self.total_seconds} seconds") from exc
