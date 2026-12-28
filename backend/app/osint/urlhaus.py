from datetime import datetime
from typing import Any

from app.osint.base import AbuseCh, Entry, clean, find_cves, find_iocs, lines, parse_time

_LIMIT = 1000  # the most it gives; they cover at most the last 3 days


class URLhaus(AbuseCh):
    """Addresses that spread malware.

    Its tags mix malware names with file types ("mirai", "elf"), so they stay in the text and are
    not saved as malware names.
    """

    source_id = 3
    name = "URLhaus"
    endpoint = "https://urlhaus-api.abuse.ch/v1/urls/recent/"

    async def _rows(self, since: datetime | None) -> list[Any]:
        return await self._query("GET", f"{self.endpoint}limit/{_LIMIT}/", "urls")

    def _entry(self, row: Any) -> Entry:
        url = clean(row["url"])
        if not url:
            raise ValueError("no URL")
        what = clean(row.get("threat")).replace("_", " ") or "malware URL"
        return Entry(
            title=f"{what.capitalize()}: {url}",
            url=f"https://urlhaus.abuse.ch/url/{int(row['id'])}/",
            # Whether the URL is online is left out, because it changes after we store it.
            body=lines(
                ("URL", url),
                ("Host", row.get("host")),
                ("Threat", what),
                ("Tags", row.get("tags")),
                ("Reported by", row.get("reporter")),
            ),
            published_at=parse_time(row.get("date_added")),
            iocs=find_iocs(url),
            cves=find_cves(row.get("tags")),
        )
