"""LLM-generated vocabulary details for standalone words."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from contextlib import suppress

from .schemas import LLMConfig, WordGenerateOptions
from .translation import (
    TranslationError,
    _endpoint,
    _strip_fence,
)
from .translation import (
    _request_content as _extract_content,
)


class WordGenerationError(RuntimeError):
    """Raised when the configured LLM cannot generate word details."""


def _phrase_system_prompt(options: WordGenerateOptions | None = None) -> str:
    options = options or WordGenerateOptions()
    if options.examples:
        example_instruction = (
            f"examples 给出最多 {options.example_limit} 个自然、实用的例句，"
            "例句必须完整包含该短语，翻译简洁准确。"
        )
    else:
        example_instruction = "examples 返回空数组。"
    meaning_instruction = "" if options.meaning else "meaning 返回空字符串。"
    return (
        "你是英语学习应用里的例句助手。请为给定英文短语生成学习资料，只返回一个 JSON 对象，"
        "不要输出 Markdown 代码块或额外说明。格式："
        '{"meaning": "简体中文释义", '
        '"examples": [{"sentence": "英文例句", "translation": "例句中文"}]}。'
        + meaning_instruction
        + example_instruction
    )


def _system_prompt(options: WordGenerateOptions | None = None) -> str:
    options = options or WordGenerateOptions()
    if not options.phonetic:
        phonetic_instruction = "phonetic 返回空字符串。"
    else:
        phonetic_instruction = "phonetic 使用 IPA 音标。"
    if options.inflections:
        inflection_instruction = (
            "inflections 只包含该词适用的形式：复数、第三人称单数、过去式、过去分词、现在分词、"
            "比较级、最高级；没有就返回空数组。"
        )
    else:
        inflection_instruction = "inflections 返回空数组。"

    if options.collocations:
        if options.collocation_examples:
            example_instruction = (
                f"每个搭配给出最多 {options.examples_per_collocation} 个例句，"
                "放在 examples 数组里，每项包含 sentence 和 translation。"
            )
        else:
            example_instruction = "每个搭配的 examples 返回空数组。"
        collocation_instruction = (
            f"collocations 给出最多 {options.collocation_limit} 个最常用搭配，每个都带中文。"
            + example_instruction
        )
    else:
        collocation_instruction = "collocations 返回空数组。"

    return (
        "你是英语学习应用里的词典助手。请为给定英文单词生成学习资料，只返回一个 JSON 对象，"
        "不要输出 Markdown 代码块或额外说明。格式："
        '{"phonetic": "IPA 音标", "meaning": "简体中文释义", '
        '"inflections": [{"label": "过去式", "form": "..."}], '
        '"collocations": [{"phrase": "常用搭配", "meaning": "中文", '
        '"examples": [{"sentence": "英文例句", "translation": "例句中文"}]}]}。'
        + phonetic_instruction
        + inflection_instruction
        + collocation_instruction
        + "释义要简洁自然，适合中文学习者。"
    )


def _text(value: object, limit: int = 500) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned[:limit] if cleaned else None


def _parse_details(content: str, options: WordGenerateOptions | None = None) -> dict[str, object]:
    options = options or WordGenerateOptions()
    cleaned = _strip_fence(content)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end <= start:
        raise WordGenerationError("大模型返回的内容不是有效的 JSON。")
    try:
        raw = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise WordGenerationError("大模型返回的内容不是有效的 JSON。") from exc
    if not isinstance(raw, dict):
        raise WordGenerationError("大模型返回格式不正确。")

    inflections: list[dict[str, str]] = []
    for item in (raw.get("inflections") or []) if options.inflections else []:
        if not isinstance(item, dict):
            continue
        label = _text(item.get("label"), 40)
        form = _text(item.get("form"), 100)
        if label and form:
            inflections.append({"label": label, "form": form})
        if len(inflections) >= 12:
            break

    collocations: list[dict[str, object]] = []
    seen_phrases: set[str] = set()
    for item in (raw.get("collocations") or []) if options.collocations else []:
        if not isinstance(item, dict):
            continue
        phrase = _text(item.get("phrase"), 120)
        if not phrase or phrase.lower() in seen_phrases:
            continue
        seen_phrases.add(phrase.lower())

        examples: list[dict[str, str | None]] = []
        if options.collocation_examples:
            for example in item.get("examples") or []:
                if not isinstance(example, dict):
                    continue
                sentence = _text(example.get("sentence"), 300)
                if not sentence:
                    continue
                examples.append(
                    {
                        "sentence": sentence,
                        "translation": _text(example.get("translation"), 300),
                    }
                )
                if len(examples) >= options.examples_per_collocation:
                    break
            if not examples:
                legacy_sentence = _text(item.get("example"), 300)
                if legacy_sentence:
                    examples.append(
                        {
                            "sentence": legacy_sentence,
                            "translation": _text(item.get("example_translation"), 300),
                        }
                    )

        first = examples[0] if examples else {"sentence": None, "translation": None}
        collocations.append(
            {
                "phrase": phrase,
                "meaning": _text(item.get("meaning")),
                "example": first["sentence"],
                "example_translation": first["translation"],
                "examples": examples,
            }
        )
        if len(collocations) >= options.collocation_limit:
            break

    return {
        "phonetic": _text(raw.get("phonetic"), 100) if options.phonetic else None,
        "meaning": _text(raw.get("meaning"), 1000) if options.meaning else None,
        "inflections": inflections,
        "collocations": collocations,
    }


def _parse_phrase_details(
    content: str, options: WordGenerateOptions | None = None
) -> dict[str, object]:
    options = options or WordGenerateOptions()
    cleaned = _strip_fence(content)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end <= start:
        raise WordGenerationError("大模型返回的内容不是有效的 JSON。")
    try:
        raw = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise WordGenerationError("大模型返回的内容不是有效的 JSON。") from exc
    if not isinstance(raw, dict):
        raise WordGenerationError("大模型返回格式不正确。")

    examples: list[dict[str, str | None]] = []
    seen: set[str] = set()
    for item in (raw.get("examples") or []) if options.examples else []:
        if not isinstance(item, dict):
            continue
        sentence = _text(item.get("sentence"), 300)
        if not sentence or sentence.lower() in seen:
            continue
        seen.add(sentence.lower())
        examples.append(
            {
                "sentence": sentence,
                "translation": _text(item.get("translation"), 300),
            }
        )
        if len(examples) >= options.example_limit:
            break

    return {
        "phonetic": None,
        "meaning": _text(raw.get("meaning"), 1000) if options.meaning else None,
        "inflections": [],
        "collocations": [],
        "examples": examples,
    }


def _request_content(word: str, system_prompt: str, config: LLMConfig) -> str:
    body = {
        "model": config.model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps({"word": word}, ensure_ascii=False)},
        ],
        "temperature": 0.2,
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
        with urllib.request.urlopen(request, timeout=60) as response:
            payload = response.read()
    except urllib.error.HTTPError as exc:
        detail = ""
        with suppress(OSError):
            detail = exc.read().decode("utf-8", "replace")[:300].strip()
        suffix = f"：{detail}" if detail else ""
        raise WordGenerationError(f"大模型接口返回 HTTP {exc.code}{suffix}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise WordGenerationError(f"无法连接大模型接口：{exc}") from exc

    try:
        content = _extract_content(payload)
    except TranslationError as exc:
        raise WordGenerationError(str(exc)) from exc
    return content


def generate_word_details(
    word: str,
    config: LLMConfig,
    options: WordGenerateOptions | None = None,
) -> dict[str, object]:
    return _parse_details(_request_content(word, _system_prompt(options), config), options)


def generate_phrase_details(
    word: str,
    config: LLMConfig,
    options: WordGenerateOptions | None = None,
) -> dict[str, object]:
    return _parse_phrase_details(
        _request_content(word, _phrase_system_prompt(options), config), options
    )
