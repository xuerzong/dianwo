"""Lazy Kokoro ONNX text-to-speech engine with an in-memory LRU cache."""

from __future__ import annotations

import io
import logging
import threading
import wave
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .config import (
    KOKORO_ALL_MODEL_FILES,
    KOKORO_CACHE_ENTRIES,
    KOKORO_DEFAULT_SPEED,
    KOKORO_DEFAULT_VOICE,
    KOKORO_MAX_TEXT_CHARS,
    kokoro_paths,
)

logger = logging.getLogger(__name__)


class TTSUnavailable(RuntimeError):
    """Raised when the Kokoro model is missing or cannot be loaded."""


class TTSError(RuntimeError):
    """Raised when synthesis fails."""


_VOICE_LANGUAGES = {
    "af": "en-us",
    "am": "en-us",
    "bf": "en-gb",
    "bm": "en-gb",
    "ef": "es",
    "em": "es",
    "ff": "fr-fr",
    "fm": "fr-fr",
    "hf": "hi",
    "hm": "hi",
    "if": "it",
    "im": "it",
    "jf": "ja",
    "jm": "ja",
    "pf": "pt-br",
    "pm": "pt-br",
    "zf": "zh",
    "zm": "zh",
}


def language_for_voice(voice: str) -> str:
    prefix = voice.split("_", maxsplit=1)[0].lower()
    return _VOICE_LANGUAGES.get(prefix, "en-us")


def _precision_for_path(path: Path) -> str:
    for precision, filename in KOKORO_ALL_MODEL_FILES.items():
        if path.name == filename:
            return precision
    return "unknown"


def _encode_wav(samples: np.ndarray, sample_rate: int) -> bytes:
    audio = np.asarray(samples, dtype=np.float32).reshape(-1)
    audio = np.clip(audio, -1.0, 1.0)
    pcm = np.rint(audio * 32767.0).astype("<i2").tobytes()
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(int(sample_rate))
        handle.writeframes(pcm)
    return buffer.getvalue()


@dataclass(slots=True)
class _CacheEntry:
    data: bytes
    sample_rate: int


