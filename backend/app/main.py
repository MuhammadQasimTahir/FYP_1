import asyncio
from contextlib import asynccontextmanager
from typing import Any
from uuid import UUID

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from redis.asyncio import Redis
from sqlalchemy import Select, case, func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.batches import BatchRunner
from app.config import Settings
from app.db import MAX_LOOKUP_ID, Lookup
from app.enrich import enrich
from app.extract import BadImport, Parsed, parse_import
from app.ioc import InvalidIOC, parse_ioc
from app.models import BatchIndicator, Indicator, InputMethod, SubmissionBatch
from app.osint import build_collectors
from app.osint.api import router as osint_router
from app.osint.runner import CollectorRunner
from app.providers import build_providers
from app.schemas import (
    BatchDetail,
    BatchRow,
    BatchSummary,
    ImportPreview,
    ImportRequest,
    LookupRequest,
    LookupResponse,
    PreviewRow,
)
from app.store import save_batch, save_result


async def _parse(body: ImportRequest) -> Parsed:
    try:
        # In a thread, so that a large file does not hold up other requests.
        return await asyncio.to_thread(parse_import, InputMethod(body.method), body.content)
    except BadImport as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _summaries() -> Select[Any]:
    """Every import with its number of finished indicators. Single lookups are left out."""
    finished = case((BatchIndicator.lookup_id.is_not(None) & BatchIndicator.waiting_for.is_(None), 1), else_=0)
    return (
        select(SubmissionBatch, func.sum(finished))
        .join(BatchIndicator, BatchIndicator.batch_id == SubmissionBatch.batch_id)
        .where(SubmissionBatch.input_method != InputMethod.MANUAL)
        .group_by(SubmissionBatch.batch_id)
    )


def create_app(settings: Settings | None = None, redis: Redis | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cfg = settings or Settings()
        engine = create_async_engine(cfg.database_url)
        cache = redis or Redis.from_url(cfg.redis_url, decode_responses=True)
        http = httpx.AsyncClient(timeout=cfg.http_timeout_seconds)

        app.state.settings = cfg
        app.state.sessions = async_sessionmaker(engine, expire_on_commit=False)
        app.state.cache = cache
        app.state.providers = build_providers(cfg, http)
        app.state.batches = BatchRunner(cfg, app.state.sessions, cache, app.state.providers)
        app.state.collectors = CollectorRunner(cfg, app.state.sessions, build_collectors(cfg, http))
        await app.state.collectors.start()
        yield
        await app.state.collectors.stop()
        await app.state.batches.stop()
        await http.aclose()
        await cache.aclose()
        await engine.dispose()

    app = FastAPI(title="ThreatLens", version="0.1.0", lifespan=lifespan)
    app.include_router(osint_router)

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
        """Enrich one indicator across all seven services and our own OSINT feed, and return a verdict."""
        try:
            ioc = parse_ioc(body.ioc)
        except InvalidIOC as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        state = request.app.state
        results = await enrich(ioc, state.providers, state.cache, state.settings.cache_ttl_seconds)
        async with state.sessions() as session:
            batch_id, ids = await save_batch(session, InputMethod.MANUAL, [(1, ioc)])
            response = await save_result(session, batch_id, ids[ioc], ioc, results, state.settings.cache_ttl_seconds)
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

    @app.post("/api/v1/import/preview", response_model=ImportPreview)
    async def preview_import(body: ImportRequest) -> ImportPreview:
        """List the indicators in a CSV file, a text or a STIX 2.1 bundle. Nothing is saved or looked up."""
        parsed = await _parse(body)
        return ImportPreview(
            method=body.method,
            column=parsed.column,
            valid_count=len(parsed.valid),
            rejected_count=len(parsed.rows) - len(parsed.valid),
            rows=[
                PreviewRow(
                    row=r.number,
                    raw=r.raw,
                    ioc=r.ioc.value if r.ioc else None,
                    ioc_type=r.ioc.type if r.ioc else None,
                    reason=r.reason,
                )
                for r in parsed.rows
            ],
        )

    def summary(request: Request, batch: SubmissionBatch, finished: int) -> dict[str, Any]:
        running = request.app.state.batches.is_running(batch.batch_id)
        done = finished >= batch.valid_count
        return {
            "batch_id": batch.batch_id,
            "method": batch.input_method.value,
            "submitted_at": batch.submitted_at,
            "valid_count": batch.valid_count,
            "rejected_count": batch.rejected_count,
            "finished_count": finished,
            "state": "done" if done else "running" if running else "stopped",
        }

    async def load_summary(request: Request, batch_id: UUID) -> dict[str, Any]:
        async with request.app.state.sessions() as session:
            found = (await session.execute(_summaries().where(SubmissionBatch.batch_id == batch_id))).one_or_none()
        if found is None:
            raise HTTPException(status_code=404, detail="no import with that id")
        return summary(request, *found)

    @app.post("/api/v1/import", response_model=BatchSummary, status_code=201)
    async def start_import(body: ImportRequest, request: Request) -> BatchSummary:
        """Save the valid indicators and start looking them up. Follow it at /api/v1/batches/{batch_id}."""
        parsed = await _parse(body)
        if not parsed.valid:
            raise HTTPException(status_code=422, detail="no valid indicators were found, so nothing was imported")
        async with request.app.state.sessions() as session:
            iocs = [(r.number, r.ioc) for r in parsed.valid]
            batch_id, _ = await save_batch(session, InputMethod(body.method), iocs, len(parsed.rows) - len(iocs))
            await session.commit()
        request.app.state.batches.start(batch_id)
        return BatchSummary(**await load_summary(request, batch_id))

    @app.get("/api/v1/batches", response_model=list[BatchSummary])
    async def list_batches(request: Request) -> list[BatchSummary]:
        """The 10 newest imports."""
        async with request.app.state.sessions() as session:
            rows = await session.execute(_summaries().order_by(SubmissionBatch.submitted_at.desc()).limit(10))
            return [BatchSummary(**summary(request, *row)) for row in rows]

    @app.get("/api/v1/batches/{batch_id}", response_model=BatchDetail)
    async def get_batch(batch_id: UUID, request: Request) -> BatchDetail:
        """One import, with the result of each indicator so far."""
        head = await load_summary(request, batch_id)
        async with request.app.state.sessions() as session:
            rows = await session.execute(
                select(BatchIndicator, Indicator.value, Indicator.ioc_type, Lookup.verdict, Lookup.score)
                .join(Indicator, Indicator.ioc_id == BatchIndicator.ioc_id)
                .outerjoin(Lookup, Lookup.id == BatchIndicator.lookup_id)
                .where(BatchIndicator.batch_id == batch_id)
                .order_by(BatchIndicator.row_no)
            )
            return BatchDetail(
                **head,
                rows=[
                    BatchRow(
                        row=link.row_no,
                        ioc=value,
                        ioc_type=ioc_type.value,
                        lookup_id=link.lookup_id,
                        verdict=verdict,
                        score=score,
                        waiting_for=link.waiting_for or [],
                    )
                    for link, value, ioc_type, verdict, score in rows
                ],
            )

    @app.post("/api/v1/batches/{batch_id}/enrich", response_model=BatchSummary, status_code=202)
    async def continue_batch(batch_id: UUID, request: Request) -> BatchSummary:
        """Continue an import that stopped, for example because the API was restarted."""
        head = await load_summary(request, batch_id)
        if head["state"] == "stopped":
            request.app.state.batches.start(batch_id)
            head["state"] = "running"
        return BatchSummary(**head)

    return app


app = create_app()
