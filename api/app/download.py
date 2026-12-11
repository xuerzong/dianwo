"""Command line model downloads.

Examples::

    uv run dianwo-download kokoro --precision int8
    uv run dianwo-download stanza
    uv run stanza-tokenizer-download            # alias kept for familiarity
"""

from __future__ import annotations

import argparse
import sys

from .chunker import download_stanza_models, stanza_models_present
from .config import (
    KOKORO_DIR,
    KOKORO_MODEL_FILES,
    KOKORO_RELEASE_URL,
    KOKORO_VOICES_FILE,
    STANZA_DIR,
    human_size,
)
from .models import _download_file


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


def download_stanza(mirror: bool = False) -> int:
    print(f"下载 English Stanza 模型到 {STANZA_DIR}")
    if mirror:
        import os

        os.environ["HF_ENDPOINT"] = "https://hf-mirror.com"
        print("使用 Hugging Face 镜像：https://hf-mirror.com")
    try:
        download_stanza_models(progress=lambda message: print(f"  {message}"))
    except Exception as exc:  # noqa: BLE001
        print(f"下载失败：{exc}", file=sys.stderr)
        return 1
    if not stanza_models_present():
        print("下载结束后仍未找到模型文件。", file=sys.stderr)
        return 1
    print("完成。")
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

    stanza = subparsers.add_parser("stanza", help="下载 Stanford Stanza 分词模型")
    stanza.add_argument("--mirror", action="store_true", help="使用 hf-mirror.com")

    args = parser.parse_args(argv)
    if args.command == "kokoro":
        return download_kokoro(args.precision, args.mirror)
    return download_stanza(args.mirror)


def stanza_main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="下载 English Stanza 分词/依存模型（stanza-tokenizer-download）"
    )
    parser.add_argument("--mirror", action="store_true", help="使用 hf-mirror.com")
    args = parser.parse_args(argv)
    return download_stanza(args.mirror)


if __name__ == "__main__":
    raise SystemExit(main())
