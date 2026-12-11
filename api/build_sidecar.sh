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
  --collect-all stanza \
  entry.py

TRIPLE="$(rustc -vV | sed -n 's/^host: //p')"
TARGET_DIR="../src-tauri/binaries"
mkdir -p "$TARGET_DIR"
cp "dist/dianwo-backend" "$TARGET_DIR/dianwo-backend-$TRIPLE"
echo "==> Wrote $TARGET_DIR/dianwo-backend-$TRIPLE"
