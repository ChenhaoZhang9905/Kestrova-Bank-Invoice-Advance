"""Alibaba Cloud Model Studio / Qwen adapters.

Text and vision calls use the OpenAI-compatible endpoint.  Qwen-OCR's
``key_information_extraction`` task uses the native DashScope multimodal
endpoint because the compatible endpoint does not expose ``ocr_options``.
"""

from __future__ import annotations

import base64
import json
import re
from typing import Any

import httpx

from .config import Settings
from .prompts import (
    SYSTEM_PROMPT,
    build_text_prompt,
    build_vision_prompt,
    ocr_result_schema,
)
from .schemas import ExtractedField, ExtractionResult


class AliyunError(Exception):
    def __init__(self, message: str, *, status_code: int = 502, code: str = "ALIYUN_ERROR"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


class AliyunConfigError(AliyunError):
    def __init__(self, message: str = "Alibaba Cloud model credentials are not configured."):
        super().__init__(message, status_code=503, code="EXTRACTION_NOT_CONFIGURED")


def _content_text(payload: dict) -> str:
    """Normalise OpenAI-compatible message content to plain text."""
    content = (
        payload.get("choices", [{}])[0]
        .get("message", {})
        .get("content", "")
    )
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict):
                text = item.get("text")
                if isinstance(text, str):
                    parts.append(text)
        return "".join(parts)
    return str(content)


def _json_object(text: str) -> dict:
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        text = text[start : end + 1]
    return json.loads(text)


def _clean_value(value: Any) -> Any:
    """Treat common model placeholders as missing values."""
    if isinstance(value, str):
        value = value.strip()
        if value.lower() in {"", "null", "none", "n/a", "na", "not found", "-"}:
            return None
        return value
    return value


def _fields_from_json(payload: dict, default_type: str) -> ExtractionResult:
    raw_fields = payload.get("fields", [])
    if isinstance(raw_fields, dict):
        raw_fields = [
            {"field": key, "value": value} for key, value in raw_fields.items()
        ]
    fields: list[ExtractedField] = []
    for item in raw_fields:
        if not isinstance(item, dict) or not item.get("field"):
            continue
        value = _clean_value(item.get("value"))
        if value is None:
            continue
        item = {**item, "value": value}
        try:
            fields.append(ExtractedField(**item))
        except Exception:
            # A model can return an extra key; keep the useful part rather
            # than failing the whole document.
            fields.append(
                ExtractedField(
                    field=str(item["field"]),
                    value=value,
                    confidence=item.get("confidence"),
                    page=item.get("page"),
                    source_text=item.get("source_text"),
                )
            )
    warnings: list[str] = []
    if not fields:
        warnings.append("Model returned no extractable fields.")
    return ExtractionResult(
        document_type=str(payload.get("document_type") or default_type),
        fields=fields,
        model="",  # filled by caller
        warnings=warnings,
    )


