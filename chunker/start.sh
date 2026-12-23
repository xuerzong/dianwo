#!/usr/bin/env bash
set -euo pipefail

if [[ -f .env ]]; then
  exec uv run --env-file .env uvicorn app.main:app --host "${HOST:-0.0.0.0}" --port "${PORT:-8000}" "$@"
fi

exec uv run uvicorn app.main:app --host "${HOST:-0.0.0.0}" --port "${PORT:-8000}" "$@"
