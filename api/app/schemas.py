"""Pydantic request/response models for the NLP/TTS sidecar API."""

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


class VoicesResponse(BaseModel):
    voices: list[str]
    default_voice: str
    default_speed: float


class HealthResponse(BaseModel):
    status: str = "ok"
    version: str
    backend: str = "dianwo"
    spacy_available: bool
    spacy_loaded: bool
    tts_available: bool
    tts_loaded: bool


class ModelStatus(BaseModel):
    data_dir: str
    model_dir: str
    spacy: dict[str, object]
    kokoro: dict[str, object]


class ReloadModelsRequest(BaseModel):
    spacy_changed: bool = False
    kokoro_changed: bool = False
    kokoro_precision: str | None = None
