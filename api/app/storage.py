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
                CREATE TABLE IF NOT EXISTS sentences (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    text TEXT NOT NULL,
                    translation TEXT,
                    voice TEXT,
                    speed REAL NOT NULL DEFAULT 1.0,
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
        _INITIALISED = True


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "text": row["text"],
        "translation": row["translation"],
        "voice": row["voice"],
        "speed": row["speed"],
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


def create_sentence(
    *,
    text: str,
    translation: str | None,
    voice: str | None,
    speed: float,
    chunks: list[dict[str, Any]],
    units: list[dict[str, Any]],
) -> dict[str, Any]:
    initialise()
    now = _now()
    with _connect() as connection:
        cursor = connection.execute(
            """
            INSERT INTO sentences (
                text, translation, voice, speed, chunks_json, units_json,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                text,
                translation,
                voice,
                speed,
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

    with _connect() as connection:
        connection.execute(
            """
            UPDATE sentences SET
                text = ?, translation = ?, voice = ?, speed = ?,
                chunks_json = ?, units_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                next_text,
                next_translation,
                next_voice,
                next_speed,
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
