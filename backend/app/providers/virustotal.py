import base64

from app.ioc import HASH_TYPES, IOC, IP_TYPES, IOCType
from app.providers.base import Provider
from app.schemas import ProviderResult

_EXTRA_FIELDS = ("reputation", "country", "asn", "as_owner", "registrar", "meaningful_name", "type_description")


class VirusTotal(Provider):
    """VirusTotal API v3. Free tier: 4 requests a minute, 500 a day."""

    name = "virustotal"
    supports = frozenset(IOCType) - {IOCType.EMAIL}
    base_url = "https://www.virustotal.com/api/v3"

    def _path(self, ioc: IOC) -> str:
        if ioc.type in IP_TYPES:
            return f"/ip_addresses/{ioc.value}"
        if ioc.type in HASH_TYPES:
            return f"/files/{ioc.value}"
        if ioc.type == IOCType.URL:
            # VirusTotal identifies a URL by its unpadded url-safe base64 form.
            return "/urls/" + base64.urlsafe_b64encode(ioc.value.encode()).decode().rstrip("=")
        return f"/domains/{ioc.value}"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        body = await self._get_json(self.base_url + self._path(ioc), headers={"x-apikey": self.api_key})
        attrs = body["data"]["attributes"]
        stats = attrs.get("last_analysis_stats") or {}
        malicious = stats.get("malicious", 0)
        suspicious = stats.get("suspicious", 0)
        engines = sum(v for v in stats.values() if isinstance(v, int))

        data = {"last_analysis_stats": stats} | {k: attrs[k] for k in _EXTRA_FIELDS if k in attrs}
        if engines == 0:
            return self._result("ok", reason="no engine results yet", data=data)

        reason = f"{malicious} of {engines} engines flag it as malicious"
        if suspicious:
            reason += f", {suspicious} as suspicious"
        # Three or more malicious engines reaches the malicious threshold (60).
        score = min(100, 20 * malicious + 10 * suspicious)
        return self._result("ok", score=score, reason=reason, data=data)
