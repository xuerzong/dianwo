"""Configuration and filesystem paths for the Dianwo local backend."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent


def _path_from_env(name: str, default: Path) -> Path:
    raw = os.environ.get(name)
    if not raw:
        return default
    return Path(raw).expanduser().resolve()


def _env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_float(name: str, default: float) -> float:
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


# The desktop app passes these through the spawned process environment. When
# the backend is started manually they fall back to local folders in `api/`.
DATA_DIR: Path = _path_from_env("DIANWO_DATA_DIR", BACKEND_ROOT / "data")
MODEL_DIR: Path = _path_from_env("DIANWO_MODEL_DIR", BACKEND_ROOT / "models")

SPACY_DIR: Path = _path_from_env("DIANWO_SPACY_DIR", MODEL_DIR / "spacy")
KOKORO_DIR: Path = _path_from_env("DIANWO_KOKORO_DIR", MODEL_DIR / "kokoro")

DATABASE_PATH: Path = _path_from_env("DIANWO_DATABASE", DATA_DIR / "dianwo.db")

for directory in (DATA_DIR, MODEL_DIR, SPACY_DIR, KOKORO_DIR):
    directory.mkdir(parents=True, exist_ok=True)

# Models are downloaded on first launch instead of being bundled in the app.
MODEL_MIRROR_URL = os.environ.get(
    "DIANWO_MODEL_MIRROR_URL",
    "https://cdn.xuerzong.com/dianwo-english/models",
).rstrip("/")

# spaCy
CHUNKER_MAX_TEXT_CHARS = 500
SPACY_MODEL_NAME = "en_core_web_sm"
SPACY_MODEL_VERSION = "3.8.0"
SPACY_WHEEL_FILE = f"{SPACY_MODEL_NAME}-{SPACY_MODEL_VERSION}-py3-none-any.whl"
SPACY_RELEASE_URL = (
    f"https://github.com/explosion/spacy-models/releases/download/"
    f"{SPACY_MODEL_NAME}-{SPACY_MODEL_VERSION}"
)

# Kokoro ONNX
KOKORO_RELEASE_URL = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1"
)
KOKORO_MODEL_FILES: dict[str, str] = {
    "int8": "kokoro-v1.0.int8.onnx",
    "full": "kokoro-v1.0.onnx",
    "fp16": "kokoro-v1.0.fp16.onnx",
}
KOKORO_VOICES_FILE = "voices-v1.0.bin"
# Per-channel static quantization (QDQ) produced by `tools/quantize_kokoro.py`.
# It is not published upstream, so it is never offered by `dianwo-download`.
KOKORO_QDQ_FILE = "kokoro-v1.0.qdq.onnx"
KOKORO_ALL_MODEL_FILES: dict[str, str] = {
    "qdq": KOKORO_QDQ_FILE,
    **KOKORO_MODEL_FILES,
}
KOKORO_DEFAULT_PRECISION = os.environ.get("DIANWO_KOKORO_PRECISION", "fp16")
KOKORO_DEFAULT_VOICE = os.environ.get("DIANWO_KOKORO_VOICE", "af_heart")
KOKORO_DEFAULT_SPEED = _env_float("DIANWO_KOKORO_SPEED", 1.0)
KOKORO_MAX_TEXT_CHARS = 2000
KOKORO_CACHE_ENTRIES = 256

# Server
HOST = os.environ.get("DIANWO_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", os.environ.get("DIANWO_PORT", "43123")))
LOG_LEVEL = os.environ.get("DIANWO_LOG_LEVEL", "info")


def kokoro_paths(precision: str | None = None) -> tuple[Path, Path]:
    """Return the (model, voices) paths for the requested precision.

    When no precision is given, prefer fp16 (the precision shipped with the
    app) and fall back to whatever variant happens to be on disk.
    """

    if precision is None:
        env_precision = os.environ.get("DIANWO_KOKORO_PRECISION")
        if env_precision in KOKORO_ALL_MODEL_FILES:
            precision = env_precision
        else:
            for candidate in ("fp16", "full", "qdq", "int8"):
                path = KOKORO_DIR / KOKORO_ALL_MODEL_FILES[candidate]
                if path.exists():
                    precision = candidate
                    break
    precision = precision if precision in KOKORO_ALL_MODEL_FILES else "fp16"
    return KOKORO_DIR / KOKORO_ALL_MODEL_FILES[precision], KOKORO_DIR / KOKORO_VOICES_FILE


def human_size(size: int | None) -> str:
    if not size:
        return "0 B"
    value = float(size)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024 or unit == "GB":
            return f"{value:.1f} {unit}"
        value /= 1024
    return f"{value:.1f} GB"