class TTSService:
    def __init__(self) -> None:
        self._kokoro = None
        self._voices: list[str] = []
        self._load_lock = threading.Lock()
        self._synth_lock = threading.Lock()
        self._cache: OrderedDict[tuple[str, str, float], _CacheEntry] = OrderedDict()
        self._cache_bytes = 0

    # ------------------------------------------------------------------ #
    # Status
    # ------------------------------------------------------------------ #
    @property
    def loaded(self) -> bool:
        return self._kokoro is not None

    @property
    def default_voice(self) -> str:
        voices = self.list_voices()
        if KOKORO_DEFAULT_VOICE in voices:
            return KOKORO_DEFAULT_VOICE
        return voices[0] if voices else KOKORO_DEFAULT_VOICE

    @property
    def default_speed(self) -> float:
        return KOKORO_DEFAULT_SPEED

    def paths(self) -> tuple[Path, Path]:
        return kokoro_paths()

    def available(self) -> bool:
        model_path, voices_path = self.paths()
        return model_path.is_file() and voices_path.is_file()

    def list_voices(self) -> list[str]:
        if self._voices:
            return list(self._voices)
        model_path, voices_path = self.paths()
        if not voices_path.is_file():
            return []
        try:
            archive = np.load(voices_path)
            self._voices = list(archive.keys())
            archive.close()
        except Exception:  # noqa: BLE001 - status must never crash the app
            logger.exception("Could not read the Kokoro voices file")
            return []
        return list(self._voices)

    def status(self) -> dict[str, object]:
        model_path, voices_path = self.paths()
        return {
            "available": self.available(),
            "loaded": self.loaded,
            "model_path": str(model_path),
            "voices_path": str(voices_path),
            "model_size": model_path.stat().st_size if model_path.is_file() else 0,
            "voices_size": voices_path.stat().st_size if voices_path.is_file() else 0,
            "precision": _precision_for_path(model_path),
            "voices": self.list_voices(),
            "default_voice": self.default_voice,
            "default_speed": self.default_speed,
        }

    # ------------------------------------------------------------------ #
    # Model lifecycle
    # ------------------------------------------------------------------ #
    def _load(self) -> None:
        with self._load_lock:
            if self._kokoro is not None:
                return

            model_path, voices_path = self.paths()
            missing = [str(path) for path in (model_path, voices_path) if not path.is_file()]
            if missing:
                raise TTSUnavailable("还没有下载 Kokoro 语音模型。请先在“模型设置”里下载。")

            try:
                from kokoro_onnx import Kokoro

                logger.info("Loading Kokoro model from %s", model_path)
                kokoro = Kokoro(str(model_path), str(voices_path))
            except Exception as exc:  # noqa: BLE001 - surfaced to the UI
                logger.exception("Could not load the Kokoro model")
                raise TTSUnavailable(f"Kokoro 模型加载失败：{exc}") from exc

            voices = list(kokoro.get_voices())
            if not voices:
                raise TTSUnavailable("Kokoro voices 文件里没有任何音色。")
            self._kokoro = kokoro
            self._voices = voices
            logger.info("Kokoro ready with %d voices", len(voices))

    def reset(self) -> None:
        with self._load_lock:
            self._kokoro = None
            self._voices = []
        self._clear_cache()

    # ------------------------------------------------------------------ #
    # Synthesis
    # ------------------------------------------------------------------ #
    def _cache_key(self, text: str, voice: str, speed: float) -> tuple[str, str, float]:
        return (text, voice, round(float(speed), 2))

    def _remember(self, key: tuple[str, str, float], entry: _CacheEntry) -> None:
        if KOKORO_CACHE_ENTRIES <= 0:
            return
        old = self._cache.pop(key, None)
        if old is not None:
            self._cache_bytes -= len(old.data)
        self._cache[key] = entry
        self._cache_bytes += len(entry.data)
        while len(self._cache) > KOKORO_CACHE_ENTRIES:
            _, evicted = self._cache.popitem(last=False)
            self._cache_bytes -= len(evicted.data)

    def _clear_cache(self) -> None:
        self._cache.clear()
        self._cache_bytes = 0

    def synthesize(
        self,
        text: str,
        *,
        voice: str | None = None,
        speed: float | None = None,
    ) -> tuple[bytes, int, bool]:
        cleaned = " ".join(text.split())
        if not cleaned:
            raise TTSError("要朗读的文本不能为空。")
        if len(cleaned) > KOKORO_MAX_TEXT_CHARS:
            raise TTSError(f"文本太长了（最多 {KOKORO_MAX_TEXT_CHARS} 个字符）。")

        resolved_voice = (voice or self.default_voice).strip()
        voices = self.list_voices()
        if voices and resolved_voice not in voices:
            # Fall back to a friendly default rather than failing playback.
            resolved_voice = voices[0]
        resolved_speed = float(speed if speed is not None else self.default_speed)
        resolved_speed = max(0.5, min(2.0, resolved_speed))

        self._load()
        assert self._kokoro is not None

        key = self._cache_key(cleaned, resolved_voice, resolved_speed)
        cached = self._cache.get(key)
        if cached is not None:
            self._cache.move_to_end(key)
            return cached.data, cached.sample_rate, True

        try:
            with self._synth_lock:
                samples, sample_rate = self._kokoro.create(
                    text=cleaned,
                    voice=resolved_voice,
                    speed=resolved_speed,
                    lang=language_for_voice(resolved_voice),
                    trim=True,
                )
        except Exception as exc:  # noqa: BLE001 - surfaced to the UI
            logger.exception("Kokoro synthesis failed")
            raise TTSError(f"语音合成失败：{exc}") from exc

        data = _encode_wav(samples, sample_rate)
        self._remember(key, _CacheEntry(data=data, sample_rate=int(sample_rate)))
        return data, int(sample_rate), False


tts = TTSService()
