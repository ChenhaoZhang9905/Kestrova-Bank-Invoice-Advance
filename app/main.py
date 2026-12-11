"""Kestrova Invoice Advance Desk — complete UI shell.

Seeded in-memory state drives every workflow screen: case desk, intake and
processing, case review, maker-checker decisions, results JSON, policy and
assumptions. The deterministic engine will later replace the seeded records
without changing the routes or templates.
"""

from __future__ import annotations

import base64
import html as html_lib
import io
import json
import os
import re
import secrets
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.responses import JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import env as _env  # noqa: F401  (loads .env before backend_link reads it)
from . import backend_link, demo_data, reference
from .case_meta import CASE_META, FOLDER_MAP, ROUTES, RULES, STATUSES, enrich
from .demo_data import USERS

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

app = FastAPI(title="Kestrova Invoice Advance Desk", docs_url=None, redoc_url=None)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")


@app.middleware("http")
async def basic_auth(request: Request, call_next):
    """Optional HTTP Basic auth, enabled only when both env vars are set.

    Local runs leave ``BASIC_AUTH_USER``/``BASIC_AUTH_PASSWORD`` unset and stay
    open.  A public deployment sets both in ``.env`` so the billable
    extraction form is not reachable anonymously.  ``/health`` and static
    assets stay open for probes and styling.
    """
    user = os.getenv("BASIC_AUTH_USER", "")
    password = os.getenv("BASIC_AUTH_PASSWORD", "")
    if not user or not password:
        return await call_next(request)
    if request.url.path == "/health" or request.url.path.startswith("/static/"):
        return await call_next(request)

    header = request.headers.get("authorization", "")
    if header.startswith("Basic "):
        try:
            decoded = base64.b64decode(header[6:], validate=True).decode("utf-8")
        except (ValueError, UnicodeDecodeError):
            decoded = ""
        supplied_user, sep, supplied_password = decoded.partition(":")
        if (
            sep
            and secrets.compare_digest(supplied_user, user)
            and secrets.compare_digest(supplied_password, password)
        ):
            return await call_next(request)

    return Response(
        "Authentication required.",
        status_code=401,
        headers={
            "WWW-Authenticate": 'Basic realm="Kestrova Invoice Advance Desk", charset="UTF-8"'
        },
    )

CASES = demo_data.seed()
LAST_EXTRACTION: dict = {}


def now_hm() -> str:
    return datetime.now().strftime("%H:%M")


def due_hm() -> str:
    return (datetime.now() + timedelta(hours=4)).strftime("%H:%M")


def money(value) -> str:
    try:
        return f"{float(value):,.2f}"
    except (TypeError, ValueError):
        return str(value)


templates.env.filters["money"] = money

LEVEL_ROLES = {
    "L1": {"TEAM_LEAD"},
    "L2": {"TEAM_LEAD", "OPS_MANAGER"},
    "L3": {"OPS_MANAGER", "CREDIT_MANAGER"},
}
LEVEL_LABEL = {
    "L1": "Team Lead",
    "L2": "Team Lead or Operations Manager",
    "L3": "Operations Manager or Credit Manager",
}

CALC = {
    "IA-APP-26-1101": {
        "advance": "min(requested 35,000.00; eligible 44,200.00 × 80% = 35,360.00; headroom 380,000.00) = 35,000.00 → rounded down to nearest 100 = 35,000",
        "tenor": "min(requested 60; policy 180; customer 120; payment terms 60 + grace 30 = 90) = 60 days",
        "utilisation": "(outstanding 120,000.00 + advance 35,000.00) ÷ limit 500,000.00 = 31.0%",
    },
    "IA-APP-26-1102": {
        "advance": "min(requested 190,000.00; eligible 204,710.00 × 85% = 174,003.50; headroom 260,000.00) = 174,003.50 → rounded down to nearest 100 = 174,000",
        "tenor": "min(requested 90; policy 180; customer —; payment terms 90 + grace 30 = 120) = 90 days",
        "utilisation": "(outstanding 40,000.00 + advance 174,000.00) ÷ limit 300,000.00 = 71.3%",
    },
    "IA-APP-26-1103": {
        "advance": "min(requested 170,000.00; eligible 158,000.00 × 80% = 126,400.00; headroom 380,000.00) = 126,400.00 → rounded down to nearest 100 = 126,400",
        "tenor": "min(requested 120; policy 180; customer 120; payment terms 90 + grace 30 = 120) = 120 days",
        "utilisation": "(outstanding 120,000.00 + advance 126,400.00) ÷ limit 500,000.00 = 49.3%",
    },
    "IA-APP-26-1104": {
        "advance": "min(requested 60,000.00; eligible 78,500.00 × 75% = 58,875.00; headroom 350,000.00) = 58,875.00 → rounded down to nearest 100 = 58,800",
        "tenor": "min(requested 90; policy 180; customer —; payment terms 60 + grace 30 = 90) = 90 days",
        "utilisation": "(outstanding 650,000.00 + advance 58,800.00) ÷ limit 1,000,000.00 = 70.9%",
    },
    "IA-APP-26-1105": {
        "advance": "Not calculated — eligible value is 0.00 pending PE-3302 and a transport document",
        "tenor": "Not calculated — no eligible invoices",
        "utilisation": "(outstanding 20,000.00 + advance 0.00) ÷ limit 250,000.00 = 8.0%",
    },
}

VIEW_DEFS = [
    ("all", "All cases"),
    ("review", "Needs review"),
    ("pending", "Pending approval"),
    ("compliance", "Compliance holds"),
    ("docs", "Docs requested"),
    ("processing", "Processing"),
    ("closed", "Closed"),
]


