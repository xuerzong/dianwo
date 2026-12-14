"""spaCy-backed sentence splitting into practice chunks.

The chunker turns an English sentence into contiguous "sense groups" so the
practice page can drill them in a progressive order:

    I like | to eat apples | every morning

The main clause keeps its subject and predicate together ("I like"); clause
complements (xcomp/ccomp/advcl), adverbials and other adjuncts become their
own chunks. The result is stable enough to generate the cumulative practice
steps described in the product brief.

The parser is spaCy's `en_core_web_sm`. spaCy labels English dependencies with
the ClearNLP scheme (`prep`/`pobj`/`dobj`/`relcl`), so the tokens are converted
to Universal Dependencies before chunking: prepositional phrases have their arc
flipped (`prep` becomes a `case` child of the noun it introduces) and the
remaining labels are mapped onto their UD equivalents.
"""

from __future__ import annotations

import logging
import re
import shutil
import threading
import zipfile
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from .config import (
    CHUNKER_MAX_TEXT_CHARS,
    SPACY_AUTO_DOWNLOAD,
    SPACY_DIR,
    SPACY_MIRROR_PREFIX,
    SPACY_MODEL_PACKAGE,
    SPACY_MODEL_URL,
)

logger = logging.getLogger(__name__)

# Relations that are lifted out of their parent clause and practised alone.
SEPARATE_RELATIONS = {
    "xcomp",
    "ccomp",
    "advcl",
    "obl",
    "npadvmod",
    "acl",
    "acl:relcl",
    "parataxis",
    "appos",
    "csubj",
    "csubj:pass",
}

ROLE_LABELS = {
    "main": "主干",
    "complement": "补语",
    "adverbial": "状语",
    "attributive": "定语",
    "clause": "从句",
    "coordinate": "并列",
    "subject": "主语",
    "appositive": "同位语",
    "other": "其他",
}

_EDGE_CHARS = " \t\r\n.,;:!?。，；：！？\"'“”‘’()[]{}<>/\\…-—"
_WORD_SPLIT_RE = re.compile(r"\s+")

# ClearNLP labels produced by en_core_web_sm -> Universal Dependencies labels
# the chunker's relation sets are written against.
_CLEARNLP_TO_UD = {
    "relcl": "acl:relcl",
    "dobj": "obj",
    "pobj": "obj",
    "nsubjpass": "nsubj:pass",
    "auxpass": "aux:pass",
    "poss": "nmod:poss",
    "prt": "compound:prt",
    "agent": "obl:agent",
}


class ChunkerUnavailable(RuntimeError):
    """Raised when the English spaCy models cannot be loaded."""


class ChunkingError(RuntimeError):
    """Raised when the parser fails while processing the text."""


@dataclass(slots=True)
class _Word:
    """A token in the shape `_sentence_chunks` expects."""

    id: int
    text: str
    upos: str
    head: int
    deprel: str
    start_char: int
    end_char: int


@dataclass(slots=True)
class Chunk:
    index: int
    text: str
    role: str
    role_label: str
    start_char: int | None
    end_char: int | None


@dataclass(slots=True)
class Unit:
    index: int
    text: str
    kind: str
    sentence_index: int
    chunk_indexes: list[int]


@dataclass(slots=True)
class _Draft:
    token_ids: set[int]
    role: str
    mergeable: bool = False


def _find_pipeline_dir(root: Path) -> Path | None:
    """Return the first directory under `root` that holds a spaCy `config.cfg`."""

    if not root.is_dir():
        return None
    for config in sorted(root.rglob("config.cfg")):
        relative = config.relative_to(root)
        if any(part.startswith(".") for part in relative.parts):
            continue
        return config.parent
    return None


def spacy_model_path() -> Path | None:
    return _find_pipeline_dir(SPACY_DIR)


def spacy_models_present() -> bool:
    """Return True when the spaCy pipeline looks fully installed."""

    return spacy_model_path() is not None


def download_spacy_models(
    progress: Callable[[str], None] | None = None,
    *,
    mirror: bool = False,
    force: bool = False,
) -> None:
    """Download and unpack the English spaCy pipeline into `SPACY_DIR`."""

    from .models import _download_file

    SPACY_DIR.mkdir(parents=True, exist_ok=True)
    if spacy_models_present() and not force:
        if progress:
            progress("spaCy 分词模型已存在")
        return
    if force:
        for stale in SPACY_DIR.iterdir():
            if stale.is_dir():
                shutil.rmtree(stale, ignore_errors=True)
            else:
                stale.unlink(missing_ok=True)

    wheel = SPACY_DIR / f"{SPACY_MODEL_PACKAGE}-py3-none-any.whl"
    last_percent = [-1.0]

    def on_download(downloaded: int, total: int | None) -> None:
        if not progress or not total:
            return
        percent = downloaded / total * 100
        if percent - last_percent[0] < 5 and percent < 100:
            return
        last_percent[0] = percent
        progress(f"正在下载 spaCy 英文模型… {percent:.0f}%")

    urls = [SPACY_MODEL_URL]
    if mirror:
        urls.insert(0, SPACY_MIRROR_PREFIX + SPACY_MODEL_URL)

    errors: list[str] = []
    for index, url in enumerate(urls):
        if progress:
            progress(
                "正在下载 spaCy 英文模型…" if index == 0 else "镜像下载失败，正在改用官方地址…"
            )
        try:
            _download_file(url, wheel, on_download, timeout=120.0)
            break
        except Exception as exc:  # noqa: BLE001 - retried against the next URL
            logger.warning("spaCy model download failed from %s: %s", url, exc)
            errors.append(str(exc))
            wheel.unlink(missing_ok=True)
            wheel.with_name(wheel.name + ".part").unlink(missing_ok=True)
    else:
        raise RuntimeError("spaCy 模型下载失败：" + "；".join(errors))

    if progress:
        progress("正在解压 spaCy 模型…")

    staging = SPACY_DIR / ".extract"
    shutil.rmtree(staging, ignore_errors=True)
    staging.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(wheel) as archive:
        archive.extractall(staging)

    extracted = _find_pipeline_dir(staging)
    if extracted is None:
        shutil.rmtree(staging, ignore_errors=True)
        raise RuntimeError("spaCy 模型压缩包结构异常：没有找到 config.cfg。")

    target = SPACY_DIR / SPACY_MODEL_PACKAGE
    shutil.rmtree(target, ignore_errors=True)
    shutil.move(str(extracted), str(target))
    shutil.rmtree(staging, ignore_errors=True)
    wheel.unlink(missing_ok=True)

    # The pipeline is always loaded with these components excluded (see
    # `ChunkerService._get_pipeline`), so their weights are dead weight on disk:
    # ner 5.9 MB + lemmatizer 0.9 MB out of 15 MB. Loading with a larger
    # `exclude` list would break, so keep both places in sync.
    for unused in ("ner", "lemmatizer"):
        shutil.rmtree(target / unused, ignore_errors=True)

    if not spacy_models_present():
        raise RuntimeError("spaCy 模型解压后仍未找到模型文件，请检查磁盘权限。")
    if progress:
        progress("spaCy 分词模型下载完成")


def _base_relation(relation: str | None) -> str:
    return (relation or "").split(":", maxsplit=1)[0]


def _flip_prepositional_phrases(words: list[_Word]) -> None:
    """Rewrite ClearNLP `prep`/`pobj` chains as UD `case`/`obl`.

    ClearNLP makes the preposition the head of the noun phrase that follows it;
    UD makes the noun the head and the preposition its `case` child. Without
    the flip the noun phrase never becomes a separate `obl` chunk.
    """

    for word in words:
        if word.deprel != "prep":
            continue

        # "before going to bed": the preposition introduces a clause, which UD
        # treats as an `advcl` marked by `before` rather than a `prep` head.
        clauses = [item for item in words if item.head == word.id and item.deprel == "pcomp"]
        if len(clauses) == 1:
            clause = clauses[0]
            clause.head = word.head
            clause.deprel = "advcl"
            word.head = clause.id
            word.deprel = "mark"
            continue

        nouns = [item for item in words if item.head == word.id and item.deprel == "pobj"]
        if len(nouns) != 1:
            continue
        noun = nouns[0]
        noun.head = word.head
        noun.deprel = "obl"
        word.head = noun.id
        word.deprel = "case"


def _ud_words(sent: Any) -> list[_Word]:
    """Turn one spaCy sentence into UD-labelled words for the chunker."""

    start = sent.start
    words: list[_Word] = []
    for token in sent:
        head = 0 if token.head.i == token.i else token.head.i - start + 1
        words.append(
            _Word(
                id=token.i - start + 1,
                text=token.text,
                upos=token.pos_,
                head=head,
                deprel=token.dep_,
                start_char=token.idx,
                end_char=token.idx + len(token.text),
            )
        )

    _flip_prepositional_phrases(words)
    for word in words:
        word.deprel = _CLEARNLP_TO_UD.get(word.deprel, word.deprel)
    return words


def _role_for_relation(relation: str | None) -> str:
    base = _base_relation(relation)
    if base in {"xcomp", "ccomp"}:
        return "complement"
    if base in {"advcl", "obl", "npadvmod"}:
        return "adverbial"
    if base in {"acl", "amod", "nmod", "nummod"}:
        return "attributive"
    if base == "parataxis":
        return "clause"
    if base in {"csubj", "csubj:pass"}:
        return "subject"
    if base == "conj":
        return "coordinate"
    if base == "appos":
        return "appositive"
    return "other"


def _subtree(node_id: int, children: dict[int, list[int]]) -> set[int]:
    result: set[int] = set()
    stack = [node_id]
    while stack:
        current = stack.pop()
        if current in result:
            continue
        result.add(current)
        stack.extend(children.get(current, ()))
    return result


def _runs(ids: set[int]) -> list[set[int]]:
    """Split token ids into contiguous runs.

    A clause can have its subject/predicate tokens on both sides of an
    extracted phrase (for example "Every morning | I like | to eat apples").
    Each uninterrupted run becomes a separate chunk.
    """

    if not ids:
        return []
    ordered = sorted(ids)
    runs: list[set[int]] = []
    current: set[int] = {ordered[0]}
    previous = ordered[0]
    for token_id in ordered[1:]:
        if token_id == previous + 1:
            current.add(token_id)
        else:
            runs.append(current)
            current = {token_id}
        previous = token_id
    runs.append(current)
    return runs


def _clean_text(text: str) -> str:
    return text.strip(_EDGE_CHARS)


def _span_for(
    token_ids: set[int],
    by_id: dict[int, Any],
    original: str,
) -> tuple[str, int | None, int | None]:
    words = [by_id[token_id] for token_id in sorted(token_ids) if token_id in by_id]
    offsets = [
        (word.start_char, word.end_char)
        for word in words
        if getattr(word, "start_char", None) is not None
        and getattr(word, "end_char", None) is not None
    ]
    if not offsets:
        return " ".join(word.text for word in words), None, None

    raw_start = min(item[0] for item in offsets)
    raw_end = max(item[1] for item in offsets)
    raw = original[raw_start:raw_end]
    if raw.strip(_EDGE_CHARS):
        left = len(raw) - len(raw.lstrip(_EDGE_CHARS))
        right = len(raw) - len(raw.rstrip(_EDGE_CHARS))
        return original[raw_start + left : raw_end - right], raw_start + left, raw_end - right
    return raw, raw_start, raw_end


