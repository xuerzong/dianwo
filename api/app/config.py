"""Configuration and filesystem paths for the Dianwo NLP sidecar."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent


def _path_from_env(name: str, default: Path) -> Path:
    raw = os.environ.get(name)
    if not raw:
        return default
    return Path(raw).expanduser().resolve()


# The desktop app passes these through the spawned process environment. When
# the backend is started manually they fall back to local folders in `api/`.
DATA_DIR: Path = _path_from_env("DIANWO_DATA_DIR", BACKEND_ROOT / "data")
MODEL_DIR: Path = _path_from_env("DIANWO_MODEL_DIR", BACKEND_ROOT / "models")
SPACY_DIR: Path = _path_from_env("DIANWO_SPACY_DIR", MODEL_DIR / "spacy")

for directory in (DATA_DIR, MODEL_DIR, SPACY_DIR):
    directory.mkdir(parents=True, exist_ok=True)

# spaCy
CHUNKER_MAX_TEXT_CHARS = 500

# Server
HOST = os.environ.get("DIANWO_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", os.environ.get("DIANWO_PORT", "43123")))
LOG_LEVEL = os.environ.get("DIANWO_LOG_LEVEL", "info")
