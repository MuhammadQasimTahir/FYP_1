from app.ioc import IOC, IP_TYPES
from app.providers.base import Provider
from app.schemas import ProviderResult


class IPinfo(Provider):
    """IPinfo Lite: the country and network owner of an IP address. Unlimited, but needs a free token.

    Its CC BY-SA 4.0 licence requires a credit, which the dashboard shows. This is background
    information, so it never gives a score.
    """

    name = "ipinfo"
    supports = IP_TYPES
    base_url = "https://api.ipinfo.io/lite"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        # The token goes in a header, not in the URL, so that it cannot end up in a log.
        body = await self._get_json(f"{self.base_url}/{ioc.value}", headers={"Authorization": f"Bearer {self.api_key}"})
        asn = str(body.get("asn") or "").removeprefix("AS")
        owner = body.get("as_name")
        country = body.get("country")
        if not asn and not country:
            return self._result("not_found", reason="no record of this indicator")

        place = f"located in {country}" if country else "country not known"
        network = f"network {owner or 'with no name'} (AS{asn})" if asn else "network not known"
        data = {
            "country": body.get("country_code"),
            "country_name": country,
            "continent": body.get("continent"),
            "asn": int(asn) if asn else None,
            "as_owner": owner,
            "as_domain": body.get("as_domain"),
        }
        return self._result("ok", reason=f"{place}, {network}", data=data)
