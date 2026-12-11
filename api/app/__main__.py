"""Run the local backend with uvicorn."""

from __future__ import annotations

import uvicorn

from .config import HOST, LOG_LEVEL, PORT
from .main import app


def main() -> None:
    uvicorn.run(
        app,
        host=HOST,
        port=PORT,
        log_level=LOG_LEVEL,
        access_log=False,
    )


if __name__ == "__main__":
    main()