def decorate(case: dict) -> None:
    enrich(case)
    customer = reference.CUSTOMER_BY_ID.get(case["customer_id"], {})
    case["customer"] = customer
    max_tenor = customer.get("max_tenor_days")
    policy_max = reference.PRODUCT_POLICY.get("max_tenor_days", 180)
    case["facility"] = {
        "limit": customer.get("limit_usd", 0),
        "outstanding": customer.get("outstanding_usd", 0),
        "margin": f"{round(customer.get('margin_of_financing', 0) * 100)}%",
        "max_tenor": f"{max_tenor} days" if max_tenor else f"Policy {policy_max} days",
        "currencies": " · ".join(customer.get("allowed_currencies", [])) or "—",
    }
    case["special_instructions"] = customer.get("special_instructions", case.get("special_instructions", []))
    case["required_documents"] = reference.required_documents(case["transaction_type"], case["customer_id"])
    present = {doc["type"] for doc in case["documents"]}
    case["missing_documents"] = [t for t in case["required_documents"] if t not in present]


for _case in CASES.values():
    decorate(_case)


SCAN_LOG = [
    {"time": "10:47", "folder": "case&rule/cases", "folders": 5, "files": 29, "actor": "Aisha Rahman", "state": "COMPLETE"},
    {"time": "10:30", "folder": "case&rule/cases", "folders": 5, "files": 29, "actor": "Ben Okafor", "state": "COMPLETE"},
    {"time": "10:12", "folder": "case&rule/cases", "folders": 4, "files": 24, "actor": "Aisha Rahman", "state": "WARNING"},
]
JOBS = [
    {"id": "JOB-2412", "folder": "CASE-005", "app_no": "IA-APP-26-1105", "state": "WARNING", "files": 3, "started": "10:29", "finished": "10:30", "message": "DOCS_REQUESTED · missing PE-3302 and TRANSPORT_DOCUMENT", "progress": 100},
    {"id": "JOB-2411", "folder": "CASE-004", "app_no": "IA-APP-26-1104", "state": "COMPLETE", "files": 5, "started": "10:32", "finished": "10:33", "message": "5 documents · 13 fields · S01 hit", "progress": 100},
    {"id": "JOB-2410", "folder": "CASE-003", "app_no": "IA-APP-26-1103", "state": "COMPLETE", "files": 7, "started": "10:35", "finished": "10:36", "message": "7 documents · D01 exact duplicate", "progress": 100},
    {"id": "JOB-2409", "folder": "CASE-002", "app_no": "IA-APP-26-1102", "state": "COMPLETE", "files": 10, "started": "10:38", "finished": "10:39", "message": "10 documents · 1 UNKNOWN · T06 MAJOR", "progress": 100},
    {"id": "JOB-2408", "folder": "CASE-001", "app_no": "IA-APP-26-1101", "state": "COMPLETE", "files": 4, "started": "10:41", "finished": "10:42", "message": "4 documents · 28 fields · 0 flags", "progress": 100},
    {"id": "JOB-2407", "folder": "CASE-008 · demo", "app_no": "—", "state": "PROCESSING", "files": 3, "started": "10:46", "finished": None, "message": "Extracting fields · 12 of 31", "progress": 42},
    {"id": "JOB-2406", "folder": "CASE-007 · demo", "app_no": "—", "state": "FAILED", "files": 2, "started": "10:22", "finished": "10:23", "message": "OCR engine timeout on doc_02.png · no amounts were written", "progress": 100},
    {"id": "JOB-2405", "folder": "CASE-006 · demo", "app_no": "—", "state": "RECEIVED", "files": 1, "started": "10:47", "finished": None, "message": "Waiting for agent slot", "progress": 0},
]


def current_user(request: Request) -> dict:
    uid = request.cookies.get("uid", USERS[0]["id"])
    return next((u for u in USERS if u["id"] == uid), USERS[0])


def find_user(uid: str | None) -> dict | None:
    return next((u for u in USERS if u["id"] == uid), None)


def has_role(user: dict, *roles: str) -> bool:
    return any(role in user["roles"] for role in roles)


def my_cases(user: dict) -> list[dict]:
    statuses: set[str] = set()
    if has_role(user, "OPS_OFFICER"):
        statuses |= {"NEEDS_REVIEW"}
    if has_role(user, "COMPLIANCE_OFFICER"):
        statuses |= {"COMPLIANCE_HOLD"}
    if has_role(user, "TEAM_LEAD"):
        statuses |= {"PENDING_L1", "PENDING_L2"}
    if has_role(user, "OPS_MANAGER"):
        statuses |= {"PENDING_L2", "PENDING_L3"}
    if has_role(user, "CREDIT_MANAGER"):
        statuses |= {"PENDING_L3"}
    return [c for c in CASES.values() if c["status"] in statuses]


def actionable(case: dict, user: dict) -> bool:
    status = case["status"]
    if status == "NEEDS_REVIEW":
        return has_role(user, "OPS_OFFICER")
    if status.startswith("PENDING_"):
        level = status[8:]
        return has_role(user, *LEVEL_ROLES.get(level, set())) and user["id"] != case.get("submitted_by")
    if status == "COMPLIANCE_HOLD":
        return has_role(user, "COMPLIANCE_OFFICER")
    if status in {"DOCS_REQUESTED", "PROCESSING_FAILED", "RECEIVED", "PROCESSING"}:
        return has_role(user, "OPS_OFFICER")
    return False


