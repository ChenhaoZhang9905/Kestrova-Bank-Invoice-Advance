"""Minimal HTTP client for the FastAPI backend.

The UI keeps its seeded in-memory workflow; this module lets the integration
page verify — and use — the real backend over HTTP.  The base URL is
configurable so the same UI can point at a deployed backend later.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

from . import env as _env  # noqa: F401  (loads .env before BASE_URL is read)

BASE_URL = os.getenv("BACKEND_BASE_URL", "http://127.0.0.1:8001").rstrip("/")


class BackendUnavailable(Exception):
    """Raised when the backend cannot be reached at the network level."""


def request_json(
    method: str,
    path: str,
    *,
    timeout: float = 5.0,
    **kwargs: Any,
) -> tuple[int, Any]:
    """Call the backend and return ``(status_code, decoded JSON)``.

    Network errors raise ``BackendUnavailable``; HTTP error statuses are
    returned so the caller can render the backend's error envelope.
    """
    try:
        with httpx.Client(
            timeout=httpx.Timeout(timeout, connect=5.0),
            trust_env=False,
        ) as client:
            response = client.request(method, f"{BASE_URL}{path}", **kwargs)
    except httpx.HTTPError as exc:
        raise BackendUnavailable(f"{type(exc).__name__}: {exc}") from exc

    try:
        payload: Any = response.json()
    except ValueError:
        payload = {"detail": response.text[:2000]}
    return response.status_code, payload


def error_message(payload: Any, status_code: int) -> str:
    """Extract a human-readable message from either error envelope."""
    if isinstance(payload, dict):
        error = payload.get("error")
        if isinstance(error, dict) and error.get("message"):
            return str(error["message"])
        detail = payload.get("detail")
        if isinstance(detail, str):
            return detail
        if detail is not None:
            return str(detail)
        if payload.get("reason"):
            return str(payload["reason"])
    return f"HTTP {status_code}"