def _sentence_chunks(sentence: Any, original: str) -> list[Chunk]:
    words = [word for word in sentence.words if isinstance(word.id, int)]
    content = [word for word in words if (word.upos or "") != "PUNCT"]
    if not content:
        return []

    by_id = {word.id: word for word in content}
    children: dict[int, list[int]] = defaultdict(list)
    for word in content:
        if word.head in by_id:
            children[word.head].append(word.id)

    main_roots = [word.id for word in content if word.head == 0 or word.head not in by_id]
    if not main_roots:
        main_roots = [content[0].id]

    separated: list[int] = []

    def collect(node_id: int) -> None:
        for child_id in sorted(children.get(node_id, ())):
            relation = by_id[child_id].deprel or ""
            if relation in SEPARATE_RELATIONS or _base_relation(relation) in SEPARATE_RELATIONS:
                separated.append(child_id)
                collect(child_id)
            # Do not walk into ordinary noun/verb phrases: we only lift out
            # clause-level and adjunct phrases.

    for root_id in main_roots:
        collect(root_id)

    # Keep order and remove accidental duplicates.
    separated = list(dict.fromkeys(separated))
    all_roots = list(dict.fromkeys([*main_roots, *separated]))
    separated_set = set(separated)

    drafts: list[_Draft] = []
    for root_id in all_roots:
        subtree = _subtree(root_id, children)
        removed: set[int] = set()
        for child_id in children.get(root_id, ()):
            if child_id in separated_set:
                removed |= _subtree(child_id, children)
        residual = subtree - removed
        residual = {token_id for token_id in residual if token_id in by_id}
        runs = _runs(residual)
        role = "main" if root_id in main_roots else _role_for_relation(by_id[root_id].deprel)
        for run in runs:
            drafts.append(
                _Draft(
                    token_ids=set(run),
                    role=role,
                    mergeable=len(runs) > 1,
                )
            )

    # Defensive: make sure no content token disappeared because of an odd
    # dependency tree. Missing tokens are appended as their own chunks.
    covered = {token_id for draft in drafts for token_id in draft.token_ids}
    missing = set(by_id) - covered
    for run in _runs(missing):
        drafts.append(_Draft(token_ids=set(run), role="main", mergeable=True))

    drafts.sort(key=lambda draft: min(draft.token_ids))

    # A single stray token next to an extracted chunk (e.g. the "o'clock" in
    # "at seven | o'clock") reads better when merged into its neighbour.
    index = 0
    while index < len(drafts):
        draft = drafts[index]
        if draft.mergeable and len(draft.token_ids) == 1:
            if index > 0 and max(drafts[index - 1].token_ids) + 1 == min(draft.token_ids):
                drafts[index - 1].token_ids |= draft.token_ids
                drafts[index - 1].mergeable = False
                drafts.pop(index)
                continue
            if index + 1 < len(drafts) and max(draft.token_ids) + 1 == min(
                drafts[index + 1].token_ids
            ):
                drafts[index + 1].token_ids |= draft.token_ids
                drafts[index + 1].mergeable = False
                drafts.pop(index)
                continue
        index += 1

    chunks: list[Chunk] = []
    for draft in sorted(drafts, key=lambda item: min(item.token_ids)):
        text, start_char, end_char = _span_for(draft.token_ids, by_id, original)
        cleaned = _clean_text(text)
        if not cleaned:
            continue
        role = draft.role
        chunks.append(
            Chunk(
                index=0,
                text=cleaned,
                role=role,
                role_label=ROLE_LABELS.get(role, ROLE_LABELS["other"]),
                start_char=start_char,
                end_char=end_char,
            )
        )
    return chunks


def _sentence_bounds(sentence: Any, original: str) -> tuple[str, int | None, int | None]:
    words = [
        word
        for word in sentence.words
        if isinstance(word.id, int)
        and getattr(word, "start_char", None) is not None
        and getattr(word, "end_char", None) is not None
    ]
    if not words:
        text = getattr(sentence, "text", "") or original
        return text.strip(), None, None
    start = min(word.start_char for word in words)
    end = max(word.end_char for word in words)
    return original[start:end].strip(), start, end


def build_units(
    sentence_text: str,
    chunks: list[Chunk],
    *,
    sentence_index: int,
    chunk_offset: int,
) -> list[Unit]:
    """Create the progressive practice sequence for one sentence.

    For chunks ``c1 c2 c3`` the sequence is::

        c1 | c2 | c1 c2 | c3 | c1 c2 c3

    which is exactly the "先从片段开始，再逐段连起来" flow from the brief.
    """

    if not chunks:
        return []

    if len(chunks) == 1:
        return [
            Unit(
                index=0,
                text=sentence_text,
                kind="full",
                sentence_index=sentence_index,
                chunk_indexes=[chunk_offset],
            )
        ]

    units: list[Unit] = []
    for local_index, chunk in enumerate(chunks):
        global_index = chunk_offset + local_index
        units.append(
            Unit(
                index=len(units),
                text=chunk.text,
                kind="chunk",
                sentence_index=sentence_index,
                chunk_indexes=[global_index],
            )
        )
        if local_index == 0:
            continue
        is_full = local_index == len(chunks) - 1
        text = (
            sentence_text if is_full else " ".join(item.text for item in chunks[: local_index + 1])
        )
        units.append(
            Unit(
                index=len(units),
                text=text,
                kind="full" if is_full else "cumulative",
                sentence_index=sentence_index,
                chunk_indexes=list(range(chunk_offset, global_index + 1)),
            )
        )

    # Collapse accidental duplicates while keeping the order.
    deduped: list[Unit] = []
    seen: set[tuple[str, str]] = set()
    for unit in units:
        key = (unit.text, unit.kind)
        if key in seen:
            continue
        seen.add(key)
        unit.index = len(deduped)
        deduped.append(unit)
    return deduped