def blockers(case: dict) -> list[str]:
    out: list[str] = []
    for f in case["flags"]:
        if f["severity"] == "CRITICAL":
            out.append(f"{f['rule']} CRITICAL — resolve before submission")
        elif f["severity"] == "MAJOR" and not f["acknowledged"]:
            out.append(f"{f['rule']} MAJOR — officer acknowledgement required")
    for e in case["extractions"]:
        if e["confidence"] < 0.80 and not e["confirmed"] and not e["corrected"]:
            out.append(f"{e['file']} · {e['field']} — confidence {e['confidence']:.2f}; confirm or correct")
    return out


def view_match(case: dict, view: str) -> bool:
    status = case["status"]
    if view == "all":
        return True
    if view == "review":
        return status == "NEEDS_REVIEW"
    if view == "pending":
        return status.startswith("PENDING_")
    if view == "compliance":
        return status == "COMPLIANCE_HOLD"
    if view == "docs":
        return status == "DOCS_REQUESTED"
    if view == "processing":
        return status in {"RECEIVED", "PROCESSING", "PROCESSING_FAILED"}
    if view == "closed":
        return status in {"APPROVED", "REJECTED"}
    return True


def filter_cases(cases: list[dict], view: str, q: str, mine: bool, user: dict) -> list[dict]:
    result = list(cases)
    if q.strip():
        needle = q.strip().lower()
        result = [
            c
            for c in result
            if needle in c["application_no"].lower()
            or needle in c["customer_name"].lower()
            or needle in c["customer_id"].lower()
        ]
    if mine:
        mine_ids = {c["application_no"] for c in my_cases(user)}
        result = [c for c in result if c["application_no"] in mine_ids]
    if view != "all":
        result = [c for c in result if view_match(c, view)]
    return result


def tab_url(view: str, q: str, mine: bool) -> str:
    params: list[str] = []
    if view != "all":
        params.append(f"view={view}")
    if q:
        params.append(f"q={quote(q)}")
    if mine:
        params.append("mine=1")
    return "/" + ("?" + "&".join(params) if params else "")


def safe_next(value: str | None, fallback: str = "/") -> str:
    if value and value.startswith("/") and not value.startswith("//"):
        return value
    return fallback


def go(path: str, msg: str | None = None, kind: str = "ok") -> RedirectResponse:
    if msg:
        sep = "&" if "?" in path else "?"
        path = f"{path}{sep}msg={quote(msg)}&kind={kind}"
    return RedirectResponse(path, status_code=303)


def page_context(request: Request, msg: str | None = None, kind: str = "ok") -> dict:
    user = current_user(request)
    return {
        "request": request,
        "user": user,
        "users": USERS,
        "msg": msg,
        "kind": kind,
        "my_count": len(my_cases(user)),
        "monetary_date": "20 Nov 2026",
    }


def backend_snapshot(case_no: str | None = None) -> dict:
    """Read the FastAPI service for the integration page.

    ``backend_error`` means the service is unreachable; ``request_error``
    means it answered with a non-200 status.  Readiness 503 is an expected
    state, not an error.
    """
    snapshot = {
        "backend_base": backend_link.BASE_URL,
        "health": None,
        "readiness": None,
        "readiness_code": None,
        "cases": [],
        "cases_total": 0,
        "selected_case": case_no or "",
        "results": None,
        "results_status": None,
        "backend_error": None,
        "request_error": None,
    }
    try:
        code, payload = backend_link.request_json("GET", "/api/v1/health")
        if code == 200 and isinstance(payload, dict):
            snapshot["health"] = payload
        else:
            snapshot["request_error"] = backend_link.error_message(payload, code)

        code, payload = backend_link.request_json("GET", "/api/v1/readiness")
        snapshot["readiness_code"] = code
        snapshot["readiness"] = payload

        code, payload = backend_link.request_json("GET", "/api/v1/cases?limit=100")
        if code == 200 and isinstance(payload, dict):
            snapshot["cases"] = payload.get("cases", [])
            snapshot["cases_total"] = payload.get("total", 0)
        elif snapshot["request_error"] is None:
            snapshot["request_error"] = backend_link.error_message(payload, code)

        if case_no:
            code, payload = backend_link.request_json(
                "GET", f"/api/v1/cases/{quote(case_no)}/results"
            )
            snapshot["results_status"] = code
            if code == 200:
                snapshot["results"] = payload
            elif snapshot["request_error"] is None:
                snapshot["request_error"] = backend_link.error_message(payload, code)
    except backend_link.BackendUnavailable as exc:
        snapshot["backend_error"] = (
            f"Backend unreachable at {backend_link.BASE_URL}: {exc}"
        )
    return snapshot


def add_audit(case: dict, user: dict, action: str, detail: str = "") -> None:
    case["audit"].append({"time": now_hm(), "actor": user["name"], "action": action, "detail": detail})
    case["updated"] = now_hm()


def record_status(case: dict, new_status: str, actor: str, note: str = "") -> None:
    old = case["status"]
    case["status"] = new_status
    case.setdefault("timeline", []).append(
        {"time": now_hm(), "status": new_status, "actor": actor, "note": note or f"{old} → {new_status}"}
    )


def result_json(case: dict) -> dict:
    return {
        "application_no": case["application_no"],
        "case_status": case["status"],
        "route": case["route_json"],
        "advance_usd": case["advance"],
        "advance_before_rounding_usd": case["advance_unrounded"],
        "binding_cap": case["binding_cap_json"],
        "eligible_value_usd": case["eligible"],
        "tenor_days": case["tenor"],
        "maturity_date": None if case["maturity"] in {"—", ""} else case["maturity"],
        "risk_score": case["risk_score"],
        "risk_band": case["risk_band"],
        "levels": case["levels"],
        "flags": [
            {"rule": f["rule"], "severity": f["severity"], "points": f["points"]}
            for f in case["flags"]
        ],
    }


def scan_folders() -> list[dict]:
    folders = []
    if not reference.CASES_DIR.exists():
        return folders
    for folder in sorted(p for p in reference.CASES_DIR.iterdir() if p.is_dir()):
        files = sorted(f for f in folder.iterdir() if f.is_file())
        app_no = FOLDER_MAP.get(folder.name)
        case = CASES.get(app_no) if app_no else None
        folders.append(
            {
                "folder": folder.name,
                "app_no": app_no,
                "case": case,
                "files": files,
                "file_count": len(files),
                "size_kb": round(sum(f.stat().st_size for f in files) / 1024, 1),
                "missing": case["missing_documents"] if case else [],
            }
        )
    return folders


def attention_items() -> list[dict]:
    items: list[dict] = []
    for case in CASES.values():
        for f in case["flags"]:
            if f["severity"] == "CRITICAL":
                items.append({"case": case, "severity": "critical", "label": f"{f['rule']} blocks submission", "detail": f["explanation"]})
            elif f["severity"] == "MAJOR" and not f["acknowledged"]:
                items.append({"case": case, "severity": "major", "label": f"{f['rule']} awaiting acknowledgement", "detail": f["explanation"]})
        if case["status"] == "COMPLIANCE_HOLD":
            items.append({"case": case, "severity": "hold", "label": "Compliance clearance required", "detail": "Case cannot reach L1 until cleared."})
    order = {"critical": 0, "hold": 1, "major": 2}
    items.sort(key=lambda i: (order.get(i["severity"], 9), i["case"]["application_no"]))
    return items[:6]


def _inline(text: str) -> str:
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    return text


def md_to_html(text: str) -> str:
    lines = text.splitlines()
    out: list[str] = []
    in_list = False
    para: list[str] = []

    def flush_para() -> None:
        if para:
            out.append(f"<p>{_inline(html_lib.escape(' '.join(para)))}</p>")
            para.clear()

    def close_list() -> None:
        nonlocal in_list
        if in_list:
            out.append("</ul>")
            in_list = False

    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            flush_para()
            close_list()
            i += 1
            continue
        if line.startswith("|"):
            flush_para()
            close_list()
            block = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                block.append(lines[i].strip())
                i += 1
            rows = []
            for row in block:
                cells = [c.strip() for c in row.strip("|").split("|")]
                if all(re.fullmatch(r":?-{3,}:?", c) for c in cells if c):
                    continue
                rows.append(cells)
            if rows:
                out.append('<div class="table-wrap"><table class="table md-table"><thead><tr>')
                out.append("".join(f"<th>{_inline(html_lib.escape(c))}</th>" for c in rows[0]))
                out.append("</tr></thead><tbody>")
                for row in rows[1:]:
                    out.append("<tr>" + "".join(f"<td>{_inline(html_lib.escape(c))}</td>" for c in row) + "</tr>")
                out.append("</tbody></table></div>")
            continue
        if line.startswith("### "):
            flush_para()
            close_list()
            out.append(f"<h3>{_inline(html_lib.escape(line[4:]))}</h3>")
        elif line.startswith("## "):
            flush_para()
            close_list()
            out.append(f"<h2>{_inline(html_lib.escape(line[3:]))}</h2>")
        elif line.startswith("# "):
            flush_para()
            close_list()
            out.append(f"<h1>{_inline(html_lib.escape(line[2:]))}</h1>")
        elif line.startswith("- "):
            flush_para()
            if not in_list:
                out.append('<ul class="doc-list">')
                in_list = True
            out.append(f"<li>{_inline(html_lib.escape(line[2:]))}</li>")
        else:
            if in_list:
                # Lazy continuation of the previous list item.
                close_list()
            para.append(line)
        i += 1
    flush_para()
    close_list()
    return "\n".join(out)


@app.get("/")
def dashboard(
    request: Request,
    view: str = "all",
    q: str = "",
    mine: int = 0,
    msg: str | None = None,
    kind: str = "ok",
):
    user = current_user(request)
    all_cases = sorted(CASES.values(), key=lambda c: c["application_no"])
    use_mine = bool(mine)
    cases = filter_cases(all_cases, view, q, use_mine, user)
    for c in cases:
        maker = find_user(c.get("submitted_by"))
        c["owner_name"] = maker["name"] if maker else "Unassigned"
        c["actionable"] = actionable(c, user)

    tabs = []
    for key, label in VIEW_DEFS:
        tabs.append(
            {
                "key": key,
                "label": label,
                "count": len(filter_cases(all_cases, key, q, use_mine, user)),
                "url": tab_url(key, q, use_mine),
                "active": key == view,
            }
        )

    stats = {
        "open": sum(c["status"] not in {"APPROVED", "REJECTED"} for c in all_cases),
        "review": sum(c["status"] == "NEEDS_REVIEW" for c in all_cases),
        "pending": sum(c["status"].startswith("PENDING_") for c in all_cases),
        "holds": sum(c["status"] == "COMPLIANCE_HOLD" for c in all_cases),
        "docs": sum(c["status"] == "DOCS_REQUESTED" for c in all_cases),
        "pipeline": sum(c["advance"] for c in all_cases if c["status"] != "REJECTED"),
    }
    folders = scan_folders()
    pulse = {
        "folders_ready": sum(1 for f in folders if f["case"] and not f["missing"]),
        "folders_total": len(folders),
        "documents": sum(len(c["documents"]) for c in all_cases),
        "missing_sets": sum(1 for c in all_cases if c["missing_documents"]),
    }

    return templates.TemplateResponse(
        request,
        "dashboard.html",
        page_context(request, msg, kind)
        | {
            "cases": cases,
            "all_count": len(all_cases),
            "stats": stats,
            "pulse": pulse,
            "tabs": tabs,
            "view": view,
            "q": q,
            "mine": use_mine,
            "attention": attention_items(),
            "recent_scans": SCAN_LOG[:3],
        },
    )


