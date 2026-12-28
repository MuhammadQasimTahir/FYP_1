from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.config import Settings
from app.db import MAX_LOOKUP_ID, Base, Lookup
from app.enrich import enrich
from app.ioc import InvalidIOC, parse_ioc
from app.providers import build_providers
from app.schemas import LookupRequest, LookupResponse
from app.scoring import combine


def create_app(settings: Settings | None = None, redis: Redis | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cfg = settings or Settings()
        engine = create_async_engine(cfg.database_url)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        cache = redis or Redis.from_url(cfg.redis_url, decode_responses=True)
        http = httpx.AsyncClient(timeout=cfg.http_timeout_seconds)

        app.state.settings = cfg
        app.state.sessions = async_sessionmaker(engine, expire_on_commit=False)
        app.state.cache = cache
        app.state.providers = build_providers(cfg, http)
        yield
        await http.aclose()
        await cache.aclose()
        await engine.dispose()

    app = FastAPI(title="ThreatLens", version="0.1.0", lifespan=lifespan)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        # FastAPI's default answer repeats the bad input. Broken Unicode cannot be written
        # back as UTF-8, so repeating it turned this 422 into a 500.
        errors = [{k: v for k, v in e.items() if k != "input"} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/api/v1/lookup", response_model=LookupResponse)
    async def lookup(body: LookupRequest, request: Request) -> LookupResponse:
        """Enrich one indicator across VirusTotal, AbuseIPDB and OTX and return a verdict."""
        try:
            ioc = parse_ioc(body.ioc)
        except InvalidIOC as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        state = request.app.state
        results = await enrich(ioc, state.providers, state.cache, state.settings.cache_ttl_seconds)
        verdict, score, reasons = combine(results)

        async with state.sessions() as session:
            row = Lookup(ioc=ioc.value, ioc_type=ioc.type, verdict=verdict, score=score)
            session.add(row)
            await session.flush()
            response = LookupResponse(
                id=row.id,
                ioc=ioc.value,
                ioc_type=ioc.type,
                verdict=verdict,
                score=score,
                reasons=reasons,
                providers=results,
                created_at=row.created_at,
            )
            row.result = response.model_dump(mode="json")
            await session.commit()
        return response

    @app.get("/api/v1/lookups/{lookup_id}", response_model=LookupResponse)
    async def get_lookup(lookup_id: int, request: Request) -> LookupResponse:
        row = None
        if 1 <= lookup_id <= MAX_LOOKUP_ID:  # the database raises an error on an id its column cannot hold
            async with request.app.state.sessions() as session:
                row = await session.get(Lookup, lookup_id)
        if row is None:
            raise HTTPException(status_code=404, detail="no lookup with that id")
        return LookupResponse.model_validate(row.result)

    return app


app = create_app()
