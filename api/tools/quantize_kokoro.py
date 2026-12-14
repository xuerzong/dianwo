"""Build the per-channel static-quantized (QDQ) Kokoro model.

The upstream releases only ship dynamic int8, fp16 and fp32 variants. Dynamic
int8 quantizes activations per batch at runtime, which introduces audible
distortion in the vocoder; calibrating the activations once (static QDQ,
per-channel weights) keeps most of the speed and gets much closer to fp32.

Usage::

    uv run python tools/quantize_kokoro.py                # MinMax calibration
    uv run python tools/quantize_kokoro.py --method entropy

The result is written next to the fp32 model as ``kokoro-v1.0.qdq.onnx``.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

from app.config import KOKORO_DIR, KOKORO_QDQ_FILE, KOKORO_VOICES_FILE
from app.download import download_kokoro

FULL_MODEL = "kokoro-v1.0.onnx"

CALIBRATION_TEXTS = [
    "I like to eat apples every morning.",
    "Every morning I like to eat apples.",
    "The book that I bought yesterday is very good.",
    "She said that he would come if it rains tomorrow.",
    "I don't think he's coming.",
    "After dinner, we walked along the river for an hour.",
    "The man who lives next door works at a hospital.",
    "Tom, my old roommate, moved to Canada last year.",
    "I want to know whether she has finished the report.",
    "Reading books before bed helps me relax.",
    "He ran to the station to catch the last train.",
    "When the meeting ended, everyone went home quickly.",
    "My brother likes playing chess on weekends.",
    "She was so tired that she fell asleep on the sofa.",
    "The company plans to open three new offices next year.",
    "Although it was raining, we decided to go hiking.",
    "to eat apples",
    "every morning",
    "I like",
    "Yes.",
    "Hello there, how are you doing today?",
    "This is a much longer sentence so that the calibration pass sees a wide "
    "range of token lengths and styles across the whole pipeline.",
    "Numbers like 2026 and symbols like $5.99 should also be covered.",
    "Wait, what?",
]
CALIBRATION_VOICES = ("af_heart", "bm_george")


def collect_inputs(model_path: Path, voices_path: Path) -> list[dict[str, np.ndarray]]:
    """Run the fp32 model and record the tensor inputs it was called with."""

    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(model_path), str(voices_path))
    captured: list[dict[str, np.ndarray]] = []
    original_run = kokoro.sess.run

    def capturing_run(output_names, input_feed, *args, **kwargs):
        captured.append({name: np.asarray(value).copy() for name, value in input_feed.items()})
        return original_run(output_names, input_feed, *args, **kwargs)

    kokoro.sess.run = capturing_run
    try:
        for text in CALIBRATION_TEXTS:
            for voice in CALIBRATION_VOICES:
                kokoro.create(text, voice=voice, speed=1.0, lang="en-us")
    finally:
        kokoro.sess.run = original_run
    return captured


class _Reader:
    """Minimal `CalibrationDataReader` over already captured input tensors."""

    def __init__(self, samples: list[dict[str, np.ndarray]]) -> None:
        self._samples = samples
        self._cursor = 0

    def get_next(self) -> dict[str, np.ndarray] | None:
        if self._cursor >= len(self._samples):
            return None
        sample = self._samples[self._cursor]
        self._cursor += 1
        return sample


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Quantize Kokoro with static QDQ.")
    parser.add_argument(
        "--method",
        choices=("minmax", "entropy", "percentile"),
        default="minmax",
        help="calibration algorithm for activation ranges",
    )
    parser.add_argument("--output", default=str(KOKORO_DIR / KOKORO_QDQ_FILE))
    args = parser.parse_args(argv)

    from onnxruntime.quantization import (
        CalibrationMethod,
        QuantFormat,
        QuantType,
        quantize_static,
    )

    model_path = KOKORO_DIR / FULL_MODEL
    voices_path = KOKORO_DIR / KOKORO_VOICES_FILE
    if not model_path.is_file() or not voices_path.is_file():
        print("缺少 fp32 模型或 voices，开始下载…")
        if download_kokoro("full") != 0:
            return 1

    print(f"收集校准输入（{len(CALIBRATION_TEXTS)} 句 × {len(CALIBRATION_VOICES)} 音色）…")
    samples = collect_inputs(model_path, voices_path)
    print(f"已采集 {len(samples)} 组输入")

    methods = {
        "minmax": CalibrationMethod.MinMax,
        "entropy": CalibrationMethod.Entropy,
        "percentile": CalibrationMethod.Percentile,
    }
    print(f"开始量化（{args.method} / per-channel / QDQ）→ {args.output}")
    quantize_static(
        model_input=str(model_path),
        model_output=args.output,
        calibration_data_reader=_Reader(samples),
        quant_format=QuantFormat.QDQ,
        per_channel=True,
        activation_type=QuantType.QUInt8,
        weight_type=QuantType.QInt8,
        calibrate_method=methods[args.method],
    )
    size = Path(args.output).stat().st_size
    print(f"完成：{args.output}（{size / 1e6:.0f} MB）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
