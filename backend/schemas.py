"""Pydantic request/response models for the v1 API."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

DocumentType = Literal[
    "APPLICATION",
    "INVOICE",
    "PURCHASE_ORDER",
    "TRANSPORT_DOCUMENT",
    "PACKING_LIST",
    "UNKNOWN",
]


class ExtractedField(BaseModel):
    field: str = Field(min_length=1)
    value: Any = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    page: int | None = Field(default=None, ge=1)
    source_text: str | None = None


class ExtractionResult(BaseModel):
    document_type: str
    fields: list[ExtractedField] = Field(default_factory=list)
    model: str
    provider: str = "alibaba-cloud-model-studio"
    source: str | None = None
    filename: str | None = None
    usage: dict[str, Any] | None = None
    warnings: list[str] = Field(default_factory=list)


class TextExtractionRequest(BaseModel):
    document_type: DocumentType = "INVOICE"
    # Keep the validation limit aligned with build_text_prompt's truncation
    # guard, so long input is rejected instead of silently cut.
    text: str = Field(min_length=1, max_length=60_000)
    page: int = Field(default=1, ge=1)


class CaseSummary(BaseModel):
    application_no: str
    applicant: str
    customer_name: str
    status: str
    route: str
    advance_usd: float
    risk_band: str
    updated: str


class CaseListResponse(BaseModel):
    cases: list[CaseSummary]
    total: int
    limit: int
    offset: int


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    model_configured: bool
    ocr_configured: bool
    workspace_configured: bool
    region: str
    text_model: str
    vision_model: str
    ocr_model: str
    base_url_host: str
    docmind_configured: bool


class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody
