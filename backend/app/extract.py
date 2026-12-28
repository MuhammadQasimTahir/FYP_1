"""Find the indicators in a CSV file, a block of text or a STIX 2.1 bundle (FR-02 to FR-04).

Nothing here is saved or sent anywhere. Every candidate goes through parse_ioc(), so a file
gets the same checks as a single lookup, and one that fails is reported with the reason.
"""

import csv
import io
import json
import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from stix2patterns.exceptions import ParseException
from stix2patterns.v21.pattern import Pattern

from app.ioc import INTERNAL_SUFFIXES, IOC, InvalidIOC, UnrecognisedIOC, parse_ioc, refang
from app.models import InputMethod

MAX_CONTENT_CHARS = 2_000_000
MAX_ROWS = 1000
_SHOWN_CHARS = 300


class BadImport(ValueError):
    """The whole file is refused, and the message says why."""


@dataclass(frozen=True)
class Row:
    """One candidate. Either ioc or reason is set, never both."""

    number: int
    raw: str
    ioc: IOC | None = None
    reason: str = ""


@dataclass(frozen=True)
class Parsed:
    rows: list[Row]
    column: str | None = None  # the CSV column the indicators came from

    @property
    def valid(self) -> list[Row]:
        return [r for r in self.rows if r.ioc]


def parse_import(method: InputMethod, content: str) -> Parsed:
    content = content.removeprefix("\ufeff")  # Excel puts this invisible mark at the start of a file
    if method == InputMethod.CSV:
        column, values = _read_csv(content)
        return Parsed(_check(values), column)
    if method == InputMethod.STIX:
        return Parsed(_check(_read_stix(content)))
    # In running text a repeat is normal, so it is left out instead of reported.
    return Parsed(_check(_read_text(content), show_repeats=False))


@dataclass(frozen=True)
class _Refused:
    """A candidate that is already known to be unusable."""

    raw: str
    reason: str


def _check(values: Iterable[str | _Refused], show_repeats: bool = True) -> list[Row]:
    rows: list[Row] = []
    seen: dict[IOC | str, int] = {}
    for value in values:
        number = len(rows) + 1
        ioc, reason = None, ""
        if isinstance(value, _Refused):
            value, reason = value.raw, value.reason
        else:
            try:
                ioc = parse_ioc(value)
            except UnrecognisedIOC:
                reason = "not a recognised indicator"
            except InvalidIOC as exc:
                reason = str(exc)
        key = ioc or value
        if key in seen:
            if not show_repeats:
                continue
            if ioc:
                ioc, reason = None, f"repeat of row {seen[key]}"
        seen.setdefault(key, number)
        if len(rows) == MAX_ROWS:
            raise BadImport(f"there are more than {MAX_ROWS:,} rows; split this into smaller parts")
        raw = value if len(value) <= _SHOWN_CHARS else value[:_SHOWN_CHARS] + "…"
        rows.append(Row(number, raw, ioc, reason))
    return rows


# ---- CSV ----

_COLUMN_NAMES = ("ioc", "iocs", "indicator", "indicators", "ioc_value", "indicator_value", "value", "observable")


def _read_csv(content: str) -> tuple[str | None, list[str]]:
    """Returns the name of the indicator column, if it has one, and that column's cells."""
    if "\0" in content:
        raise BadImport("this is not a CSV file: it contains binary data")
    # Lines starting with # are comments in many threat feeds.
    lines = [line for line in content.splitlines(keepends=True) if line.strip() and not line.startswith("#")]
    if not lines:
        raise BadImport("the file is empty")
    delimiter = max(",;\t|", key=lines[0].count)
    try:
        table = [row for row in csv.reader(io.StringIO("".join(lines)), delimiter=delimiter, strict=True) if any(row)]
    except csv.Error as exc:
        raise BadImport(f"this is not a valid CSV file: {exc}") from exc
    if len(table) > MAX_ROWS + 1:
        raise BadImport(f"the file has more than {MAX_ROWS:,} rows; split it into smaller files")

    def cell(row: list[str], column: int) -> str:
        return row[column].strip() if column < len(row) else ""

    names = [name.strip().lower().replace(" ", "_") for name in table[0]]
    for name in _COLUMN_NAMES:
        if name in names:
            column = names.index(name)
            return cell(table[0], column), [cell(row, column) for row in table[1:]]

    # No column has a name we know, so take the one with the most indicators in it.
    counts = [sum(_is_ioc(cell(row, i)) for row in table) for i in range(max(map(len, table)))]
    if not any(counts):
        raise BadImport("no column with indicators was found; name the column 'ioc' or 'indicator'")
    column = counts.index(max(counts))
    first = cell(table[0], column)
    has_header = not _is_ioc(first) and len(table) > 1
    return first if has_header else None, [cell(row, column) for row in table[has_header:]]


