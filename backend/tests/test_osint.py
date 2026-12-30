import json
import time
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import create_engine, text

from app.osint.base import clean, parse_time
from tests.conftest import ABUSE, OTX, VT, abuse_body, otx_body, vt_body, wait_for_batch

THREATFOX = "https://threatfox-api.abuse.ch/api/v1/"
URLHAUS = "https://urlhaus-api.abuse.ch/v1/urls/recent/limit/1000/"
BAZAAR = "https://mb-api.abuse.ch/api/v1/"
KEY = "secret-auth-key"
SHA = "ab" * 32


def fox(id=41, ioc="185.220.101.1:443", ioc_type="ip:port", **extra):
    """The shape in ThreatFox's API documentation."""
    return {
        "id": str(id),
        "ioc": ioc,
        "threat_type": "botnet_cc",
        "threat_type_desc": "Indicator that identifies a botnet command&control server (C&C)",
        "ioc_type": ioc_type,
        "malware": "win.cobalt_strike",
        "malware_printable": "Cobalt Strike",
        "malware_alias": "Agentemis,BEACON",
        "confidence_level": 75,
        "first_seen": "2026-12-28 08:00:00 UTC",
        "last_seen": None,
        "reporter": "abuse_ch",
        "reference": None,
        "tags": ["c2"],
    } | extra


def haus(id=3000001, url="http://evil.example.com/bins/mirai.arm7", **extra):
    return {
        "id": str(id),
        "urlhaus_reference": f"https://urlhaus.abuse.ch/url/{id}/",
        "url": url,
        "url_status": "online",
        "host": "evil.example.com",
        "date_added": "2026-12-28 09:00:00 UTC",
        "threat": "malware_download",
        "blacklists": {"spamhaus_dbl": "not listed", "surbl": "not listed"},
        "reporter": "someone",
        "larted": "true",
        "tags": ["elf", "mirai"],
    } | extra


def sample(sha256=SHA, **extra):
    return {
        "sha256_hash": sha256,
        "sha1_hash": "cd" * 20,
        "md5_hash": "ef" * 16,
        "first_seen": "2026-12-28 07:00:00",
        "last_seen": None,
        "file_name": "invoice.exe",
        "file_size": 432640,
        "file_type": "exe",
        "reporter": "someone",
        "signature": "CobaltStrike",
        "tags": ["exe"],
    } | extra


def ok(name, rows):
    return httpx.Response(200, json={"query_status": "ok", name: rows})


def mock_sources(api):
    api.post(THREATFOX, name="fox").mock(
        return_value=ok("data", [fox(), fox(42, "bad.example.com", "domain", malware_printable="Unknown malware")])
    )
    api.get(URLHAUS, name="haus").mock(
        return_value=ok("urls", [haus(), haus(3000002, "http://b.example.com/x.doc", tags=["CVE-2017-11882"])])
    )
    api.post(BAZAAR, name="bazaar").mock(
        return_value=ok("data", [sample(), sample("12" * 32, signature=None, tags=None, file_name="a.zip")])
    )


def wait(client):
    for _ in range(200):
        sources = client.get("/api/v1/osint/sources").json()
        if not any(s["running"] for s in sources):
            return sources
        time.sleep(0.02)
    raise AssertionError("still collecting")


def collect(client):
    assert client.post("/api/v1/osint/collect").status_code == 202
    return wait(client)


@pytest.fixture
def client(make_client, api):
    mock_sources(api)
    return make_client(abusech_auth_key=KEY, osint_schedule=False)


@pytest.fixture
def sql(tmp_path):
    def run(statement):
        engine = create_engine(f"sqlite:///{tmp_path}/test.db")
        with engine.begin() as conn:
            result = conn.execute(text(statement))
            rows = [tuple(r) for r in result] if result.returns_rows else None
        engine.dispose()
        return rows

    return run


def hours_ago(sql, hours):
    """Pretend that every collection so far happened this long ago."""
    then = (datetime.now(UTC) - timedelta(hours=hours)).strftime("%Y-%m-%d %H:%M:%S.%f")
    sql(f"UPDATE osint_sources SET last_run_at = '{then}'")
    sql(f"UPDATE collection_runs SET started_at = '{then}'")


