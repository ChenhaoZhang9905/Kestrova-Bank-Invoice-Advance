"""Document-to-fields orchestration for the first backend slice."""

from __future__ import annotations

from pathlib import Path

import pymupdf

from .aliyun import AliyunError, QwenClient
from .config import Settings
from .prompts import MAX_PROMPT_TEXT_CHARS
from .schemas import ExtractedField, ExtractionResult

IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
MIN_TEXT_CHARS = 120
MAX_SCANNED_PAGES = 3


class ExtractionService:
    def __init__(self, settings: Settings, client: QwenClient):
        self.settings = settings
        self.client = client

    async def extract_file(
        self, filename: str, data: bytes, document_type: str
    ) -> ExtractionResult:
        if not data:
            raise ValueError("Uploaded file is empty.")
        if len(data) > self.settings.max_upload_bytes:
            raise ValueError(
                f"File is larger than {self.settings.max_upload_bytes // (1024 * 1024)} MB."
            )

        suffix = Path(filename).suffix.lower()
        is_pdf = suffix == ".pdf" or data[:4] == b"%PDF"
        if is_pdf:
            result = await self._extract_pdf(document_type, data)
        elif suffix in IMAGE_SUFFIXES:
            result = await self._extract_images(document_type, [data], source="image")
        else:
            raise ValueError("Unsupported file type. Upload PDF, PNG, JPG or JPEG.")

        result.filename = filename
        return result

    async def _extract_pdf(self, document_type: str, data: bytes) -> ExtractionResult:
        try:
            document = pymupdf.open(stream=data, filetype="pdf")
        except Exception as exc:
            raise ValueError("Could not open the PDF.") from exc

        try:
            page_text = [page.get_text("text") for page in document]
            combined = "\n\n".join(page_text).strip()
            if len(combined) >= MIN_TEXT_CHARS:
                result = await self.client.extract_text(document_type, combined)
                result.source = "pdf_text"
                result.warnings.append(
                    f"Extracted from the PDF text layer ({len(page_text)} pages)."
                )
                if len(combined) > MAX_PROMPT_TEXT_CHARS:
                    result.warnings.append(
                        "Text layer exceeded "
                        f"{MAX_PROMPT_TEXT_CHARS:,} characters and was truncated."
                    )
                return result

            # No useful text layer: render the first few pages and use OCR.
            images: list[bytes] = []
            for page in document:
                if len(images) >= MAX_SCANNED_PAGES:
                    break
                pixmap = page.get_pixmap(dpi=220)
                images.append(pixmap.tobytes("png"))
            if not images:
                raise ValueError("The PDF has no readable pages.")
            result = await self._extract_images(
                document_type, images, source="scanned_pdf"
            )
            if len(page_text) > MAX_SCANNED_PAGES:
                result.warnings.append(
                    f"Only the first {MAX_SCANNED_PAGES} pages were OCR'd "
                    f"of {len(page_text)}."
                )
            return result
        finally:
            document.close()

    async def _extract_images(
        self, document_type: str, images: list[bytes], *, source: str
    ) -> ExtractionResult:
        merged: dict[str, ExtractedField] = {}
        warnings: list[str] = []
        model = self.settings.ocr_model
        usage: dict | None = None

        for page_no, image in enumerate(images, start=1):
            result: ExtractionResult | None = None
            try:
                result = await self.client.ocr_kie(document_type, image)
            except AliyunError as exc:
                warnings.append(f"Page {page_no} OCR failed: {exc.message[:160]}")

            if not result or not result.fields:
                try:
                    result = await self.client.extract_image(document_type, image)
                    model = self.settings.vision_model
                except AliyunError as exc:
                    warnings.append(
                        f"Page {page_no} vision fallback failed: {exc.message[:160]}"
                    )
                    continue

            model = result.model or model
            usage = usage or result.usage
            for field in result.fields:
                if field.page is None:
                    field.page = page_no
                merged.setdefault(field.field, field)

        if not merged:
            raise AliyunError(
                "OCR and vision extraction returned no fields.",
                code="EXTRACTION_EMPTY",
            )

        return ExtractionResult(
            document_type=document_type,
            fields=list(merged.values()),
            model=model,
            provider="alibaba-cloud-model-studio",
            source=source,
            usage=usage,
            warnings=warnings,
        )