@app.get("/switch")
def switch_user(request: Request, uid: str, next: str = "/"):
    response = RedirectResponse(safe_next(next), status_code=303)
    if find_user(uid):
        response.set_cookie("uid", uid, httponly=True, samesite="lax")
    return response


@app.get("/intake")
def intake(request: Request, msg: str | None = None, kind: str = "ok"):
    cases = sorted(CASES.values(), key=lambda c: c["application_no"])
    return templates.TemplateResponse(
        request,
        "intake.html",
        page_context(request, msg, kind)
        | {
            "folders": scan_folders(),
            "jobs": JOBS,
            "scans": SCAN_LOG,
            "cases": cases,
            "upload_allowed": {"NEEDS_REVIEW", "DOCS_REQUESTED"},
            "kit_path": "case&rule",
        },
    )


@app.post("/intake/scan")
def intake_scan(request: Request, folder: str = Form("case&rule/cases")):
    user = current_user(request)
    folders = scan_folders()
    total_files = sum(f["file_count"] for f in folders)
    SCAN_LOG.insert(
        0,
        {
            "time": now_hm(),
            "folder": folder,
            "folders": len(folders),
            "files": total_files,
            "actor": user["name"],
            "state": "PROCESSING",
        },
    )
    JOBS.insert(
        0,
        {
            "id": f"JOB-{2413 + len(SCAN_LOG)}",
            "folder": folder,
            "app_no": "multiple",
            "state": "PROCESSING",
            "files": total_files,
            "started": now_hm(),
            "finished": None,
            "message": f"Scan queued · {len(folders)} case folders · {total_files} files",
            "progress": 5,
        },
    )
    return go("/intake", f"Scan queued: {len(folders)} case folders, {total_files} files. Agents will classify and extract.")


@app.post("/intake/retry/{job_id}")
def intake_retry(request: Request, job_id: str):
    user = current_user(request)
    job = next((j for j in JOBS if j["id"] == job_id), None)
    if not job:
        return go("/intake", "Job not found.", "err")
    if job["state"] != "FAILED":
        return go("/intake", "Only a failed job can be retried.", "err")
    job["state"] = "PROCESSING"
    job["message"] = f"Retry queued by {user['name']} · re-running OCR"
    job["progress"] = 10
    job["finished"] = None
    return go("/intake", f"{job_id} retry queued. No amounts will be written until extraction succeeds.")


@app.post("/intake/upload")
def intake_upload(
    request: Request,
    case_no: str = Form(""),
    files: list[UploadFile] | None = File(default=None),
):
    user = current_user(request)
    case = CASES.get(case_no)
    if not case:
        return go("/intake", "Select a case before uploading documents.", "err")
    if case["status"] not in {"NEEDS_REVIEW", "DOCS_REQUESTED"}:
        return go(
            "/intake",
            f"{case_no} is {case['status']}. New documents are refused until an approver returns the case (FR-IN-03).",
            "err",
        )
    count = len(files or [])
    if not count:
        return go("/intake", "Choose at least one PDF or image to upload.", "err")
    JOBS.insert(
        0,
        {
            "id": f"JOB-UP-{now_hm().replace(':', '')}",
            "folder": f"{case_no} · upload",
            "app_no": case_no,
            "state": "PROCESSING",
            "files": count,
            "started": now_hm(),
            "finished": None,
            "message": f"{count} file(s) accepted from {user['name']} · awaiting re-run",
            "progress": 5,
        },
    )
    return go("/intake", f"{count} file(s) queued for {case_no}. Agents will re-run end-to-end when processing starts.")


@app.get("/results")
def results_page(request: Request, case_no: str | None = None, msg: str | None = None, kind: str = "ok"):
    cases = sorted(CASES.values(), key=lambda c: c["application_no"])
    selected = CASES.get(case_no) if case_no else cases[0]
    payload = result_json(selected) if selected else {}
    return templates.TemplateResponse(
        request,
        "results.html",
        page_context(request, msg, kind)
        | {
            "cases": cases,
            "selected": selected,
            "payload": payload,
            "json_text": json.dumps(payload, indent=2, ensure_ascii=False),
            "file_count": len(cases),
        },
    )


@app.get("/results/{app_no}.json")
def result_download(app_no: str):
    case = CASES.get(app_no)
    if not case:
        return JSONResponse({"detail": "Case not found"}, status_code=404)
    return JSONResponse(
        result_json(case),
        headers={"Content-Disposition": f'attachment; filename="{app_no}.json"'},
    )


@app.get("/results.zip")
def results_zip():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for case in CASES.values():
            archive.writestr(
                f"results/{case['application_no']}.json",
                json.dumps(result_json(case), indent=2, ensure_ascii=False),
            )
    return Response(
        buffer.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="kestrova-results.zip"'},
    )


