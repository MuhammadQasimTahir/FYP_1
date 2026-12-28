import asyncio
from typing import Any
from urllib.parse import urlsplit

from app.ioc import IOC, IP_TYPES, IOCType
from app.providers.base import NotFound, Provider
from app.schemas import ProviderResult
from app.scoring import MALICIOUS_AT

# The newest scans whose verdicts are read. Each one costs a request from the free quota.
_SCANS_READ = 3
_PAGES_LISTED = 10
_TOTAL_SECONDS = 20


class URLScan(Provider):
    """urlscan.io: what others saw when they scanned a page. Needs a free API key.

    It only searches existing public scans. It never submits a new one, because a public scan would
    show everyone what we are investigating. A free account can only search the last 30 days.
    """

    name = "urlscan"
    supports = IP_TYPES | {IOCType.DOMAIN, IOCType.URL}
    base_url = "https://urlscan.io/api/v1"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        async with self._time_limit(_TOTAL_SECONDS):
            is_ip = ioc.type in IP_TYPES
            found = await self._get(
                "/search", params={"q": _query(ioc), "size": _PAGES_LISTED if is_ip else _SCANS_READ}
            )
            scans = found["results"]
            total = _count(found.get("total", len(scans)), found.get("search_date_limit_days"))
            if not scans:
                raise NotFound
            if is_ip:
                # One address can host thousands of unrelated sites, so a bad page on it does not
                # make the address bad. List the pages and give no score.
                newest = {(s.get("page") or {}).get("url"): _page(s) for s in reversed(scans)}
                data = {"scans": total, "pages": list(newest.values())[::-1]}
                return self._result("ok", reason=f"hosted a page in {total}; not scored for IP addresses", data=data)
            results = await asyncio.gather(*(self._result_of(s["_id"]) for s in scans))

        pages = [_page(scan) | _verdict(result) for scan, result in zip(scans, results, strict=True) if result]
        data = {"scans": total, "pages": pages}
        if not pages:
            return self._result("ok", reason=f"{total}, but no verdict could be read", data=data)
        worst = max(pages, key=lambda p: p["score"])
        looked_at = "the only scan" if len(pages) == 1 else f"the newest {len(pages)} scans"
        if worst["score"] <= 0:
            # No verdict is not proof that a page is safe, so there is no score.
            return self._result("ok", reason=f"{total}; {looked_at} read had no malicious verdict", data=data)
        kinds = f" ({', '.join(worst['categories'])})" if worst["categories"] else ""
        word = "malicious" if worst["score"] >= MALICIOUS_AT else "possibly malicious"
        when = f" on {worst['scanned_at'][:10]}" if worst["scanned_at"] else ""
        return self._result("ok", score=worst["score"], reason=f"a scan{when} found it {word}{kinds}", data=data)

    async def _get(self, path: str, params: dict | None = None) -> Any:
        return await self._get_json(self.base_url + path, headers={"api-key": self.api_key}, params=params)

    async def _result_of(self, scan_id: str) -> dict[str, Any] | None:
        try:
            return await self._get(f"/result/{scan_id}/")
        except NotFound:  # deleted after it was indexed
            return None


def _query(ioc: IOC) -> str:
    if ioc.type in IP_TYPES:
        return f'page.ip:"{ioc.value}"'
    if ioc.type == IOCType.DOMAIN:
        # .keyword is the exact host. Without it, a bad page on sites.google.com would count against google.com.
        return f'page.domain.keyword:"{ioc.value}"'
    url = ioc.value
    parts = urlsplit(url)
    if not parts.path and not parts.query and not parts.fragment:
        url += "/"  # urlscan.io stores http://example.com as http://example.com/
    url = url.replace("\\", "\\\\").replace('"', '\\"')
    return f'page.url.keyword:"{url}" OR task.url.keyword:"{url}"'


def _page(scan: dict[str, Any]) -> dict[str, Any]:
    page = scan.get("page") or {}
    return {
        "url": page.get("url"),
        "ip": page.get("ip"),
        "scanned_at": (scan.get("task") or {}).get("time"),
        "report": f"https://urlscan.io/result/{scan['_id']}/",
    }


def _verdict(result: dict[str, Any]) -> dict[str, Any]:
    """urlscan.io's own verdict, from -100 (legitimate) to 100 (malicious). Visitors' votes are not used."""
    verdict = (result.get("verdicts") or {}).get("urlscan") or {}
    score = min(100, max(0, int(verdict.get("score") or 0)))
    if verdict.get("malicious"):
        score = max(score, MALICIOUS_AT)
    brands = [b.get("name") if isinstance(b, dict) else b for b in verdict.get("brands") or []]
    return {"score": score, "categories": verdict.get("categories") or [], "brands": brands}


def _count(total: int, days: int | None) -> str:
    scans = "1 public scan" if total == 1 else f"{total:,} public scans"
    return f"{scans} in the last {days} days" if days else scans
