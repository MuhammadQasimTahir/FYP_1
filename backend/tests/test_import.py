import json

import httpx
import pytest
from sqlalchemy import create_engine, text

from app.extract import MAX_ROWS, BadImport, parse_import
from tests.conftest import ABUSE, OTX, VT, abuse_body, otx_body, vt_body, wait_for_batch


def found(method, content):
    return [r.ioc.value for r in parse_import(method, content).rows if r.ioc]


def refused(method, content):
    return {r.raw: r.reason for r in parse_import(method, content).rows if not r.ioc}


# ---- CSV ----


def test_csv_reports_every_row():
    content = (
        "time,ioc,note\n"
        "09:00,8.8.8.8,x\n"
        '09:01,hxxp://login-verify[.]example.com/secure,"a, b"\n'
        "09:02,Update-CDN.example.com,\n"
        "09:03,192.168.1.10,\n"
        "09:04,203.0.113.999,\n"
        "09:05,see attached,\n"
        "09:06,update-cdn.example.com,\n"
        "09:07,,empty\n"
        "09:08,billing@example.com,\n"
    )
    parsed = parse_import("csv", content)

    assert parsed.column == "ioc"
    assert [r.number for r in parsed.rows] == list(range(1, 10))
    assert [(r.ioc.value, r.ioc.type) for r in parsed.valid] == [
        ("8.8.8.8", "ipv4"),
        ("http://login-verify.example.com/secure", "url"),
        ("update-cdn.example.com", "domain"),
        ("billing@example.com", "email"),
    ]
    reasons = {r.number: r.reason for r in parsed.rows if r.reason}
    assert "private or reserved" in reasons[4]
    assert "not a valid IPv4 address" in reasons[5]
    assert reasons[6] == "not a recognised indicator"
    assert reasons[7] == "repeat of row 3"
    assert "empty" in reasons[8]


@pytest.mark.parametrize(
    ("content", "column"),
    [
        ("8.8.8.8\nevil.example.com\n", None),
        ("\ufeffIndicator\r\n8.8.8.8\r\nevil.example.com\r\n", "Indicator"),
        ("id;address\n1;8.8.8.8\n2;evil.example.com\n", "address"),
        ("id\tioc_value\n1\t8.8.8.8\n2\tevil.example.com\n", "ioc_value"),
        ("# a feed\n#\n1,8.8.8.8\n2,evil.example.com\n", None),
        ("site,ioc\na.example.com,8.8.8.8\nb.example.com,evil.example.com\n", "ioc"),
    ],
)
def test_csv_finds_the_indicator_column(content, column):
    assert parse_import("csv", content).column == column
    assert found("csv", content) == ["8.8.8.8", "evil.example.com"]


@pytest.mark.parametrize(
    ("content", "why"),
    [
        ("\n\n", "empty"),
        ('ioc\n"8.8.8.8\n', "not a valid CSV"),
        ("PK\x03\x04\0\0", "binary"),
        ("name,age\nA,1\n", "no column"),
        ("ioc\n" + "8.8.8.8\n" * (MAX_ROWS + 1), "more than 1,000 rows"),
    ],
)
def test_a_bad_csv_is_refused_whole(content, why):
    with pytest.raises(BadImport, match=why):
        parse_import("csv", content)


# ---- Text ----

EMAIL = """
From: Billing <billing@acme-invoices.example.com>
Your invoice.pdf is at hxxps://login-verify[.]example.com/a(1)?x=1, or (http://evil.example.com/x).
Reply to bad[at]evil[.]com. The end.Then we saw 8.8.8.8, 1.1.1[.]1:443 and 8.8.8.8 again at 10:20:30.
Dropped d41d8cd98f00b204e9800998ecf8427e.exe from evil[.]zip, not payload.zip. Range 185.0.0.0/8. Version v1.2.3.4.
Also 2001:4860:4860::8888, http://a.example.com/1,http://b.example.com/2 and dc01.corp.local on 10.0.0.5.
"""


def test_text_finds_every_indicator_once():
    assert found("text", EMAIL) == [
        "billing@acme-invoices.example.com",
        "https://login-verify.example.com/a(1)?x=1",
        "http://evil.example.com/x",
        "bad@evil.com",
        "8.8.8.8",
        "1.1.1.1",
        "d41d8cd98f00b204e9800998ecf8427e",
        "evil.zip",
        "2001:4860:4860::8888",
        "http://a.example.com/1",
        "http://b.example.com/2",
    ]
    assert set(refused("text", EMAIL)) == {"dc01.corp.local", "10.0.0.5"}


def test_text_without_indicators():
    assert parse_import("text", "Nothing to see here, e.g. std::vector at 10:20.").rows == []


# ---- STIX ----

