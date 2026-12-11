"""Pydantic request/response models for the local API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ChunkOut(BaseModel):
    index: int
    text: str
    translation: str | None = None
    role: str
    role_label: str
    start_char: int | None = None
    end_char: int | None = None


class UnitOut(BaseModel):
    index: int
    text: str
    kind: Literal["chunk", "cumulative", "full"]
    sentence_index: int = 0
    chunk_indexes: list[int] = Field(default_factory=list)


class SentenceOut(BaseModel):
    id: int
    text: str
    translation: str | None = None
    voice: str | None = None
    speed: float = 1.0
    collection_id: int | None = None
    chunks: list[ChunkOut]
    units: list[UnitOut]
    practice_count: int = 0
    last_practiced_at: str | None = None
    best_accuracy: float | None = None
    created_at: str
    updated_at: str


class CollectionOut(BaseModel):
    id: int
    name: str
    color: str = "#3d8bff"
    sentence_count: int = 0
    created_at: str
    updated_at: str


class CollectionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    color: str = Field(default="#3d8bff", pattern=r"^#[0-9a-fA-F]{6}$")


class CollectionUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")


class LLMConfig(BaseModel):
    base_url: str = Field(min_length=1, max_length=500)
    api_key: str = Field(min_length=1, max_length=500)
    model: str = Field(min_length=1, max_length=200)


class SentenceCreate(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    translation: str | None = Field(default=None, max_length=1000)
    voice: str | None = None
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    collection_id: int | None = None
    llm: LLMConfig | None = None
    chunks: list[str] | None = Field(default=None, max_length=100)


class SentenceUpdate(BaseModel):
    text: str | None = Field(default=None, min_length=1, max_length=500)
    translation: str | None = Field(default=None, max_length=1000)
    voice: str | None = None
    speed: float | None = Field(default=None, ge=0.5, le=2.0)
    collection_id: int | None = None
    llm: LLMConfig | None = None
    chunks: list[str] | None = Field(default=None, max_length=100)


class ChunkRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    chunks: list[str] | None = Field(default=None, max_length=100)


class ChunkResponse(BaseModel):
    text: str
    chunks: list[ChunkOut]
    units: list[UnitOut]
    sentence_count: int = 1


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    voice: str | None = None
    speed: float | None = Field(default=None, ge=0.5, le=2.0)


class PracticeRequest(BaseModel):
    accuracy: float | None = Field(default=None, ge=0.0, le=1.0)
    duration_seconds: float | None = Field(default=None, ge=0.0)


class ModelDownloadRequest(BaseModel):
    kind: Literal["kokoro", "stanza"]
    precision: Literal["int8", "full", "fp16"] | None = None
    mirror: bool = False


class DownloadStatus(BaseModel):
    status: Literal["idle", "running", "done", "error"]
    kind: str | None = None
    stage: str = ""
    downloaded: int = 0
    total: int | None = None
    percent: float | None = None
    error: str | None = None
    started_at: str | None = None
    finished_at: str | None = None


class ModelStatus(BaseModel):
    data_dir: str
    model_dir: str
    stanza: dict[str, object]
    kokoro: dict[str, object]


class VoicesResponse(BaseModel):
    voices: list[str]
    default_voice: str
    default_speed: float


class HealthResponse(BaseModel):
    status: str = "ok"
    version: str
    backend: str = "dianwo"
    stanza_available: bool
    stanza_loaded: bool
    tts_available: bool
    tts_loaded: bool


class ErrorResponse(BaseModel):
    detail: str
    code: str | None = None
