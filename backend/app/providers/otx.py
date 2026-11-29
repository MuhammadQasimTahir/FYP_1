from urllib.parse import quote

from app.ioc import IOC, IOCType
from app.providers.base import Provider
from app.schemas import ProviderResult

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


class OTX(Provider):
    """AlienVault OTX indicator API, 'general' section."""

    name = "otx"
    supports = frozenset(_SECTION_TYPE)
    base_url = "https://otx.alienvault.com/api/v1/indicators"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        value = quote(ioc.value, safe=":/")
        body = await self._get_json(
            f"{self.base_url}/{_SECTION_TYPE[ioc.type]}/{value}/general",
            headers={"X-OTX-API-KEY": self.api_key},
        )
        pulse_info = body.get("pulse_info") or {}
        count = int(pulse_info.get("count", 0))
        known_good = [v.get("name") or v.get("message") or v.get("source") for v in body.get("validation") or []]
        data = {
            "pulse_count": count,
            "pulses": [p.get("name") for p in (pulse_info.get("pulses") or [])[:5]],
            "validation": known_good,
        }
        if known_good:
            return self._result("ok", score=0, reason="known good: " + "; ".join(map(str, known_good)), data=data)
        if count == 0:
            return self._result("ok", reason="not in any OTX pulse", data=data)
        return self._result("ok", score=min(_MAX_SCORE, 10 * count), reason=f"appears in {count} OTX pulses", data=data)
