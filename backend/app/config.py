from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from environment variables (or a .env file). Names are case-insensitive."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://threatlens:threatlens@localhost:5432/threatlens"
    redis_url: str = "redis://localhost:6379/0"

    vt_api_key: str = ""
    abuseipdb_api_key: str = ""
    otx_api_key: str = ""
    urlscan_api_key: str = ""
    ipinfo_token: str = ""
    # Shodan (InternetDB) and WHOIS (RDAP) need no key.

    # One free key for the OSINT sources ThreatFox, URLhaus and MalwareBazaar.
    abusech_auth_key: str = ""
    # False stops the timer. The "Collect now" button still works.
    osint_schedule: bool = True
    # MalwareBazaar lists its last 60 minutes, so a longer interval can miss files.
    # abuse.ch asks not to fetch its lists more often than every 5 minutes.
    osint_interval_minutes: int = Field(30, ge=5)

    # Repeat lookups are served from Redis for this long (NFR-12: stay inside free-tier limits).
    cache_ttl_seconds: int = 6 * 60 * 60
    http_timeout_seconds: float = 10.0

    # OTX is often slow, so it gets more time per try and one retry after a timeout.
    # The total covers both tries. Keep it under 30: the dashboard gives up on a lookup after 30 seconds.
    otx_timeout_seconds: float = 15.0
    otx_total_seconds: float = 25.0

    # A bulk import looks up this many indicators at once. More makes OTX run out of time.
    import_concurrency: int = 3
    # When a provider is out of free requests, a bulk import waits this long and asks again.
    # VirusTotal's free limit is 4 requests a minute.
    import_retry_seconds: float = 61.0
