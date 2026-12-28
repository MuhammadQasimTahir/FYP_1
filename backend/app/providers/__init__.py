import httpx

from app.config import Settings
from app.providers.abuseipdb import AbuseIPDB
from app.providers.base import Provider
from app.providers.ipinfo import IPinfo
from app.providers.otx import OTX
from app.providers.shodan import Shodan
from app.providers.urlscan import URLScan
from app.providers.virustotal import VirusTotal
from app.providers.whois import Whois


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
        URLScan(settings.urlscan_api_key, client),
        Shodan("", client),
        Whois("", client),
        IPinfo(settings.ipinfo_token, client),
    ]
