import time

import fakeredis
import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

import app.models  # noqa: F401  (loads every table into Base.metadata)
from app.config import Settings
from app.db import Base
from app.main import create_app

VT = "https://www.virustotal.com/api/v3"
ABUSE = "https://api.abuseipdb.com/api/v2/check"
OTX = "https://otx.alienvault.com/api/v1/indicators"
URLSCAN = "https://urlscan.io/api/v1"
SHODAN = "https://internetdb.shodan.io"
RDAP = "https://rdap.org"
IPINFO = "https://api.ipinfo.io/lite"


@pytest.fixture
def api():
    """Every outbound call must hit a mocked route; an unmocked call fails the test.

    The two services that need no key are asked on every lookup, so by default they know nothing.
    """
    with respx.mock(assert_all_called=False) as router:
        router.get(url__startswith=SHODAN, name="shodan").respond(404)
        router.get(url__startswith=RDAP, name="rdap").respond(404)
        yield router


@pytest.fixture
def make_client(tmp_path):
    clients = []
    # The app no longer creates its tables. On PostgreSQL the migrations do (tests/test_database.py).
    engine = create_engine(f"sqlite:///{tmp_path}/test.db")
    Base.metadata.create_all(engine)
    engine.dispose()

    def _make(**settings_overrides) -> TestClient:
        fields = {
            "database_url": f"sqlite+aiosqlite:///{tmp_path}/test.db",
            "vt_api_key": "vt-test",
            "abuseipdb_api_key": "abuse-test",
            "otx_api_key": "otx-test",
        }
        settings = Settings(_env_file=None, **(fields | settings_overrides))
        client = TestClient(create_app(settings, redis=fakeredis.FakeAsyncRedis(decode_responses=True)))
        client.__enter__()
        clients.append(client)
        return client

    yield _make
    for client in clients:
        client.__exit__(None, None, None)


def vt_body(malicious=0, suspicious=0, harmless=60, undetected=20, **attrs):
    stats = {"malicious": malicious, "suspicious": suspicious, "harmless": harmless, "undetected": undetected, "timeout": 0}
    return {"data": {"id": "x", "type": "ip_address", "attributes": {"last_analysis_stats": stats, **attrs}}}


def abuse_body(score, reports=0):
    return {
        "data": {
            "ipAddress": "185.220.101.1",
            "abuseConfidenceScore": score,
            "countryCode": "DE",
            "isp": "Example Hosting",
            "usageType": "Data Center/Web Hosting/Transit",
            "totalReports": reports,
            "isWhitelisted": False,
        }
    }


def otx_body(pulses=0, validation=None):
    return {
        "pulse_info": {"count": pulses, "pulses": [{"name": f"pulse {i}"} for i in range(pulses)]},
        "validation": validation or [],
    }


def wait_for_batch(client, batch_id, state="done"):
    """An import runs in the background, so ask until it gets there."""
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        batch = client.get(f"/api/v1/batches/{batch_id}").json()
        if batch["state"] == state:
            return batch
        time.sleep(0.02)
    raise AssertionError(f"the import is still {batch['state']}: {batch}")