def test_collects_from_all_three_sources(client, api, sql):
    before = client.get("/api/v1/osint/sources").json()
    assert [(s["name"], s["state"], s["last_run"]) for s in before] == [
        ("ThreatFox", "waiting", None),
        ("URLhaus", "waiting", None),
        ("MalwareBazaar", "waiting", None),
    ]

    after = collect(client)
    assert [(s["state"], s["item_count"], s["last_run"]["added"]) for s in after] == [("healthy", 2, 2)] * 3

    items = {i["url"]: i for i in client.get("/api/v1/osint/items").json()["items"]}
    c2 = items["https://threatfox.abuse.ch/ioc/41/"]
    assert c2["title"] == "Cobalt Strike, control server: 185.220.101.1:443"
    assert "Confidence: 75%" in c2["body"]
    assert c2["published_at"] == "2026-12-28T08:00:00Z"
    # ThreatFox and MalwareBazaar spell this name differently, and the first one saved wins.
    # A family that is not known is not a name.
    [(malware,)] = sql("SELECT canonical_name FROM entities WHERE entity_type = 'malware'")
    assert malware in ("Cobalt Strike", "CobaltStrike")
    assert {(e["type"], e["name"], e["ioc_type"], e["confidence"]) for e in c2["entities"]} == {
        ("indicator", "185.220.101.1", "ipv4", 1.0),
        ("malware", malware, None, 0.75),
    }
    file = items[f"https://bazaar.abuse.ch/sample/{SHA}/"]
    assert {e["name"] for e in file["entities"]} == {SHA, malware}
    assert {e["name"] for e in items["https://urlhaus.abuse.ch/url/3000002/"]["entities"]} == {
        "http://b.example.com/x.doc",
        "CVE-2017-11882",
    }
    assert sql("SELECT DISTINCT origin, batch_id FROM indicators") == [("osint", None)]
    assert sql("SELECT count(*) FROM indicators") == [(6,)]

    # Every call carried the key in a header, never in the address.
    for name in ("fox", "haus", "bazaar"):
        for call in api.routes[name].calls:
            assert call.request.headers["Auth-Key"] == KEY
            assert KEY not in str(call.request.url)
    assert KEY not in client.get("/api/v1/osint/sources").text


def test_a_repeat_is_not_stored_again(client, api, sql):
    collect(client)
    hours_ago(sql, 1)
    # ThreatFox: one we have, the same text under a new number, and a new one.
    api.routes["fox"].mock(return_value=ok("data", [fox(), fox(99), fox(100, "9.9.9.9:80")]))
    after = collect(client)
    run = after[0]["last_run"]
    assert (run["received"], run["added"], run["duplicates"]) == (3, 1, 2)
    assert after[1]["last_run"]["duplicates"] == 2
    assert sql("SELECT count(*) FROM osint_items") == [(7,)]


def test_one_failing_source_does_not_stop_the_others(client, api, sql):
    api.routes["fox"].mock(return_value=httpx.Response(401))
    api.routes["haus"].mock(return_value=httpx.Response(429))
    fox_, haus_, bazaar = collect(client)

    assert (fox_["state"], fox_["last_run"]["detail"]) == ("failing", "it refused the key; check ABUSECH_AUTH_KEY in .env")
    assert haus_["state"] == "rate_limited"
    assert (bazaar["state"], bazaar["item_count"]) == ("healthy", 2)

    # A failed source may be asked again at once. The others wait 5 minutes.
    api.routes["fox"].mock(return_value=ok("data", [fox()]))
    assert collect(client)[0]["state"] == "healthy"
    assert api.routes["haus"].call_count == 1
    assert client.post("/api/v1/osint/collect").status_code == 409


@pytest.mark.parametrize(
    ("answer", "detail"),
    [
        (httpx.Response(500), "HTTP 500"),
        (httpx.Response(200, text="<html>maintenance</html>"), "expected format"),
        (httpx.Response(200, json=["x"]), "expected format"),
        (httpx.Response(200, json={"query_status": "illegal_days"}), "illegal_days"),
        (httpx.Response(200, json={"query_status": "ok", "data": [{"id": "x"}]}), "format may have changed"),
        (httpx.ConnectError("x"), "could not connect"),
        (httpx.ReadTimeout("x"), "too long"),
    ],
)
def test_says_why_a_source_failed(client, api, answer, detail):
    api.routes["fox"].mock(**{"side_effect" if isinstance(answer, Exception) else "return_value": answer})
    first = collect(client)[0]
    assert first["state"] == "failing"
    assert detail in first["last_run"]["detail"]


def test_no_new_entries_is_healthy(client, api):
    api.routes["fox"].mock(return_value=httpx.Response(200, json={"query_status": "no_result"}))
    first = collect(client)[0]
    assert (first["state"], first["last_run"]["received"]) == ("healthy", 0)