def manual_chunk(text: str, parts: list[str]) -> tuple[list[Chunk], list[Unit]]:
    """Build chunks and practice units from user-defined segment boundaries."""

    cleaned: list[str] = []
    for part in parts:
        normalised = " ".join(part.split())
        if normalised:
            cleaned.append(normalised)

    if not cleaned:
        raise ChunkingError("手动分词至少需要一个片段。")
    if len(cleaned) > 100:
        raise ChunkingError("手动分词的片段太多了（最多 100 个）。")

    chunks: list[Chunk] = []
    cursor = 0
    for index, part in enumerate(cleaned):
        start = text.find(part, cursor)
        if start < 0:
            raise ChunkingError(f"片段「{part}」不在原句中，或顺序不正确。")
        end = start + len(part)
        chunks.append(
            Chunk(
                index=index,
                text=part,
                role="manual",
                role_label="手动",
                start_char=start,
                end_char=end,
            )
        )
        cursor = end

    units = build_units(text, chunks, sentence_index=0, chunk_offset=0)
    return chunks, units


class ChunkerService:
    """Lazy, thread-safe wrapper around a spaCy English pipeline."""

    def __init__(self) -> None:
        self._nlp: Any | None = None
        self._load_lock = threading.Lock()
        self._process_lock = threading.Lock()

    @property
    def loaded(self) -> bool:
        return self._nlp is not None

    @property
    def available(self) -> bool:
        return spacy_models_present()

    def warm_up(self) -> None:
        self._get_pipeline()

    def reset(self) -> None:
        with self._load_lock:
            self._nlp = None

    def _get_pipeline(self) -> Any:
        with self._load_lock:
            if self._nlp is not None:
                return self._nlp

            path = spacy_model_path()
            if path is None and SPACY_AUTO_DOWNLOAD:
                download_spacy_models()
                path = spacy_model_path()
            if path is None:
                raise ChunkerUnavailable(
                    "分词模型还没有下载。请先在“模型设置”里下载 spaCy 分词模型。"
                )

            try:
                import spacy

                logger.info("Loading spaCy pipeline from %s", path)
                nlp = spacy.load(str(path), exclude=["ner", "lemmatizer"])
            except Exception as exc:  # noqa: BLE001 - surfaced to the UI
                logger.exception("Could not load the spaCy pipeline")
                raise ChunkerUnavailable(f"分词模型加载失败：{exc}") from exc
            self._nlp = nlp
            logger.info("spaCy pipeline ready")
            return nlp

    def chunk(self, text: str) -> tuple[list[Chunk], list[Unit]]:
        if len(text) > CHUNKER_MAX_TEXT_CHARS:
            raise ChunkingError(f"句子太长了（最多 {CHUNKER_MAX_TEXT_CHARS} 个字符）。")
        if not text.strip():
            return [], []

        nlp = self._get_pipeline()
        try:
            with self._process_lock:
                document = nlp(text)
        except ChunkerUnavailable:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.exception("spaCy failed to process text")
            raise ChunkingError(f"分词失败：{exc}") from exc

        chunks: list[Chunk] = []
        units: list[Unit] = []
        for sentence_index, sent in enumerate(document.sents):
            sentence = SimpleNamespace(words=_ud_words(sent))
            local_chunks = _sentence_chunks(sentence, text)
            sentence_text, _start, _end = _sentence_bounds(sentence, text)
            offset = len(chunks)
            for local_index, chunk in enumerate(local_chunks):
                chunk.index = offset + local_index
                chunks.append(chunk)
            if not local_chunks:
                continue
            units.extend(
                build_units(
                    sentence_text,
                    local_chunks,
                    sentence_index=sentence_index,
                    chunk_offset=offset,
                )
            )

        # Final pass over unit ids so indexes are global and contiguous.
        for unit_index, unit in enumerate(units):
            unit.index = unit_index

        if not chunks:
            fallback = _clean_text(text)
            if fallback:
                chunks = [
                    Chunk(
                        index=0,
                        text=fallback,
                        role="main",
                        role_label=ROLE_LABELS["main"],
                        start_char=0,
                        end_char=len(text),
                    )
                ]
                units = [
                    Unit(
                        index=0,
                        text=text.strip(),
                        kind="full",
                        sentence_index=0,
                        chunk_indexes=[0],
                    )
                ]
        return chunks, units


# A process-wide service; the pipeline itself is expensive to build.
chunker = ChunkerService()


def split_words(text: str) -> list[str]:
    """Small helper shared by tests and the TTS layer."""

    return [word for word in _WORD_SPLIT_RE.split(text.strip()) if word]
