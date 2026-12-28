"""Work out what kind of indicator a string is, and normalise it."""

import ipaddress
import re
import socket
import unicodedata
from dataclasses import dataclass
from enum import StrEnum
from urllib.parse import unquote


class IOCType(StrEnum):
    IPV4 = "ipv4"
    IPV6 = "ipv6"
    DOMAIN = "domain"
    URL = "url"
    MD5 = "md5"
    SHA1 = "sha1"
    SHA256 = "sha256"
    EMAIL = "email"


HASH_TYPES = frozenset({IOCType.MD5, IOCType.SHA1, IOCType.SHA256})
IP_TYPES = frozenset({IOCType.IPV4, IOCType.IPV6})


@dataclass(frozen=True)
class IOC:
    value: str
    type: IOCType


class InvalidIOC(ValueError):
    pass


class UnrecognisedIOC(InvalidIOC):
    """The text does not look like any kind of indicator."""


# PostgreSQL cannot index a value over about 2,700 bytes, and indicators.value has this same limit.
# Bytes are not letters: an English letter takes 1, an Urdu or Arabic one 2 and a Chinese one 3.
MAX_IOC_BYTES = 2048


_HASH_BY_LENGTH = {32: IOCType.MD5, 40: IOCType.SHA1, 64: IOCType.SHA256}
_HEX = re.compile(r"^[0-9a-f]+$", re.IGNORECASE)
_URL = re.compile(r"^(?:https?|ftp)://[^\s/$.?#][^\s]*$", re.IGNORECASE)
_DOMAIN = re.compile(
    r"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$"
)

_EMAIL_NAME = re.compile(r"^(?!\.)(?!.*\.\.)[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)$", re.IGNORECASE)
_LIKE_IPV4 = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")

# Names that only mean something inside a private network. A host with no dot at all is treated the same way.
INTERNAL_SUFFIXES = (".local", ".localhost", ".localdomain", ".internal", ".intranet", ".lan", ".corp", ".home", ".home.arpa")


def refang(text: str) -> str:
    """Undo the usual defanging analysts apply: hxxp://, [.], (.), [dot], [:], [@], [at]."""
    text = text.strip()
    text = re.sub(r"^hxxp", "http", text, flags=re.IGNORECASE)
    text = re.sub(r"\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\)", ".", text, flags=re.IGNORECASE)
    text = text.replace("[://]", "://").replace("[:]", ":")
    if "://" not in text:
        text = re.sub(r"\[@\]|\(@\)|\[at\]|\(at\)", "@", text, flags=re.IGNORECASE)
    return text


def _is_public(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    mapped = getattr(ip, "ipv4_mapped", None)  # ::ffff:10.0.0.5 is really 10.0.0.5
    return (mapped or ip).is_global


def _url_host(url: str) -> str:
    """The host a browser would connect to, without the login, port or brackets."""
    rest = url.split("://", 1)[1].replace("\\", "/").lstrip("/")
    host = re.split(r"[/?#]", rest, maxsplit=1)[0].rpartition("@")[2]
    # Undo %31%30 style escapes and full-width digits, which browsers also accept.
    host = unicodedata.normalize("NFKC", unquote(host)).lower()
    host = host[1:].partition("]")[0] if host.startswith("[") else host.partition(":")[0]
    return host.rstrip(".")


def _check_url_host(url: str) -> None:
    """Refuse URLs that point inside a private network, so they are never sent to a threat feed."""
    host = _url_host(url)
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        try:
            # Also reads the short, decimal and hex forms: 127.1, 2130706433, 0x7f000001.
            ip = ipaddress.ip_address(socket.inet_aton(host))
        except (OSError, ValueError):
            ip = None

    if ip is not None:
        if not _is_public(ip):
            raise InvalidIOC(f"this URL points to {ip}, a private or reserved address, so it was not sent to any threat feed")
    elif not host or ":" in host or host.rpartition(".")[2].isdigit():
        raise InvalidIOC("this URL does not have a valid host")
    elif "." not in host or host.endswith(INTERNAL_SUFFIXES):
        raise InvalidIOC(f"this URL points to {host}, an internal host name, so it was not sent to any threat feed")


def parse_ioc(raw: str) -> IOC:
    text = refang(raw)
    if not text:
        raise InvalidIOC("the indicator is empty")
    if any(unicodedata.category(ch) == "Cc" for ch in text):
        # PostgreSQL cannot store a null character, and no real indicator contains any control character.
        raise InvalidIOC("the indicator contains a hidden control character; remove it and try again")
    if len(text.encode()) > MAX_IOC_BYTES:
        raise InvalidIOC(
            f"the indicator is too long: at most {MAX_IOC_BYTES:,} bytes, and letters outside English take 2 to 4 bytes each"
        )

    if _URL.match(text):
        _check_url_host(text)
        return IOC(text, IOCType.URL)

    try:
        ip = ipaddress.ip_address(text)
    except ValueError:
        ip = None
    if ip is not None:
        if not _is_public(ip):
            raise InvalidIOC(f"{text} is a private or reserved address, so no threat feed has data on it")
        return IOC(str(ip), IOCType.IPV4 if ip.version == 4 else IOCType.IPV6)

    if len(text) in _HASH_BY_LENGTH and _HEX.match(text):
        return IOC(text.lower(), _HASH_BY_LENGTH[len(text)])

    if _LIKE_IPV4.match(text):
        raise InvalidIOC(f"{text} is not a valid IPv4 address (each part must be 0 to 255, with no extra zeros in front)")

    name, at, host = text.rpartition("@")
    domain = host.lower().rstrip(".")
    if _DOMAIN.match(domain) and (not at or _EMAIL_NAME.match(name)):
        if domain.endswith(INTERNAL_SUFFIXES):
            raise InvalidIOC(f"{domain} is an internal host name, so it was not sent to any threat feed")
        # Only the domain is lower-cased: the part before the @ belongs to the mail server's own rules.
        return IOC(f"{name}@{domain}", IOCType.EMAIL) if at else IOC(domain, IOCType.DOMAIN)

    raise UnrecognisedIOC(f"could not tell what kind of indicator {raw!r} is (expected an IP, domain, URL, email address or MD5/SHA1/SHA256 hash)")
