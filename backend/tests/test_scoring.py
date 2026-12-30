"""The verdict rule of Deliverable 4, Table 13, and the known safe addresses."""

from datetime import UTC, datetime

import pytest

from app.ioc import parse_ioc
from app.known_safe import is_known_safe
from app.schemas import OsintReport, ProviderResult
from app.scoring import decide

IP = "185.220.101.1"
REPORT = OsintReport(source="ThreatFox", what="Mirai", count=1, url="https://x", reported_at=datetime(2026, 12, 28, tzinfo=UTC))


def vt(malicious=0, suspicious=0):
    score = min(100, 20 * malicious + 10 * suspicious)
    data = {"last_analysis_stats": {"malicious": malicious, "suspicious": suspicious}}
    return ProviderResult(provider="virustotal", status="ok", score=score, data=data)


def abuse(score=0):
    return ProviderResult(provider="abuseipdb", status="ok", score=score)


def otx(pulses=0, known_good=False):
    score = 0 if known_good else min(50, 10 * pulses) or None
    return ProviderResult(provider="otx", status="ok", score=score, data={"pulse_count": pulses})


def urlscan(score=None):
    return ProviderResult(provider="urlscan", status="ok", score=score, data={"pages": [{"score": score or 0}]})


WHOIS = ProviderResult(provider="whois", status="ok")
SHODAN = ProviderResult(provider="shodan", status="ok")
VT_NO_RECORD = ProviderResult(provider="virustotal", status="not_found")
OTX_FAILED = ProviderResult(provider="otx", status="error")


@pytest.mark.parametrize(
    ("results", "verdict", "score", "explanation"),
    [
        # Malicious: 60 or more, and two flags. Each flag's limit is tested from both sides.
        ([vt(5), abuse(75)], "malicious", 100, "Flagged by VirusTotal and AbuseIPDB."),
        ([vt(5), abuse(74)], "suspicious", 100, "Only VirusTotal flags it, and Malicious needs at least 2 services."),
        ([vt(4), abuse(75)], "suspicious", 80, "Only AbuseIPDB flags it, and Malicious needs at least 2 services."),
        ([vt(5), otx(1)], "malicious", 100, "Flagged by VirusTotal and AlienVault OTX."),
        ([vt(5), otx(50, known_good=True)], "suspicious", 100, None),
        ([vt(4), abuse(74)], "suspicious", 80, "VirusTotal gives it a score of 80, which is too weak to count as a flag."),
        # Suspicious: a score of 30, or one flag at any score.
        ([vt(1, 1), abuse(0)], "suspicious", 30, "VirusTotal gives it a score of 30, which is too weak to count as a flag."),
        ([vt(0), abuse(0), otx(1)], "suspicious", 10, "Only AlienVault OTX flags it, and Malicious needs at least 2 services."),
        ([OTX_FAILED, abuse(80)], "suspicious", 80, None),
        # Clean: under 30, no flag, and two answers.
        ([vt(1), abuse(29)], "clean", 29, "VirusTotal and AbuseIPDB answered, and none of them flags it."),
        ([vt(0), otx(0)], "clean", 0, None),
        # Unknown: background information and "no record" are not answers.
        ([vt(0), WHOIS, SHODAN, OTX_FAILED], "unknown", 0, "Only VirusTotal has an answer, and Clean needs at least 2."),
        ([VT_NO_RECORD, otx(0)], "unknown", None, "Only AlienVault OTX has an answer, and Clean needs at least 2."),
        ([VT_NO_RECORD, WHOIS], "unknown", None, "No service that can flag it has an answer, and Clean needs at least 2."),
        # URLScan.io never judges an IP address, so it is not a second answer there.
        ([vt(0), urlscan()], "unknown", 0, None),
    ],
)
def test_table_13(results, verdict, score, explanation):
    got = decide(parse_ioc(IP), results, [])
    assert (got.label, got.score) == (verdict, score)
    assert explanation in (None, got.explanation)


def test_the_label_on_a_card_agrees_with_the_flags():
    cards = [vt(5), vt(4), vt(1), abuse(75), abuse(74), abuse(29), otx(1), otx(50), otx(0), urlscan(60), WHOIS]
    assert [c.label for c in cards] == [
        *("malicious", "suspicious", "clean"),
        *("malicious", "suspicious", "clean"),
        *("suspicious", "suspicious", "unknown"),
        *("malicious", "unknown"),
    ]


