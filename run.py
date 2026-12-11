"""Run the prototype UI on http://127.0.0.1:8000 by default.

``UI_HOST``/``UI_PORT`` (or the same keys in ``.env``) override the bind
address, so a cloud deployment can listen on ``0.0.0.0`` behind a firewall
without changing this file.
"""

import os

import uvicorn

from app.env import load_env

if __name__ == "__main__":
    load_env()
    uvicorn.run(
        "app.main:app",
        host=os.getenv("UI_HOST", "127.0.0.1"),
        port=int(os.getenv("UI_PORT", "8000")),
        reload=False,
    )
