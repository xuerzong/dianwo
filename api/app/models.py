"""Background model downloads for Kokoro ONNX and Stanford Stanza."""

from __future__ import annotations

import logging
import os
import shutil
import threading
import time
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from .chunker import chunker, download_stanza_models, stanza_models_present
from .config import (
    KOKORO_DIR,
    KOKORO_MODEL_FILES,
    KOKORO_RELEASE_URL,
    KOKORO_VOICES_FILE,
    STANZA_DIR,
)
from .tts import tts

logger = logging.getLogger(__name__)

_USER_AGENT = "dianwo-desktop/0.1"
_CHUNK_SIZE = 1024 * 256
_HF_MIRROR = "https://hf-mirror.com"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _remote_size(url: str, timeout: float = 20.0) -> int | None:
    try:
        request = Request(url, method="HEAD", headers={"User-Agent": _USER_AGENT})
        with urlopen(request, timeout=timeout) as response:
            length = response.headers.get("Content-Length")
        return int(length) if length else None
    except Exception:  # noqa: BLE001 - HEAD is only used for the progress bar
        return None


def _download_file(
    url: str,
    destination: Path,
    progress: Callable[[int, int | None], None],
    *,
    timeout: float = 60.0,
) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_file():
        size = destination.stat().st_size
        progress(size, size)
        return

    temporary = destination.with_name(destination.name + ".part")
    offset = temporary.stat().st_size if temporary.is_file() else 0

    headers = {"User-Agent": _USER_AGENT}
    if offset:
        headers["Range"] = f"bytes={offset}-"

    try:
        response = urlopen(Request(url, headers=headers), timeout=timeout)
    except HTTPError as exc:
        if exc.code == 416 and offset:
            temporary.replace(destination)
            progress(destination.stat().st_size, destination.stat().st_size)
            return
        raise

    with response:
        status = getattr(response, "status", 200)
        if offset and status != 206:
            offset = 0
            mode = "wb"
        else:
            mode = "ab" if offset else "wb"

        content_length = response.headers.get("Content-Length")
        try:
            remaining = int(content_length) if content_length else None
        except ValueError:
            remaining = None
        total = offset + remaining if remaining is not None else None

        downloaded = offset
        last_update = 0.0
        with temporary.open(mode) as handle:
            while True:
                chunk = response.read(_CHUNK_SIZE)
                if not chunk:
                    break
                handle.write(chunk)
                downloaded += len(chunk)
                now = time.monotonic()
                if now - last_update >= 0.15:
                    progress(downloaded, total)
                    last_update = now
        progress(downloaded, total)

        if total is not None and downloaded != total:
            raise OSError(
                f"{destination.name} 下载不完整：收到 {downloaded}/{total} 字节，请重试。"
            )

    temporary.replace(destination)


class DownloadBusy(RuntimeError):
    """Raised when a download is already running."""


class DownloadManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._state: dict[str, object] = self._idle_state()

    @staticmethod
    def _idle_state() -> dict[str, object]:
        return {
            "status": "idle",
            "kind": None,
            "stage": "",
            "downloaded": 0,
            "total": None,
            "percent": None,
            "error": None,
            "started_at": None,
            "finished_at": None,
        }

    def snapshot(self) -> dict[str, object]:
        with self._lock:
            return dict(self._state)

    def _update(self, **fields: object) -> None:
        with self._lock:
            self._state.update(fields)

    def start(
        self,
        kind: str,
        *,
        precision: str | None = None,
        mirror: bool = False,
    ) -> dict[str, object]:
        with self._lock:
            if self._state["status"] == "running":
                raise DownloadBusy("已经有一个下载任务在进行中。")
            self._state = {
                **self._idle_state(),
                "status": "running",
                "kind": kind,
                "stage": "准备下载…",
                "started_at": _now(),
            }
        thread = threading.Thread(
            target=self._run,
            args=(kind, precision, mirror),
            daemon=True,
            name=f"model-download-{kind}",
        )
        thread.start()
        return self.snapshot()

    def _run(self, kind: str, precision: str | None, mirror: bool) -> None:
        try:
            if kind == "kokoro":
                self._download_kokoro(precision)
            elif kind == "stanza":
                self._download_stanza(mirror)
            else:
                raise ValueError(f"未知的模型类型：{kind}")
        except Exception as exc:  # noqa: BLE001 - reported through the job state
            logger.exception("Model download failed")
            self._update(
                status="error",
                stage="下载失败",
                error=str(exc),
                finished_at=_now(),
            )
            return

        self._update(
            status="done",
            stage="下载完成",
            percent=100.0,
            error=None,
            finished_at=_now(),
        )

    # ------------------------------------------------------------------ #
    # Kokoro
    # ------------------------------------------------------------------ #
    def _download_kokoro(self, precision: str | None) -> None:
        precision = precision if precision in KOKORO_MODEL_FILES else "full"
        model_name = KOKORO_MODEL_FILES[precision]
        model_url = f"{KOKORO_RELEASE_URL}/{model_name}"
        voices_url = f"{KOKORO_RELEASE_URL}/{KOKORO_VOICES_FILE}"
        model_path = KOKORO_DIR / model_name
        voices_path = KOKORO_DIR / KOKORO_VOICES_FILE

        sizes = [_remote_size(model_url), _remote_size(voices_url)]
        known = [size for size in sizes if size]
        overall_total = sum(known) if len(known) == len(sizes) else None
        base = 0

        self._update(stage=f"下载 {model_name}", total=overall_total, percent=0.0)

        def model_progress(downloaded: int, _total: int | None) -> None:
            total = overall_total
            percent = min(99.0, (base + downloaded) / total * 100.0) if total else None
            self._update(
                downloaded=base + downloaded,
                total=total,
                percent=percent,
            )

        _download_file(model_url, model_path, model_progress)
        base += model_path.stat().st_size if model_path.is_file() else 0

        self._update(stage="下载 voices-v1.0.bin")
        voices_progress = lambda downloaded, _total: self._update(  # noqa: E731
            downloaded=base + downloaded,
            total=overall_total,
            percent=(
                min(99.0, (base + downloaded) / overall_total * 100.0) if overall_total else None
            ),
        )
        _download_file(voices_url, voices_path, voices_progress)

        # Only the selected precision is supported by the UI. Remove any older
        # variant so a restart cannot accidentally pick it up.
        for other_precision, other_name in KOKORO_MODEL_FILES.items():
            if other_precision == precision:
                continue
            other_path = KOKORO_DIR / other_name
            if other_path.is_file():
                other_path.unlink()

        # The selected precision for the next synthesis call.
        os.environ["DIANWO_KOKORO_PRECISION"] = precision
        # Make sure the newly downloaded files are used even if a previous
        # precision had already been loaded.
        tts.reset()

    # ------------------------------------------------------------------ #
    # Stanza
    # ------------------------------------------------------------------ #
    def _download_stanza(self, mirror: bool) -> None:
        self._update(stage="下载 Stanza 分词模型…", total=None, percent=None)
        previous = os.environ.get("HF_ENDPOINT")
        if mirror:
            os.environ["HF_ENDPOINT"] = _HF_MIRROR
        try:
            download_stanza_models(progress=lambda message: self._update(stage=message))
        finally:
            if mirror:
                if previous is None:
                    os.environ.pop("HF_ENDPOINT", None)
                else:
                    os.environ["HF_ENDPOINT"] = previous
        if not stanza_models_present():
            raise RuntimeError("Stanza 模型下载后仍未找到模型文件，请检查网络后重试。")
        self._update(stage="Stanza 分词模型已就绪")


def delete_model(kind: str) -> None:
    """Remove a model's files from disk and unload it from memory."""

    if kind == "stanza":
        chunker.reset()
        shutil.rmtree(STANZA_DIR, ignore_errors=True)
        STANZA_DIR.mkdir(parents=True, exist_ok=True)
        return

    if kind == "kokoro":
        tts.reset()
        shutil.rmtree(KOKORO_DIR, ignore_errors=True)
        KOKORO_DIR.mkdir(parents=True, exist_ok=True)
        return

    raise ValueError(f"未知模型类型：{kind}")


downloads = DownloadManager()
