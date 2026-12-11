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
