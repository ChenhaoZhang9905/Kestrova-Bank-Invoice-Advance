"""Runtime configuration for the FastAPI backend.

The local ``.env`` in this repository uses the short Alibaba Cloud console
names (``APIKey``, ``workspaceID``, ``region``).  The rest of the code uses
the canonical ``DASHSCOPE_*`` names, so this module accepts both and normalises
the region label into an API region id.

No secret value is ever logged or returned by ``public_summary``.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = PROJECT_ROOT / ".env"

# Alibaba Cloud console shows region labels; the model APIs need region ids.
REGION_ALIASES = {
    "华北1（青岛）": "cn-qingdao",
    "华北2（北京）": "cn-beijing",
    "华北3（张家口）": "cn-zhangjiakou",
    "华北5（呼和浩特）": "cn-huhehaote",
    "华北6（乌兰察布）": "cn-wulanchabu",
    "华东1（杭州）": "cn-hangzhou",
    "华东2（上海）": "cn-shanghai",
    "华东5（南京）": "cn-nanjing",
    "华南1（深圳）": "cn-shenzhen",
    "华南2（河源）": "cn-heyuan",
    "华南3（广州）": "cn-guangzhou",
    "西南1（成都）": "cn-chengdu",
    "新加坡": "ap-southeast-1",
    "美国（硅谷）": "us-west-1",
    "美国（弗吉尼亚）": "us-east-1",
    "德国（法兰克福）": "eu-central-1",
}


def _load_dotenv(path: Path = ENV_PATH) -> None:
    """Load a small KEY=VALUE file without overriding real environment vars."""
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


def _first(*names: str) -> str | None:
    for name in names:
        value = os.environ.get(name)
        if value is not None and value.strip():
            return value.strip()
    return None


def _normalise_region(value: str | None) -> str:
    if not value:
        return "cn-beijing"
    value = value.strip()
    if value in REGION_ALIASES:
        return REGION_ALIASES[value]
    for label, region_id in REGION_ALIASES.items():
        if label in value:
            return region_id
    if value.startswith(("cn-", "ap-", "us-", "eu-", "me-", "sa-")):
        return value
    return "cn-beijing"


@dataclass(frozen=True)
class Settings:
    app_name: str
    version: str
    environment: str
    api_key: str | None
    workspace_id: str | None
    region: str
    base_url: str
    ocr_url: str
    text_model: str
    vision_model: str
    ocr_model: str
    request_timeout: float
    max_upload_bytes: int
    cors_origins: tuple[str, ...]
    docmind_endpoint: str | None

    @property
    def model_configured(self) -> bool:
        return bool(self.api_key and (self.workspace_id or self.base_url))

    @property
    def ocr_configured(self) -> bool:
        return bool(self.model_configured and self.ocr_url)

    def public_summary(self) -> dict:
        """Configuration status safe to expose through /health."""
        return {
            "environment": self.environment,
            "model_configured": self.model_configured,
            "ocr_configured": self.ocr_configured,
            "workspace_configured": bool(self.workspace_id),
            "region": self.region,
            "text_model": self.text_model,
            "vision_model": self.vision_model,
            "ocr_model": self.ocr_model,
            "base_url_host": urlparse(self.base_url).netloc,
            "docmind_configured": bool(self.docmind_endpoint),
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    _load_dotenv()

    api_key = _first("DASHSCOPE_API_KEY", "APIKey", "API_KEY")
    workspace_id = _first("DASHSCOPE_WORKSPACE_ID", "workspaceID", "WORKSPACE_ID")
    region = _normalise_region(_first("DASHSCOPE_REGION", "region", "REGION"))

    explicit_base = _first("DASHSCOPE_BASE_URL")
    if explicit_base:
        base_url = explicit_base.rstrip("/")
    elif workspace_id:
        base_url = (
            f"https://{workspace_id}.{region}.maas.aliyuncs.com/compatible-mode/v1"
        )
    else:
        base_url = "https://dashscope.aliyuncs.com/compatible-mode/v1"

    explicit_ocr = _first("DASHSCOPE_OCR_BASE_URL")
    if explicit_ocr:
        ocr_url = explicit_ocr.rstrip("/")
    elif workspace_id:
        ocr_url = (
            f"https://{workspace_id}.{region}.maas.aliyuncs.com"
            "/api/v1/services/aigc/multimodal-generation/generation"
        )
    else:
        ocr_url = (
            "https://dashscope.aliyuncs.com"
            "/api/v1/services/aigc/multimodal-generation/generation"
        )

    max_upload_mb = int(_first("MAX_UPLOAD_MB") or "20")
    cors = _first("CORS_ORIGINS") or (
        "http://127.0.0.1:8000,http://localhost:8000"
    )

    return Settings(
        app_name="Kestrova Invoice Advance Desk API",
        version="0.1.0",
        environment=_first("ENVIRONMENT") or "local",
        api_key=api_key,
        workspace_id=workspace_id,
        region=region,
        base_url=base_url,
        ocr_url=ocr_url,
        text_model=_first("EXTRACTION_TEXT_MODEL") or "qwen-plus",
        vision_model=_first("EXTRACTION_VISION_MODEL") or "qwen3-vl-plus",
        ocr_model=_first("EXTRACTION_OCR_MODEL") or "qwen-vl-ocr-2025-11-20",
        request_timeout=float(_first("EXTRACTION_TIMEOUT_SECONDS") or "90"),
        max_upload_bytes=max_upload_mb * 1024 * 1024,
        cors_origins=tuple(x.strip() for x in cors.split(",") if x.strip()),
        docmind_endpoint=_first("DOCMIND_ENDPOINT"),
    )
