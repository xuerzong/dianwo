"""Background model downloads for Kokoro ONNX and the spaCy English pipeline."""

from __future__ import annotations

import logging
import os
import shutil
import threading
import time
import zipfile
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from .chunker import chunker as chunker_service
from .chunker import spacy_models_present
from .config import (
    KOKORO_DEFAULT_PRECISION,
    KOKORO_DIR,
    KOKORO_MODEL_FILES,
    KOKORO_RELEASE_URL,
    KOKORO_VOICES_FILE,
    MODEL_MIRROR_URL,
    SPACY_DIR,
    SPACY_MODEL_NAME,
    SPACY_RELEASE_URL,
    SPACY_WHEEL_FILE,
)
from .tts import tts

logger = logging.getLogger(__name__)

_USER_AGENT = "dianwo-desktop/0.1"
_CHUNK_SIZE = 1024 * 256


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def model_sources(filename: str, upstream_url: str) -> list[str]:
    sources: list[str] = []
    if MODEL_MIRROR_URL:
        sources.append(f"{MODEL_MIRROR_URL}/{filename}")
    sources.append(upstream_url)
    return sources


def _remote_size(sources: list[str], timeout: float = 15.0) -> int | None:
    for url in sources:
        try:
            request = Request(url, method="HEAD", headers={"User-Agent": _USER_AGENT})
            with urlopen(request, timeout=timeout) as response:
                length = response.headers.get("Content-Length")
            if length:
                return int(length)
        except Exception:  # noqa: BLE001 - HEAD is only used for the progress bar
            continue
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


def _download_with_sources(
    sources: list[str],
    destination: Path,
    progress: Callable[[int, int | None], None],
) -> None:
    last_error: Exception | None = None
    for index, url in enumerate(sources):
        try:
            _download_file(url, destination, progress)
            return
        except Exception as exc:  # noqa: BLE001 - try the next mirror
            last_error = exc
            if index < len(sources) - 1:
                logger.warning("Download failed from %s: %s", url, exc)
    if last_error is not None:
        raise last_error
    raise OSError(f"没有可用的下载地址：{destination.name}")


