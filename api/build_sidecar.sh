#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Installing backend dependencies"
uv sync

echo "==> Trimming unused spaCy components (ner + lemmatizer, ~7 MB)"
SPACY_PKG="$(uv run python -c 'import en_core_web_sm, pathlib; print(pathlib.Path(en_core_web_sm.__file__).parent)')"
rm -rf "$SPACY_PKG"/*/ner "$SPACY_PKG"/*/lemmatizer

echo "==> Building sidecar with PyInstaller"
# Incremental build (no --clean) and no UPX: UPX compression is a large chunk
# of packaging time and slows onefile startup, and CI caches api/build.
uv run pyinstaller \
  --noconfirm \
  --onefile \
  --noupx \
  --name dianwo-backend \
  --collect-all kokoro_onnx \
  --collect-all espeakng_loader \
  --collect-all spacy \
  --collect-all thinc \
  --collect-all en_core_web_sm \
  --exclude-module tkinter \
  --exclude-module matplotlib \
  --exclude-module IPython \
  --exclude-module torch \
  --exclude-module stanza \
  entry.py

TRIPLE="$(rustc -vV | sed -n 's/^host: //p')"
TARGET_DIR="../desktop/binaries"
mkdir -p "$TARGET_DIR"

SOURCE="dist/dianwo-backend"
DEST="$TARGET_DIR/dianwo-backend-$TRIPLE"
if [ -f "$SOURCE.exe" ]; then
  SOURCE="$SOURCE.exe"
  DEST="$DEST.exe"
fi

cp "$SOURCE" "$DEST"
echo "==> Wrote $DEST"
