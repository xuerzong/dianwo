"""Pydantic request/response models for the English chunker service."""

from __future__ import annotations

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


class HealthResponse(BaseModel):
    status: str = "ok"
    spacy_available: bool
    spacy_loaded: bool
