import asyncio
import logging

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.ioc import IOC
from app.providers.base import Provider
from app.schemas import ProviderResult

log = logging.getLogger(__name__)

# Only real answers are cached; a missing key or a failed call should be retried next time.
_CACHEABLE = ("ok", "not_found")


async def enrich(ioc: IOC, providers: list[Provider], cache: Redis, ttl: int) -> list[ProviderResult]:
    """Ask every provider at once; serve repeat lookups from Redis."""

    async def one(provider: Provider) -> ProviderResult:
        key = f"threatlens:enrich:{provider.name}:{ioc.type}:{ioc.value}"
        try:
            hit = await cache.get(key)
        except RedisError as exc:
            log.warning("cache read failed, calling %s directly: %r", provider.name, exc)
            hit = None
        if hit:
            return ProviderResult.model_validate_json(hit).model_copy(update={"cached": True})

        result = await provider.lookup(ioc)
        if result.status in _CACHEABLE:
            try:
                await cache.set(key, result.model_dump_json(), ex=ttl)
            except RedisError as exc:
                log.warning("cache write failed for %s: %r", provider.name, exc)
        return result

    return list(await asyncio.gather(*(one(p) for p in providers)))
