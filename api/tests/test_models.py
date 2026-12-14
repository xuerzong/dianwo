import pytest

from app import models


def test_delete_model_clears_files(tmp_path, monkeypatch):
    spacy_dir = tmp_path / "spacy"
    (spacy_dir / "en_core_web_sm").mkdir(parents=True)
    (spacy_dir / "en_core_web_sm" / "config.cfg").write_text("x")

    kokoro_dir = tmp_path / "kokoro"
    kokoro_dir.mkdir()
    (kokoro_dir / "kokoro.onnx").write_text("x")
    (kokoro_dir / "voices.bin").write_text("x")

    monkeypatch.setattr(models, "SPACY_DIR", spacy_dir)
    monkeypatch.setattr(models, "KOKORO_DIR", kokoro_dir)
    monkeypatch.setattr(models.chunker, "reset", lambda: None)
    monkeypatch.setattr(models.tts, "reset", lambda: None)

    models.delete_model("spacy")
    assert spacy_dir.is_dir()
    assert not any(spacy_dir.iterdir())

    models.delete_model("kokoro")
    assert kokoro_dir.is_dir()
    assert not any(kokoro_dir.iterdir())


def test_delete_model_rejects_unknown_kind():
    with pytest.raises(ValueError):
        models.delete_model("unknown")