class QwenClient:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.request_timeout, connect=15.0)
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    def _headers(self) -> dict[str, str]:
        if not self.settings.api_key:
            raise AliyunConfigError()
        return {
            "Authorization": f"Bearer {self.settings.api_key}",
            "Content-Type": "application/json",
        }

    async def _post_json(self, url: str, payload: dict) -> dict:
        try:
            response = await self._client.post(url, headers=self._headers(), json=payload)
        except httpx.HTTPError as exc:
            raise AliyunError(f"Alibaba Cloud request failed: {type(exc).__name__}") from exc

        if response.status_code >= 400:
            message = response.text[:800]
            try:
                body = response.json()
                message = (
                    body.get("error", {}).get("message")
                    or body.get("message")
                    or message
                )
            except Exception:
                pass
            raise AliyunError(
                f"Alibaba Cloud returned HTTP {response.status_code}: {message}",
                status_code=502 if response.status_code >= 500 else 400,
                code="ALIYUN_HTTP_ERROR",
            )
        try:
            return response.json()
        except json.JSONDecodeError as exc:
            raise AliyunError("Alibaba Cloud returned non-JSON response.") from exc

    async def list_models(self) -> list[str]:
        try:
            response = await self._client.get(
                f"{self.settings.base_url}/models", headers=self._headers()
            )
        except httpx.HTTPError as exc:
            raise AliyunError(f"Model list request failed: {type(exc).__name__}") from exc
        if response.status_code >= 400:
            raise AliyunError(
                f"Model list returned HTTP {response.status_code}",
                status_code=502,
                code="ALIYUN_HTTP_ERROR",
            )
        payload = response.json()
        return sorted(
            item.get("id", "")
            for item in payload.get("data", [])
            if item.get("id")
        )

    async def chat(
        self,
        model: str,
        messages: list[dict[str, Any]],
        *,
        response_format: dict | None = None,
    ) -> dict:
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": 0,
        }
        if response_format:
            payload["response_format"] = response_format
        return await self._post_json(
            f"{self.settings.base_url}/chat/completions", payload
        )

    async def extract_text(self, document_type: str, text: str) -> ExtractionResult:
        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": build_text_prompt(document_type, text)},
        ]
        try:
            payload = await self.chat(
                self.settings.text_model,
                messages,
                response_format={"type": "json_object"},
            )
            result = _fields_from_json(_json_object(_content_text(payload)), document_type)
        except (json.JSONDecodeError, AliyunError) as first_error:
            # One repair attempt: some model/region combinations ignore
            # response_format or return a fenced/truncated object.
            repair = messages + [
                {
                    "role": "user",
                    "content": "Return only one valid JSON object with the required fields. No prose, no markdown.",
                }
            ]
            try:
                payload = await self.chat(self.settings.text_model, repair)
                result = _fields_from_json(
                    _json_object(_content_text(payload)), document_type
                )
            except Exception:
                if isinstance(first_error, AliyunError):
                    raise
                raise AliyunError(
                    "Model response was not valid JSON after one retry.",
                    code="EXTRACTION_INVALID_JSON",
                )
        result.model = self.settings.text_model
        result.usage = payload.get("usage")
        return result

    async def extract_image(
        self, document_type: str, image_bytes: bytes, mime: str = "image/png"
    ) -> ExtractionResult:
        data_url = f"data:{mime};base64,{base64.b64encode(image_bytes).decode('ascii')}"
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": build_vision_prompt(document_type)},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            }
        ]
        payload = await self.chat(self.settings.vision_model, messages)
        try:
            result = _fields_from_json(
                _json_object(_content_text(payload)), document_type
            )
        except json.JSONDecodeError as exc:
            raise AliyunError(
                "Vision model response was not valid JSON.",
                code="EXTRACTION_INVALID_JSON",
            ) from exc
        result.model = self.settings.vision_model
        result.usage = payload.get("usage")
        return result

    async def ocr_kie(
        self, document_type: str, image_bytes: bytes, mime: str = "image/png"
    ) -> ExtractionResult:
        data_url = f"data:{mime};base64,{base64.b64encode(image_bytes).decode('ascii')}"
        payload = {
            "model": self.settings.ocr_model,
            "input": {
                "messages": [
                    {
                        "role": "user",
                        "content": [{"image": data_url}],
                    }
                ]
            },
            "parameters": {
                "ocr_options": {
                    "task": "key_information_extraction",
                    "task_config": {"result_schema": ocr_result_schema(document_type)},
                }
            },
        }
        body = await self._post_json(self.settings.ocr_url, payload)
        try:
            content = body["output"]["choices"][0]["message"]["content"][0]
            kv = content["ocr_result"]["kv_result"]
        except (KeyError, IndexError, TypeError) as exc:
            raise AliyunError(
                "Qwen-OCR returned an unexpected payload.",
                code="EXTRACTION_INVALID_OCR_RESPONSE",
            ) from exc

        fields: list[ExtractedField] = []
        if isinstance(kv, dict):
            for key, value in kv.items():
                value = _clean_value(value)
                if value in (None, "", [], {}):
                    continue
                fields.append(
                    ExtractedField(
                        field=str(key),
                        value=value,
                        source_text=value if isinstance(value, str) else None,
                    )
                )
        warnings = [] if fields else ["Qwen-OCR returned no key-value fields."]
        return ExtractionResult(
            document_type=document_type,
            fields=fields,
            model=self.settings.ocr_model,
            usage=body.get("usage"),
            warnings=warnings,
        )
