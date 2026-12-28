from typing import Any

import tldextract

from app.ioc import IOC, IP_TYPES, IOCType
from app.providers.base import NotFound, Provider
from app.schemas import ProviderResult

# Uses the public suffix list that ships with the package, so it never downloads anything.
_split = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None)

# rdap.org sends us on to the registry, and a registry can send us on once more.
_TOTAL_SECONDS = 20


class Whois(Provider):
    """Who registered a domain or IP range, and when, over RDAP (the JSON replacement for WHOIS).

    rdap.org knows which registry holds each name or address and redirects there. No key.
    It allows 10 requests in 10 seconds. This is background information, so it never gives a score.
    """

    name = "whois"
    supports = IP_TYPES | {IOCType.DOMAIN}
    needs_key = False
    base_url = "https://rdap.org"

    async def _lookup(self, ioc: IOC) -> ProviderResult:
        if ioc.type in IP_TYPES:
            return self._network(await self._get_rdap(f"/ip/{ioc.value}"))
        # Registries only know the registered name: example.co.uk, not mail.example.co.uk.
        parts = _split(ioc.value)
        if not parts.domain or not parts.suffix:
            return self._result("unsupported", reason="this name has no registration of its own")
        name = f"{parts.domain}.{parts.suffix}"
        body = await self._get_rdap(f"/domain/{name}")
        if body is None:
            return self._result("unsupported", reason=f"the .{parts.suffix} registry has no public RDAP service")
        return self._domain(name, body)

    async def _get_rdap(self, path: str) -> Any:
        """The registry's answer, or None if rdap.org knows no registry to ask."""
        async with self._time_limit(_TOTAL_SECONDS):
            resp = await self.client.get(
                self.base_url + path, headers={"Accept": "application/rdap+json"}, follow_redirects=True
            )
        if resp.status_code == 404:
            if resp.history:
                raise NotFound
            return None
        resp.raise_for_status()
        return resp.json()

    def _domain(self, name: str, body: dict[str, Any]) -> ProviderResult:
        registrar = _entity_name(body, "registrar")
        registered = _event(body, "registration")
        expires = _event(body, "expiration")
        reason = f"{name} was registered on {registered[:10]}" if registered else f"{name} is registered"
        if registrar:
            reason += f" through {registrar}"
        if expires:
            reason += f", expires {expires[:10]}"
        data = {
            "registered_domain": name,
            "registrar": registrar,
            "registered_at": registered,
            "expires_at": expires,
            "last_changed_at": _event(body, "last changed"),
            "status": body.get("status") or [],
            "nameservers": [ns["ldhName"].lower() for ns in body.get("nameservers") or [] if ns.get("ldhName")],
        }
        return self._result("ok", reason=reason, data=data)

    def _network(self, body: dict[str, Any] | None) -> ProviderResult:
        if body is None:
            raise NotFound
        owner = _entity_name(body, "registrant") or body.get("name")
        start, end = body.get("startAddress"), body.get("endAddress")
        reason = f"network registered to {owner}" if owner else "network owner not published"
        data = {
            "network_name": body.get("name"),
            "owner": owner,
            "address_range": f"{start} - {end}" if start and end else None,
            "country": (body.get("country") or "").upper() or None,
            "registered_at": _event(body, "registration"),
            "last_changed_at": _event(body, "last changed"),
        }
        return self._result("ok", reason=reason, data=data)


def _event(body: dict[str, Any], action: str) -> str | None:
    return next((e.get("eventDate") for e in body.get("events") or [] if e.get("eventAction") == action), None)


def _entity_name(body: dict[str, Any], role: str) -> str | None:
    """The full name ("fn") on the contact card of the entity with this role."""
    names = []
    for entity in body.get("entities") or []:
        if role in (entity.get("roles") or []):
            card = {field[0]: field[3] for part in (entity.get("vcardArray") or [])[1:] for field in part}
            if isinstance(card.get("fn"), str) and card["fn"]:
                names.append((card.get("kind") == "org", card["fn"]))
    # RIPE also lists its account names (ARTIKEL10-MNT) as registrants. The organisation is the useful one.
    return max(names, key=lambda n: n[0])[1] if names else None
