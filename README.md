# Kestrova Bank — Agentic Invoice Advance Desk

A complete, clickable UI for the Agentic Invoice Advance Desk described in
FRS-IA-HACK-001 v1.4. FastAPI + Jinja2, server-rendered, with seeded case state
and role-based maker–checker controls. The UI covers the full operating model —
intake, extraction evidence, deterministic checks, calculations, officer review,
compliance, L1/L2/L3 approvals, results JSON and governance — so a real
classification/extraction/calculation engine can replace the seeded data layer
without changing the screens.

Every figure mirrors the FRS worked examples (WE-001/WE-002) and the
hand-verified deterministic calculations. Figures are not produced by an LLM at
runtime; the prototype model is documented in `ASSUMPTIONS.md`.

## Run

```bash
# from the project root
.venv/Scripts/python.exe run.py
```

Open <http://127.0.0.1:8000>.

Windows PowerShell equivalent:

```powershell
.\.venv\Scripts\python.exe run.py
```

State is in memory. Restart the server to reset the seeded cases.

## Screens

| Route | Purpose |
|---|---|
| `/` | Case desk: six live stats, filter tabs (all / needs review / pending / compliance / docs / processing / closed), search, **My work**, attention list, recent intake |
| `/intake` | FR-IN-01…05 intake rules, folder scan, document upload, processing queue with progress, retry and scan history |
| `/case/{app_no}` | Full §7.13 case file: summary, documents, extraction, 19 checks, invoices, screening, risk, decision, audit and results output |
| `/results` | Results browser, inline JSON, single-file download and `results.zip` |
| `/policy` | Rule catalogue, approval matrix, risk bands/points, product policy, customers, country risk, FX, watchlist, benchmarks, invoice registry, statuses and routes |
| `/assumptions` | The material interpretation decisions (A-01…A-14) rendered as a document |
| `/health` | Liveness probe |

## What to try (maker–checker)

Use **Acting as** in the top bar to switch roles. The switcher is a demo
control, not authentication.

| Acting as | Case | Action |
|---|---|---|
| Aisha Rahman · OPS_OFFICER | IA-APP-26-1102 | Acknowledge T06 (partial shipment), then **Submit for approval** → PENDING_L1 |
| Aisha Rahman · OPS_OFFICER | IA-APP-26-1103 | **Submit** is blocked by D01 CRITICAL (invoice already financed) |
| Aisha Rahman · OPS_OFFICER | IA-APP-26-1104 | Acknowledge S01 / T10 / T11 / T12, then submit → COMPLIANCE_HOLD |
| Chen Wei · COMPLIANCE_OFFICER | IA-APP-26-1104 | **Clear hold → L1** |
| Dana Kowalski · TEAM_LEAD | IA-APP-26-1101 | **Approve at L1** → APPROVED |
| Aisha Rahman · OPS_OFFICER | IA-APP-26-1101 | Try to approve → “Maker cannot approve” |
| — | IA-APP-26-1105 | DOCS_REQUESTED: missing PE-3302 and transport document |
| Any OPS_OFFICER | `/intake` | Scan the case folder, retry the failed demo job, or upload a document |

Each case view contains:

- application summary, recommended advance (rounded and unrounded), binding cap,
  eligible value, tenor, maturity, utilisation, risk score/band and route
- required-document checklist and document classification (UNKNOWN ignored and
  audited)
- extracted fields with value, confidence, page and source evidence
- CRITICAL / MAJOR / MINOR flags with points and rule links; MAJOR
  acknowledgment with comment
- low-confidence field confirmation and officer corrections with a reason
- per-invoice value used, FX, shipped/invoiced ratio, eligible value and
  transport references
- party/port screening, commodity weighted pricing, risk contributions
- approval trail, maker identity, SLA and full audit timeline
- live results JSON and download links

## Seeded cases

