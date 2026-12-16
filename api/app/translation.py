"""OpenAI-compatible LLM translation for sentences and their chunks."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from contextlib import suppress

from .schemas import LLMConfig


class TranslationError(RuntimeError):
    """Raised when the configured LLM cannot produce a translation."""


def _endpoint(base_url: str) -> str:
    base = base_url.strip().rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    return f"{base}/chat/completions"


def _system_prompt(chunk_count: int) -> str:
    return (
        "你是英语教学应用里的翻译引擎。请把用户给出的英文句子和每个片段翻译成自然、准确的简体中文。"
        "只返回一个 JSON 对象，格式为 "
        '{"translation": "整句中文", "chunks": ["片段1中文", "片段2中文"]}，'
        f"chunks 必须恰好包含 {chunk_count} 项，顺序与输入一致。"
        "每个片段只翻译该片段本身，不要重复整句，也不要包含其他片段的内容；整句翻译单独给出。"
        "不要输出任何额外说明或 Markdown 代码块。"
    )


def _strip_fence(content: str) -> str:
    cleaned = content.strip()
    cleaned = re.sub(r"^```[a-zA-Z0-9]*\s*", "", cleaned)
    return re.sub(r"\s*```$", "", cleaned)


def _parse_translation(content: str, chunk_count: int) -> tuple[str, list[str | None]]:
    cleaned = _strip_fence(content)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end <= start:
        raise TranslationError("大模型返回的内容不是有效的 JSON。")
    try:
        raw = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise TranslationError("大模型返回的内容不是有效的 JSON。") from exc

    translation = raw.get("translation")
    chunks = raw.get("chunks")
    if not isinstance(translation, str) or not translation.strip():
        raise TranslationError("大模型没有返回整句翻译。")
    if not isinstance(chunks, list):
        raise TranslationError("大模型没有返回片段翻译。")

    result: list[str | None] = []
    for index in range(chunk_count):
        value = chunks[index] if index < len(chunks) else None
        result.append(value.strip() if isinstance(value, str) and value.strip() else None)
    return translation.strip(), result


def _request_content(payload: bytes) -> str:
    try:
        data = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise TranslationError("大模型返回格式不正确。") from exc

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise TranslationError("大模型返回格式不正确。") from exc

    if not isinstance(content, str) or not content.strip():
        raise TranslationError("大模型没有返回翻译内容。")
    return content


def translate_sentence(
    text: str, chunks: list[str], config: LLMConfig
) -> tuple[str, list[str | None]]:
    """Translate the full sentence and every chunk with an OpenAI-compatible API."""

    body = {
        "model": config.model,
        "messages": [
            {"role": "system", "content": _system_prompt(len(chunks))},
            {
                "role": "user",
                "content": json.dumps({"sentence": text, "chunks": chunks}, ensure_ascii=False),
            },
        ],
        "temperature": 0,
        "thinking": {"type": "disabled"},
    }
    request = urllib.request.Request(
        _endpoint(config.base_url),
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {config.api_key}",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read()
    except urllib.error.HTTPError as exc:
        detail = ""
        with suppress(OSError):
            detail = exc.read().decode("utf-8", "replace")[:300].strip()
        suffix = f"：{detail}" if detail else ""
        raise TranslationError(f"大模型接口返回 HTTP {exc.code}{suffix}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise TranslationError(f"无法连接大模型接口：{exc}") from exc

    return _parse_translation(_request_content(payload), len(chunks))
