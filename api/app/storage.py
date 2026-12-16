"""SQLite persistence for sentences and practice statistics."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import date, datetime, timezone
from typing import Any

from fsrs import Card, Rating, Scheduler

from .config import DATABASE_PATH

_INIT_LOCK = threading.Lock()
_INITIALISED = False
_SCHEDULER = Scheduler()


class CollectionNameTaken(RuntimeError):
    """Raised when a collection name is already in use."""

    def __init__(self, name: str) -> None:
        super().__init__(f"集合「{name}」已存在。")
        self.name = name


class DuplicateInCollection(RuntimeError):
    """Raised when a collection already contains the same card."""

    def __init__(self, kind: str, text: str) -> None:
        label = {"sentence": "句子", "phrase": "短语", "word": "单词"}.get(kind, "卡片")
        super().__init__(f"当前集合中已存在相同的{label}：「{text}」。")
        self.kind = kind
        self.text = text


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


_CARD_STATES = {1: "learning", 2: "review", 3: "relearning"}

_EDGE_PUNCTUATION = " \t\r\n.,!?;:\"'“”‘’()[]{}…—–-"


def normalise_text(text: str) -> str:
    """Lowercase, collapse whitespace and trim edge punctuation for identity."""

    return " ".join(text.split()).lower().strip(_EDGE_PUNCTUATION)


def text_hash(text: str) -> str:
    """Stable 64-bit FNV-1a hash of the normalised text.

    Mirrored in `app/src/lib/textHash.ts` so the frontend can match existing
    cards by text without another round trip.
    """

    value = 0xCBF29CE484222325
    for byte in normalise_text(text).encode("utf-8"):
        value = ((value ^ byte) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return f"{value:016x}"


def _connect() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    return connection


def initialise() -> None:
    global _INITIALISED
    with _INIT_LOCK:
        if _INITIALISED:
            return
        with _connect() as connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS collections (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                    color TEXT NOT NULL DEFAULT '#3d8bff',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            collection_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(collections)")
            }
            if "color" not in collection_columns:
                connection.execute(
                    "ALTER TABLE collections ADD COLUMN color TEXT NOT NULL DEFAULT '#3d8bff'"
                )
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS sentences (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    text TEXT NOT NULL,
                    text_hash TEXT NOT NULL DEFAULT '',
                    translation TEXT,
                    voice TEXT,
                    speed REAL NOT NULL DEFAULT 1.0,
                    collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
                    chunks_json TEXT NOT NULL,
                    units_json TEXT NOT NULL,
                    practice_count INTEGER NOT NULL DEFAULT 0,
                    last_practiced_at TEXT,
                    best_accuracy REAL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            columns = {row["name"] for row in connection.execute("PRAGMA table_info(sentences)")}
            if "collection_id" not in columns:
                connection.execute(
                    "ALTER TABLE sentences ADD COLUMN collection_id INTEGER "
                    "REFERENCES collections(id) ON DELETE SET NULL"
                )
            if "text_hash" not in columns:
                connection.execute(
                    "ALTER TABLE sentences ADD COLUMN text_hash TEXT NOT NULL DEFAULT ''"
                )

            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS words (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    lemma TEXT NOT NULL,
                    display TEXT NOT NULL,
                    text_hash TEXT NOT NULL DEFAULT '',
                    upos TEXT,
                    phonetic TEXT,
                    meaning TEXT,
                    inflections_json TEXT NOT NULL DEFAULT '[]',
                    collocations_json TEXT NOT NULL DEFAULT '[]',
                    examples_json TEXT NOT NULL DEFAULT '[]',
                    generated_at TEXT,
                    collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
                    kind TEXT NOT NULL DEFAULT 'word',
                    language TEXT NOT NULL DEFAULT 'en',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(lemma, language)
                );

                CREATE TABLE IF NOT EXISTS word_cards (
                    word_id INTEGER PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
                    card_json TEXT NOT NULL,
                    due TEXT NOT NULL,
                    state INTEGER NOT NULL,
                    reps INTEGER NOT NULL DEFAULT 0,
                    lapses INTEGER NOT NULL DEFAULT 0,
                    last_review TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS word_reviews (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
                    rating INTEGER NOT NULL,
                    review_json TEXT NOT NULL,
                    reviewed_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_word_cards_due
                    ON word_cards(due);
                CREATE INDEX IF NOT EXISTS idx_word_reviews_word
                    ON word_reviews(word_id);

                CREATE TABLE IF NOT EXISTS sentence_cards (
                    sentence_id INTEGER PRIMARY KEY REFERENCES sentences(id) ON DELETE CASCADE,
                    card_json TEXT NOT NULL,
                    due TEXT NOT NULL,
                    state INTEGER NOT NULL,
                    reps INTEGER NOT NULL DEFAULT 0,
                    lapses INTEGER NOT NULL DEFAULT 0,
                    last_review TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_sentence_cards_due
                    ON sentence_cards(due);

                CREATE TABLE IF NOT EXISTS sentence_reviews (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    sentence_id INTEGER NOT NULL REFERENCES sentences(id) ON DELETE CASCADE,
                    rating INTEGER NOT NULL,
                    review_json TEXT NOT NULL,
                    reviewed_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_sentence_reviews_sentence
                    ON sentence_reviews(sentence_id);
                """
            )
            word_columns = {row["name"] for row in connection.execute("PRAGMA table_info(words)")}
            if "inflections_json" not in word_columns:
                connection.execute(
                    "ALTER TABLE words ADD COLUMN inflections_json TEXT NOT NULL DEFAULT '[]'"
                )
            if "collocations_json" not in word_columns:
                connection.execute(
                    "ALTER TABLE words ADD COLUMN collocations_json TEXT NOT NULL DEFAULT '[]'"
                )
            if "generated_at" not in word_columns:
                connection.execute("ALTER TABLE words ADD COLUMN generated_at TEXT")
            if "examples_json" not in word_columns:
                connection.execute(
                    "ALTER TABLE words ADD COLUMN examples_json TEXT NOT NULL DEFAULT '[]'"
                )
            if "kind" not in word_columns:
                connection.execute("ALTER TABLE words ADD COLUMN kind TEXT NOT NULL DEFAULT 'word'")
            if "collection_id" not in word_columns:
                connection.execute(
                    "ALTER TABLE words ADD COLUMN collection_id INTEGER "
                    "REFERENCES collections(id) ON DELETE SET NULL"
                )
            if "text_hash" not in word_columns:
                connection.execute("ALTER TABLE words ADD COLUMN text_hash TEXT NOT NULL DEFAULT ''")
            connection.execute("DROP TABLE IF EXISTS word_occurrences")

            # Backfill and index the identity hashes used to detect existing
            # words and sentences.
            for table, source in (("sentences", "text"), ("words", "display")):
                rows = connection.execute(
                    f"SELECT id, {source} AS value FROM {table} WHERE text_hash = ''"
                ).fetchall()
                for row in rows:
                    connection.execute(
                        f"UPDATE {table} SET text_hash = ? WHERE id = ?",
                        (text_hash(row["value"] or ""), row["id"]),
                    )
                connection.execute(
                    f"CREATE INDEX IF NOT EXISTS idx_{table}_text_hash ON {table}(text_hash)"
                )
        _INITIALISED = True


