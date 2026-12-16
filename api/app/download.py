"""Command line model downloads.

The desktop app downloads missing models automatically on first launch; this
CLI remains useful for local development and manual preloading.

Examples::

    uv run dianwo-download kokoro --precision fp16
"""

from __future__ import annotations

import argparse
import sys

from .config import (
    KOKORO_DIR,
    KOKORO_MODEL_FILES,
    KOKORO_RELEASE_URL,
    KOKORO_VOICES_FILE,
    human_size,
)
from .models import _download_with_sources, model_sources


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
            _download_with_sources(model_sources(path.name, url), path, _print_progress)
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
        default="fp16",
        help="fp16 默认模型，int8 体积更小，full 质量最高",
    )
    kokoro.add_argument("--mirror", action="store_true", help="保留参数，无实际作用")

    args = parser.parse_args(argv)
    return download_kokoro(args.precision, args.mirror)


if __name__ == "__main__":
    raise SystemExit(main())