@app.get("/policy")
def policy_page(request: Request):
    return templates.TemplateResponse(
        request,
        "policy.html",
        page_context(request)
        | {
            "ref": reference.REFERENCE,
            "policy": reference.PRODUCT_POLICY,
            "matrix": reference.APPROVAL_MATRIX,
            "fx": reference.FX_RATES,
            "countries": reference.COUNTRY_RISK.get("countries", []),
            "ports": reference.COUNTRY_RISK.get("ports", []),
            "watchlist": reference.WATCHLIST,
            "benchmarks": reference.PRICE_BENCHMARKS,
            "registry": reference.INVOICE_REGISTRY,
            "customers": reference.CUSTOMERS,
            "ref_users": reference.USERS_REF,
            "rules": RULES,
            "statuses": STATUSES,
            "routes": ROUTES,
        },
    )


@app.get("/assumptions")
def assumptions_page(request: Request):
    path = PROJECT_ROOT / "ASSUMPTIONS.md"
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        text = "# ASSUMPTIONS\n\nASSUMPTIONS.md not found."
    return templates.TemplateResponse(
        request,
        "assumptions.html",
        page_context(request) | {"body_html": md_to_html(text)},
    )


@app.get("/case/{app_no}")
def case_view(request: Request, app_no: str, msg: str | None = None, kind: str = "ok"):
    case = CASES.get(app_no)
    if not case:
        return go("/", "Case not found.", "err")

    user = current_user(request)
    status = case["status"]
    current_level = status[8:] if status.startswith("PENDING_") else None
    maker = find_user(case.get("submitted_by"))
    can_officer = has_role(user, "OPS_OFFICER") and status == "NEEDS_REVIEW"
    can_approve = (
        current_level is not None
        and current_level in LEVEL_ROLES
        and has_role(user, *LEVEL_ROLES[current_level])
        and user["id"] != case.get("submitted_by")
    )

    return templates.TemplateResponse(
        request,
        "case.html",
        page_context(request, msg, kind)
        | {
            "case": case,
            "calc": CALC.get(app_no, {}),
            "facility": case["facility"],
            "customer": case["customer"],
            "blockers": blockers(case),
            "current_level": current_level,
            "level_label": LEVEL_LABEL.get(current_level or "", ""),
            "maker": maker,
            "can_submit": can_officer,
            "can_ack": can_officer,
            "can_correct": can_officer,
            "can_approve": can_approve,
            "can_compliance": status == "COMPLIANCE_HOLD" and has_role(user, "COMPLIANCE_OFFICER"),
            "can_officer_reject": can_officer and case["route"].startswith(("AUTO_REJECT", "REJECT_")),
            "can_rerun": status == "DOCS_REQUESTED" and not case["missing_documents"],
            "can_process": has_role(user, "OPS_OFFICER") and status in {"RECEIVED", "PROCESSING", "PROCESSING_FAILED"},
            "done_levels": {a["level"] for a in case["approvals"] if a["decision"] == "APPROVED"},
            "result_pretty": json.dumps(result_json(case), indent=2, ensure_ascii=False),
            "current_url": str(request.url.path),
        },
    )


@app.post("/case/{app_no}/submit")
def submit_case(request: Request, app_no: str):
    case = CASES.get(app_no)
    if not case:
        return go("/", "Case not found.", "err")
    user = current_user(request)
    back = f"/case/{app_no}"

    if not has_role(user, "OPS_OFFICER"):
        return go(back, "Only an Operations Officer can submit a case.", "err")
    if case["status"] != "NEEDS_REVIEW":
        return go(back, "This case is not awaiting officer review.", "err")
    outstanding = blockers(case)
    if outstanding:
        return go(back, f"Submission blocked by {len(outstanding)} item(s).", "err")

    case["submitted_by"] = user["id"]
    case["submitted_at"] = now_hm()
    case["approvals"] = []
    case["sla"] = {"submitted": now_hm(), "due": due_hm(), "state": "ON TRACK"}

    if case["route"].startswith("COMPLIANCE_HOLD"):
        record_status(case, "COMPLIANCE_HOLD", user["name"], "Submitted · compliance clearance required before L1")
        add_audit(case, user, "Submitted — compliance hold", "Watchlist / high-risk country requires Compliance clearance before L1")
        return go(back, "Submitted. Case placed on COMPLIANCE_HOLD for Compliance clearance.", "ok")

    record_status(case, "PENDING_L1", user["name"], "Submitted to L1 · maker cannot approve")
    add_audit(case, user, "Submitted for approval", "Route L1 · maker cannot approve")
    return go(back, "Submitted to L1. You are recorded as maker and cannot approve this case.", "ok")


@app.post("/case/{app_no}/ack/{rule}")
def acknowledge(request: Request, app_no: str, rule: str, comment: str = Form("")):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not has_role(user, "OPS_OFFICER") or case["status"] != "NEEDS_REVIEW":
        return go(back, "Acknowledgement is only available to the reviewing officer.", "err")
    target = next((f for f in case["flags"] if f["rule"] == rule), None)
    if not target or target["severity"] != "MAJOR":
        return go(back, "Only MAJOR flags can be acknowledged.", "err")
    if not comment.strip():
        return go(back, "An acknowledgement comment is required.", "err")

    target["acknowledged"] = True
    target["comment"] = comment.strip()
    target["acknowledged_by"] = user["name"]
    target["acknowledged_at"] = now_hm()
    add_audit(case, user, f"MAJOR acknowledged · {rule}", comment.strip())
    return go(back, f"{rule} acknowledged. The risk points remain on the case.", "ok")