def _extract_spacy_wheel(wheel_path: Path) -> None:
    SPACY_DIR.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(wheel_path) as archive:
        archive.extractall(SPACY_DIR)
    wheel_path.unlink(missing_ok=True)
    if not any(SPACY_DIR.rglob("config.cfg")):
        raise RuntimeError(f"{SPACY_MODEL_NAME} 解压后缺少 config.cfg。")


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

    def ensure_models(self, *, precision: str | None = None) -> dict[str, object]:
        if self.snapshot()["status"] == "running":
            return self.snapshot()
        if spacy_models_present() and tts.available():
            return self.snapshot()
        try:
            return self.start("all", precision=precision)
        except DownloadBusy:
            return self.snapshot()

    def start(
        self,
        kind: str,
        *,
        precision: str | None = None,
    ) -> dict[str, object]:
        if kind not in {"all", "kokoro", "spacy"}:
            raise ValueError(f"未知的模型类型：{kind}")
        with self._lock:
            if self._state["status"] == "running":
                raise DownloadBusy("已经有一个下载任务在进行中。")
            self._state = {
                **self._idle_state(),
                "status": "running",
                "kind": kind if kind != "all" else None,
                "stage": "准备下载模型…",
                "started_at": _now(),
            }
        thread = threading.Thread(
            target=self._run,
            args=(kind, precision),
            daemon=True,
            name=f"model-download-{kind}",
        )
        thread.start()
        return self.snapshot()

    def _plan(self, kind: str, precision: str | None) -> list[dict[str, object]]:
        tasks: list[dict[str, object]] = []
        if kind in {"all", "spacy"} and not spacy_models_present():
            wheel_path = SPACY_DIR / SPACY_WHEEL_FILE
            tasks.append(
                {
                    "kind": "spacy",
                    "stage": f"下载分词模型 {SPACY_MODEL_NAME}",
                    "destination": wheel_path,
                    "sources": model_sources(
                        SPACY_WHEEL_FILE,
                        f"{SPACY_RELEASE_URL}/{SPACY_WHEEL_FILE}",
                    ),
                    "extract": True,
                }
            )

        if kind in {"all", "kokoro"}:
            resolved = precision if precision in KOKORO_MODEL_FILES else KOKORO_DEFAULT_PRECISION
            if resolved not in KOKORO_MODEL_FILES:
                resolved = "fp16"
            model_name = KOKORO_MODEL_FILES[resolved]
            model_path = KOKORO_DIR / model_name
            voices_path = KOKORO_DIR / KOKORO_VOICES_FILE
            if not model_path.is_file():
                tasks.append(
                    {
                        "kind": "kokoro",
                        "stage": f"下载语音模型 {model_name}",
                        "destination": model_path,
                        "sources": model_sources(
                            model_name,
                            f"{KOKORO_RELEASE_URL}/{model_name}",
                        ),
                        "extract": False,
                    }
                )
            if not voices_path.is_file():
                tasks.append(
                    {
                        "kind": "kokoro",
                        "stage": f"下载音色文件 {KOKORO_VOICES_FILE}",
                        "destination": voices_path,
                        "sources": model_sources(
                            KOKORO_VOICES_FILE,
                            f"{KOKORO_RELEASE_URL}/{KOKORO_VOICES_FILE}",
                        ),
                        "extract": False,
                    }
                )
        return tasks

    def _run(self, kind: str, precision: str | None) -> None:
        try:
            tasks = self._plan(kind, precision)
            if not tasks:
                self._update(
                    status="done",
                    kind=None,
                    stage="模型已就绪",
                    downloaded=0,
                    total=0,
                    percent=100.0,
                    error=None,
                    finished_at=_now(),
                )
                return

            sizes = [_remote_size(task["sources"]) for task in tasks]  # type: ignore[arg-type]
            overall_total = sum(size for size in sizes if size) if all(sizes) else None
            self._update(
                stage="准备下载模型…",
                downloaded=0,
                total=overall_total,
                percent=0.0 if overall_total else None,
            )

            completed_base = 0
            for task in tasks:
                self._update(kind=task["kind"], stage=task["stage"])
                current_base = completed_base

                def on_progress(
                    downloaded: int,
                    _total: int | None,
                    base: int = current_base,
                ) -> None:
                    combined = base + downloaded
                    percent = (
                        min(99.0, combined / overall_total * 100.0) if overall_total else None
                    )
                    self._update(
                        downloaded=combined,
                        total=overall_total,
                        percent=percent,
                    )

                destination = task["destination"]
                assert isinstance(destination, Path)
                _download_with_sources(task["sources"], destination, on_progress)  # type: ignore[arg-type]
                completed_size = destination.stat().st_size if destination.is_file() else 0
                if task["extract"]:
                    self._update(stage="解压分词模型…")
                    _extract_spacy_wheel(destination)
                    chunker_service.reset()
                completed_base += completed_size

            if kind in {"all", "kokoro"}:
                resolved = (
                    precision if precision in KOKORO_MODEL_FILES else KOKORO_DEFAULT_PRECISION
                )
                if resolved not in KOKORO_MODEL_FILES:
                    resolved = "fp16"
                os.environ["DIANWO_KOKORO_PRECISION"] = resolved
                tts.reset()

            final_total = overall_total if overall_total else completed_base
            self._update(
                status="done",
                kind=None,
                stage="模型已就绪",
                downloaded=final_total,
                total=final_total,
                percent=100.0,
                error=None,
                finished_at=_now(),
            )
            if spacy_models_present():
                chunker_service.warm_up_in_background()
        except Exception as exc:  # noqa: BLE001 - reported through the job state
            logger.exception("Model download failed")
            self._update(
                status="error",
                stage="下载失败",
                error=f"模型下载失败：{exc}",
                finished_at=_now(),
            )


def delete_model(kind: str) -> None:
    """Remove a model's files from disk and unload it from memory."""

    if kind == "kokoro":
        tts.reset()
        shutil.rmtree(KOKORO_DIR, ignore_errors=True)
        KOKORO_DIR.mkdir(parents=True, exist_ok=True)
        return
    if kind == "spacy":
        chunker_service.reset()
        shutil.rmtree(SPACY_DIR, ignore_errors=True)
        SPACY_DIR.mkdir(parents=True, exist_ok=True)
        return
    raise ValueError(f"未知模型类型：{kind}")


downloads = DownloadManager()
