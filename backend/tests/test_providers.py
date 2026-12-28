"""The four services added after VirusTotal, AbuseIPDB and OTX. Shapes follow their documentation."""

import asyncio

import httpx
import pytest

from tests.conftest import IPINFO, RDAP, URLSCAN
from tests.test_lookup import by_provider

IP = "185.220.101.1"
NEW_KEYS = {"vt_api_key": "", "abuseipdb_api_key": "", "otx_api_key": "", "urlscan_api_key": "us-test", "ipinfo_token": "ip-test"}


@pytest.fixture
def ask(make_client, api):
    """Look an indicator up with only the new services on, and return the answer of one of them."""
    api.get(url__startswith=IPINFO, name="ipinfo").respond(404)
    api.get(f"{URLSCAN}/search", name="search").respond(json={"results": [], "total": 0})

    def _ask(ioc, provider):
        resp = make_client(**NEW_KEYS).post("/api/v1/lookup", json={"ioc": ioc})
        assert resp.status_code == 200, resp.text
        return by_provider(resp.json())[provider]

    return _ask


# ---- Shodan -------------------------------------------------------------------


def test_shodan_lists_ports_and_vulnerabilities_without_a_score(ask, api):
    api["shodan"].respond(
        json={"ip": IP, "ports": [22, 443], "vulns": ["CVE-2023-38408"], "hostnames": [], "cpes": [], "tags": ["tor"]}
    )

    result = ask(IP, "shodan")

    assert (result["status"], result["score"]) == ("ok", None)
    assert result["reason"] == "open ports: 22, 443; 1 possible known vulnerability"
    assert result["data"]["vulnerabilities"] == ["CVE-2023-38408"]
    assert api["shodan"].calls.last.request.url.path == f"/{IP}"


@pytest.mark.parametrize("ioc", ["example.com", "a" * 64])
def test_shodan_and_ipinfo_are_only_asked_about_addresses_they_cover(ask, api, ioc):
    assert ask(ioc, "shodan")["status"] == "unsupported"
    assert not api["shodan"].called
    assert not api["ipinfo"].called


# ---- ipinfo.io -----------------------------------------------------------------


def test_ipinfo_gives_country_and_network_owner(ask, api):
    api["ipinfo"].respond(
        json={
            "ip": "8.8.8.8",
            "asn": "AS15169",
            "as_name": "Google LLC",
            "as_domain": "google.com",
            "country_code": "US",
            "country": "United States",
            "continent_code": "NA",
            "continent": "North America",
        }
    )

    result = ask("8.8.8.8", "ipinfo")

    assert (result["score"], result["reason"]) == (None, "located in United States, network Google LLC (AS15169)")
    # In this form the database can store them: see store._enrichment.
    assert (result["data"]["country"], result["data"]["asn"]) == ("US", 15169)
    request = api["ipinfo"].calls.last.request
    assert request.headers["Authorization"] == "Bearer ip-test"
    assert "ip-test" not in str(request.url)


# ---- WHOIS ---------------------------------------------------------------------

DOMAIN = {
    "objectClassName": "domain",
    "ldhName": "EXAMPLE.CO.UK",
    "status": ["client transfer prohibited"],
    "events": [
        {"eventAction": "registration", "eventDate": "2026-12-20T04:00:00Z"},
        {"eventAction": "expiration", "eventDate": "2027-12-20T04:00:00Z"},
    ],
    "entities": [
        {"roles": ["abuse"], "vcardArray": ["vcard", [["fn", {}, "text", "Abuse Desk"]]]},
        {"roles": ["registrar"], "vcardArray": ["vcard", [["version", {}, "text", "4.0"], ["fn", {}, "text", "Cheap Names"]]]},
    ],
    "nameservers": [{"ldhName": "NS1.EXAMPLE.NET"}],
}


def redirect_to_registry(api, path, **answer):
    api["rdap"].respond(302, headers={"Location": f"https://rdap.registry.example{path}"})
    return api.get(f"https://rdap.registry.example{path}").respond(**answer)


def test_whois_asks_the_registry_about_the_registered_name(ask, api):
    registry = redirect_to_registry(api, "/domain/example.co.uk", json=DOMAIN)

    result = ask("login.mail.example.co.uk", "whois")

    assert str(api["rdap"].calls.last.request.url) == f"{RDAP}/domain/example.co.uk"
    assert registry.called
    assert (result["status"], result["score"]) == ("ok", None)
    assert result["reason"] == "example.co.uk was registered on 2026-12-20 through Cheap Names, expires 2027-12-20"
    assert result["data"]["nameservers"] == ["ns1.example.net"]


def test_whois_ip_gives_the_network_owner(ask, api):
    body = {
        "name": "TOR-NET",
        "startAddress": "185.220.101.0",
        "endAddress": "185.220.101.255",
        "country": "de",
        "entities": [
            {"roles": ["registrant"], "vcardArray": ["vcard", [["kind", {}, "text", kind], ["fn", {}, "text", name]]]}
            for kind, name in [("individual", "TOR-MNT"), ("org", "Tor Friends e.V."), ("individual", "OTHER-MNT")]
        ],
    }
    redirect_to_registry(api, f"/ip/{IP}", json=body)

    result = ask(IP, "whois")

    assert result["reason"] == "network registered to Tor Friends e.V."
    assert (result["data"]["country"], result["data"]["address_range"]) == ("DE", "185.220.101.0 - 185.220.101.255")


