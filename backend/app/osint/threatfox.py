from datetime import UTC, datetime
from typing import Any

from app.osint.base import AbuseCh, Entry, clean, find_cves, find_iocs, lines, malware_name, parse_time

_MAX_DAYS = 7  # ThreatFox gives nothing older


class ThreatFox(AbuseCh):
    """Indicators that people shared, with the malware family and how sure they are."""

    source_id = 2
    name = "ThreatFox"
    endpoint = "https://threatfox-api.abuse.ch/api/v1/"

    async def _rows(self, since: datetime | None) -> list[Any]:
        # The last day is enough, unless the app was off for longer.
        days = min(_MAX_DAYS, (datetime.now(UTC) - since).days + 1) if since else 1
        return await self._query("POST", self.endpoint, "data", json={"query": "get_iocs", "days": days})

    def _entry(self, row: Any) -> Entry:
        ioc = clean(row["ioc"])
        if not ioc:
            raise ValueError("no indicator")
        kind = clean(row.get("ioc_type"))
        malware = malware_name(row.get("malware_printable"))
        confidence = min(100, max(0, int(row.get("confidence_level") or 0)))
        what = clean(row.get("threat_type")).replace("botnet_cc", "control server").replace("_", " ") or "indicator"
        return Entry(
            title=f"{malware or 'Unknown malware'}, {what}: {ioc}",
            url=f"https://threatfox.abuse.ch/ioc/{int(row['id'])}/",
            body=lines(
                ("Indicator", ioc),
                ("Meaning", row.get("threat_type_desc")),
                ("Malware", row.get("malware_printable")),
                ("Also called", row.get("malware_alias")),
                ("Confidence", f"{confidence}%"),
                ("Tags", row.get("tags")),
                ("Reference", row.get("reference")),
                ("Reported by", row.get("reporter")),
            ),
            published_at=parse_time(row.get("first_seen")),
            # "1.2.3.4:443" is stored as the indicator 1.2.3.4. The port stays in the text.
            iocs=find_iocs(ioc.rpartition(":")[0].strip("[]") if kind == "ip:port" else ioc),
            malware={malware: confidence / 100} if malware else {},
            cves=find_cves(row.get("tags")),
        )