@app.post("/case/{app_no}/correct/{index}")
def correct_field(
    request: Request,
    app_no: str,
    index: int,
    value: str = Form(...),
    reason: str = Form(""),
):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not has_role(user, "OPS_OFFICER") or case["status"] != "NEEDS_REVIEW":
        return go(back, "Corrections are only available to the reviewing officer.", "err")
    try:
        item = case["extractions"][index]
    except IndexError:
        return go(back, "Field not found.", "err")
    if not value.strip():
        return go(back, "A corrected value is required.", "err")

    previous = item["corrected"] or item["value"]
    item["corrected"] = value.strip()
    item["confirmed"] = True
    item["corrected_by"] = user["name"]
    item["corrected_at"] = now_hm()
    item["correction_reason"] = reason.strip()
    add_audit(
        case,
        user,
        f"Field corrected · {item['file']} · {item['field']}",
        f"{previous} → {value.strip()}" + (f" · reason: {reason.strip()}" if reason.strip() else ""),
    )
    return go(back, f"Corrected {item['field']}. Original AI value and reason were retained.", "ok")


@app.post("/case/{app_no}/confirm/{index}")
def confirm_field(request: Request, app_no: str, index: int):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not has_role(user, "OPS_OFFICER") or case["status"] != "NEEDS_REVIEW":
        return go(back, "Confirmation is only available to the reviewing officer.", "err")
    try:
        item = case["extractions"][index]
    except IndexError:
        return go(back, "Field not found.", "err")

    item["confirmed"] = True
    item["confirmed_by"] = user["name"]
    item["confirmed_at"] = now_hm()
    add_audit(case, user, f"Low-confidence field confirmed · {item['file']} · {item['field']}", f"confidence {item['confidence']:.2f}")
    return go(back, f"Confirmed {item['field']}.", "ok")


@app.post("/case/{app_no}/approve")
def approve(request: Request, app_no: str, comment: str = Form("")):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not case["status"].startswith("PENDING_"):
        return go(back, "This case is not awaiting approval.", "err")

    level = case["status"][8:]
    if level not in case["levels"]:
        return go(back, "Approval level mismatch.", "err")
    if user["id"] == case.get("submitted_by"):
        return go(back, "Maker cannot approve their own submission.", "err")
    if not has_role(user, *LEVEL_ROLES.get(level, set())):
        return go(back, f"Your role cannot approve at {level}.", "err")
    if any(a["user_id"] == user["id"] for a in case["approvals"]):
        return go(back, "Segregation of duties: one person may approve only one level of the same case.", "err")

    case["approvals"].append(
        {
            "level": level,
            "decision": "APPROVED",
            "user_id": user["id"],
            "name": user["name"],
            "comment": comment.strip(),
            "time": now_hm(),
        }
    )
    idx = case["levels"].index(level)
    if idx + 1 < len(case["levels"]):
        next_level = case["levels"][idx + 1]
        record_status(case, f"PENDING_{next_level}", user["name"], f"{level} approved · advanced to {next_level}")
        case["sla"] = {"submitted": now_hm(), "due": due_hm(), "state": "ON TRACK"}
        add_audit(case, user, f"{level} approved", comment.strip() or f"Advanced to {next_level}")
        return go(back, f"{level} approved. Case advanced to {next_level}.", "ok")

    record_status(case, "APPROVED", user["name"], f"{level} final approval")
    case["sla"] = {}
    add_audit(case, user, f"{level} approved — case APPROVED", comment.strip() or "Final approval")
    return go(back, "Final approval recorded. Case APPROVED.", "ok")


@app.post("/case/{app_no}/reject")
def reject(request: Request, app_no: str, comment: str = Form(...)):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not case["status"].startswith("PENDING_"):
        return go(back, "This case is not awaiting approval.", "err")

    level = case["status"][8:]
    if user["id"] == case.get("submitted_by"):
        return go(back, "Maker cannot reject their own submission.", "err")
    if not has_role(user, *LEVEL_ROLES.get(level, set())):
        return go(back, f"Your role cannot reject at {level}.", "err")
    if not comment.strip():
        return go(back, "A rejection reason is required.", "err")

    record_status(case, "REJECTED", user["name"], comment.strip())
    case["sla"] = {}
    case["approvals"].append(
        {
            "level": level,
            "decision": "REJECTED",
            "user_id": user["id"],
            "name": user["name"],
            "comment": comment.strip(),
            "time": now_hm(),
        }
    )
    add_audit(case, user, f"{level} rejected", comment.strip())
    return go(back, "Case REJECTED.", "ok")


@app.post("/case/{app_no}/return")
def return_case(request: Request, app_no: str, comment: str = Form(...)):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not case["status"].startswith("PENDING_"):
        return go(back, "This case is not awaiting approval.", "err")

    level = case["status"][8:]
    if user["id"] == case.get("submitted_by"):
        return go(back, "Maker cannot return their own submission.", "err")
    if not has_role(user, *LEVEL_ROLES.get(level, set())):
        return go(back, f"Your role cannot return at {level}.", "err")
    if not comment.strip():
        return go(back, "A return reason is required.", "err")

    record_status(case, "NEEDS_REVIEW", user["name"], comment.strip())
    case["approvals"] = []
    case["submitted_by"] = None
    case["sla"] = {}
    add_audit(case, user, f"{level} returned to officer", comment.strip())
    return go(back, "Returned to the officer. All approvals were reset.", "ok")


