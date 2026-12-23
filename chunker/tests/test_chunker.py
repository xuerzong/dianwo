from types import SimpleNamespace

import pytest

from app.chunker import (
    Chunk,
    ChunkingError,
    _flip_prepositional_phrases,
    _sentence_chunks,
    _Word,
    build_units,
    manual_chunk,
)


def test_prepositional_phrase_is_flipped_to_oblique():
    words = [
        _Word(1, "We", "PRON", 2, "nsubj", 0, 2),
        _Word(2, "walked", "VERB", 0, "ROOT", 3, 9),
        _Word(3, "along", "ADP", 2, "prep", 10, 15),
        _Word(4, "river", "NOUN", 3, "pobj", 16, 21),
    ]

    _flip_prepositional_phrases(words)

    assert [(word.head, word.deprel) for word in words] == [
        (2, "nsubj"),
        (0, "ROOT"),
        (4, "case"),
        (2, "obl"),
    ]


def test_clausal_prepositional_phrase_becomes_advcl():
    words = [
        _Word(1, "Before", "ADP", 2, "prep", 0, 6),
        _Word(2, "reads", "VERB", 0, "ROOT", 7, 12),
        _Word(3, "going", "VERB", 1, "pcomp", 13, 18),
    ]

    _flip_prepositional_phrases(words)

    assert [(word.head, word.deprel) for word in words] == [
        (3, "mark"),
        (0, "ROOT"),
        (2, "advcl"),
    ]


def _word(word_id, text, head, deprel, upos, start, end):
    return SimpleNamespace(
        id=word_id,
        text=text,
        head=head,
        deprel=deprel,
        upos=upos,
        start_char=start,
        end_char=end,
    )


def test_chunk_sentence_matches_progressive_example():
    text = "I like to eat apples every morning."
    sentence = SimpleNamespace(
        words=[
            _word(1, "I", 2, "nsubj", "PRON", 0, 1),
            _word(2, "like", 0, "root", "VERB", 2, 6),
            _word(3, "to", 4, "mark", "PART", 7, 9),
            _word(4, "eat", 2, "xcomp", "VERB", 10, 13),
            _word(5, "apples", 4, "obj", "NOUN", 14, 20),
            _word(6, "every", 7, "det", "DET", 21, 26),
            _word(7, "morning", 4, "obl:unmarked", "NOUN", 27, 34),
            _word(8, ".", 2, "punct", "PUNCT", 34, 35),
        ]
    )

    chunks = _sentence_chunks(sentence, text)

    assert [chunk.text for chunk in chunks] == ["I like", "to eat apples", "every morning"]
    assert [chunk.role for chunk in chunks] == ["main", "complement", "adverbial"]


def test_build_units_walks_chunks_then_cumulative_phrases():
    chunks = [
        Chunk(0, "I like", "main", "主干", 0, 6),
        Chunk(1, "to eat apples", "complement", "补语", 7, 20),
        Chunk(2, "every morning", "adverbial", "状语", 21, 34),
    ]

    units = build_units(
        "I like to eat apples every morning.",
        chunks,
        sentence_index=0,
        chunk_offset=0,
    )

    assert [unit.text for unit in units] == [
        "I like",
        "to eat apples",
        "I like to eat apples",
        "every morning",
        "I like to eat apples every morning.",
    ]
    assert [unit.kind for unit in units] == [
        "chunk",
        "chunk",
        "cumulative",
        "chunk",
        "full",
    ]


def test_single_chunk_is_practised_as_full_sentence():
    chunks = [Chunk(0, "She is very happy", "main", "主干", 0, 17)]
    units = build_units(
        "She is very happy.",
        chunks,
        sentence_index=0,
        chunk_offset=0,
    )
    assert len(units) == 1
    assert units[0].kind == "full"
    assert units[0].text == "She is very happy."


def test_manual_chunk_builds_progressive_units():
    text = "I like to eat apples every morning"
    chunks, units = manual_chunk(text, ["I like", "to eat apples", "every morning"])

    assert [chunk.text for chunk in chunks] == [
        "I like",
        "to eat apples",
        "every morning",
    ]
    assert all(chunk.role == "manual" for chunk in chunks)
    assert chunks[1].start_char == text.find("to eat apples")
    assert [unit.kind for unit in units] == [
        "chunk",
        "chunk",
        "cumulative",
        "chunk",
        "full",
    ]
    assert units[-1].text == text


def test_manual_chunk_rejects_text_outside_sentence():
    with pytest.raises(ChunkingError):
        manual_chunk("I like apples", ["I like", "bananas"])
