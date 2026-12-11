"""v1 API routes."""

from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import JSONResponse

from app import reference

from ..config import Settings
from ..prompts import normalise_document_type
from ..schemas import (
    CaseListResponse,
    CaseSummary,
    ExtractionResult,
    HealthResponse,
    TextExtractionRequest,
)

router = APIRouter(prefix="/api/v1", tags=["v1"])


def _settings(request: Request) -> Settings:
    return request.app.state.settings


@router.get("/health", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    settings = _settings(request)
    return HealthResponse(
        status="ok",
        version=settings.version,
        **settings.public_summary(),
    )


@router.get("/readiness")
async def readiness(request: Request):
    settings = _settings(request)
    if not settings.model_configured:
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "reason": "DASHSCOPE_API_KEY (or APIKey) is not configured.",
            },
        )
    return {
        "status": "ready",
        "model_configured": True,
        "ocr_configured": settings.ocr_configured,
        "region": settings.region,
    }


@router.get("/models")
async def models(request: Request):
    return {"models": await request.app.state.qwen.list_models()}


@router.get("/cases", response_model=CaseListResponse)
async def list_cases(
    request: Request,
    status: str | None = Query(default=None),
    route: str | None = Query(default=None),
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    items, total = request.app.state.repository.list_cases(
        status=status, route=route, q=q, limit=limit, offset=offset
    )
    return CaseListResponse(
        cases=[
            CaseSummary(
                application_no=case["application_no"],
                applicant=case.get("applicant", ""),
                customer_name=case.get("customer_name", ""),
                status=case["status"],
                route=case.get("route_json", case["route"]),
                advance_usd=float(case.get("advance") or 0),
                risk_band=case.get("risk_band", ""),
                updated=case.get("updated", ""),
            )
            for case in items
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/cases/{application_no}")
async def get_case(request: Request, application_no: str):
    case = request.app.state.repository.get(application_no)
    if case is None:
        raise HTTPException(status_code=404, detail="Case not found.")
    return case


@router.get("/cases/{application_no}/results")
async def get_case_results(request: Request, application_no: str):
    payload = request.app.state.repository.result_payload(application_no)
    if payload is None:
        raise HTTPException(status_code=404, detail="Case not found.")
    return payload


@router.get("/policy")
async def get_policy():
    return reference.REFERENCE


@router.post("/extractions", response_model=ExtractionResult)
async def extract_document(
    request: Request,
    file: UploadFile = File(...),
    document_type: str = Form("INVOICE"),
):
    doc_type = normalise_document_type(document_type)
    data = await file.read()
    try:
        return await request.app.state.extraction.extract_file(
            file.filename or "upload", data, doc_type
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/extractions/text", response_model=ExtractionResult)
async def extract_text(request: Request, body: TextExtractionRequest):
    result = await request.app.state.qwen.extract_text(
        body.document_type, body.text
    )
    result.source = "text"
    # The caller states which page the supplied text came from; the model
    # cannot know it, so its page guess is replaced.
    for field in result.fields:
        field.page = body.page
    return result