def _is_ioc(value: str) -> bool:
    try:
        parse_ioc(value)
    except UnrecognisedIOC:
        return False
    except InvalidIOC:
        return bool(value)  # a private address is refused, but it still shows which column this is
    return True


# ---- Text ----

_TLDS = frozenset(
    line for line in Path(__file__).with_name("tlds.txt").read_text().splitlines() if line and not line.startswith("#")
)
# Real endings that are also common file types (payload.zip), and reserved ones used in examples.
_KNOWN_ENDINGS = (_TLDS - {"zip", "mov"}) | {"test", "example", "onion"}

_DOT = r"(?:\.|\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\))"
_NAME = rf"(?:[a-z0-9](?:[a-z0-9-]{{0,61}}[a-z0-9])?{_DOT})+[a-z][a-z0-9-]{{0,61}}[a-z0-9](?![\w-])"
_SCHEME = r"(?:h(?:tt|xx)ps?|ftp)(?::|\[:\]|\[:(?=//\]))(?://\]?)"
_OCTET = r"\d{1,3}"

# One pass over the text, trying each kind in this order at every position. So the domain inside
# a URL or an email address is not listed a second time.
_CANDIDATE = re.compile(
    rf"""
      (?P<url>    (?<![a-z0-9]) {_SCHEME} (?: (?!,{_SCHEME}) [^\s<>"`|\\^] ){{1,4096}} )
    | (?P<email>  (?<![\w.+-]) [a-z0-9._%+-]{{1,64}} (?:@|\[@\]|\(@\)|\[at\]|\(at\)) {_NAME} )
    | (?P<hash>   (?<![a-z0-9]) (?: [0-9a-f]{{64}} | [0-9a-f]{{40}} | [0-9a-f]{{32}} ) (?![a-z0-9]) )
    | (?P<ipv4>   (?<![\w.]) {_OCTET} (?: {_DOT} {_OCTET} ){{3}} (?!\w) (?!\.\d) (?!/\d{{1,2}}(?![\w/])) )
    | (?P<ipv6>   (?<![\w:.]) (?: [0-9a-f]{{0,4}}: ){{2,7}} [0-9a-f]{{0,4}} (?![\w:]) )
    | (?P<domain> (?<![\w.@-]) {_NAME} )
    """,
    re.IGNORECASE | re.VERBOSE,
)


def _read_text(content: str) -> Iterator[str]:
    for match in _CANDIDATE.finditer(content):
        raw, kind = match[0], match.lastgroup
        if kind == "url":
            raw = _trim_url(raw)
        elif kind == "ipv6" and not _is_ioc(raw):
            continue  # a time such as 10:20:30
        elif kind == "domain" and not _looks_like_domain(raw):
            continue
        yield raw


def _looks_like_domain(raw: str) -> bool:
    """invoice.pdf and "the end.Then" have the shape of a domain, but not a real ending."""
    name = refang(raw).lower()
    # Nobody writes [.] in a file name, so a defanged name is always meant as a domain.
    return name != raw.lower() or name.rpartition(".")[2] in _KNOWN_ENDINGS or name.endswith(INTERNAL_SUFFIXES)


