"""FastAPI application entry point for the API service.

Run locally:
    python run_backend.py

The UI prototype in ``app/`` remains on port 8000; this service defaults to
port 8001 so both can run side by side.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api.v1 import router as v1_router
from .aliyun import AliyunConfigError, AliyunError, QwenClient
from .config import get_settings
from .extraction import ExtractionService
from .repository import CaseRepository

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("invoice_backend")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.settings = settings
    app.state.qwen = QwenClient(settings)
    app.state.repository = CaseRepository()
    app.state.extraction = ExtractionService(settings, app.state.qwen)
    logger.info(
        "backend started environment=%s region=%s model_configured=%s",
        settings.environment,
        settings.region,
        settings.model_configured,
    )
    try:
        yield
    finally:
        await app.state.qwen.aclose()


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    description=(
        "Invoice advance desk API. Case reads are served from the seeded "
        "read model; document extraction calls Alibaba Cloud Model Studio."
    ),
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(v1_router)


@app.get("/", include_in_schema=False)
async def root():
    return {
        "name": settings.app_name,
        "version": settings.version,
        "docs": "/docs",
        "health": "/api/v1/health",
    }


@app.exception_handler(AliyunConfigError)
async def aliyun_config_error(_: Request, exc: AliyunConfigError):
    return JSONResponse(
        status_code=503,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


@app.exception_handler(AliyunError)
async def aliyun_error(_: Request, exc: AliyunError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )
