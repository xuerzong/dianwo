from contextlib import asynccontextmanager
from typing import Literal

import spacy
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from spacy.language import Language
from spacy.tokens import Doc, Span

MODEL_NAMES: dict[str, str] = {
    "en": "en_core_web_sm",
    "zh": "zh_core_web_sm",
}

_models: dict[str, Language] = {}

ROLE_LABELS: dict[str, str] = {
    "nsubj": "subject",
    "nsubjpass": "subject",
    "csubj": "subject",
    "csubjpass": "subject",
    "obj": "object",
    "dobj": "object",
    "iobj": "object",
    "dative": "object",
    "attr": "predicative",
    "amod": "attributive",
    "advmod": "adverbial",
    "obl": "adverbial",
    "acomp": "complement",
    "xcomp": "complement",
    "ccomp": "complement",
}

PREDICATE_MODIFIERS = {"aux", "auxpass", "prt", "neg"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    _models["en"] = _load_model("en")
    _models["zh"] = _load_model("zh")
    yield
    _models.clear()


app = FastAPI(title="SpaCy Chunker", lifespan=lifespan)


class ChunkRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Text to split into chunks")
    lang: Literal["en", "zh"] = Field("en", description="Language of the input text")
    mode: Literal["sentence", "syntax"] = Field("sentence", description="'sentence' splits by length, 'syntax' splits by grammatical roles")
    max_chars: int = Field(500, ge=1, le=10000, description="Maximum characters per chunk")
    overlap_sentences: int = Field(0, ge=0, le=10, description="Sentences shared between adjacent chunks")


class Chunk(BaseModel):
    index: int
    label: str | None = None
    dep: str | None = None
    text: str
    start_char: int
    end_char: int


class ChunkResponse(BaseModel):
    count: int
    chunks: list[Chunk]


def _load_model(lang: str) -> Language:
    return spacy.load(MODEL_NAMES[lang], exclude=["ner", "lemmatizer"])


def _split_long_sentence(sent: Span, max_chars: int) -> list[tuple[int, int]]:
    spans: list[tuple[int, int]] = []
    start: int | None = None
    end = 0
    for token in sent:
        if start is None:
            start = token.idx
        end = token.idx + len(token.text)
        if end - start >= max_chars:
            spans.append((start, end))
            start = None
    if start is not None:
        spans.append((start, end))
    return spans


def chunk_text(nlp: Language, text: str, max_chars: int, overlap_sentences: int) -> list[Chunk]:
    units: list[tuple[int, int]] = []
    for sent in nlp(text).sents:
        if sent.end_char - sent.start_char <= max_chars:
            units.append((sent.start_char, sent.end_char))
        else:
            units.extend(_split_long_sentence(sent, max_chars))

    chunks: list[Chunk] = []
    i = 0
    while i < len(units):
        start, end = units[i]
        j = i + 1
        while j < len(units) and units[j][1] - start <= max_chars:
            end = units[j][1]
            j += 1
        chunks.append(Chunk(index=len(chunks), text=text[start:end], start_char=start, end_char=end))
        if j >= len(units):
            break
        i = max(j - overlap_sentences, i + 1)
    return chunks


def _token_span(tokens: list) -> tuple[int, int]:
    start = min(token.idx for token in tokens)
    end = max(token.idx + len(token.text) for token in tokens)
    return start, end


def _root_chunks(token) -> list[tuple[str, str, int, int]]:
    if token.pos_ in {"VERB", "AUX"}:
        tokens = [token, *(child for child in token.children if child.dep_ in PREDICATE_MODIFIERS)]
        start, end = _token_span(tokens)
        return [("predicate", "ROOT", start, end)]

    results: list[tuple[str, str, int, int]] = []
    cops = [child for child in token.children if child.dep_ == "cop"]
    if cops:
        start, end = _token_span(cops)
        results.append(("predicate", "cop", start, end))
    excluded = {item.i for child in token.children if child.dep_ in {"cop", "nsubj", "nsubjpass", "csubj", "csubjpass"} for item in child.subtree}
    tokens = [item for item in token.subtree if item.i not in excluded and not item.is_punct]
    if tokens:
        start, end = _token_span(tokens)
        results.append(("predicative", "ROOT", start, end))
    return results


def syntax_chunks_from_doc(doc: Doc, text: str) -> list[Chunk]:
    chunks: list[Chunk] = []
    seen: set[tuple[int, int, str]] = set()
    for sentence in doc.sents:
        for token in sentence:
            if token.dep_ == "ROOT":
                candidates = _root_chunks(token)
            elif token.dep_ in ROLE_LABELS:
                start, end = _token_span(list(token.subtree))
                label = ROLE_LABELS[token.dep_]
                if token.dep_ == "acomp" and (token.head.lemma_ == "be" or any(child.dep_ == "cop" for child in token.head.children)):
                    label = "predicative"
                candidates = [(label, token.dep_, start, end)]
            else:
                continue
            for label, dep, start, end in candidates:
                key = (start, end, label)
                if key in seen:
                    continue
                seen.add(key)
                chunks.append(Chunk(index=0, label=label, dep=dep, text=text[start:end], start_char=start, end_char=end))

    chunks.sort(key=lambda chunk: (chunk.start_char, -(chunk.end_char - chunk.start_char)))
    for index, chunk in enumerate(chunks):
        chunk.index = index
    return chunks


def syntax_chunks(nlp: Language, text: str) -> list[Chunk]:
    return syntax_chunks_from_doc(nlp(text), text)


@app.get("/health")
def health() -> dict[str, object]:
    return {"status": "ok", "models": MODEL_NAMES}


@app.post("/chunk", response_model=ChunkResponse)
def chunk(request: ChunkRequest) -> ChunkResponse:
    nlp = _models.get(request.lang)
    if nlp is None:
        raise HTTPException(status_code=503, detail=f"Model for '{request.lang}' is not loaded")
    if request.mode == "syntax":
        chunks = syntax_chunks(nlp, request.text)
    else:
        chunks = chunk_text(nlp, request.text, request.max_chars, request.overlap_sentences)
    return ChunkResponse(count=len(chunks), chunks=chunks)