def _trim_url(raw: str) -> str:
    """Drop the punctuation after a URL, but keep a closing bracket that was opened inside it."""
    extra = {close: raw.count(close) - raw.count(open_) for open_, close in ("()", "[]", "{}")}
    end = len(raw)
    while end:
        last = raw[end - 1]
        if extra.get(last, 0) > 0:
            extra[last] -= 1
        elif last not in ".,;:!?'*":
            break
        end -= 1
    return raw[:end]


# ---- STIX 2.1 ----

_ID = re.compile(r"^[a-z0-9-]+--[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
# Technical objects such as ipv4-addr may leave out spec_version. These may not (STIX 2.1, section 3.2).
_NEEDS_VERSION = ("indicator", "malware", "threat-actor", "campaign", "attack-pattern", "relationship", "sighting")
_INDICATOR_FIELDS = ("created", "modified", "pattern", "pattern_type", "valid_from")
_STRING = re.compile(r"'((?:[^'\\]|\\.)*)'")


def _read_stix(content: str) -> Iterator[str | _Refused]:
    try:
        bundle = json.loads(content)
        json.dumps(bundle, ensure_ascii=False).encode()  # fails on broken Unicode, which cannot be saved
    except (ValueError, RecursionError) as exc:
        raise BadImport("this is not a valid STIX file: it is not readable JSON") from exc
    for indicator in _stix_indicators(bundle):
        yield from _pattern_values(indicator)


def _stix_indicators(bundle: Any) -> list[dict[str, Any]]:
    """The indicator objects. The whole bundle is checked first, before any of them is used."""

    def refuse(why: str) -> BadImport:
        return BadImport(f"this is not a valid STIX 2.1 bundle: {why}")

    if not isinstance(bundle, dict) or bundle.get("type") != "bundle":
        raise refuse('the file must be one object with "type": "bundle"')
    if bundle.get("spec_version", "2.1") != "2.1":
        raise refuse(f"it says it is version {str(bundle['spec_version'])[:20]}")
    if not _ID.match(str(bundle.get("id"))) or not bundle["id"].startswith("bundle--"):
        raise refuse("its id is missing or wrong")
    objects = bundle.get("objects", [])
    if not isinstance(objects, list):
        raise refuse('"objects" must be a list')

    indicators = []
    for number, obj in enumerate(objects, start=1):
        if not isinstance(obj, dict) or not isinstance(obj.get("type"), str):
            raise refuse(f"object {number} has no type")
        kind = obj["type"][:50]
        if not _ID.match(str(obj.get("id"))) or not obj["id"].startswith(f"{obj['type']}--"):
            raise refuse(f"object {number} ({kind}) has a missing or wrong id")
        if obj.get("spec_version", None if kind in _NEEDS_VERSION else "2.1") != "2.1":
            raise refuse(f'object {number} ({kind}) does not say "spec_version": "2.1"')
        if kind == "indicator":
            missing = [name for name in _INDICATOR_FIELDS if not isinstance(obj.get(name), str)]
            if missing:
                raise refuse(f"object {number} (indicator) is missing {', '.join(missing)}")
            indicators.append(obj)
    return indicators


def _pattern_values(indicator: dict[str, Any]) -> Iterator[str | _Refused]:
    """The values an indicator matches on: [ipv4-addr:value = '1.2.3.4'] gives 1.2.3.4."""
    text = indicator["pattern"]
    if indicator.get("revoked") is True:
        yield _Refused(text, "revoked by its author")
        return
    if indicator["pattern_type"] != "stix":
        yield _Refused(text, f"{indicator['pattern_type'][:50]} patterns are not supported, only stix")
        return
    try:
        comparisons = Pattern(text).inspect().comparisons
    except (ParseException, RecursionError):
        yield _Refused(text, "the pattern is not valid")
        return

    found = False
    for conditions in comparisons.values():
        for path, operator, literal in conditions:
            # "is not", LIKE and MATCHES do not name one exact indicator.
            if operator in ("=", "IN") and ("hashes" in path or path[-1] == "value"):
                for value in _STRING.findall(literal):
                    found = True
                    yield re.sub(r"\\(.)", r"\1", value)
    if not found:
        yield _Refused(text, "the pattern has no exact IP, domain, URL, hash or email address")