def test_whois_tells_an_unregistered_name_from_a_registry_without_rdap(ask, api):
    no_service = ask("example.com.pk", "whois")
    assert (no_service["status"], no_service["reason"]) == ("unsupported", "the .com.pk registry has no public RDAP service")

    redirect_to_registry(api, "/domain/not-registered.com", status_code=404)
    assert ask("not-registered.com", "whois")["status"] == "not_found"


def test_a_malformed_registry_answer_does_not_sink_the_lookup(ask, api):
    redirect_to_registry(api, "/domain/example.com", json={"entities": [{"roles": ["registrar"], "vcardArray": []}]})
    assert ask("example.com", "whois")["reason"] == "example.com is registered"

    redirect_to_registry(api, "/domain/example.org", json=["not", "an", "object"])
    assert ask("example.org", "whois")["status"] == "error"


def test_a_service_without_a_key_is_never_blamed_on_the_key(ask, api):
    api["rdap"].respond(403)
    assert ask("example.com", "whois")["reason"] == "HTTP 403"


# ---- URLScan.io ----------------------------------------------------------------


def scan(scan_id, url="https://evil.example.com/login"):
    return {"_id": scan_id, "task": {"time": f"2026-12-0{scan_id}T10:00:00.000Z"}, "page": {"url": url, "ip": "203.0.113.9"}}


def with_scans(api, *verdicts):
    """Scans, newest first, with these verdicts from urlscan.io. None is a scan that was deleted."""
    api["search"].respond(json={"results": [scan(i) for i in range(1, len(verdicts) + 1)], "total": 41, "search_date_limit_days": 30})
    for i, verdict in enumerate(verdicts, 1):
        route = api.get(f"{URLSCAN}/result/{i}/")
        if verdict is None:
            route.respond(404)
        else:
            route.respond(json={"verdicts": {"urlscan": verdict, "community": {"score": 100}}})


CLEAN = {"score": 0, "categories": [], "brands": []}
PHISHING = {"score": 90, "malicious": True, "categories": ["phishing"], "brands": [{"key": "x", "name": "Example Bank"}]}


def test_urlscan_takes_the_worst_recent_verdict(ask, api):
    with_scans(api, CLEAN, PHISHING, None)

    result = ask("evil.example.com", "urlscan")

    assert (result["score"], result["label"]) == (90, "malicious")
    assert result["reason"] == "a scan on 2026-12-02 found it malicious (phishing)"
    assert [p["score"] for p in result["data"]["pages"]] == [0, 90]
    assert result["data"]["pages"][1]["brands"] == ["Example Bank"]
    request = api["search"].calls.last.request
    assert request.url.params["q"] == 'page.domain.keyword:"evil.example.com"'
    assert request.headers["api-key"] == "us-test"


def test_urlscan_no_malicious_verdict_is_not_called_clean(ask, api):
    with_scans(api, CLEAN)

    result = ask("example.com", "urlscan")

    assert (result["status"], result["score"], result["label"]) == ("ok", None, "unknown")
    assert result["reason"] == "41 public scans in the last 30 days; the only scan read had no malicious verdict"


def test_urlscan_does_not_score_an_ip_for_the_sites_on_it(ask, api):
    with_scans(api, PHISHING, PHISHING)

    result = ask(IP, "urlscan")

    assert result["score"] is None
    # The same page was scanned twice, so only its newest scan is listed.
    pages = [(p["url"], p["scanned_at"][:10]) for p in result["data"]["pages"]]
    assert pages == [("https://evil.example.com/login", "2026-12-01")]
    assert not any("/result/" in str(call.request.url) for call in api.calls)


@pytest.mark.parametrize(
    ("ioc", "url"),
    [
        ("http://evil.example.com", "http://evil.example.com/"),
        ('http://evil.example.com/a"OR(b)\\c', 'http://evil.example.com/a\\"OR(b)\\\\c'),
    ],
)
def test_urlscan_searches_for_exactly_this_url(ask, api, ioc, url):
    assert ask(ioc, "urlscan")["status"] == "not_found"
    assert api["search"].calls.last.request.url.params["q"] == f'page.url.keyword:"{url}" OR task.url.keyword:"{url}"'


def test_urlscan_out_of_requests_halfway_is_rate_limited(ask, api):
    with_scans(api, CLEAN, CLEAN)
    api.get(f"{URLSCAN}/result/2/").respond(429)

    assert ask("example.com", "urlscan")["status"] == "rate_limited"


def test_services_that_make_several_calls_have_a_total_time_limit(ask, api, monkeypatch):
    async def slow(request):
        await asyncio.sleep(30)

    monkeypatch.setattr("app.providers.urlscan._TOTAL_SECONDS", 0.1)
    monkeypatch.setattr("app.providers.whois._TOTAL_SECONDS", 0.1)
    api["search"].mock(side_effect=slow)
    api["rdap"].mock(side_effect=slow)

    assert ask("example.com", "urlscan")["reason"] == ask("example.com", "whois")["reason"] == "ReadTimeout"


def test_enrichment_rows_hold_the_country_and_network(ask, api, tmp_path):
    from tests.test_import import rows_in

    api["ipinfo"].mock(return_value=httpx.Response(200, json={"asn": "AS60729", "country_code": "DE", "country": "Germany"}))
    ask(IP, "ipinfo")

    row = next(r for r in rows_in(tmp_path, "enrichment_results") if r["provider"] == "ipinfo")
    assert (row["status"], row["country"], row["asn"]) == ("ok", "DE", 60729)
