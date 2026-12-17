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
    text_hash: str | None = None
    translation: str | None = None
    voice: str | None = None
    speed: float = 1.0
    collection_id: int | None = None
    chunks: list[ChunkOut]
    units: list[UnitOut]
    practice_count: int = 0
    last_practiced_at: str | None = None
    best_accuracy: float | None = None
    state: Literal["unadded", "learning", "review", "relearning"] = "unadded"
    due: str | None = None
    reps: int = 0
    lapses: int = 0
    last_review: str | None = None
    created_at: str
    updated_at: str


class ActivityDayOut(BaseModel):
    date: str
    count: int = 0


class DashboardStatsOut(BaseModel):
    words: int = 0
    sentences: int = 0
    collections: int = 0
    due_words: int = 0
    due_sentences: int = 0
    new_words: int = 0
    new_sentences: int = 0
    reviews_today: int = 0
    activity: list[ActivityDayOut] = Field(default_factory=list)


class CollectionOut(BaseModel):
    id: int
    name: str
    color: str = "#3d8bff"
    sentence_count: int = 0
    word_count: int = 0
    created_at: str
    updated_at: str


class CollectionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    color: str = Field(default="#3d8bff", pattern=r"^#[0-9a-fA-F]{6}$")


class CollectionUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")


class SentenceCreate(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    translation: str | None = Field(default=None, max_length=1000)
    voice: str | None = None
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    collection_id: int | None = None
    chunks: list[str] | None = Field(default=None, max_length=100)
    chunk_translations: list[str | None] | None = Field(default=None, max_length=100)


class SentenceUpdate(BaseModel):
    text: str | None = Field(default=None, min_length=1, max_length=500)
    translation: str | None = Field(default=None, max_length=1000)
    voice: str | None = None
    speed: float | None = Field(default=None, ge=0.5, le=2.0)
    collection_id: int | None = None
    chunks: list[str] | None = Field(default=None, max_length=100)
    chunk_translations: list[str | None] | None = Field(default=None, max_length=100)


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


class WordInflection(BaseModel):
    label: str
    form: str


class WordExample(BaseModel):
    sentence: str
    translation: str | None = None


class WordCollocation(BaseModel):
    phrase: str
    meaning: str | None = None
    example: str | None = None
    example_translation: str | None = None
    examples: list[WordExample] = Field(default_factory=list)


class WordOut(BaseModel):
    id: int
    lemma: str
    display: str
    text_hash: str | None = None
    upos: str | None = None
    phonetic: str | None = None
    meaning: str | None = None
    inflections: list[WordInflection] = Field(default_factory=list)
    collocations: list[WordCollocation] = Field(default_factory=list)
    examples: list[WordExample] = Field(default_factory=list)
    generated_at: str | None = None
    kind: Literal["word", "phrase"] = "word"
    collection_id: int | None = None
    collection_name: str | None = None
    state: Literal["unadded", "learning", "review", "relearning"]
    due: str | None = None
    reps: int = 0
    lapses: int = 0
    last_review: str | None = None
    created_at: str
    updated_at: str


class WordReviewOut(BaseModel):
    rating: int
    reviewed_at: str


class WordDetailOut(WordOut):
    reviews: list[WordReviewOut] = Field(default_factory=list)


class WordReviewQueueItem(WordOut):
    pass


class WordStatsOut(BaseModel):
    total: int
    unadded: int
    due: int
    learning: int
    review: int


class WordCreate(BaseModel):
    word: str = Field(min_length=1, max_length=100)
    phonetic: str | None = Field(default=None, max_length=100)
    meaning: str | None = Field(default=None, max_length=1000)
    inflections: list[WordInflection] | None = None
    collocations: list[WordCollocation] | None = None
    examples: list[WordExample] | None = None
    kind: Literal["word", "phrase"] = "word"
    collection_id: int | None = None


class WordUpdate(BaseModel):
    meaning: str | None = Field(default=None, max_length=1000)
    phonetic: str | None = Field(default=None, max_length=100)
    inflections: list[WordInflection] | None = None
    collocations: list[WordCollocation] | None = None
    examples: list[WordExample] | None = None
    collection_id: int | None = None


class SentenceReviewRequest(BaseModel):
    rating: Literal[1, 2, 3, 4]


class WordReviewRequest(BaseModel):
    rating: Literal[1, 2, 3, 4]


class ReviewQueueItem(BaseModel):
    type: Literal["word", "sentence"]
    word: WordOut | None = None
    sentence: SentenceOut | None = None


class ModelDownloadRequest(BaseModel):
    kind: Literal["kokoro", "spacy", "all"] = "all"
    precision: Literal["int8", "full", "fp16"] | None = None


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
    spacy: dict[str, object]
    kokoro: dict[str, object]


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


class ErrorResponse(BaseModel):
    detail: str
    code: str | None = None
