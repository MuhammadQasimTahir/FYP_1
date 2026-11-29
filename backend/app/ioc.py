"""Work out what kind of indicator a string is, and normalise it."""

import ipaddress
import re
from dataclasses import dataclass
from enum import StrEnum


class IOCType(StrEnum):
    IPV4 = "ipv4"
    IPV6 = "ipv6"
    DOMAIN = "domain"
    URL = "url"
    MD5 = "md5"
    SHA1 = "sha1"
    SHA256 = "sha256"


HASH_TYPES = frozenset({IOCType.MD5, IOCType.SHA1, IOCType.SHA256})
IP_TYPES = frozenset({IOCType.IPV4, IOCType.IPV6})


@dataclass(frozen=True)
class IOC:
    value: str
    type: IOCType


class InvalidIOC(ValueError):
    pass


_HASH_BY_LENGTH = {32: IOCType.MD5, 40: IOCType.SHA1, 64: IOCType.SHA256}
_HEX = re.compile(r"^[0-9a-f]+$", re.IGNORECASE)
_URL = re.compile(r"^(?:https?|ftp)://[^\s/$.?#][^\s]*$", re.IGNORECASE)
_DOMAIN = re.compile(
    r"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$"
)


def refang(text: str) -> str:
    """Undo the usual defanging analysts apply: hxxp://, [.], (.), [dot], [:]."""
    text = text.strip()
    text = re.sub(r"^hxxp", "http", text, flags=re.IGNORECASE)
    text = re.sub(r"\[\.\]|\(\.\)|\{\.\}|\[dot\]", ".", text, flags=re.IGNORECASE)
    return text.replace("[://]", "://").replace("[:]", ":")


def parse_ioc(raw: str) -> IOC:
    text = refang(raw)
    if not text:
        raise InvalidIOC("the indicator is empty")

    if _URL.match(text):
        return IOC(text, IOCType.URL)

    try:
        ip = ipaddress.ip_address(text)
    except ValueError:
        ip = None
    if ip is not None:
        if not ip.is_global:
            raise InvalidIOC(f"{text} is a private or reserved address, so no threat feed has data on it")
        return IOC(str(ip), IOCType.IPV4 if ip.version == 4 else IOCType.IPV6)

    if len(text) in _HASH_BY_LENGTH and _HEX.match(text):
        return IOC(text.lower(), _HASH_BY_LENGTH[len(text)])

    domain = text.lower().rstrip(".")
    if _DOMAIN.match(domain):
        return IOC(domain, IOCType.DOMAIN)

    raise InvalidIOC(f"could not tell what kind of indicator {raw!r} is (expected an IP, domain, URL or MD5/SHA1/SHA256 hash)")
