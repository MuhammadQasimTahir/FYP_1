import asyncio
import base64
import time

import httpx

from tests.conftest import ABUSE, OTX, VT, abuse_body, otx_body, vt_body

IP = "185.220.101.1"


def by_provider(body):
    return {p["provider"]: p for p in body["providers"]}


def test_malicious_ip_end_to_end(make_client, api):
    vt = api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body(malicious=12, suspicious=2, country="DE", asn=60729))
    abuse = api.get(ABUSE, params={"ipAddress": IP}).respond(json=abuse_body(100, reports=4210))
    otx = api.get(f"{OTX}/IPv4/{IP}/general").respond(json=otx_body(pulses=3))
    client = make_client()

    resp = client.post("/api/v1/lookup", json={"ioc": IP})

    assert resp.status_code == 200
    body = resp.json()
    assert body["ioc_type"] == "ipv4"
    assert (body["verdict"], body["score"]) == ("malicious", 100)
    providers = by_provider(body)
    assert {p["status"] for p in providers.values()} == {"ok"}
    assert providers["virustotal"]["label"] == "malicious"
    assert providers["virustotal"]["data"]["country"] == "DE"
    assert providers["abuseipdb"]["score"] == 100
    assert providers["otx"]["label"] == "suspicious"
    assert "virustotal: 12 of 94 engines flag it as malicious, 2 as suspicious" in body["reasons"]

    assert vt.calls.last.request.headers["x-apikey"] == "vt-test"
    assert abuse.calls.last.request.headers["Key"] == "abuse-test"
    assert otx.calls.last.request.headers["X-OTX-API-KEY"] == "otx-test"

    stored = client.get(f"/api/v1/lookups/{body['id']}")
    assert stored.status_code == 200
    assert stored.json() == body


def test_clean_domain_skips_ip_only_provider(make_client, api):
    api.get(f"{VT}/domains/example.com").respond(json=vt_body(registrar="Example Registrar"))
    api.get(f"{OTX}/domain/example.com/general").respond(
        json=otx_body(pulses=40, validation=[{"source": "whitelist", "name": "Whitelisted domain"}])
    )
    client = make_client()

    body = client.post("/api/v1/lookup", json={"ioc": "example[.]com"}).json()

    assert (body["ioc"], body["verdict"], body["score"]) == ("example.com", "clean", 0)
    providers = by_provider(body)
    assert providers["abuseipdb"]["status"] == "unsupported"
    assert providers["otx"]["reason"] == "known good: Whitelisted domain"


def test_url_uses_virustotal_url_id(make_client, api):
    url = "http://evil.example.com/drop.exe"
    url_id = base64.urlsafe_b64encode(url.encode()).decode().rstrip("=")
    api.get(f"{VT}/urls/{url_id}").respond(json=vt_body(malicious=1))
    api.get(f"{OTX}/url/{url}/general").respond(json=otx_body())
    client = make_client()

    body = client.post("/api/v1/lookup", json={"ioc": url}).json()

    assert (body["verdict"], body["score"]) == ("suspicious", 20)
    assert by_provider(body)["otx"]["label"] == "unknown"


def test_hash_not_in_virustotal(make_client, api):
    sha = "a" * 64
    api.get(f"{VT}/files/{sha}").respond(404, json={"error": {"code": "NotFoundError"}})
    api.get(f"{OTX}/file/{sha}/general").respond(json=otx_body())
    client = make_client()

    body = client.post("/api/v1/lookup", json={"ioc": sha}).json()

    assert (body["verdict"], body["score"]) == ("unknown", None)
    assert by_provider(body)["virustotal"]["status"] == "not_found"


def test_one_failing_provider_does_not_sink_the_rest(make_client, api):
    api.get(f"{VT}/ip_addresses/{IP}").respond(401, json={"error": {"code": "WrongCredentialsError"}})
    api.get(ABUSE).mock(side_effect=httpx.ConnectTimeout("timed out"))
    api.get(f"{OTX}/IPv4/{IP}/general").respond(json=otx_body(pulses=2))
    client = make_client()

    body = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    providers = by_provider(body)
    assert (providers["virustotal"]["status"], providers["virustotal"]["reason"]) == ("error", "HTTP 401 (check the API key)")
    assert (providers["abuseipdb"]["status"], providers["abuseipdb"]["reason"]) == ("error", "ConnectTimeout")
    assert (body["verdict"], body["score"]) == ("suspicious", 20)


def test_missing_keys_are_skipped_without_calling_out(make_client, api):
    client = make_client(vt_api_key="", abuseipdb_api_key="", otx_api_key="")

    body = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    assert {p["status"] for p in body["providers"]} == {"skipped"}
    assert (body["verdict"], body["score"], body["reasons"]) == ("unknown", None, [])
    assert not api.calls


