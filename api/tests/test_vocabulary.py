import json

import pytest

from app import vocabulary
from app.schemas import LLMConfig


def test_parse_details_normalizes_fields():
    content = json.dumps(
        {
            "phonetic": "/ˈæpəl/",
            "meaning": "苹果",
            "inflections": [
                {"label": "复数", "form": "apples"},
                {"label": "空", "form": ""},
            ],
            "collocations": [
                {
                    "phrase": "eat an apple",
                    "meaning": "吃苹果",
                    "example": "I eat an apple.",
                    "example_translation": "我吃一个苹果。",
                }
            ],
        }
    )
    details = vocabulary._parse_details(content)
    assert details["phonetic"] == "/ˈæpəl/"
    assert details["inflections"] == [{"label": "复数", "form": "apples"}]
    assert details["collocations"][0]["phrase"] == "eat an apple"


def test_parse_details_rejects_non_json():
    with pytest.raises(vocabulary.WordGenerationError):
        vocabulary._parse_details("not json")


def test_generate_word_details_uses_configured_api(monkeypatch):
    payload = json.dumps(
        {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "phonetic": "/test/",
                                "meaning": "测试",
                                "inflections": [],
                                "collocations": [],
                            }
                        )
                    }
                }
            ]
        }
    ).encode()

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return None

        def read(self):
            return payload

    monkeypatch.setattr(vocabulary.urllib.request, "urlopen", lambda *_, **__: FakeResponse())
    config = LLMConfig(base_url="https://example.test/v1", api_key="secret", model="model")
    details = vocabulary.generate_word_details("test", config)
    assert details["meaning"] == "测试"


def test_parse_phrase_details_reads_examples():
    content = json.dumps(
        {
            "meaning": "期待",
            "examples": [
                {"sentence": "I look forward to it.", "translation": "我很期待。"},
                {"sentence": "I look forward to it.", "translation": "重复"},
            ],
        }
    )
    details = vocabulary._parse_phrase_details(content)
    assert details["meaning"] == "期待"
    assert details["examples"] == [
        {"sentence": "I look forward to it.", "translation": "我很期待。"}
    ]


def test_parse_details_respects_generation_options():
    content = json.dumps(
        {
            "phonetic": "/test/",
            "meaning": "测试",
            "inflections": [{"label": "复数", "form": "tests"}],
            "collocations": [
                {
                    "phrase": "run a test",
                    "meaning": "运行测试",
                    "examples": [
                        {"sentence": "We run a test.", "translation": "我们运行测试。"},
                        {"sentence": "He runs a test.", "translation": "他运行测试。"},
                        {"sentence": "They run a test.", "translation": "他们运行测试。"},
                    ],
                },
                {"phrase": "test case", "meaning": "测试用例", "examples": []},
            ],
        }
    )
    options = vocabulary.WordGenerateOptions(
        phonetic=False,
        inflections=False,
        collocation_limit=1,
        examples_per_collocation=2,
    )
    details = vocabulary._parse_details(content, options)
    assert details["phonetic"] is None
    assert details["inflections"] == []
    assert len(details["collocations"]) == 1
    collocation = details["collocations"][0]
    assert len(collocation["examples"]) == 2
    assert collocation["example"] == "We run a test."


def test_parse_phrase_details_respects_example_limit():
    content = json.dumps(
        {
            "meaning": "期待",
            "examples": [
                {"sentence": "One.", "translation": "一。"},
                {"sentence": "Two.", "translation": "二。"},
                {"sentence": "Three.", "translation": "三。"},
            ],
        }
    )
    options = vocabulary.WordGenerateOptions(examples=True, example_limit=1)
    details = vocabulary._parse_phrase_details(content, options)
    assert details["examples"] == [{"sentence": "One.", "translation": "一。"}]