def test_bad_entries_are_left_out_and_counted(client, api):
    rows = [
        fox(),
        {"id": "7"},
        None,
        fox("1/../../x"),
        fox(8, "evil\u0000.example.com \ud800", "domain", malware_printable="A\nB"),
        fox(9, "10.0.0.5:80"),  # a private address: the report is kept, but it is not an indicator
    ]
    # json= would refuse the broken character that a real feed could send.
    body = json.dumps({"query_status": "ok", "data": rows})
    api.routes["fox"].mock(return_value=httpx.Response(200, text=body))
    run = collect(client)[0]["last_run"]
    assert (run["received"], run["added"], run["unreadable"]) == (3, 3, 3)

    items = {i["url"].split("/")[-2]: i for i in client.get("/api/v1/osint/items?source_id=2").json()["items"]}
    assert [e["type"] for e in items["9"]["entities"]] == ["malware"]
    assert "A B" in items["8"]["title"]


def test_threatfox_catches_up_after_a_break(client, api, sql):
    def days():
        return json.loads(api.routes["fox"].calls.last.request.content)["days"]

    collect(client)
    assert days() == 1
    hours_ago(sql, 50)
    collect(client)
    assert days() == 3
    hours_ago(sql, 24 * 30)
    collect(client)
    assert days() == 7


def test_malwarebazaar_takes_the_longer_list(client, api, sql):
    route = api.routes["bazaar"]
    many = [sample(f"{n:064x}") for n in range(120)]
    route.mock(return_value=ok("data", many))
    assert collect(client)[2]["last_run"]["received"] == 120
    assert [c.request.content for c in route.calls] == [b"query=get_recent&selector=time"]

    hours_ago(sql, 1)
    route.mock(side_effect=[httpx.Response(200, json={"query_status": "no_results"}), ok("data", many[:100])])
    assert collect(client)[2]["last_run"]["received"] == 100
    assert route.calls.last.request.content == b"query=get_recent&selector=100"


def test_without_a_key_nothing_is_asked(make_client, api):
    mock_sources(api)
    client = make_client()
    assert {s["state"] for s in client.get("/api/v1/osint/sources").json()} == {"no_key"}
    answer = client.post("/api/v1/osint/collect")
    assert answer.status_code == 409
    assert "ABUSECH_AUTH_KEY" in answer.json()["detail"]
    assert not api.routes["fox"].called


def test_the_timer_collects_by_itself_but_not_too_soon(make_client, api):
    mock_sources(api)
    client = make_client(abusech_auth_key=KEY)
    for _ in range(200):
        sources = client.get("/api/v1/osint/sources").json()
        if all(s["last_run"] for s in sources):
            break
        time.sleep(0.02)
    assert {s["state"] for s in sources} == {"healthy"}
    assert all(s["next_run_at"] > s["last_run"]["started_at"] for s in sources)

    # A restart does not ask again before the interval is over.
    make_client(abusech_auth_key=KEY)
    time.sleep(0.2)
    assert api.routes["haus"].call_count == 1


def test_the_feed_has_pages_and_filters(client):
    collect(client)

    def get(**params):
        return client.get("/api/v1/osint/items", params=params)

    everything = [i["item_id"] for i in get().json()["items"]]
    times = [i["published_at"] for i in get().json()["items"]]
    assert times == sorted(times, reverse=True)

    seen, after = [], {}
    while True:
        page = get(limit=2, **after).json()
        seen += [i["item_id"] for i in page["items"]]
        if not page["next"]:
            break
        after = {"after": page["next"]}
    assert seen == everything
    assert len(seen) == 6

    assert {i["source"] for i in get(source_id=3).json()["items"]} == {"URLhaus"}
    assert [i["source"] for i in get(entity_type="cve").json()["items"]] == ["URLhaus"]
    assert get(entity_type="threat_actor").json() == {"items": [], "next": None}
    for bad in ({"after": "x"}, {"after": "2026-12-28_x"}, {"limit": 0}, {"entity_type": "x"}):
        assert get(**bad).status_code == 422


def test_looking_up_a_collected_indicator_keeps_one_row(client, api, sql):
    collect(client)
    api.get(url__regex="virustotal|abuseipdb|otx").respond(404)
    assert client.post("/api/v1/lookup", json={"ioc": "185.220.101.1"}).status_code == 200
    assert sql("SELECT origin FROM indicators WHERE value = '185.220.101.1'") == [("osint",)]


def look_up(client, ioc):
    return client.post("/api/v1/lookup", json={"ioc": ioc}).json()


def services_say(api, abuse_score):
    """AbuseIPDB scores the address. VirusTotal and OTX find nothing bad."""
    api.get(ABUSE).respond(json=abuse_body(abuse_score))
    api.get(url__startswith=VT).respond(json=vt_body())
    api.get(url__startswith=OTX).respond(json=otx_body())