def test_repeat_lookup_is_served_from_cache(make_client, api):
    vt = api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body())
    abuse = api.get(ABUSE).respond(json=abuse_body(0))
    otx = api.get(f"{OTX}/IPv4/{IP}/general").respond(json=otx_body())
    client = make_client()

    first = client.post("/api/v1/lookup", json={"ioc": IP}).json()
    second = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    assert (vt.call_count, abuse.call_count, otx.call_count) == (1, 1, 1)
    assert not any(p["cached"] for p in first["providers"])
    assert all(p["cached"] for p in second["providers"])
    assert second["verdict"] == first["verdict"] == "clean"
    assert second["id"] != first["id"]


def test_errors_are_not_cached(make_client, api):
    vt = api.get(f"{VT}/ip_addresses/{IP}").mock(side_effect=[httpx.Response(500), httpx.Response(200, json=vt_body())])
    api.get(ABUSE).respond(json=abuse_body(0))
    api.get(f"{OTX}/IPv4/{IP}/general").respond(json=otx_body())
    client = make_client()

    client.post("/api/v1/lookup", json={"ioc": IP})
    second = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    assert vt.call_count == 2
    assert by_provider(second)["virustotal"]["status"] == "ok"


def test_otx_timeout_is_retried_once(make_client, api):
    api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body())
    api.get(ABUSE).respond(json=abuse_body(0))
    otx = api.get(f"{OTX}/IPv4/{IP}/general").mock(
        side_effect=[httpx.ReadTimeout("slow"), httpx.Response(200, json=otx_body(pulses=3))]
    )
    client = make_client()

    body = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    assert otx.call_count == 2
    assert (by_provider(body)["otx"]["status"], by_provider(body)["otx"]["score"]) == ("ok", 30)


def test_otx_gives_up_after_the_second_timeout(make_client, api):
    api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body(malicious=12))
    api.get(ABUSE).respond(json=abuse_body(100))
    otx = api.get(f"{OTX}/IPv4/{IP}/general").mock(side_effect=httpx.ReadTimeout("slow"))
    client = make_client()

    body = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    assert otx.call_count == 2
    assert (by_provider(body)["otx"]["status"], by_provider(body)["otx"]["reason"]) == ("error", "ReadTimeout")
    assert body["verdict"] == "malicious"


def test_otx_http_error_is_not_retried(make_client, api):
    api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body())
    api.get(ABUSE).respond(json=abuse_body(0))
    otx = api.get(f"{OTX}/IPv4/{IP}/general").respond(429)
    client = make_client()

    client.post("/api/v1/lookup", json={"ioc": IP})

    assert otx.call_count == 1


def test_only_otx_gets_the_longer_timeout(make_client, api):
    vt = api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body())
    abuse = api.get(ABUSE).respond(json=abuse_body(0))
    otx = api.get(f"{OTX}/IPv4/{IP}/general").respond(json=otx_body())
    client = make_client()

    client.post("/api/v1/lookup", json={"ioc": IP})

    read_limits = [route.calls.last.request.extensions["timeout"]["read"] for route in (vt, abuse, otx)]
    assert read_limits == [10, 10, 15]


def test_otx_total_time_is_capped(make_client, api):
    async def never_answers(request):
        await asyncio.sleep(30)

    api.get(f"{VT}/ip_addresses/{IP}").respond(json=vt_body())
    api.get(ABUSE).respond(json=abuse_body(0))
    api.get(f"{OTX}/IPv4/{IP}/general").mock(side_effect=never_answers)
    client = make_client(otx_total_seconds=0.2)

    started = time.monotonic()
    body = client.post("/api/v1/lookup", json={"ioc": IP}).json()

    assert time.monotonic() - started < 5
    assert (by_provider(body)["otx"]["status"], by_provider(body)["otx"]["reason"]) == ("error", "ReadTimeout")
    assert by_provider(body)["virustotal"]["status"] == "ok"


def test_rejects_bad_indicators(make_client, api):
    client = make_client()

    private = client.post("/api/v1/lookup", json={"ioc": "192.168.1.10"})
    garbage = client.post("/api/v1/lookup", json={"ioc": "hello world"})

    assert private.status_code == 422 and "private or reserved" in private.json()["detail"]
    assert garbage.status_code == 422
    assert client.get("/api/v1/lookups/999").status_code == 404
    assert not api.calls


def test_health(make_client):
    assert make_client().get("/health").json() == {"status": "ok"}