@app.post("/case/{app_no}/officer-reject")
def officer_reject(request: Request, app_no: str, comment: str = Form(...)):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not has_role(user, "OPS_OFFICER") or case["status"] != "NEEDS_REVIEW":
        return go(back, "Only the reviewing officer can reject at this stage.", "err")
    if not case["route"].startswith(("AUTO_REJECT", "REJECT_")):
        return go(back, "This case is not recommended for rejection.", "err")
    if not comment.strip():
        return go(back, "A rejection reason is required.", "err")
    record_status(case, "REJECTED", user["name"], comment.strip())
    add_audit(case, user, "Officer confirmed rejection recommendation", comment.strip())
    return go(back, "Case REJECTED.", "ok")


@app.post("/case/{app_no}/rerun")
def rerun_case(request: Request, app_no: str):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not has_role(user, "OPS_OFFICER"):
        return go(back, "Only an Operations Officer can re-run a case.", "err")
    if case["status"] != "DOCS_REQUESTED":
        return go(back, "Only a DOCS_REQUESTED case can be re-run.", "err")
    if case["missing_documents"]:
        return go(back, "Documents are still missing. Add them through Intake first.", "err")
    record_status(case, "PROCESSING", user["name"], "Documents received · re-running agents")
    add_audit(case, user, "Re-run started", "Status PROCESSING")
    return go(back, "Re-run started. Agents are classifying and extracting again.", "ok")


@app.post("/case/{app_no}/processing")
def processing_action(request: Request, app_no: str, action: str = Form(...)):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if not has_role(user, "OPS_OFFICER"):
        return go(back, "Only an Operations Officer can control processing.", "err")

    status = case["status"]
    if action == "start" and status == "RECEIVED":
        record_status(case, "PROCESSING", user["name"], "Agents started")
    elif action == "retry" and status == "PROCESSING_FAILED":
        record_status(case, "PROCESSING", user["name"], "Retry started")
    elif action == "fail" and status == "PROCESSING":
        record_status(case, "PROCESSING_FAILED", user["name"], "Simulated agent failure")
    elif action == "complete" and status == "PROCESSING":
        record_status(case, "NEEDS_REVIEW", user["name"], "Simulated processing complete")
    else:
        return go(back, "That processing action is not valid for the current status.", "err")
    add_audit(case, user, f"Processing control · {action}", f"{status} → {case['status']}")
    return go(back, f"Processing action recorded: {action}.", "ok")


@app.post("/case/{app_no}/compliance")
def compliance(request: Request, app_no: str, action: str = Form(...), comment: str = Form("")):
    case = CASES.get(app_no)
    user = current_user(request)
    back = f"/case/{app_no}"
    if not case:
        return go("/", "Case not found.", "err")
    if case["status"] != "COMPLIANCE_HOLD":
        return go(back, "This case is not on COMPLIANCE_HOLD.", "err")
    if not has_role(user, "COMPLIANCE_OFFICER"):
        return go(back, "Only a Compliance Officer can clear a compliance hold.", "err")

    if action == "clear":
        record_status(case, "PENDING_L1", user["name"], comment.strip() or "Compliance cleared")
        case["sla"] = {"submitted": now_hm(), "due": due_hm(), "state": "ON TRACK"}
        add_audit(case, user, "Compliance cleared", comment.strip() or "No blocking match after review")
        return go(back, "Compliance cleared. Case advanced to L1.", "ok")
    if action == "confirm":
        record_status(case, "REJECTED", user["name"], comment.strip() or "Watchlist match confirmed")
        case["sla"] = {}
        add_audit(case, user, "Compliance confirmed watchlist match — case REJECTED", comment.strip() or "Watchlist match confirmed")
        return go(back, "Watchlist match confirmed. Case REJECTED.", "ok")
    return go(back, "Unknown compliance action.", "err")


@app.get("/backend")
def backend_page(
    request: Request,
    case: str | None = None,
    msg: str | None = None,
    kind: str = "ok",
):
    context = page_context(request, msg, kind)
    context.update(backend_snapshot(case))
    context["extraction"] = LAST_EXTRACTION
    return templates.TemplateResponse(request, "backend.html", context)


@app.post("/backend/extract")
def backend_extract(
    request: Request,
    file: UploadFile = File(...),
    document_type: str = Form("INVOICE"),
):
    data = file.file.read()
    if not data:
        return go("/backend", "Choose a non-empty PDF or image file.", "err")

    try:
        status, payload = backend_link.request_json(
            "POST",
            "/api/v1/extractions",
            timeout=180.0,
            files={
                "file": (
                    file.filename or "upload",
                    data,
                    file.content_type or "application/octet-stream",
                )
            },
            data={"document_type": document_type},
        )
    except backend_link.BackendUnavailable as exc:
        LAST_EXTRACTION.clear()
        return go("/backend", f"Backend unreachable: {exc}", "err")

    LAST_EXTRACTION.clear()
    LAST_EXTRACTION.update(
        {
            "at": now_hm(),
            "filename": file.filename or "upload",
            "document_type": document_type,
        }
    )
    if status == 200 and isinstance(payload, dict):
        LAST_EXTRACTION["ok"] = True
        LAST_EXTRACTION["result"] = payload
        fields = len(payload.get("fields", []))
        return go(
            "/backend",
            f"Extraction succeeded: {fields} field(s) via "
            f"{payload.get('model')} ({payload.get('source')}).",
        )

    message = backend_link.error_message(payload, status)
    LAST_EXTRACTION["ok"] = False
    LAST_EXTRACTION["error"] = message
    return go("/backend", f"Extraction failed: {message[:300]}", "err")


@app.exception_handler(StarletteHTTPException)
async def http_exception(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404:
        return templates.TemplateResponse(request, "404.html", page_context(request), status_code=404)
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


@app.get("/health")
def health():
    return {"status": "ok", "cases": len(CASES), "reference_customers": len(reference.CUSTOMERS)}