| Case | Advance | Risk | Initial status | What it demonstrates |
|---|---:|---|---|---|
| IA-APP-26-1101 | 35,000 | LOW 0 | PENDING_L1 | Clean L1 case; maker cannot approve |
| IA-APP-26-1102 | 174,000 | LOW 10 | NEEDS_REVIEW | Multi-invoice FX, 90% shipment → T06 MAJOR, L1 override |
| IA-APP-26-1103 | 126,400 | HIGH 65 | NEEDS_REVIEW | Exact duplicate D01, price deviation P01 → L1→L2→L3 |
| IA-APP-26-1104 | 58,800 | HIGH 55 | NEEDS_REVIEW | Watchlist S01, HIGH country T10, weight T11, counterparty T12 → compliance hold |
| IA-APP-26-1105 | 0 | LOW 10 | DOCS_REQUESTED | Missing invoice + transport doc; OCR low confidence; T04 arithmetic error |

Application numbers are `IA-APP-26-1101` … `IA-APP-26-1105`; folders remain
`CASE-001` … `CASE-005` under `case&rule/cases/`.

## Workflow represented

Statuses: `RECEIVED`, `PROCESSING`, `PROCESSING_FAILED`, `NEEDS_REVIEW`,
`DOCS_REQUESTED`, `COMPLIANCE_HOLD`, `PENDING_L1`, `PENDING_L2`, `PENDING_L3`,
`APPROVED`, `REJECTED`.

Routes: `L1`, `L1 -> L2`, `L1 -> L2 -> L3`, `COMPLIANCE_HOLD -> …`,
`DOCS_REQUESTED`, and reject recommendations. L1 is always required; L2 is
triggered by advance > 100,000 or risk band MEDIUM/HIGH; L3 by advance >
300,000, risk band HIGH or a waiver. Compliance acts before L1 for watchlist
matches and HIGH-risk countries. The maker cannot approve, and one person may
approve only one level. Return resets approvals and sends the case to
`NEEDS_REVIEW`.

## Intake model

Runtime reference data comes from `case&rule/reference_data/*.json` — customer
limits, margins, FX, tolerances, risk weights, watchlist, benchmarks and invoice
registry — via `app/reference.py`. Customer folders under `case&rule/cases/` are
scanned and mapped to applications. Required documents combine product policy
with the customer packing-list flag. The upload panel is only enabled for
`NEEDS_REVIEW` and `DOCS_REQUESTED`; locked cases refuse new intake under
FR-IN-03.

## Results JSON

`/results` and `/results.zip` emit the FRS minimum fields:

`application_no`, `route`, `advance_usd`, `advance_before_rounding_usd`,
`binding_cap`, `eligible_value_usd`, `tenor_days`, `maturity_date`,
`risk_score`, `risk_band`, `levels`, `flags`, plus the live workflow
`case_status`.

## Backend API (FastAPI)

The API service runs beside the UI prototype, on port 8001:

```bash
.venv/Scripts/python.exe run_backend.py
```

Open `http://127.0.0.1:8001/docs` for the generated OpenAPI page.
Every endpoint's logic, necessity and failure behaviour is documented in
[`后端接口说明.md`](后端接口说明.md).

Implemented in this first slice:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | liveness + configuration status (no secrets) |
| GET | `/api/v1/readiness` | 503 when the model key is missing |
| GET | `/api/v1/models` | models visible to the workspace key |
| GET | `/api/v1/cases` | filter by status/route/q, paginate |
| GET | `/api/v1/cases/{application_no}` | full case read model |
| GET | `/api/v1/cases/{application_no}/results` | FRS result JSON |
| GET | `/api/v1/policy` | runtime reference data |
| POST | `/api/v1/extractions` | upload PDF/image, return extracted fields |
| POST | `/api/v1/extractions/text` | extract from supplied text |

Extraction uses Alibaba Cloud Model Studio:

- PDFs with a text layer → `qwen-plus` with the document schema.
- Scanned PDFs and images → Qwen-OCR key-information extraction →
  `qwen3-vl-plus` fallback.
- `.env` is read at startup; the console names `APIKey`, `workspaceID` and
  `region` are accepted and normalised to `cn-beijing`.
- DocMind and OSS adapters are the next step; cases and policy still come from
  the seeded read model.

Example:

```bash
curl -X POST http://127.0.0.1:8001/api/v1/extractions \
  -F document_type=INVOICE \
  -F 'file=@case&rule/cases/CASE-001/doc_02.pdf;type=application/pdf'
```

The application has no per-user authentication; the role switcher is a demo
control. An optional shared HTTP Basic auth gate can protect a public
deployment. Keep port 8001 on localhost; add OIDC/RAM auth, RDS, and the
queue/approval graph before exposing it beyond the demo environment.

