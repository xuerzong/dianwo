"""SQLite persistence for sentences and practice statistics."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any

from .config import DATABASE_PATH

_INIT_LOCK = threading.Lock()
_INITIALISED = False


class CollectionNameTaken(RuntimeError):
    """Raised when a collection name is already in use."""

    def __init__(self, name: str) -> None:
        super().__init__(f"集合「{name}」已存在。")
        self.name = name


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _connect() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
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
        _INITIALISED = True


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "text": row["text"],
        "translation": row["translation"],
        "voice": row["voice"],
        "speed": row["speed"],
        "collection_id": row["collection_id"],
        "chunks": json.loads(row["chunks_json"]),
        "units": json.loads(row["units_json"]),
        "practice_count": row["practice_count"],
        "last_practiced_at": row["last_practiced_at"],
        "best_accuracy": row["best_accuracy"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_sentences() -> list[dict[str, Any]]:
    initialise()
    with _connect() as connection:
        rows = connection.execute("SELECT * FROM sentences ORDER BY id DESC").fetchall()
    return [_row_to_dict(row) for row in rows]


def get_sentence(sentence_id: int) -> dict[str, Any] | None:
    initialise()
    with _connect() as connection:
        row = connection.execute("SELECT * FROM sentences WHERE id = ?", (sentence_id,)).fetchone()
    return _row_to_dict(row) if row else None


_COLLECTION_SELECT = """
    SELECT c.id, c.name, c.color, c.created_at, c.updated_at,
           (SELECT COUNT(*) FROM sentences s WHERE s.collection_id = c.id) AS sentence_count
    FROM collections c
"""


def _collection_row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "color": row["color"],
        "sentence_count": row["sentence_count"],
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
        cursor = connection.execute(
            """
            INSERT INTO sentences (
                text, translation, voice, speed, collection_id,
                chunks_json, units_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                text,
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
        connection.execute(
            """
            UPDATE sentences SET
                text = ?, translation = ?, voice = ?, speed = ?, collection_id = ?,
                chunks_json = ?, units_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                next_text,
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
