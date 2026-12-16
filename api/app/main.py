"""FastAPI application for the Dianwo desktop app."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import asdict
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from . import __version__, storage
from .chunker import (
    ChunkerUnavailable,
    ChunkingError,
    chunker,
    manual_chunk,
    spacy_model_path,
)
from .config import DATA_DIR, LOG_LEVEL, MODEL_DIR, SPACY_DIR
from .models import DownloadBusy, downloads
from .schemas import (
    ActivityDayOut,
    ChunkRequest,
    ChunkResponse,
    CollectionCreate,
    CollectionOut,
    CollectionUpdate,
    DashboardStatsOut,
    DownloadStatus,
    HealthResponse,
    ModelDownloadRequest,
    ModelStatus,
    PracticeRequest,
    ReviewQueueItem,
    SentenceCreate,
    SentenceOut,
    SentenceReviewRequest,
    SentenceTranslateRequest,
    SentenceTranslationOut,
    SentenceUpdate,
    TTSRequest,
    VoicesResponse,
    WordCreate,
    WordDetailOut,
    WordDetailsOut,
    WordGenerate,
    WordOut,
    WordPreviewRequest,
    WordReviewQueueItem,
    WordReviewRequest,
    WordStatsOut,
    WordUpdate,
)
from .translation import TranslationError, translate_sentence
from .tts import TTSError, TTSUnavailable, tts
from .vocabulary import (
    WordGenerationError,
    generate_phrase_details,
    generate_word_details,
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
        [asdict(chunk) for chunk in chunks],
        [asdict(unit) for unit in units],
    )


def _manual_chunks_and_units(text: str, parts: list[str]):
    chunks, units = manual_chunk(text, parts)
    return (
        [asdict(chunk) for chunk in chunks],
        [asdict(unit) for unit in units],
    )


def _ensure_collection(collection_id: int | None) -> None:
    if collection_id is not None and storage.get_collection(collection_id) is None:
        raise HTTPException(status_code=404, detail="集合不存在。")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    storage.initialise()
    logger.info("Data directory: %s", DATA_DIR)
    logger.info("Model directory: %s", MODEL_DIR)
    downloads.ensure_models()
    yield


app = FastAPI(
    title="Dianwo Local Backend",
    description=("本机后端：spaCy 分词/分块 + Kokoro ONNX 语音合成。由 Tauri 桌面端自动启动。"),
    version=__version__,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------- #
# Exception mapping
# ---------------------------------------------------------------------- #
@app.exception_handler(storage.DuplicateInCollection)
async def duplicate_in_collection_handler(
    _: Request, exc: storage.DuplicateInCollection
) -> JSONResponse:
    return JSONResponse(
        status_code=409,
        content={"detail": str(exc), "code": "duplicate_in_collection"},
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


@app.exception_handler(TranslationError)
async def translation_error_handler(_: Request, exc: TranslationError) -> JSONResponse:
    return JSONResponse(
        status_code=502,
        content={"detail": str(exc), "code": "translation_failed"},
    )


# ---------------------------------------------------------------------- #
# Meta
# ---------------------------------------------------------------------- #
@app.get("/", include_in_schema=False)
def service_info() -> dict[str, object]:
    return {
        "name": "Dianwo Local Backend",
        "version": __version__,
        "docs": "/docs",
        "endpoints": {
            "health": "GET /health",
            "sentences": "GET /sentences",
            "collections": "GET /collections",
            "chunk": "POST /chunk",
            "tts": "POST /tts",
            "models": "GET /models/status, GET /models/download/status",
        },
    }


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


# ---------------------------------------------------------------------- #
# Models
# ---------------------------------------------------------------------- #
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


@app.post("/models/download", response_model=DownloadStatus)
def download_models(payload: ModelDownloadRequest) -> DownloadStatus:
    try:
        job = downloads.start(payload.kind, precision=payload.precision)
    except DownloadBusy as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return DownloadStatus(**job)


@app.get("/models/download/status", response_model=DownloadStatus)
def download_status() -> DownloadStatus:
    return DownloadStatus(**downloads.snapshot())


# ---------------------------------------------------------------------- #
# Collections
# ---------------------------------------------------------------------- #
@app.get("/stats/activity", response_model=list[ActivityDayOut])
def activity(year: int | None = None) -> list[ActivityDayOut]:
    return [ActivityDayOut(**row) for row in storage.activity_for_year(year)]


@app.get("/stats/overview", response_model=DashboardStatsOut)
def dashboard_overview() -> DashboardStatsOut:
    return DashboardStatsOut(**storage.dashboard_stats())


@app.get("/collections", response_model=list[CollectionOut])
def list_collections() -> list[CollectionOut]:
    return [CollectionOut(**record) for record in storage.list_collections()]


@app.post("/collections", response_model=CollectionOut, status_code=201)
def create_collection(payload: CollectionCreate) -> CollectionOut:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="集合名称不能为空。")
    try:
        record = storage.create_collection(name, payload.color)
    except storage.CollectionNameTaken as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return CollectionOut(**record)


@app.get("/collections/{collection_id}", response_model=CollectionOut)
def get_collection(collection_id: int) -> CollectionOut:
    record = storage.get_collection(collection_id)
    if record is None:
        raise HTTPException(status_code=404, detail="集合不存在。")
    return CollectionOut(**record)


@app.patch("/collections/{collection_id}", response_model=CollectionOut)
def update_collection(collection_id: int, payload: CollectionUpdate) -> CollectionOut:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="集合名称不能为空。")
    try:
        record = storage.update_collection(collection_id, name, payload.color)
    except storage.CollectionNameTaken as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if record is None:
        raise HTTPException(status_code=404, detail="集合不存在。")
    return CollectionOut(**record)


@app.delete("/collections/{collection_id}", status_code=204)
def delete_collection(collection_id: int) -> Response:
    if not storage.delete_collection(collection_id):
        raise HTTPException(status_code=404, detail="集合不存在。")
    return Response(status_code=204)


# ---------------------------------------------------------------------- #
# Sentences
# ---------------------------------------------------------------------- #
@app.get("/sentences", response_model=list[SentenceOut])
def list_sentences() -> list[SentenceOut]:
    return [SentenceOut(**record) for record in storage.list_sentences()]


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
        sentence_count=max(1, len({unit["sentence_index"] for unit in units})),
    )


def _provided_chunk_translations(
    payload: SentenceCreate | SentenceUpdate,
    chunks: list[dict[str, object]],
) -> list[str | None] | None:
    values = payload.chunk_translations
    if values is None or len(values) != len(chunks):
        return None
    return [value.strip() if isinstance(value, str) and value.strip() else None for value in values]


@app.post("/sentences/translate", response_model=SentenceTranslationOut)
async def translate_sentence_preview(payload: SentenceTranslateRequest) -> SentenceTranslationOut:
    text = _normalise_text(payload.text)
    if payload.chunks is not None:
        chunks, _ = await run_in_threadpool(_manual_chunks_and_units, text, payload.chunks)
    else:
        chunks, _ = await run_in_threadpool(_chunks_and_units, text)
    translated, chunk_translations = await run_in_threadpool(
        translate_sentence,
        text,
        [chunk["text"] for chunk in chunks],
        payload.llm,
    )
    return SentenceTranslationOut(
        translation=translated,
        chunk_translations=chunk_translations,
    )


@app.post("/sentences", response_model=SentenceOut, status_code=201)
async def create_sentence(payload: SentenceCreate) -> SentenceOut:
    text = _normalise_text(payload.text)
    _ensure_collection(payload.collection_id)
    if payload.collection_id is not None and storage.sentence_exists_in_collection(
        text, payload.collection_id
    ):
        raise storage.DuplicateInCollection("sentence", text)
    if payload.chunks is not None:
        chunks, units = await run_in_threadpool(_manual_chunks_and_units, text, payload.chunks)
    else:
        chunks, units = await run_in_threadpool(_chunks_and_units, text)
    translation = (payload.translation or "").strip() or None
    if payload.llm is not None and chunks:
        provided = _provided_chunk_translations(payload, chunks)
        if provided is not None and translation:
            chunk_translations = provided
        else:
            translated, chunk_translations = await run_in_threadpool(
                translate_sentence,
                text,
                [chunk["text"] for chunk in chunks],
                payload.llm,
            )
            translation = translation or translated
        for chunk, chunk_translation in zip(chunks, chunk_translations, strict=False):
            chunk["translation"] = chunk_translation
    record = storage.create_sentence(
        text=text,
        translation=translation,
        voice=payload.voice,
        speed=payload.speed,
        chunks=chunks,
        units=units,
        collection_id=payload.collection_id,
    )
    return SentenceOut(**record)


@app.get("/sentences/{sentence_id}", response_model=SentenceOut)
def get_sentence(sentence_id: int) -> SentenceOut:
    record = storage.get_sentence(sentence_id)
    if record is None:
        raise HTTPException(status_code=404, detail="句子不存在。")
    return SentenceOut(**record)


@app.patch("/sentences/{sentence_id}", response_model=SentenceOut)
async def update_sentence(sentence_id: int, payload: SentenceUpdate) -> SentenceOut:
    current = storage.get_sentence(sentence_id)
    if current is None:
        raise HTTPException(status_code=404, detail="句子不存在。")

    fields = payload.model_fields_set
    chunks = None
    units = None
    text = None
    if "text" in fields and payload.text is not None:
        text = _normalise_text(payload.text)
    if payload.chunks is not None:
        source_text = text if text is not None else current["text"]
        chunks, units = await run_in_threadpool(
            _manual_chunks_and_units, source_text, payload.chunks
        )
    elif text is not None:
        chunks, units = await run_in_threadpool(_chunks_and_units, text)

    translation = None
    translation_changed = "translation" in fields
    if translation_changed:
        translation = (payload.translation or "").strip() or None
    elif text is not None:
        # The old translation no longer matches the new text.
        translation_changed = True

    collection_changed = "collection_id" in fields
    if collection_changed:
        _ensure_collection(payload.collection_id)

    next_text = text if text is not None else current["text"]
    next_collection = payload.collection_id if collection_changed else current["collection_id"]
    if next_collection is not None and storage.sentence_exists_in_collection(
        next_text, next_collection, exclude_id=sentence_id
    ):
        raise storage.DuplicateInCollection("sentence", next_text)

    if payload.llm is not None and (
        chunks is not None or (translation_changed and not translation)
    ):
        source_chunks = chunks if chunks is not None else current["chunks"]
        source_text = text if text is not None else current["text"]
        provided = _provided_chunk_translations(payload, source_chunks)
        if provided is not None and translation:
            chunk_translations = provided
        else:
            translated, chunk_translations = await run_in_threadpool(
                translate_sentence,
                source_text,
                [chunk["text"] for chunk in source_chunks],
                payload.llm,
            )
            translation = translation or translated
        translation_changed = True
        if chunks is not None:
            for chunk, chunk_translation in zip(chunks, chunk_translations, strict=False):
                chunk["translation"] = chunk_translation

    record = storage.update_sentence(
        sentence_id,
        text=text,
        translation=translation,
        voice=payload.voice,
        speed=payload.speed,
        chunks=chunks,
        units=units,
        translation_changed=translation_changed,
        collection_id=payload.collection_id,
        collection_changed=collection_changed,
    )
    if record is None:
        raise HTTPException(status_code=404, detail="句子不存在。")
    return SentenceOut(**record)


@app.delete("/sentences/{sentence_id}", status_code=204)
def delete_sentence(sentence_id: int) -> Response:
    if not storage.delete_sentence(sentence_id):
        raise HTTPException(status_code=404, detail="句子不存在。")
    return Response(status_code=204)


@app.post("/sentences/{sentence_id}/card", response_model=SentenceOut)
def add_sentence_card(sentence_id: int) -> SentenceOut:
    record = storage.create_sentence_card(sentence_id)
    if record is None:
        raise HTTPException(status_code=404, detail="句子不存在。")
    return SentenceOut(**record)


@app.delete("/sentences/{sentence_id}/card", status_code=204)
def remove_sentence_card(sentence_id: int) -> Response:
    storage.delete_sentence_card(sentence_id)
    return Response(status_code=204)


@app.post("/sentences/{sentence_id}/review", response_model=SentenceOut)
def review_sentence(sentence_id: int, payload: SentenceReviewRequest) -> SentenceOut:
    record = storage.review_sentence(sentence_id, payload.rating)
    if record is None:
        raise HTTPException(status_code=404, detail="句子不存在。")
    return SentenceOut(**record)


@app.post("/sentences/{sentence_id}/practice", response_model=SentenceOut)
def record_practice(sentence_id: int, payload: PracticeRequest) -> SentenceOut:
    record = storage.record_practice(
        sentence_id, accuracy=payload.accuracy, duration_seconds=payload.duration_seconds
    )
    if record is None:
        raise HTTPException(status_code=404, detail="句子不存在。")
    return SentenceOut(**record)


# ---------------------------------------------------------------------- #
# Words
# ---------------------------------------------------------------------- #
def _generated_at() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _generation_details(word: str, llm, kind: str = "word", options=None) -> dict:
    if llm is None:
        return {}
    generate = generate_phrase_details if kind == "phrase" else generate_word_details
    try:
        return generate(word, llm, options)
    except WordGenerationError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.get("/words", response_model=list[WordOut])
def list_words(
    query: str | None = None,
    collection_id: int | None = None,
) -> list[WordOut]:
    return [
        WordOut(**record) for record in storage.list_words(query=query, collection_id=collection_id)
    ]


def _payload_details(payload: WordCreate | WordUpdate) -> dict:
    return {
        "phonetic": payload.phonetic,
        "meaning": payload.meaning,
        "inflections": (
            [item.model_dump() for item in payload.inflections]
            if payload.inflections is not None
            else None
        ),
        "collocations": (
            [item.model_dump() for item in payload.collocations]
            if payload.collocations is not None
            else None
        ),
        "examples": (
            [item.model_dump() for item in payload.examples]
            if payload.examples is not None
            else None
        ),
    }


@app.post("/words/preview", response_model=WordDetailsOut)
def preview_word(payload: WordPreviewRequest) -> WordDetailsOut:
    word = payload.word.strip()
    if not word:
        raise HTTPException(status_code=400, detail="单词不能为空。")
    return WordDetailsOut(**_generation_details(word, payload.llm, payload.kind, payload.options))


@app.post("/words", response_model=WordDetailOut, status_code=201)
def create_word(payload: WordCreate) -> WordDetailOut:
    word = payload.word.strip()
    if not word:
        raise HTTPException(status_code=400, detail="单词不能为空。")
    _ensure_collection(payload.collection_id)
    if payload.collection_id is not None:
        duplicate_kind = storage.word_kind_in_collection(word, payload.collection_id)
        if duplicate_kind is not None:
            raise storage.DuplicateInCollection(duplicate_kind, word)
    details = _payload_details(payload)
    has_details = any(value is not None for value in details.values())
    if not has_details and payload.llm is not None:
        details = _generation_details(word, payload.llm, payload.kind, payload.options)
        has_details = True
    record = storage.create_word(
        text=word,
        **details,
        collection_id=payload.collection_id,
        kind=payload.kind,
    )
    if record is None:
        raise HTTPException(status_code=400, detail="单词不能为空。")
    if has_details:
        updated = storage.update_word(record["id"], **details, generated_at=_generated_at())
        assert updated is not None
        record = updated
    if payload.collection_id is not None and record["collection_id"] != payload.collection_id:
        updated = storage.update_word(
            record["id"], collection_id=payload.collection_id, collection_changed=True
        )
        assert updated is not None
        record = updated
    return WordDetailOut(**record)


@app.get("/words/stats", response_model=WordStatsOut)
def word_stats() -> WordStatsOut:
    return WordStatsOut(**storage.word_stats())


@app.get("/words/review/queue", response_model=list[WordReviewQueueItem])
def word_review_queue(limit: int = 20) -> list[WordReviewQueueItem]:
    return [WordReviewQueueItem(**record) for record in storage.review_queue(limit=limit)]


@app.get("/words/{word_id}", response_model=WordDetailOut)
def get_word(word_id: int) -> WordDetailOut:
    record = storage.get_word(word_id)
    if record is None:
        raise HTTPException(status_code=404, detail="单词不存在。")
    return WordDetailOut(**record)


@app.post("/words/{word_id}/generate", response_model=WordDetailOut)
def generate_word(word_id: int, payload: WordGenerate) -> WordDetailOut:
    record = storage.get_word(word_id)
    if record is None:
        raise HTTPException(status_code=404, detail="单词不存在。")
    details = _generation_details(record["display"], payload.llm, record["kind"], payload.options)
    updated = storage.update_word(word_id, **details, generated_at=_generated_at())
    if updated is None:
        raise HTTPException(status_code=404, detail="单词不存在。")
    return WordDetailOut(**updated)


@app.patch("/words/{word_id}", response_model=WordDetailOut)
def update_word(word_id: int, payload: WordUpdate) -> WordDetailOut:
    details = {key: value for key, value in _payload_details(payload).items() if value is not None}
    collection_changed = "collection_id" in payload.model_fields_set
    if collection_changed:
        _ensure_collection(payload.collection_id)
        if payload.collection_id is not None:
            current = storage.get_word(word_id)
            if current is not None:
                duplicate_kind = storage.word_kind_in_collection(
                    current["display"], payload.collection_id, exclude_id=word_id
                )
                if duplicate_kind is not None:
                    raise storage.DuplicateInCollection(duplicate_kind, current["display"])
        details["collection_id"] = payload.collection_id
        details["collection_changed"] = collection_changed
    record = storage.update_word(word_id, **details)
    if record is None:
        raise HTTPException(status_code=404, detail="单词不存在。")
    return WordDetailOut(**record)


@app.delete("/words/{word_id}", status_code=204)
def delete_word(word_id: int) -> Response:
    if not storage.delete_word(word_id):
        raise HTTPException(status_code=404, detail="单词不存在。")
    return Response(status_code=204)


@app.post("/words/{word_id}/card", response_model=WordOut)
def add_word_card(word_id: int) -> WordOut:
    record = storage.create_word_card(word_id)
    if record is None:
        raise HTTPException(status_code=404, detail="单词不存在。")
    return WordOut(**record)


@app.delete("/words/{word_id}/card", status_code=204)
def remove_word_card(word_id: int) -> Response:
    storage.delete_word_card(word_id)
    return Response(status_code=204)


@app.post("/words/{word_id}/review", response_model=WordOut)
def review_word(word_id: int, payload: WordReviewRequest) -> WordOut:
    record = storage.review_word(word_id, payload.rating)
    if record is None:
        raise HTTPException(status_code=404, detail="单词不存在。")
    return WordOut(**record)


# ---------------------------------------------------------------------- #
# Review queue
# ---------------------------------------------------------------------- #
@app.get("/review/queue", response_model=list[ReviewQueueItem])
def review_queue(
    collection_id: int | None = None,
    limit: int = 20,
) -> list[ReviewQueueItem]:
    _ensure_collection(collection_id)
    return [
        ReviewQueueItem(**item)
        for item in storage.review_queue_items(collection_id=collection_id, limit=limit)
    ]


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