_SENTENCE_SELECT = """
    SELECT s.*,
        sc.state AS card_state,
        sc.due AS card_due,
        sc.reps AS card_reps,
        sc.lapses AS card_lapses,
        sc.last_review AS card_last_review
    FROM sentences s
    LEFT JOIN sentence_cards sc ON sc.sentence_id = s.id
"""


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    card_state = row["card_state"]
    return {
        "id": row["id"],
        "text": row["text"],
        "text_hash": row["text_hash"],
        "translation": row["translation"],
        "voice": row["voice"],
        "speed": row["speed"],
        "collection_id": row["collection_id"],
        "chunks": json.loads(row["chunks_json"]),
        "units": json.loads(row["units_json"]),
        "practice_count": row["practice_count"],
        "last_practiced_at": row["last_practiced_at"],
        "best_accuracy": row["best_accuracy"],
        "state": "unadded" if card_state is None else _CARD_STATES.get(int(card_state), "learning"),
        "due": row["card_due"],
        "reps": row["card_reps"] or 0,
        "lapses": row["card_lapses"] or 0,
        "last_review": row["card_last_review"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_sentences() -> list[dict[str, Any]]:
    initialise()
    with _connect() as connection:
        rows = connection.execute(_SENTENCE_SELECT + " ORDER BY s.id DESC").fetchall()
    return [_row_to_dict(row) for row in rows]


def get_sentence(sentence_id: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        row = connection.execute(_SENTENCE_SELECT + " WHERE s.id = ?", (sentence_id,)).fetchone()
    return _row_to_dict(row) if row else None


def sentence_exists_in_collection(
    text: str,
    collection_id: int,
    *,
    exclude_id: int | None = None,
) -> bool:
    initialise()
    query = "SELECT id FROM sentences WHERE collection_id = ? AND text_hash = ?"
    params: list[Any] = [collection_id, text_hash(text)]
    if exclude_id is not None:
        query += " AND id != ?"
        params.append(exclude_id)
    query += " LIMIT 1"
    with _connect() as connection:
        return connection.execute(query, params).fetchone() is not None


_COLLECTION_SELECT = """
    SELECT c.id, c.name, c.color, c.created_at, c.updated_at,
           (SELECT COUNT(*) FROM sentences s WHERE s.collection_id = c.id) AS sentence_count,
           (SELECT COUNT(*) FROM words w WHERE w.collection_id = c.id) AS word_count
    FROM collections c
"""


def _collection_row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "color": row["color"],
        "sentence_count": row["sentence_count"],
        "word_count": row["word_count"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_collections() -> list[dict[str, Any]]:
    initialise()
    with _connect() as connection:
        rows = connection.execute(_COLLECTION_SELECT + " ORDER BY c.name COLLATE NOCASE").fetchall()
    return [_collection_row_to_dict(row) for row in rows]


def get_collection(collection_id: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        row = connection.execute(
            _COLLECTION_SELECT + " WHERE c.id = ?", (collection_id,)
        ).fetchone()
    return _collection_row_to_dict(row) if row else None


def create_collection(name: str, color: str = "#3d8bff") -> dict[str, Any]:
    initialise()
    now = _now()
    try:
        with _connect() as connection:
            cursor = connection.execute(
                "INSERT INTO collections (name, color, created_at, updated_at) VALUES (?, ?, ?, ?)",
                (name, color, now, now),
            )
    except sqlite3.IntegrityError as exc:
        raise CollectionNameTaken(name) from exc
    record = get_collection(int(cursor.lastrowid))
    assert record is not None
    return record


def update_collection(
    collection_id: int, name: str, color: str | None = None
) -> dict[str, Any] | None:
    current = get_collection(collection_id)
    if current is None:
        return None
    try:
        with _connect() as connection:
            connection.execute(
                "UPDATE collections SET name = ?, color = ?, updated_at = ? WHERE id = ?",
                (name, color or current["color"], _now(), collection_id),
            )
    except sqlite3.IntegrityError as exc:
        raise CollectionNameTaken(name) from exc
    return get_collection(collection_id)


def delete_collection(collection_id: int) -> bool:
    initialise()
    with _connect() as connection:
        connection.execute(
            "UPDATE sentences SET collection_id = NULL, updated_at = ? WHERE collection_id = ?",
            (_now(), collection_id),
        )
        cursor = connection.execute("DELETE FROM collections WHERE id = ?", (collection_id,))
    return cursor.rowcount > 0


def create_sentence(
    *,
    text: str,
    translation: str | None,
    voice: str | None,
    speed: float,
    chunks: list[dict[str, Any]],
    units: list[dict[str, Any]],
    collection_id: int | None = None,
) -> dict[str, Any]:
    initialise()
    now = _now()
    with _connect() as connection:
        if collection_id is not None:
            duplicate = connection.execute(
                "SELECT id FROM sentences WHERE collection_id = ? AND text_hash = ? LIMIT 1",
                (collection_id, text_hash(text)),
            ).fetchone()
            if duplicate is not None:
                raise DuplicateInCollection("sentence", text)
        cursor = connection.execute(
            """
            INSERT INTO sentences (
                text, text_hash, translation, voice, speed, collection_id,
                chunks_json, units_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                text,
                text_hash(text),
                translation,
                voice,
                speed,
                collection_id,
                json.dumps(chunks, ensure_ascii=False),
                json.dumps(units, ensure_ascii=False),
                now,
                now,
            ),
        )
        sentence_id = int(cursor.lastrowid)
    record = get_sentence(sentence_id)
    assert record is not None
    return record


def update_sentence(
    sentence_id: int,
    *,
    text: str | None = None,
    translation: str | None = None,
    voice: str | None = None,
    speed: float | None = None,
    chunks: list[dict[str, Any]] | None = None,
    units: list[dict[str, Any]] | None = None,
    translation_changed: bool = False,
    collection_id: int | None = None,
    collection_changed: bool = False,
) -> dict[str, Any] | None:
    current = get_sentence(sentence_id)
    if current is None:
        return None

    next_text = text if text is not None else current["text"]
    next_translation = translation if translation_changed else current["translation"]
    next_voice = voice if voice is not None else current["voice"]
    next_speed = speed if speed is not None else current["speed"]
    next_chunks = chunks if chunks is not None else current["chunks"]
    next_units = units if units is not None else current["units"]
    next_collection = collection_id if collection_changed else current["collection_id"]

    with _connect() as connection:
        if next_collection is not None:
            duplicate = connection.execute(
                "SELECT id FROM sentences "
                "WHERE collection_id = ? AND text_hash = ? AND id != ? LIMIT 1",
                (next_collection, text_hash(next_text), sentence_id),
            ).fetchone()
            if duplicate is not None:
                raise DuplicateInCollection("sentence", next_text)
        connection.execute(
            """
            UPDATE sentences SET
                text = ?, text_hash = ?, translation = ?, voice = ?, speed = ?,
                collection_id = ?, chunks_json = ?, units_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                next_text,
                text_hash(next_text),
                next_translation,
                next_voice,
                next_speed,
                next_collection,
                json.dumps(next_chunks, ensure_ascii=False),
                json.dumps(next_units, ensure_ascii=False),
                _now(),
                sentence_id,
            ),
        )
    return get_sentence(sentence_id)


def delete_sentence(sentence_id: int) -> bool:
    initialise()
    with _connect() as connection:
        cursor = connection.execute("DELETE FROM sentences WHERE id = ?", (sentence_id,))
    return cursor.rowcount > 0


def record_practice(
    sentence_id: int,
    *,
    accuracy: float | None = None,
    duration_seconds: float | None = None,
) -> dict[str, Any] | None:
    current = get_sentence(sentence_id)
    if current is None:
        return None
    best = current["best_accuracy"]
    if accuracy is not None:
        accuracy = max(0.0, min(1.0, accuracy))
        best = accuracy if best is None else max(best, accuracy)
    with _connect() as connection:
        connection.execute(
            """
            UPDATE sentences SET
                practice_count = practice_count + 1,
                last_practiced_at = ?,
                best_accuracy = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (_now(), best, _now(), sentence_id),
        )
    return get_sentence(sentence_id)


# ---------------------------------------------------------------------- #
# Words and FSRS cards
# ---------------------------------------------------------------------- #
_WORD_SELECT = """
    SELECT w.*,
        c.state AS card_state,
        c.due AS card_due,
        c.reps AS reps,
        c.lapses AS lapses,
        c.last_review AS last_review,
        coll.name AS collection_name
    FROM words w
    LEFT JOIN word_cards c ON c.word_id = w.id
    LEFT JOIN collections coll ON coll.id = w.collection_id
"""


def _json_list(value: str | None) -> list:
    if not value:
        return []
    try:
        parsed = json.loads(value)
    except json.JSONDecodeError:
        return []
    return parsed if isinstance(parsed, list) else []


def _word_row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    card_state = row["card_state"]
    state = "unadded" if card_state is None else _CARD_STATES.get(int(card_state), "learning")
    return {
        "id": row["id"],
        "lemma": row["lemma"],
        "display": row["display"],
        "text_hash": row["text_hash"],
        "upos": row["upos"],
        "phonetic": row["phonetic"],
        "meaning": row["meaning"],
        "inflections": _json_list(row["inflections_json"]),
        "collocations": _json_list(row["collocations_json"]),
        "examples": _json_list(row["examples_json"]),
        "generated_at": row["generated_at"],
        "kind": row["kind"] or "word",
        "collection_id": row["collection_id"],
        "collection_name": row["collection_name"],
        "state": state,
        "due": row["card_due"],
        "reps": row["reps"] or 0,
        "lapses": row["lapses"] or 0,
        "last_review": row["last_review"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def create_word(
    *,
    text: str,
    phonetic: str | None = None,
    meaning: str | None = None,
    inflections: list[dict[str, Any]] | None = None,
    collocations: list[dict[str, Any]] | None = None,
    examples: list[dict[str, Any]] | None = None,
    generated_at: str | None = None,
    collection_id: int | None = None,
    kind: str = "word",
) -> dict[str, Any] | None:
    initialise()
    display = text.strip()
    lemma = display.lower()
    if not lemma:
        return None
    identity = text_hash(display)
    now = _now()
    with _connect() as connection:
        existing = connection.execute(
            "SELECT id, collection_id, kind FROM words WHERE text_hash = ? AND language = 'en'",
            (identity,),
        ).fetchone()
        if existing is not None:
            if collection_id is not None and existing["collection_id"] == collection_id:
                raise DuplicateInCollection(existing["kind"] or kind, display)
            return get_word(int(existing["id"]))
        cursor = connection.execute(
            """
            INSERT INTO words (
                lemma, display, text_hash, phonetic, meaning, inflections_json,
                collocations_json, examples_json, generated_at, collection_id,
                kind, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                lemma,
                display,
                identity,
                phonetic,
                (meaning or "").strip() or None,
                json.dumps(inflections or [], ensure_ascii=False),
                json.dumps(collocations or [], ensure_ascii=False),
                json.dumps(examples or [], ensure_ascii=False),
                generated_at,
                collection_id,
                kind,
                now,
                now,
            ),
        )
    return get_word(int(cursor.lastrowid))


def word_kind_in_collection(
    text: str,
    collection_id: int,
    *,
    exclude_id: int | None = None,
) -> str | None:
    initialise()
    query = "SELECT kind FROM words WHERE collection_id = ? AND text_hash = ?"
    params: list[Any] = [collection_id, text_hash(text)]
    if exclude_id is not None:
        query += " AND id != ?"
        params.append(exclude_id)
    query += " LIMIT 1"
    with _connect() as connection:
        row = connection.execute(query, params).fetchone()
    if row is None:
        return None
    return "phrase" if row["kind"] == "phrase" else "word"


def list_words(
    *,
    query: str | None = None,
    collection_id: int | None = None,
    kind: str | None = None,
    limit: int = 500,
) -> list[dict[str, Any]]:
    initialise()
    clauses: list[str] = []
    params: list[Any] = []
    if query:
        clauses.append("w.lemma LIKE ?")
        params.append(f"%{query.strip().lower()}%")
    if collection_id is not None:
        clauses.append("w.collection_id = ?")
        params.append(collection_id)
    if kind is not None:
        clauses.append("w.kind = ?")
        params.append(kind)
    sql = _WORD_SELECT
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    sql += " ORDER BY w.lemma COLLATE NOCASE LIMIT ?"
    params.append(max(1, min(limit, 1000)))
    with _connect() as connection:
        rows = connection.execute(sql, params).fetchall()
    return [_word_row_to_dict(row) for row in rows]


def get_word(word_id: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        row = connection.execute(_WORD_SELECT + " WHERE w.id = ?", (word_id,)).fetchone()
        if row is None:
            return None
        record = _word_row_to_dict(row)
        record["reviews"] = [
            {"rating": review["rating"], "reviewed_at": review["reviewed_at"]}
            for review in connection.execute(
                "SELECT rating, reviewed_at FROM word_reviews "
                "WHERE word_id = ? ORDER BY reviewed_at DESC LIMIT 20",
                (word_id,),
            ).fetchall()
        ]
    return record


def update_word(
    word_id: int,
    *,
    meaning: str | None = None,
    phonetic: str | None = None,
    inflections: list[dict[str, Any]] | None = None,
    collocations: list[dict[str, Any]] | None = None,
    examples: list[dict[str, Any]] | None = None,
    generated_at: str | None = None,
    collection_id: int | None = None,
    collection_changed: bool = False,
) -> dict[str, Any] | None:
    initialise()
    assignments: list[str] = []
    params: list[Any] = []
    if phonetic is not None:
        assignments.append("phonetic = ?")
        params.append(phonetic.strip() or None)
    if meaning is not None:
        assignments.append("meaning = ?")
        params.append(meaning.strip() or None)
    if inflections is not None:
        assignments.append("inflections_json = ?")
        params.append(json.dumps(inflections, ensure_ascii=False))
    if collocations is not None:
        assignments.append("collocations_json = ?")
        params.append(json.dumps(collocations, ensure_ascii=False))
    if examples is not None:
        assignments.append("examples_json = ?")
        params.append(json.dumps(examples, ensure_ascii=False))
    if generated_at is not None:
        assignments.append("generated_at = ?")
        params.append(generated_at)
    if collection_changed:
        assignments.append("collection_id = ?")
        params.append(collection_id)
    assignments.append("updated_at = ?")
    params.append(_now())
    params.append(word_id)
    with _connect() as connection:
        row = connection.execute(
            "SELECT id, display, text_hash, kind FROM words WHERE id = ?", (word_id,)
        ).fetchone()
        if row is None:
            return None
        if collection_changed and collection_id is not None:
            duplicate = connection.execute(
                "SELECT kind FROM words WHERE collection_id = ? AND text_hash = ? AND id != ? LIMIT 1",
                (collection_id, row["text_hash"], word_id),
            ).fetchone()
            if duplicate is not None:
                raise DuplicateInCollection(duplicate["kind"] or row["kind"], row["display"])
        connection.execute(
            f"UPDATE words SET {', '.join(assignments)} WHERE id = ?",
            params,
        )
    return get_word(word_id)


def delete_word(word_id: int) -> bool:
    initialise()
    with _connect() as connection:
        cursor = connection.execute("DELETE FROM words WHERE id = ?", (word_id,))
    return cursor.rowcount > 0


def word_stats() -> dict[str, int]:
    initialise()
    now = _now()
    with _connect() as connection:
        row = connection.execute(
            """
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN c.word_id IS NULL THEN 1 ELSE 0 END), 0) AS unadded,
                COALESCE(SUM(CASE WHEN c.due <= ? THEN 1 ELSE 0 END), 0) AS due,
                COALESCE(SUM(CASE WHEN c.state = 1 THEN 1 ELSE 0 END), 0) AS learning,
                COALESCE(SUM(CASE WHEN c.state IN (2, 3) THEN 1 ELSE 0 END), 0) AS review
            FROM words w
            LEFT JOIN word_cards c ON c.word_id = w.id
            """,
            (now,),
        ).fetchone()
    return {key: int(row[key]) for key in ("total", "unadded", "due", "learning", "review")}


def review_queue(*, limit: int = 20) -> list[dict[str, Any]]:
    initialise()
    now = _now()
    with _connect() as connection:
        rows = connection.execute(
            _WORD_SELECT + " WHERE c.due <= ? ORDER BY c.due ASC, w.lemma COLLATE NOCASE LIMIT ?",
            (now, max(1, min(limit, 100))),
        ).fetchall()
    return [_word_row_to_dict(row) for row in rows]


def _insert_card(
    connection: sqlite3.Connection,
    table: str,
    column: str,
    item_id: int,
    now: str,
) -> None:
    card = Card()
    connection.execute(
        f"""
        INSERT INTO {table} (
            {column}, card_json, due, state, reps, lapses, last_review,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, 0, 0, NULL, ?, ?)
        """,
        (
            item_id,
            card.to_json(),
            card.due.isoformat(timespec="seconds"),
            int(card.state),
            now,
            now,
        ),
    )


def _review_card(
    connection: sqlite3.Connection,
    table: str,
    column: str,
    item_id: int,
    rating: int,
) -> Any | None:
    row = connection.execute(f"SELECT * FROM {table} WHERE {column} = ?", (item_id,)).fetchone()
    if row is None:
        return None
    card = Card.from_json(row["card_json"])
    previous_state = int(card.state)
    reviewed_card, review_log = _SCHEDULER.review_card(card, Rating(rating))
    lapses = int(row["lapses"]) + (
        1 if int(rating) == int(Rating.Again) and previous_state == 2 else 0
    )
    connection.execute(
        f"""
        UPDATE {table} SET
            card_json = ?, due = ?, state = ?, reps = ?, lapses = ?,
            last_review = ?, updated_at = ?
        WHERE {column} = ?
        """,
        (
            reviewed_card.to_json(),
            reviewed_card.due.isoformat(timespec="seconds"),
            int(reviewed_card.state),
            int(row["reps"]) + 1,
            lapses,
            reviewed_card.last_review.isoformat(timespec="seconds")
            if reviewed_card.last_review is not None
            else None,
            _now(),
            item_id,
        ),
    )
    return review_log


def create_word_card(word_id: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        if connection.execute("SELECT id FROM words WHERE id = ?", (word_id,)).fetchone() is None:
            return None
        if (
            connection.execute(
                "SELECT word_id FROM word_cards WHERE word_id = ?", (word_id,)
            ).fetchone()
            is None
        ):
            _insert_card(connection, "word_cards", "word_id", word_id, _now())
    return get_word(word_id)


def delete_word_card(word_id: int) -> bool:
    initialise()
    with _connect() as connection:
        cursor = connection.execute("DELETE FROM word_cards WHERE word_id = ?", (word_id,))
    return cursor.rowcount > 0


def review_word(word_id: int, rating: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        if connection.execute("SELECT id FROM words WHERE id = ?", (word_id,)).fetchone() is None:
            return None
        card = connection.execute(
            "SELECT card_json FROM word_cards WHERE word_id = ?", (word_id,)
        ).fetchone()
        if card is None:
            _insert_card(connection, "word_cards", "word_id", word_id, _now())
        review_log = _review_card(connection, "word_cards", "word_id", word_id, rating)
        if review_log is not None:
            connection.execute(
                """
                INSERT INTO word_reviews (word_id, rating, review_json, reviewed_at)
                VALUES (?, ?, ?, ?)
                """,
                (
                    word_id,
                    int(rating),
                    review_log.to_json(),
                    review_log.review_datetime.isoformat(timespec="seconds"),
                ),
            )
    return get_word(word_id)


def create_sentence_card(sentence_id: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        if (
            connection.execute("SELECT id FROM sentences WHERE id = ?", (sentence_id,)).fetchone()
            is None
        ):
            return None
        if (
            connection.execute(
                "SELECT sentence_id FROM sentence_cards WHERE sentence_id = ?",
                (sentence_id,),
            ).fetchone()
            is None
        ):
            _insert_card(connection, "sentence_cards", "sentence_id", sentence_id, _now())
    return get_sentence(sentence_id)


def delete_sentence_card(sentence_id: int) -> bool:
    initialise()
    with _connect() as connection:
        cursor = connection.execute(
            "DELETE FROM sentence_cards WHERE sentence_id = ?", (sentence_id,)
        )
    return cursor.rowcount > 0


def review_sentence(sentence_id: int, rating: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        if (
            connection.execute("SELECT id FROM sentences WHERE id = ?", (sentence_id,)).fetchone()
            is None
        ):
            return None
        card = connection.execute(
            "SELECT card_json FROM sentence_cards WHERE sentence_id = ?", (sentence_id,)
        ).fetchone()
        if card is None:
            _insert_card(connection, "sentence_cards", "sentence_id", sentence_id, _now())
        review_log = _review_card(connection, "sentence_cards", "sentence_id", sentence_id, rating)
        if review_log is not None:
            connection.execute(
                """
                INSERT INTO sentence_reviews
                    (sentence_id, rating, review_json, reviewed_at)
                VALUES (?, ?, ?, ?)
                """,
                (
                    sentence_id,
                    int(rating),
                    review_log.to_json(),
                    review_log.review_datetime.isoformat(timespec="seconds"),
                ),
            )
    return get_sentence(sentence_id)


def review_queue_items(
    *,
    collection_id: int | None = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """Mix due reviews and new cards for a collection, due items first."""
    initialise()
    now = _now()
    limit = max(1, min(limit, 100))
    word_clause = " AND w.collection_id = ?" if collection_id is not None else ""
    sentence_clause = " AND s.collection_id = ?" if collection_id is not None else ""
    word_params: list[Any] = [collection_id] if collection_id is not None else []
    sentence_params: list[Any] = [collection_id] if collection_id is not None else []

    with _connect() as connection:
        due_words = [
            _word_row_to_dict(row)
            for row in connection.execute(
                _WORD_SELECT + " WHERE c.due <= ?" + word_clause + " ORDER BY c.due ASC LIMIT ?",
                (now, *word_params, limit),
            ).fetchall()
        ]
        due_sentences = [
            _row_to_dict(row)
            for row in connection.execute(
                _SENTENCE_SELECT
                + " WHERE sc.due <= ?"
                + sentence_clause
                + " ORDER BY sc.due ASC LIMIT ?",
                (now, *sentence_params, limit),
            ).fetchall()
        ]

        due_pairs = sorted(
            [(item["due"], "word", item) for item in due_words]
            + [(item["due"], "sentence", item) for item in due_sentences],
            key=lambda pair: pair[0] or "",
        )[:limit]
        items = [{"type": kind, kind: item} for _, kind, item in due_pairs]

        remaining = limit - len(items)
        if remaining > 0:
            new_words = [
                _word_row_to_dict(row)
                for row in connection.execute(
                    _WORD_SELECT
                    + " WHERE c.word_id IS NULL"
                    + word_clause
                    + " ORDER BY w.created_at ASC, w.id ASC LIMIT ?",
                    (*word_params, remaining),
                ).fetchall()
            ]
            new_sentences = [
                _row_to_dict(row)
                for row in connection.execute(
                    _SENTENCE_SELECT
                    + " WHERE sc.sentence_id IS NULL"
                    + sentence_clause
                    + " ORDER BY s.created_at ASC, s.id ASC LIMIT ?",
                    (*sentence_params, remaining),
                ).fetchall()
            ]
            new_pairs = sorted(
                [(item["created_at"], "word", item) for item in new_words]
                + [(item["created_at"], "sentence", item) for item in new_sentences],
                key=lambda pair: pair[0] or "",
            )[:remaining]
            items.extend({"type": kind, kind: item} for _, kind, item in new_pairs)
    return items


# ---------------------------------------------------------------------- #
# Dashboard
# ---------------------------------------------------------------------- #
def activity_for_year(year: int | None = None) -> list[dict[str, Any]]:
    initialise()
    target = year if year is not None else date.today().year
    start = date(target, 1, 1)
    end = date(target, 12, 31)
    with _connect() as connection:
        rows = connection.execute(
            """
            SELECT day, COUNT(*) AS count FROM (
                SELECT date(reviewed_at, 'localtime') AS day FROM word_reviews
                UNION ALL
                SELECT date(reviewed_at, 'localtime') AS day FROM sentence_reviews
            )
            WHERE day >= ? AND day <= ?
            GROUP BY day
            ORDER BY day
            """,
            (start.isoformat(), end.isoformat()),
        ).fetchall()
    return [{"date": row["day"], "count": int(row["count"])} for row in rows]


def dashboard_stats(*, days: int = 365) -> dict[str, Any]:
    initialise()
    now = _now()
    today = datetime.now().astimezone().date()
    start = date.fromordinal(today.toordinal() - max(1, days) + 1)
    with _connect() as connection:
        counts = connection.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM words) AS words,
                (SELECT COUNT(*) FROM sentences) AS sentences,
                (SELECT COUNT(*) FROM collections) AS collections,
                (SELECT COUNT(*) FROM word_cards WHERE due <= ?) AS due_words,
                (SELECT COUNT(*) FROM sentence_cards WHERE due <= ?) AS due_sentences,
                (SELECT COUNT(*) FROM words w LEFT JOIN word_cards c
                    ON c.word_id = w.id WHERE c.word_id IS NULL) AS new_words,
                (SELECT COUNT(*) FROM sentences s LEFT JOIN sentence_cards sc
                    ON sc.sentence_id = s.id WHERE sc.sentence_id IS NULL) AS new_sentences
            """,
            (now, now),
        ).fetchone()
        activity_rows = connection.execute(
            """
            SELECT day, COUNT(*) AS count FROM (
                SELECT date(reviewed_at, 'localtime') AS day FROM word_reviews
                UNION ALL
                SELECT date(reviewed_at, 'localtime') AS day FROM sentence_reviews
            )
            WHERE day >= ?
            GROUP BY day
            ORDER BY day
            """,
            (start.isoformat(),),
        ).fetchall()
        today_count = connection.execute(
            """
            SELECT COUNT(*) AS count FROM (
                SELECT reviewed_at FROM word_reviews
                UNION ALL
                SELECT reviewed_at FROM sentence_reviews
            )
            WHERE date(reviewed_at, 'localtime') = ?
            """,
            (today.isoformat(),),
        ).fetchone()

    return {
        "words": int(counts["words"]),
        "sentences": int(counts["sentences"]),
        "collections": int(counts["collections"]),
        "due_words": int(counts["due_words"]),
        "due_sentences": int(counts["due_sentences"]),
        "new_words": int(counts["new_words"]),
        "new_sentences": int(counts["new_sentences"]),
        "reviews_today": int(today_count["count"]),
        "activity": [{"date": row["day"], "count": int(row["count"])} for row in activity_rows],
    }