UUID = "8e2e2d2b-17d4-4cbf-938f-98ee46b3cd3f"


def indicator(pattern, **changes):
    when = "2026-12-01T00:00:00.000Z"
    base = {"type": "indicator", "spec_version": "2.1", "id": f"indicator--{UUID}", "created": when, "modified": when}
    return base | {"pattern": pattern, "pattern_type": "stix", "valid_from": when} | changes


def bundle(*objects, **changes):
    return json.dumps({"type": "bundle", "id": f"bundle--{UUID}", "objects": list(objects)} | changes)


def test_stix_reads_the_indicator_objects():
    content = bundle(
        indicator("[ipv4-addr:value = '8.8.8.8' OR domain-name:value = 'evil.example.com']"),
        indicator("[file:hashes.'SHA-256' = '" + "a" * 64 + "' AND file:name = 'x.exe']"),
        indicator("[url:value IN ('http://evil.example.com/a', 'http://evil.example.com/it\\'s')]"),
        indicator("[ipv4-addr:value = '10.0.0.5']"),
        indicator("[ipv4-addr:value != '1.1.1.1']"),
        indicator("[broken"),
        indicator("rule x {}", pattern_type="yara"),
        indicator("[ipv4-addr:value = '9.9.9.9']", revoked=True),
        # Not an indicator object, so its address is not an indicator either.
        {"type": "ipv4-addr", "id": f"ipv4-addr--{UUID}", "value": "4.4.4.4"},
    )

    assert set(found("stix", content)) == {
        "8.8.8.8",
        "evil.example.com",
        "a" * 64,
        "http://evil.example.com/a",
        "http://evil.example.com/it's",
    }
    reasons = refused("stix", content)
    assert "private" in reasons["10.0.0.5"]
    assert "no exact" in reasons["[ipv4-addr:value != '1.1.1.1']"]
    assert "not valid" in reasons["[broken"]
    assert "yara" in reasons["rule x {}"]
    assert "revoked" in reasons["[ipv4-addr:value = '9.9.9.9']"]


@pytest.mark.parametrize(
    ("content", "why"),
    [
        ("ioc\n8.8.8.8", "not readable JSON"),
        ("[" * 200_000, "not readable JSON"),
        (bundle(indicator("[url:value = 'http://evil.example.com/\ud800']")), "not readable JSON"),
        ("[]", "bundle"),
        (bundle(spec_version="2.0"), "version 2.0"),
        (bundle(id="bundle--1"), "id is missing or wrong"),
        (bundle(objects={}), "must be a list"),
        (bundle(indicator("[a:b = 'c']", spec_version="2.0")), "object 1"),
        (bundle({"type": "indicator", "spec_version": "2.1", "id": f"indicator--{UUID}"}), "missing created"),
    ],
)
def test_a_bad_stix_file_is_refused_whole(content, why):
    with pytest.raises(BadImport, match=why):
        parse_import("stix", content)


# ---- The API ----


def rows_in(tmp_path, table):
    engine = create_engine(f"sqlite:///{tmp_path}/test.db")
    with engine.connect() as conn:
        rows = [dict(r) for r in conn.execute(text(f"SELECT * FROM {table}")).mappings()]
    engine.dispose()
    return rows


def test_preview_saves_and_sends_nothing(make_client, api, tmp_path):
    resp = make_client().post("/api/v1/import/preview", json={"method": "csv", "content": "ioc\n8.8.8.8\n10.0.0.5\n"})

    assert resp.status_code == 200
    body = resp.json()
    assert (body["column"], body["valid_count"], body["rejected_count"]) == ("ioc", 1, 1)
    assert body["rows"][0] == {"row": 1, "raw": "8.8.8.8", "ioc": "8.8.8.8", "ioc_type": "ipv4", "reason": ""}
    assert body["rows"][1]["ioc"] is None and "private" in body["rows"][1]["reason"]
    assert rows_in(tmp_path, "submission_batches") == []
    assert not api.calls