def test_urlscan_counts_for_domains_and_urls():
    domain = parse_ioc("evil.example.com")
    assert decide(domain, [vt(0), urlscan()], []).label == "clean"
    assert decide(domain, [vt(5), urlscan(60)], []).label == "malicious"


@pytest.mark.parametrize("results", [[], [vt(0), abuse(0)], [vt(4), abuse(0)], [vt(5), abuse(0)]])
def test_a_reported_address_is_never_clean_and_the_feed_is_not_a_flag(results):
    for ioc in (IP, "8.8.8.8"):
        assert decide(parse_ioc(ioc), results, [REPORT]).label == "suspicious"


# The scores on Qasim's History page of 30 December 2026. The page shows only the final score. OTX's part was
# read from OTX itself that day, so the rest of each score came from VirusTotal or AbuseIPDB: both are tried.
@pytest.mark.parametrize(
    ("ioc", "otx_answer", "rest", "verdict"),
    [
        ("9.9.9.9", otx(50, known_good=True), 10, "clean"),
        ("208.67.222.222", otx(50, known_good=True), 20, "clean"),
        ("8.8.4.4", otx(50, known_good=True), 30, "clean"),
        ("https://chatgpt.com/", otx(6), 0, "clean"),
        ("claude.ai", otx(15), 0, "clean"),
        ("google.com", otx(0, known_good=True), 0, "clean"),
        ("https://github.com/", otx(0), 0, "clean"),
        ("46.151.178.14", otx(50), 100, "malicious"),
        ("2.57.122.164", otx(50), 100, "malicious"),
        ("193.47.62.152", otx(50), 100, "malicious"),
        ("18.182.128.6", otx(0, known_good=True), 70, "suspicious"),
        ("141.11.252.217", otx(1), 30, "suspicious"),
        ("https://animepahe.pw/", otx(0), 30, "suspicious"),
    ],
)
def test_addresses_from_the_history_page(ioc, otx_answer, rest, verdict):
    engines = vt(5) if rest == 100 else vt(rest // 20, rest % 20 // 10)
    assert decide(parse_ioc(ioc), [engines, otx_answer], []).label == verdict
    if parse_ioc(ioc).type == "ipv4":
        assert decide(parse_ioc(ioc), [vt(0), abuse(rest), otx_answer], []).label == verdict


def test_a_known_safe_address_is_not_protected_from_strong_evidence():
    safe = parse_ioc("github.com")
    weak = decide(safe, [vt(2), otx(50)], [])
    assert (weak.label, weak.score) == ("clean", 0)
    assert weak.explanation == (
        "This is a known safe address, so the weak warning from VirusTotal and AlienVault OTX does not count."
    )
    assert decide(safe, [vt(3), otx(50)], []).label == "suspicious"
    assert decide(safe, [vt(5), otx(50)], []).label == "suspicious"
    assert decide(safe, [vt(5), urlscan(90)], []).label == "malicious"
    # Being on the list is not an answer: with only one service, we still do not know.
    assert decide(safe, [vt(0)], []).label == "unknown"


@pytest.mark.parametrize(
    ("ioc", "safe"),
    [
        ("chatgpt.com", True),
        ("www.google.com", True),
        ("hxxps://ChatGPT[.]com", True),
        ("https://www.chatgpt.com/", True),
        ("8.8.8.8", True),
        ("2001:4860:4860:0::8888", True),
        ("8.8.8.9", False),
        ("sites.google.com", False),
        ("chatgpt.com.evil.example", False),
        ("notchatgpt.com", False),
        ("https://github.com/someone/tool/raw/main/a.exe", False),
        ("https://google.com/?q=x", False),
        ("https://google.com:8443/", False),
        ("https://google.com@evil.example/", False),
        ("https://google.com\\@evil.example/", False),
        ("https://sites.google.com/", False),
        ("a" * 64, False),
    ],
)
def test_what_is_known_safe(ioc, safe):
    assert is_known_safe(parse_ioc(ioc)) is safe
