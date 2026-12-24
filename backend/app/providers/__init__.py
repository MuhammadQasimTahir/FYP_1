import httpx

from app.config import Settings
from app.providers.abuseipdb import AbuseIPDB
from app.providers.base import Provider
from app.providers.otx import OTX
from app.providers.virustotal import VirusTotal


def build_providers(settings: Settings, client: httpx.AsyncClient) -> list[Provider]:
    return [
        VirusTotal(settings.vt_api_key, client),
        AbuseIPDB(settings.abuseipdb_api_key, client),
        OTX(
            settings.otx_api_key,
            client,
            try_seconds=settings.otx_timeout_seconds,
            total_seconds=settings.otx_total_seconds,
        ),
    ]
