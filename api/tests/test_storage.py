import sqlite3

import pytest

import app.storage as storage


def test_sentence_crud_and_practice_stats(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DATABASE_PATH", tmp_path / "dianwo.db")
    monkeypatch.setattr(storage, "_INITIALISED", False)

    chunk = {
        "index": 0,
        "text": "I like",
        "role": "main",
        "role_label": "主干",
        "start_char": 0,
        "end_char": 6,
    }
    unit = {
        "index": 0,
        "text": "I like",
        "kind": "chunk",
        "sentence_index": 0,
        "chunk_indexes": [0],
    }

    created = storage.create_sentence(
        text="I like apples.",
        translation="我喜欢苹果。",
        voice="af_heart",
        speed=1.0,
        chunks=[chunk],
        units=[unit],
    )
    assert created["id"] > 0
    assert created["chunks"][0]["text"] == "I like"

    updated = storage.update_sentence(created["id"], speed=1.25)
    assert updated is not None
    assert updated["speed"] == 1.25

    practised = storage.record_practice(created["id"], accuracy=0.75)
    assert practised is not None
    assert practised["practice_count"] == 1
    assert practised["best_accuracy"] == 0.75

    # A lower later score must not overwrite the best score.
    storage.record_practice(created["id"], accuracy=0.5)
    current = storage.get_sentence(created["id"])
    assert current is not None
    assert current["practice_count"] == 2
    assert current["best_accuracy"] == 0.75

    assert storage.list_sentences()[0]["id"] == created["id"]
    assert storage.delete_sentence(created["id"]) is True
    assert storage.get_sentence(created["id"]) is None


def test_initialise_migrates_old_sentence_table(tmp_path, monkeypatch):
    database = tmp_path / "dianwo.db"
    with sqlite3.connect(database) as connection:
        connection.execute(
            """
            CREATE TABLE collections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE sentences (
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

    monkeypatch.setattr(storage, "DATABASE_PATH", database)
    monkeypatch.setattr(storage, "_INITIALISED", False)

    storage.initialise()

    with sqlite3.connect(database) as connection:
        columns = {row[1] for row in connection.execute("PRAGMA table_info(sentences)")}
        collection_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(collections)")
        }
        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master")}
    assert "collection_id" in columns
    assert "text_hash" in columns
    assert "color" in collection_columns
    assert "collections" in tables


def test_text_hash_backfills_existing_rows(tmp_path, monkeypatch):
    database = tmp_path / "dianwo.db"
    monkeypatch.setattr(storage, "DATABASE_PATH", database)
    monkeypatch.setattr(storage, "_INITIALISED", False)
    storage.initialise()

    with sqlite3.connect(database) as connection:
        connection.execute(
            """
            INSERT INTO sentences (
                text, translation, voice, speed, chunks_json, units_json,
                created_at, updated_at
            ) VALUES ('Hello there.', NULL, NULL, 1.0, '[]', '[]', 'now', 'now')
            """
        )
        connection.execute(
            """
            INSERT INTO words (lemma, display, created_at, updated_at)
            VALUES ('look forward to', 'look forward to', 'now', 'now')
            """
        )
        connection.execute("UPDATE sentences SET text_hash = ''")
        connection.execute("UPDATE words SET text_hash = ''")

    monkeypatch.setattr(storage, "_INITIALISED", False)
    storage.initialise()

    with sqlite3.connect(database) as connection:
        sentence_hash = connection.execute("SELECT text_hash FROM sentences").fetchone()[0]
        word_hash = connection.execute("SELECT text_hash FROM words").fetchone()[0]
    assert sentence_hash == storage.text_hash("Hello there.")
    assert word_hash == storage.text_hash("look forward to")


def test_collection_crud_and_sentence_assignment(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DATABASE_PATH", tmp_path / "dianwo.db")
    monkeypatch.setattr(storage, "_INITIALISED", False)

    chunk = {
        "index": 0,
        "text": "I like",
        "role": "main",
        "role_label": "主干",
        "start_char": 0,
        "end_char": 6,
    }
    unit = {
        "index": 0,
        "text": "I like",
        "kind": "chunk",
        "sentence_index": 0,
        "chunk_indexes": [0],
    }

    collection = storage.create_collection("Daily English")
    assert collection["sentence_count"] == 0
    assert collection["color"] == "#3d8bff"

    with pytest.raises(storage.CollectionNameTaken):
        storage.create_collection("daily english")

    created = storage.create_sentence(
        text="I like apples.",
        translation="我喜欢苹果。",
        voice="af_heart",
        speed=1.0,
        chunks=[chunk],
        units=[unit],
        collection_id=collection["id"],
    )
    assert created["collection_id"] == collection["id"]
    assert storage.list_collections()[0]["sentence_count"] == 1

    moved = storage.update_sentence(created["id"], collection_id=None, collection_changed=True)
    assert moved is not None
    assert moved["collection_id"] is None

    storage.update_sentence(created["id"], collection_id=collection["id"], collection_changed=True)
    renamed = storage.update_collection(collection["id"], "口语", "#22c55e")
    assert renamed is not None
    assert renamed["name"] == "口语"
    assert renamed["color"] == "#22c55e"

    assert storage.delete_collection(collection["id"]) is True
    assert storage.get_collection(collection["id"]) is None
    current = storage.get_sentence(created["id"])
    assert current is not None
    assert current["collection_id"] is None
