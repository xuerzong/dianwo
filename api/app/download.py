"""Command line model downloads.

The spaCy pipeline is bundled into the sidecar and the Kokoro voices ship inside
the desktop app, so this CLI only exists for building and local development.

Examples::

    uv run dianwo-download kokoro --precision int8
"""

from __future__ import annotations

import argparse
import sys
import time
from collections.abc import Callable
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from .config import (
    KOKORO_DIR,
    KOKORO_MODEL_FILES,
    KOKORO_RELEASE_URL,
    KOKORO_VOICES_FILE,
    human_size,
)

_USER_AGENT = "dianwo-desktop/0.1"
_CHUNK_SIZE = 1024 * 256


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


def _print_progress(downloaded: int, total: int | None) -> None:
    if total:
        percent = downloaded / total * 100
        bar_length = 28
        filled = int(percent / 100 * bar_length)
        bar = "=" * filled + "-" * (bar_length - filled)
        sys.stderr.write(
            f"\r  [{bar}] {percent:6.2f}%  {human_size(downloaded)} / {human_size(total)}"
        )
    else:
        sys.stderr.write(f"\r  {human_size(downloaded)}")
    sys.stderr.flush()


def download_kokoro(precision: str, mirror: bool = False) -> int:
    precision = precision if precision in KOKORO_MODEL_FILES else "int8"
    model_name = KOKORO_MODEL_FILES[precision]
    model_url = f"{KOKORO_RELEASE_URL}/{model_name}"
    voices_url = f"{KOKORO_RELEASE_URL}/{KOKORO_VOICES_FILE}"
    model_path = KOKORO_DIR / model_name
    voices_path = KOKORO_DIR / KOKORO_VOICES_FILE

    print(f"下载 Kokoro 模型（{precision}）到 {KOKORO_DIR}")
    if mirror:
        print("提示：Kokoro 模型来自 GitHub，HF 镜像不适用。")

    for url, path in ((model_url, model_path), (voices_url, voices_path)):
        print(f"  {path.name}")
        try:
            _download_file(url, path, _print_progress)
        except Exception as exc:  # noqa: BLE001
            sys.stderr.write("\n")
            print(f"下载失败：{exc}", file=sys.stderr)
            print("重新运行同一命令会从断点继续。", file=sys.stderr)
            return 1
        sys.stderr.write("\n")

    print(f"完成。模型位置：{model_path}")
    print(f"voices 位置：{voices_path}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="下载 Dianwo 本地模型。")
    subparsers = parser.add_subparsers(dest="command", required=True)

    kokoro = subparsers.add_parser("kokoro", help="下载 Kokoro ONNX 语音模型")
    kokoro.add_argument(
        "--precision",
        choices=sorted(KOKORO_MODEL_FILES),
        default="int8",
        help="int8 体积小速度快（推荐），full 质量最高",
    )
    kokoro.add_argument("--mirror", action="store_true", help="保留参数，无实际作用")

    args = parser.parse_args(argv)
    return download_kokoro(args.precision, args.mirror)


if __name__ == "__main__":
    raise SystemExit(main())
