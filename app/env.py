"""Load the project ``.env`` for the UI process.

The backend has its own loader in :mod:`backend.config`; the UI reads the same
file so one deployment file can configure both processes.  Values already
present in the real environment are never overridden.
"""

from __future__ import annotations

import os
from pathlib import Path

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"


def load_env(path: Path = ENV_PATH) -> None:
    """Load a small ``KEY=VALUE`` file without overriding real env vars."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and value and key not in os.environ:
            os.environ[key] = value


load_env()