def test_a_reported_indicator_is_suspicious_even_when_the_services_say_clean(client, api):
    services_say(api, 0)
    before = look_up(client, "185.220.101.1")
    assert (before["verdict"], before["score"], before["osint"]) == ("clean", 0, [])

    # The services' answers are cached now. The new report still counts on the next lookup.
    collect(client)
    after = look_up(client, "185.220.101.1")
    assert {p["provider"] for p in after["providers"] if p["cached"]} >= {"virustotal", "abuseipdb", "otx"}
    assert (after["verdict"], after["score"]) == ("suspicious", 30)
    assert after["explanation"] == "ThreatFox reported it in our own OSINT feed."
    assert after["osint"] == [
        {
            "source": "ThreatFox",
            "what": "Cobalt Strike, control server",
            "count": 1,
            "url": "https://threatfox.abuse.ch/ioc/41/",
            "reported_at": "2026-12-28T08:00:00Z",
        }
    ]
    assert after["reasons"][0] == "osint: reported by ThreatFox as: Cobalt Strike, control server"
    assert client.get(f"/api/v1/lookups/{after['id']}").json() == after


def test_many_reports_are_counted_but_never_malicious_alone(client, api):
    ports = [fox(n, f"185.220.101.1:{n}", first_seen=f"2026-12-28 08:00:{n} UTC") for n in range(10, 30)]
    api.routes["fox"].mock(return_value=ok("data", [*ports, fox(50, malware_printable="Mirai")]))
    services_say(api, 0)
    collect(client)

    body = look_up(client, "185.220.101.1")
    assert (body["verdict"], body["score"]) == ("suspicious", 30)
    assert [(r["what"], r["count"], r["url"][-4:]) for r in body["osint"]] == [
        ("Cobalt Strike, control server", 20, "/29/"),
        ("Mirai, control server", 1, "/50/"),
    ]
    assert body["reasons"][0].endswith("control server (20 reports)")


def test_a_report_does_not_lower_a_worse_score(client, api):
    services_say(api, 90)
    collect(client)
    body = look_up(client, "185.220.101.1")
    assert (body["verdict"], body["score"], len(body["osint"])) == ("suspicious", 90, 1)  # the feed is not a second flag


@pytest.mark.parametrize(
    ("ioc", "source", "what"),
    [
        ("bad[.]example.com", "ThreatFox", "Unknown malware, control server"),
        ("hxxp://evil.example.com/bins/mirai.arm7", "URLhaus", "Malware download"),
        (SHA.upper(), "MalwareBazaar", "CobaltStrike, exe file"),
    ],
)
def test_every_source_and_kind_of_indicator_is_found(client, api, ioc, source, what):
    api.get(url__regex="virustotal|otx").respond(404)
    collect(client)
    body = look_up(client, ioc)
    assert (body["verdict"], body["score"]) == ("suspicious", 30)
    assert [(r["source"], r["what"]) for r in body["osint"]] == [(source, what)]


def test_only_the_exact_indicator_counts(client, api):
    services_say(api, 0)
    collect(client)
    assert look_up(client, "185.220.101.10")["verdict"] == "clean"
    # The host of a reported URL is not reported itself: it can be a shared site such as a file host.
    assert look_up(client, "evil.example.com")["osint"] == []


def test_an_import_checks_the_feed_too(client, api, sql):
    services_say(api, 0)
    collect(client)
    content = "ioc\n185.220.101.1\n9.9.9.9\n"
    batch = client.post("/api/v1/import", json={"method": "csv", "content": content}).json()
    rows = wait_for_batch(client, batch["batch_id"])["rows"]
    assert [(r["ioc"], r["verdict"], r["score"]) for r in rows] == [("185.220.101.1", "suspicious", 30), ("9.9.9.9", "clean", 0)]
    assert client.get(f"/api/v1/lookups/{rows[0]['lookup_id']}").json()["osint"][0]["source"] == "ThreatFox"
    assert sql("SELECT verdict, severity_band FROM assessments ORDER BY severity_score") == [
        ("clean", "low"),
        ("suspicious", "medium"),
    ]


def test_a_lookup_saved_before_the_feed_was_checked_still_opens(client, api, sql):
    services_say(api, 0)
    body = look_up(client, "185.220.101.1")
    sql("UPDATE lookups SET result = json_remove(result, '$.osint')")
    assert client.get(f"/api/v1/lookups/{body['id']}").json() == body


def test_cleaning():
    assert clean(" a\n\tb\u0000 \ud800") == "a b ?"
    assert parse_time("2026-12-01 10:00:00 UTC") == parse_time("2026-12-01 10:00:00") == datetime(2026, 12, 1, 10, tzinfo=UTC)
    assert parse_time(None) is None
    assert parse_time("2999-01-01 00:00:00") <= datetime.now(UTC)
