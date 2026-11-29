from app.ioc import IOC, IP_TYPES
from app.providers.base import Provider
from app.schemas import ProviderResult

_EXTRA_FIELDS = ("countryCode", "isp", "usageType", "domain", "totalReports", "isWhitelisted", "lastReportedAt")


class AbuseIPDB(Provider):
    """AbuseIPDB API v2 check endpoint. IP addresses only. Free tier: 1,000 checks a day."""

    name = "abuseipdb"
    supports = IP_TYPES
    url = "https://api.abuseipdb.com/api/v2/check"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        body = await self._get_json(
            self.url,
            headers={"Key": self.api_key, "Accept": "application/json"},
            params={"ipAddress": ioc.value, "maxAgeInDays": 90},
        )
        d = body["data"]
        score = int(d["abuseConfidenceScore"])
        reports = d.get("totalReports", 0)
        return self._result(
            "ok",
            score=score,
            reason=f"abuse confidence {score}% from {reports} reports in the last 90 days",
            data={k: d[k] for k in _EXTRA_FIELDS if k in d},
        )
