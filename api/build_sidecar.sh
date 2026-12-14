#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Installing backend dependencies"
uv sync

echo "==> Building sidecar with PyInstaller"
uv run pyinstaller \
  --noconfirm \
  --clean \
  --onefile \
  --name dianwo-backend \
  --collect-all kokoro_onnx \
  --collect-all espeakng_loader \
  --collect-all spacy \
  --collect-all thinc \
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
