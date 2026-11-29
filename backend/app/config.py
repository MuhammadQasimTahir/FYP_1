from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from environment variables (or a .env file). Names are case-insensitive."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://threatlens:threatlens@localhost:5432/threatlens"
    redis_url: str = "redis://localhost:6379/0"

    vt_api_key: str = ""
    abuseipdb_api_key: str = ""
    otx_api_key: str = ""

    # Repeat lookups are served from Redis for this long (NFR-12: stay inside free-tier limits).
    cache_ttl_seconds: int = 6 * 60 * 60
    http_timeout_seconds: float = 10.0
