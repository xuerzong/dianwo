from app import models


def test_model_sources_prefers_mirror(monkeypatch):
    monkeypatch.setattr(models, "MODEL_MIRROR_URL", "https://cdn.example.com/models")
    assert models.model_sources("file.bin", "https://github.com/file.bin") == [
        "https://cdn.example.com/models/file.bin",
        "https://github.com/file.bin",
    ]


def test_model_sources_skips_empty_mirror(monkeypatch):
    monkeypatch.setattr(models, "MODEL_MIRROR_URL", "")
    assert models.model_sources("file.bin", "https://github.com/file.bin") == [
        "https://github.com/file.bin",
    ]


def test_delete_model_clears_files(tmp_path, monkeypatch):
    kokoro_dir = tmp_path / "kokoro"
    kokoro_dir.mkdir()
    (kokoro_dir / "kokoro.onnx").write_text("x")
    (kokoro_dir / "voices.bin").write_text("x")

    monkeypatch.setattr(models, "KOKORO_DIR", kokoro_dir)
    monkeypatch.setattr(models.tts, "reset", lambda: None)

    models.delete_model("kokoro")
    assert kokoro_dir.is_dir()
    assert not any(kokoro_dir.iterdir())


def test_delete_model_rejects_unknown_kind():
    try:
        models.delete_model("unknown")
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")
