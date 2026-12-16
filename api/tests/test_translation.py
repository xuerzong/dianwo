"""Tests for the OpenAI-compatible translation helpers."""

from __future__ import annotations

import json
from urllib.request import Request

import pytest

from app import translation
from app.schemas import LLMConfig


def test_endpoint_appends_chat_completions() -> None:
    assert (
        translation._endpoint("https://api.openai.com/v1/")
        == "https://api.openai.com/v1/chat/completions"
    )
    assert (
        translation._endpoint("https://api.openai.com/v1/chat/completions")
        == "https://api.openai.com/v1/chat/completions"
    )


def test_parse_translation_handles_code_fence() -> None:
    content = '```json\n{"translation": "我喜欢苹果", "chunks": ["我", "喜欢", "苹果"]}\n```'
    sentence, chunks = translation._parse_translation(content, 3)
    assert sentence == "我喜欢苹果"
    assert chunks == ["我", "喜欢", "苹果"]


def test_parse_translation_pads_missing_chunks() -> None:
    content = json.dumps({"translation": "你好", "chunks": ["你"]})
    sentence, chunks = translation._parse_translation(content, 2)
    assert sentence == "你好"
    assert chunks == ["你", None]


def test_parse_translation_rejects_missing_translation() -> None:
    with pytest.raises(translation.TranslationError):
        translation._parse_translation('{"chunks": []}', 0)


def test_translate_sentence_uses_configured_api(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = json.dumps(
        {"choices": [{"message": {"content": '{"translation": "嗨", "chunks": ["嗨"]}'}}]}
    ).encode()
    captured: dict[str, object] = {}

    def fake_urlopen(request: Request, *_: object, **__: object) -> FakeResponse:
        data = request.data
        assert isinstance(data, bytes)
        captured["data"] = json.loads(data)
        return FakeResponse(payload)

    monkeypatch.setattr(translation.urllib.request, "urlopen", fake_urlopen)
    config = LLMConfig(
        base_url="https://example.test/v1",
        api_key="secret",
        model="test-model",
    )
    sentence, chunks = translation.translate_sentence("Hi", ["Hi"], config)
    assert sentence == "嗨"
    assert chunks == ["嗨"]
    assert captured["data"]["thinking"] == {"type": "disabled"}


class FakeResponse:
    def __init__(self, payload: bytes) -> None:
        self._payload = payload

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *_: object) -> None:
        return None

    def read(self) -> bytes:
        return self._payload
