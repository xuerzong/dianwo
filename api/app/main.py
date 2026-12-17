"""FastAPI application for the Dianwo spaCy chunker service.

Storage, downloads, TTS and the public API live in the Rust desktop backend.
This sidecar only handles NLP chunking.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import asdict

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from . import __version__
from .chunker import (
    ChunkerUnavailable,
    ChunkingError,
    chunker,
    manual_chunk,
)
from .config import DATA_DIR, LOG_LEVEL, MODEL_DIR
from .schemas import (
    ChunkOut,
    ChunkRequest,
    ChunkResponse,
    HealthResponse,
    ReloadModelsRequest,
    UnitOut,
)

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)


def _normalise_text(text: str) -> str:
    return " ".join(text.split())


def _chunks_and_units(text: str):
    chunks, units = chunker.chunk(text)
    return (
        [ChunkOut(**asdict(chunk)) for chunk in chunks],
        [UnitOut(**asdict(unit)) for unit in units],
    )


def _manual_chunks_and_units(text: str, parts: list[str]):
    chunks, units = manual_chunk(text, parts)
    return (
        [ChunkOut(**asdict(chunk)) for chunk in chunks],
        [UnitOut(**asdict(unit)) for unit in units],
    )


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
    logger.info("Data directory: %s", DATA_DIR)
    logger.info("Model directory: %s", MODEL_DIR)
    chunker.warm_up_in_background()
    yield


app = FastAPI(
    title="Dianwo NLP Sidecar",
    description="本机后台服务：spaCy 分词/分块。",
    version=__version__,
    lifespan=lifespan,
)


@app.exception_handler(ChunkerUnavailable)
async def chunker_unavailable_handler(_: Request, exc: ChunkerUnavailable) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": str(exc), "code": "chunker_unavailable"},
    )


@app.exception_handler(ChunkingError)
async def chunking_error_handler(_: Request, exc: ChunkingError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": str(exc), "code": "chunking_failed"},
    )


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        version=__version__,
        spacy_available=chunker.available,
        spacy_loaded=chunker.loaded,
    )


@app.post("/internal/models/reload")
def reload_models(payload: ReloadModelsRequest) -> dict[str, object]:
    if payload.spacy_changed:
        chunker.reset()
        chunker.warm_up_in_background()
    return {"ok": True}


@app.post("/chunk", response_model=ChunkResponse)
async def preview_chunks(payload: ChunkRequest) -> ChunkResponse:
    text = _normalise_text(payload.text)
    if payload.chunks is not None:
        chunks, units = await run_in_threadpool(_manual_chunks_and_units, text, payload.chunks)
    else:
        chunks, units = await run_in_threadpool(_chunks_and_units, text)
    return ChunkResponse(
        text=text,
        chunks=chunks,
        units=units,
        sentence_count=max(1, len({unit.sentence_index for unit in units})),
    )