### UI ↔ API trial connection

The UI exposes `/backend` (sidebar: **Backend API**). The page is rendered by
the UI server but reads the FastAPI service over HTTP:

- health, readiness and model configuration
- the live case list from `GET /api/v1/cases`
- FRS result JSON for a selected case
- a file-upload form that forwards to `POST /api/v1/extractions` and renders
  fields, confidence, page and warnings

Set `BACKEND_BASE_URL` (default `http://127.0.0.1:8001`) to point the UI at
another backend instance. The case-desk, intake and approval screens still use
the seeded in-memory workflow; `/backend` is the integration-facing slice.

## Cloud deployment (Windows ECS)

`deploy/remote_deploy.py` deploys the bundle to an existing Windows ECS
instance through ECS Cloud Assistant. It reads the local `.env` to provision
the remote `.env` (model key, workspace ID, Basic auth) and never puts secrets
in the code bundle.

Required environment variables:

| Variable | Purpose |
|---|---|
| `ALIYUN_ACCESS_KEY_ID`, `ALIYUN_ACCESS_KEY_SECRET` | RAM user allowed to use Cloud Assistant, `SendFile`, `RunCommand` and the security group |
| `KESTROVA_INSTANCE_ID` | target ECS instance |
| `KESTROVA_SECURITY_GROUP_ID` | security group that should allow TCP 8000 |
| `KESTROVA_PUBLIC_IP` | public address used for verification and the printed URL |
| `KESTROVA_REGION` (optional) | defaults to `cn-hangzhou` |
| `KESTROVA_UI_PORT` (optional) | defaults to `8000` |
| `KESTROVA_BASIC_USER`, `KESTROVA_BASIC_PASSWORD` (optional) | Basic auth; a password is generated when omitted |

The script:

1. builds `dist/kestrova-deploy.zip` (code and reference data, no `.env`);
2. ensures Cloud Assistant is running and creates `C:\kestrova`;
3. sends `.env` as a separate file, then the zip in 20 KB chunks;
4. reassembles and verifies SHA-256, extracts, and runs `deploy/install.ps1`;
5. opens TCP 8000 and verifies `/health` (200), `/` without credentials (401),
   and `/` with Basic auth (200).

`install.ps1` installs Python 3.11 if missing, installs `requirements.txt`
from the Aliyun pip mirror, locks down `.env` with `icacls`, registers the
`KestrovaUI` and `KestrovaBackend` startup tasks, and opens the Windows
firewall. The Basic auth password is printed once and stored only in the
instance `.env`.

This remains a demo: HTTP rather than HTTPS, shared Basic auth, in-memory
state, and the backend API bound to `127.0.0.1:8001`. Rotate the RAM
AccessKey after deployment.

## Structure

```
app/
  main.py             UI routes, in-memory state, role checks, actions
  demo_data.py        seeded cases and §7.13 contents
  case_meta.py        rule catalogue, routes, per-case metadata, checks
  reference.py        runtime reference-data loader
  backend_link.py     UI → FastAPI HTTP client for the integration page
  templates/          base, dashboard, intake, case, results, policy, backend, assumptions, 404
  static/styles.css   visual system
backend/
  main.py             FastAPI app + lifespan
  config.py           .env loading, alias and region normalisation
  api/v1.py           /api/v1 routes
  aliyun.py           Qwen text/vision/OCR clients
  extraction.py       PDF/image orchestration
  prompts.py          field schemas + extraction prompts
  repository.py       seeded case read model
  schemas.py          Pydantic response models
case&rule/            starter kit: cases, reference_data, schemas
ASSUMPTIONS.md        interpretation decisions
run.py                UI entry point (port 8000)
run_backend.py        API entry point (port 8001)
```

## Next step

Replace `app/demo_data.py` with the real pipeline:

1. ingest + content-based classification of the case folder
2. PDF text / PNG OCR extraction into `ExtractionRecord` via Alibaba Cloud Model Studio (Qwen-OCR / Qwen-VL) and Document Mind — see `设计规划.md` §7.5
3. deterministic C01, T01–T12, D01/D02, P01, S01 and advance/tenor/risk/route
4. persist results to `results/<application_no>.json`

The routes and templates already cover the officer/approver workflow, so the
engine can replace the data layer without UI changes.
