from app.ioc import IOC, IOCType
from app.providers.base import Provider
from app.schemas import ProviderResult

_MAX_LISTED = 20


class Shodan(Provider):
    """Shodan InternetDB: open ports and known CVEs of an IPv4 address, updated weekly.

    It is free for non-commercial use and needs no key. Shodan's main API has more detail, but its
    host lookups need a paid Membership. This is background information, so it never gives a score.
    """

    name = "shodan"
    supports = frozenset({IOCType.IPV4})
    needs_key = False
    base_url = "https://internetdb.shodan.io"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        body = await self._get_json(f"{self.base_url}/{ioc.value}", headers={})
        ports = body["ports"]
        cves = body["vulns"]
        shown = ", ".join(map(str, ports[:10])) + (", ..." if len(ports) > 10 else "")
        reason = f"open ports: {shown}" if ports else "no open ports seen"
        if cves:
            # InternetDB guesses these from the software version, without testing the host.
            reason += f"; {len(cves)} possible known {'vulnerability' if len(cves) == 1 else 'vulnerabilities'}"
        data = {
            "ports": ports,
            "vulnerability_count": len(cves),
            "vulnerabilities": cves[:_MAX_LISTED],
            "hostnames": body.get("hostnames", [])[:_MAX_LISTED],
            "software": body.get("cpes", [])[:_MAX_LISTED],
            "tags": body.get("tags", []),
        }
        return self._result("ok", reason=reason, data=data)
