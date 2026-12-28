import asyncio
import logging
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, ClassVar

import httpx

from app.ioc import IOC, IOCType
from app.schemas import ProviderResult

log = logging.getLogger(__name__)

_STATUS_HINTS = {401: "check the API key", 403: "check the API key", 429: "rate limited, try again later"}


class NotFound(Exception):
    pass


class Provider(ABC):
    name: ClassVar[str]
    supports: ClassVar[frozenset[IOCType]]
    needs_key: ClassVar[bool] = True

    def __init__(self, api_key: str, client: httpx.AsyncClient):
        self.api_key = api_key
        self.client = client

    async def lookup(self, ioc: IOC) -> ProviderResult:
        """Never raises: a failing provider must not sink the others."""
        if ioc.type not in self.supports:
            return self._result("unsupported", reason=f"does not cover {ioc.type} indicators")
        if self.needs_key and not self.api_key:
            return self._result("skipped", reason="no API key set")
        try:
            return await self._lookup(ioc)
        except NotFound:
            return self._result("not_found", reason="no record of this indicator")
        except httpx.HTTPStatusError as exc:
            code = exc.response.status_code
            hint = _STATUS_HINTS.get(code) if self.needs_key or code == 429 else None
            log.warning("%s returned HTTP %s for %s", self.name, code, ioc.value)
            status = "rate_limited" if code == 429 else "error"
            return self._result(status, reason=f"HTTP {code}" + (f" ({hint})" if hint else ""))
        except (httpx.HTTPError, ValueError, LookupError, TypeError, AttributeError) as exc:
            log.warning("%s lookup failed for %s: %r", self.name, ioc.value, exc)
            return self._result("error", reason=type(exc).__name__)

    @abstractmethod
    async def _lookup(self, ioc: IOC) -> ProviderResult: ...

    async def _get_json(
        self, url: str, *, headers: dict[str, str], params: dict | None = None, timeout: float | None = None
    ) -> Any:
        """GET a JSON body. Without a timeout of its own, the call uses the shared client's (HTTP_TIMEOUT_SECONDS)."""
        limit = httpx.USE_CLIENT_DEFAULT if timeout is None else timeout
        resp = await self.client.get(url, headers=headers, params=params, timeout=limit)
        if resp.status_code == 404:
            raise NotFound
        resp.raise_for_status()
        return resp.json()

    @asynccontextmanager
    async def _time_limit(self, seconds: float) -> AsyncIterator[None]:
        """Stop a lookup that makes several calls after this long, and report it like any other slow answer."""
        try:
            async with asyncio.timeout(seconds):
                yield
        except TimeoutError as exc:
            raise httpx.ReadTimeout(f"no answer within {seconds} seconds") from exc

    def _result(self, status, **fields) -> ProviderResult:
        return ProviderResult(provider=self.name, status=status, **fields)
