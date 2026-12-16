from pathlib import Path

import pytest

import app.storage as storage


def _init(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(storage, "DATABASE_PATH", tmp_path / "dianwo.db")
    monkeypatch.setattr(storage, "_INITIALISED", False)


def test_create_word_and_sync_details(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)

    word = storage.create_word(
        text="apple",
        phonetic="/ˈæpəl/",
        meaning="苹果",
        inflections=[{"label": "复数", "form": "apples"}],
        collocations=[
            {
                "phrase": "eat an apple",
                "meaning": "吃苹果",
                "example": "I eat an apple every day.",
                "example_translation": "我每天吃一个苹果。",
            }
        ],
        generated_at="2026-12-13T00:00:00+00:00",
    )
    assert word is not None
    assert word["display"] == "apple"
    assert word["inflections"][0]["form"] == "apples"
    assert word["collocations"][0]["phrase"] == "eat an apple"
    assert word["state"] == "unadded"

    duplicate = storage.create_word(text="Apple")
    assert duplicate is not None
    assert duplicate["id"] == word["id"]
    assert storage.word_stats()["total"] == 1


def test_create_word_dedupes_by_text_hash(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)

    word = storage.create_word(text="look forward to", kind="phrase")
    assert word is not None
    assert word["text_hash"] == storage.text_hash("look forward to")

    duplicate = storage.create_word(text="  Look   forward to! ", kind="phrase")
    assert duplicate is not None
    assert duplicate["id"] == word["id"]
    assert storage.word_stats()["total"] == 1


def test_word_card_and_review(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    word = storage.create_word(text="apple", meaning="苹果")
    assert word is not None

    added = storage.create_word_card(word["id"])
    assert added is not None
    assert added["state"] == "learning"
    assert added["due"] is not None

    queue = storage.review_queue()
    assert len(queue) == 1
    assert queue[0]["lemma"] == "apple"

    reviewed = storage.review_word(word["id"], 3)
    assert reviewed is not None
    assert reviewed["reps"] == 1
    assert reviewed["state"] in {"learning", "review"}

    detailed = storage.get_word(word["id"])
    assert detailed is not None
    assert len(detailed["reviews"]) == 1
    assert detailed["reviews"][0]["rating"] == 3

    updated = storage.update_word(word["id"], meaning="苹果（复数 apples）")
    assert updated is not None
    assert updated["meaning"] == "苹果（复数 apples）"


def test_delete_word_and_card(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    word = storage.create_word(text="apple")
    assert word is not None
    storage.create_word_card(word["id"])

    assert storage.delete_word_card(word["id"]) is True
    remaining = storage.list_words()
    assert [item["lemma"] for item in remaining] == ["apple"]
    assert remaining[0]["state"] == "unadded"

    assert storage.delete_word(word["id"]) is True
    assert storage.list_words() == []


def test_update_word_details_and_clear_meaning(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    word = storage.create_word(text="apple")
    assert word is not None

    updated = storage.update_word(
        word["id"],
        phonetic="/ˈæpəl/",
        meaning="苹果",
        inflections=[{"label": "复数", "form": "apples"}],
        collocations=[
            {
                "phrase": "eat an apple",
                "meaning": "吃苹果",
                "example": "I eat an apple.",
                "example_translation": "我吃一个苹果。",
            }
        ],
    )
    assert updated is not None
    assert updated["phonetic"] == "/ˈæpəl/"
    assert updated["meaning"] == "苹果"
    assert updated["inflections"] == [{"label": "复数", "form": "apples"}]
    assert updated["collocations"][0]["phrase"] == "eat an apple"

    cleared = storage.update_word(word["id"], meaning="")
    assert cleared is not None
    assert cleared["meaning"] is None
    assert cleared["phonetic"] == "/ˈæpəl/"


def test_words_belong_to_collections(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    collection = storage.create_collection("Deck")
    word = storage.create_word(text="apple", collection_id=collection["id"])
    assert word is not None
    assert word["collection_id"] == collection["id"]
    assert word["collection_name"] == "Deck"

    detailed = storage.get_collection(collection["id"])
    assert detailed is not None
    assert detailed["word_count"] == 1
    assert detailed["sentence_count"] == 0

    assert [item["lemma"] for item in storage.list_words(collection_id=collection["id"])] == [
        "apple"
    ]

    moved = storage.update_word(word["id"], collection_id=None, collection_changed=True)
    assert moved is not None
    assert moved["collection_id"] is None
    assert storage.list_words(collection_id=collection["id"]) == []

    storage.update_word(word["id"], collection_id=collection["id"], collection_changed=True)
    assert storage.delete_collection(collection["id"]) is True
    remaining = storage.get_word(word["id"])
    assert remaining is not None
    assert remaining["collection_id"] is None


def _sentence(collection_id: int | None = None) -> dict:
    return storage.create_sentence(
        text="I eat an apple.",
        translation="我吃一个苹果。",
        voice=None,
        speed=1.0,
        chunks=[],
        units=[],
        collection_id=collection_id,
    )


def test_duplicate_cards_in_same_collection_are_rejected(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    deck = storage.create_collection("Deck")
    other = storage.create_collection("Other")

    sentence = _sentence(deck["id"])
    with pytest.raises(storage.DuplicateInCollection):
        _sentence(deck["id"])

    # The same sentence may still live in a different collection.
    other_sentence = _sentence(other["id"])
    with pytest.raises(storage.DuplicateInCollection):
        storage.update_sentence(
            other_sentence["id"], collection_id=deck["id"], collection_changed=True
        )
    assert storage.get_sentence(other_sentence["id"])["collection_id"] == other["id"]

    word = storage.create_word(text="apple", collection_id=deck["id"])
    assert word is not None
    with pytest.raises(storage.DuplicateInCollection):
        storage.create_word(text="Apple", collection_id=deck["id"])

    phrase = storage.create_word(text="look up", kind="phrase", collection_id=deck["id"])
    assert phrase is not None
    with pytest.raises(storage.DuplicateInCollection):
        storage.create_word(text="look up", kind="phrase", collection_id=deck["id"])

    # Updating a card without changing its collection remains allowed.
    assert storage.update_sentence(sentence["id"], speed=1.2)["speed"] == 1.2


def test_sentence_review_and_mixed_queue(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    collection = storage.create_collection("Deck")
    sentence = _sentence(collection["id"])
    other_sentence = _sentence()
    word = storage.create_word(text="apple", collection_id=collection["id"])
    assert word is not None

    queue = storage.review_queue_items(collection_id=collection["id"], limit=10)
    keys = {(item["type"], item[item["type"]]["id"]) for item in queue}
    assert ("sentence", sentence["id"]) in keys
    assert ("word", word["id"]) in keys
    assert ("sentence", other_sentence["id"]) not in keys

    reviewed = storage.review_sentence(sentence["id"], 3)
    assert reviewed is not None
    assert reviewed["reps"] == 1
    assert reviewed["due"] is not None
    assert reviewed["state"] in {"learning", "review"}

    reviewed_word = storage.review_word(word["id"], 3)
    assert reviewed_word is not None
    assert reviewed_word["reps"] == 1

    # Reviewed cards are scheduled in the future, so nothing is left to study.
    assert storage.review_queue_items(collection_id=collection["id"], limit=10) == []

    assert storage.create_sentence_card(sentence["id"]) is not None
    assert storage.delete_sentence_card(sentence["id"]) is True
    assert storage.get_sentence(sentence["id"])["state"] == "unadded"


def test_dashboard_stats_counts_reviews_and_activity(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    collection = storage.create_collection("Deck")
    word = storage.create_word(text="apple", collection_id=collection["id"])
    sentence = _sentence(collection["id"])
    assert word is not None

    storage.review_word(word["id"], 3)
    storage.review_sentence(sentence["id"], 3)

    stats = storage.dashboard_stats()
    assert stats["words"] == 1
    assert stats["sentences"] == 1
    assert stats["collections"] == 1
    assert stats["reviews_today"] == 2
    assert stats["due_words"] == 0
    assert stats["due_sentences"] == 0
    assert stats["new_words"] == 0
    assert stats["new_sentences"] == 0
    assert len(stats["activity"]) == 1
    assert stats["activity"][0]["count"] == 2


def test_phrase_cards_store_examples(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    word = storage.create_word(
        text="look forward to",
        meaning="期待",
        kind="phrase",
        examples=[{"sentence": "I look forward to seeing you.", "translation": "我期待见到你。"}],
    )
    assert word is not None
    assert word["kind"] == "phrase"
    assert word["examples"][0]["sentence"].startswith("I look forward")

    assert [item["lemma"] for item in storage.list_words(kind="phrase")] == ["look forward to"]
    assert storage.list_words(kind="word") == []


def test_activity_for_year(tmp_path, monkeypatch):
    _init(tmp_path, monkeypatch)
    collection = storage.create_collection("Deck")
    word = storage.create_word(text="apple", collection_id=collection["id"])
    assert word is not None
    storage.review_word(word["id"], 3)

    from datetime import date

    year = date.today().year
    rows = storage.activity_for_year(year)
    assert len(rows) == 1
    assert rows[0]["count"] == 1
    assert storage.activity_for_year(year - 1) == []
