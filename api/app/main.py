"""FastAPI application for the Dianwo spaCy chunker + Kokoro TTS service.

Storage, downloads and the public HTTP API live in the Rust desktop backend.
This sidecar only handles NLP chunking and speech synthesis.
"""

from __future__ import annotations

import logging
import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import asdict

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from . import __version__
from .chunker import (
    ChunkerUnavailable,
    ChunkingError,
    chunker,
    manual_chunk,
    spacy_model_path,
)
from .config import DATA_DIR, LOG_LEVEL, MODEL_DIR, SPACY_DIR
from .schemas import (
    ChunkOut,
    ChunkRequest,
    ChunkResponse,
    HealthResponse,
    ModelStatus,
    ReloadModelsRequest,
    TTSRequest,
    UnitOut,
    VoicesResponse,
)
from .tts import TTSError, TTSUnavailable, tts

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
    title="Dianwo NLP/TTS Sidecar",
    description="本机后台服务：spaCy 分词/分块 + Kokoro ONNX 语音合成。",
    version=__version__,
    lifespan=lifespan,
)


# ---------------------------------------------------------------------- #
# Exception mapping
# ---------------------------------------------------------------------- #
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


@app.exception_handler(TTSUnavailable)
async def tts_unavailable_handler(_: Request, exc: TTSUnavailable) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": str(exc), "code": "tts_unavailable"},
    )


@app.exception_handler(TTSError)
async def tts_error_handler(_: Request, exc: TTSError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": str(exc), "code": "tts_failed"},
    )


# ---------------------------------------------------------------------- #
# Meta
# ---------------------------------------------------------------------- #
@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        version=__version__,
        spacy_available=chunker.available,
        spacy_loaded=chunker.loaded,
        tts_available=tts.available(),
        tts_loaded=tts.loaded,
    )


@app.get("/voices", response_model=VoicesResponse)
def voices() -> VoicesResponse:
    return VoicesResponse(
        voices=tts.list_voices(),
        default_voice=tts.default_voice,
        default_speed=tts.default_speed,
    )


@app.get("/models/status", response_model=ModelStatus)
def models_status() -> ModelStatus:
    return ModelStatus(
        data_dir=str(DATA_DIR),
        model_dir=str(MODEL_DIR),
        spacy={
            "available": chunker.available,
            "loaded": chunker.loaded,
            "language": "en",
            "model_dir": str(spacy_model_path() or SPACY_DIR),
        },
        kokoro=tts.status(),
    )


@app.post("/internal/models/reload")
def reload_models(payload: ReloadModelsRequest) -> dict[str, object]:
    if payload.spacy_changed:
        chunker.reset()
        chunker.warm_up_in_background()
    if payload.kokoro_changed:
        if payload.kokoro_precision:
            os.environ["DIANWO_KOKORO_PRECISION"] = payload.kokoro_precision
        tts.reset()
    return {"ok": True}


# ---------------------------------------------------------------------- #
# Chunking
# ---------------------------------------------------------------------- #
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


# ---------------------------------------------------------------------- #
# TTS
# ---------------------------------------------------------------------- #
@app.post("/tts")
async def synthesize(payload: TTSRequest) -> Response:
    data, sample_rate, cached = await run_in_threadpool(
        tts.synthesize, payload.text, voice=payload.voice, speed=payload.speed
    )
    return Response(
        content=data,
        media_type="audio/wav",
        headers={
            "X-Sample-Rate": str(sample_rate),
            "X-Cache": "HIT" if cached else "MISS",
            "Cache-Control": "no-store",
        },
    )