def test_import_saves_and_looks_up_every_valid_indicator(make_client, api, tmp_path):
    api.get(f"{VT}/ip_addresses/185.220.101.1").respond(json=vt_body(malicious=5, country="DE", asn=60729))
    api.get(ABUSE).respond(json=abuse_body(20))
    api.get(f"{OTX}/IPv4/185.220.101.1/general").respond(json=otx_body(1))
    api.get(f"{VT}/domains/evil.example.com").respond(404)
    api.get(f"{OTX}/domain/evil.example.com/general").respond(json=otx_body(2))
    client = make_client()
    content = "ioc\n185.220.101.1\nevil.example.com\nbilling@example.com\nnope\n"

    resp = client.post("/api/v1/import", json={"method": "csv", "content": content})
    assert resp.status_code == 201
    batch = wait_for_batch(client, resp.json()["batch_id"])

    assert (batch["method"], batch["valid_count"], batch["rejected_count"], batch["finished_count"]) == ("csv", 3, 1, 3)
    assert [(r["row"], r["ioc"], r["verdict"], r["score"]) for r in batch["rows"]] == [
        (1, "185.220.101.1", "malicious", 100),
        (2, "evil.example.com", "suspicious", 20),
        (3, "billing@example.com", "unknown", None),
    ]
    assert client.get(f"/api/v1/lookups/{batch['rows'][0]['lookup_id']}").json()["ioc"] == "185.220.101.1"
    assert [b["batch_id"] for b in client.get("/api/v1/batches").json()] == [batch["batch_id"]]

    assert len(rows_in(tmp_path, "indicators")) == 3
    results = rows_in(tmp_path, "enrichment_results")
    assert len(results) == 18  # 3 x 7 answers, without the 3 that were skipped for a missing key
    vt = next(r for r in results if r["provider"] == "virustotal" and r["status"] == "ok")
    assert (vt["reputation"], vt["country"], vt["asn"]) == (100, "DE", 60729)
    bands = {r["verdict"]: r["severity_band"] for r in rows_in(tmp_path, "assessments")}
    assert bands == {"malicious": "critical", "suspicious": "low", "unknown": None}


def test_the_same_indicator_can_be_in_two_imports_and_a_single_lookup(make_client, api, tmp_path):
    client = make_client(vt_api_key="", abuseipdb_api_key="", otx_api_key="")
    client.post("/api/v1/lookup", json={"ioc": "8.8.8.8"})
    ids = [
        client.post("/api/v1/import", json={"method": "text", "content": f"8.8.8.8 {n}.example.com"}).json()["batch_id"]
        for n in "ab"
    ]

    assert [[r["ioc"] for r in wait_for_batch(client, i)["rows"]] for i in ids] == [
        ["8.8.8.8", "a.example.com"],
        ["8.8.8.8", "b.example.com"],
    ]
    assert len(rows_in(tmp_path, "indicators")) == 3
    assert len(client.get("/api/v1/batches").json()) == 2  # the single lookup is not an import


def test_a_rate_limited_provider_is_asked_again_later(make_client, api):
    only_vt = {"abuseipdb_api_key": "", "otx_api_key": "", "import_concurrency": 1, "import_retry_seconds": 0.05}
    answers = iter([200, 429, 200, 200])
    vt = api.get(url__startswith=VT).mock(side_effect=lambda _: httpx.Response(next(answers), json=vt_body(malicious=1)))
    client = make_client(**only_vt)

    resp = client.post("/api/v1/import", json={"method": "text", "content": "a.example.com b.example.com c.example.com"})
    batch = wait_for_batch(client, resp.json()["batch_id"])

    assert [(r["score"], r["waiting_for"]) for r in batch["rows"]] == [(20, [])] * 3
    # a answered, b was refused, c was not asked. After the wait, b and c were asked. a came from what was saved.
    assert vt.call_count == 4


def test_an_import_gives_up_when_the_limit_does_not_reset_and_can_be_continued(make_client, api):
    vt = api.get(url__startswith=VT).respond(429)
    client = make_client(abuseipdb_api_key="", otx_api_key="", import_retry_seconds=0.01)
    batch_id = client.post("/api/v1/import", json={"method": "text", "content": "a.example.com"}).json()["batch_id"]

    batch = wait_for_batch(client, batch_id, "stopped")
    assert batch["rows"][0]["waiting_for"] == ["virustotal"] and batch["rows"][0]["lookup_id"]
    assert batch["finished_count"] == 0

    vt.respond(json=vt_body(malicious=5))
    assert client.post(f"/api/v1/batches/{batch_id}/enrich").status_code == 202
    assert wait_for_batch(client, batch_id)["rows"][0]["verdict"] == "suspicious"  # only one service has a key


def test_import_refuses_what_it_cannot_use(make_client, api):
    client = make_client()
    none = client.post("/api/v1/import", json={"method": "text", "content": "nothing here"})
    bad = client.post("/api/v1/import", json={"method": "stix", "content": "{}"})
    method = client.post("/api/v1/import", json={"method": "manual", "content": "8.8.8.8"})

    assert none.status_code == 422 and "no valid indicators" in none.json()["detail"]
    assert bad.status_code == 422 and "not a valid STIX 2.1 bundle" in bad.json()["detail"]
    assert method.status_code == 422
    assert client.get("/api/v1/batches").json() == []
    unknown = "/api/v1/batches/00000000-0000-0000-0000-000000000000"
    assert client.get(unknown).status_code == client.post(f"{unknown}/enrich").status_code == 404
