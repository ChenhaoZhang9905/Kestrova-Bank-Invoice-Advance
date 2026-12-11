"""Case-level presentation data that the future engine will compute.

Everything here is deterministic reference material for the UI prototype:
rule catalogue, per-rule check results, party match scores, commodity
weighted prices, invoice breakdowns, required levels and status timelines.
"""

from __future__ import annotations

RULES = [
    {"id": "C01", "group": "Documents", "tier": "MUST", "title": "Required documents present", "effect": "CRITICAL · DOCS_REQUESTED"},
    {"id": "C00", "group": "Documents", "tier": "MUST", "title": "UNKNOWN files ignored", "effect": "MINOR"},
    {"id": "T01", "group": "Parties", "tier": "MUST", "title": "Applicant matches invoice party", "effect": "MAJOR / CRITICAL"},
    {"id": "T02", "group": "Parties", "tier": "SHOULD", "title": "Parties agree across documents", "effect": "MAJOR"},
    {"id": "T03", "group": "Documents", "tier": "MUST", "title": "Application invoice set matches provided", "effect": "CRITICAL · DOCS_REQUESTED"},
    {"id": "T04", "group": "Arithmetic", "tier": "MUST", "title": "Invoice arithmetic within USD 1.00", "effect": "MAJOR"},
    {"id": "T05", "group": "Documents", "tier": "SHOULD", "title": "PO linkage and overrun ≤ 2%", "effect": "CRITICAL / MAJOR"},
    {"id": "T06", "group": "Shipment", "tier": "MUST", "title": "Shipped ≥ 98% of invoiced quantity", "effect": "CRITICAL / MAJOR"},
    {"id": "T07", "group": "Dates", "tier": "MUST", "title": "Date order, invoice age, future dating", "effect": "CRITICAL / MAJOR"},
    {"id": "T08", "group": "Currency", "tier": "SHOULD", "title": "Invoice currency allowed", "effect": "CRITICAL"},
    {"id": "T09", "group": "Goods", "tier": "SHOULD", "title": "Same goods family across documents", "effect": "MAJOR"},
    {"id": "T10", "group": "Country", "tier": "SHOULD", "title": "Country and port risk", "effect": "MEDIUM +10 · HIGH +30 · PROHIBITED auto-reject"},
    {"id": "T11", "group": "Weights", "tier": "SHOULD", "title": "Packing-list weight within 2%", "effect": "MAJOR"},
    {"id": "T12", "group": "Parties", "tier": "SHOULD", "title": "Counterparty approved", "effect": "MAJOR · +15"},
    {"id": "D01", "group": "Duplicate", "tier": "SHOULD", "title": "Exact duplicate in invoice registry", "effect": "CRITICAL · +40"},
    {"id": "D02", "group": "Duplicate", "tier": "SHOULD", "title": "Near duplicate (0.5% / 7 days)", "effect": "MAJOR · +20"},
    {"id": "P01", "group": "Price", "tier": "SHOULD", "title": "Unit price vs benchmark", "effect": "MAJOR · +15 / +30"},
    {"id": "S01", "group": "Screening", "tier": "SHOULD", "title": "Watchlist screening", "effect": "MAJOR · 0 points · compliance hold"},
    {"id": "L01", "group": "Risk", "tier": "SHOULD", "title": "Utilisation after advance ≤ 90%", "effect": "+10"},
]

STATUSES = [
    {"status": "RECEIVED", "meaning": "Application form found; case created under its application number", "next_actor": "Agents", "next": "PROCESSING"},
    {"status": "PROCESSING", "meaning": "Agents are classifying, extracting and checking", "next_actor": "Agents", "next": "NEEDS_REVIEW · PROCESSING_FAILED · DOCS_REQUESTED"},
    {"status": "PROCESSING_FAILED", "meaning": "An agent step failed (timeout, unreadable file, model error)", "next_actor": "Officer (retry)", "next": "PROCESSING"},
    {"status": "NEEDS_REVIEW", "meaning": "Results ready for the maker", "next_actor": "Operations Officer", "next": "DOCS_REQUESTED · PENDING_L1 · COMPLIANCE_HOLD · REJECTED"},
    {"status": "DOCS_REQUESTED", "meaning": "Missing documents or listed invoices requested", "next_actor": "Officer, after docs arrive", "next": "PROCESSING"},
    {"status": "COMPLIANCE_HOLD", "meaning": "Watchlist potential match or high-risk country", "next_actor": "Compliance Officer", "next": "PENDING_L1 · REJECTED"},
    {"status": "PENDING_L1", "meaning": "Waiting on Team Lead (MUST approval level)", "next_actor": "L1 Team Lead", "next": "APPROVED · REJECTED · NEEDS_REVIEW · PENDING_L2"},
    {"status": "PENDING_L2 / PENDING_L3", "meaning": "Waiting on Ops / Credit Manager", "next_actor": "L2 / L3", "next": "Next level · APPROVED · REJECTED · NEEDS_REVIEW"},
    {"status": "APPROVED", "meaning": "Required levels approved", "next_actor": "None (end)", "next": "—"},
    {"status": "REJECTED", "meaning": "Rejected by officer path, approver, compliance or auto-reject", "next_actor": "None (end)", "next": "—"},
]

ROUTES = [
    {"route": "L1", "meaning": "Single-level Team Lead approval", "tier": "MUST"},
    {"route": "L1 -> L2", "meaning": "L1 then Ops Manager", "tier": "SHOULD"},
    {"route": "L1 -> L2 -> L3", "meaning": "Full matrix path", "tier": "SHOULD"},
    {"route": "COMPLIANCE_HOLD -> L1 -> L2 -> L3", "meaning": "Compliance before L1, then matrix", "tier": "SHOULD"},
    {"route": "COMPLIANCE_HOLD -> L1 / COMPLIANCE_HOLD -> L1 -> L2", "meaning": "Hold then shorter path", "tier": "SHOULD"},
    {"route": "DOCS_REQUESTED", "meaning": "Missing required docs or listed invoices", "tier": "MUST when C01/T03 fires"},
    {"route": "AUTO_REJECT_RECOMMENDED", "meaning": "e.g. PROHIBITED country — cannot be waived", "tier": "MUST if triggered"},
    {"route": "REJECT_RECOMMENDED", "meaning": "Nothing financeable (advance 0, docs complete)", "tier": "MUST if triggered"},
]

FOLDER_MAP = {
    "CASE-001": "IA-APP-26-1101",
    "CASE-002": "IA-APP-26-1102",
    "CASE-003": "IA-APP-26-1103",
    "CASE-004": "IA-APP-26-1104",
    "CASE-005": "IA-APP-26-1105",
}

CASE_META = {
    "IA-APP-26-1101": {
        "requested_amount": 35000.0,
        "requested_currency": "USD",
        "requested_tenor": 60,
        "margin": 0.80,
        "limit": 500000,
        "outstanding": 120000,
        "available": 380000,
        "goods_value": 43000.0,
        "freight": 1200.0,
        "tax": 0.0,
        "discount": 0.0,
        "value_used": 44200.0,
        "eligible_base": 44200.0,
        "binding_cap_json": "requested amount",
        "binding_reason": "Requested 35,000 is below eligible × margin (35,360) and available limit (380,000).",
        "compliance_required": False,
        "levels_detail": [
            {"level": "L1", "role": "Team Lead", "required": True, "reason": "Always required"},
            {"level": "L2", "role": "Ops Manager", "required": False, "reason": "Advance ≤ 100,000 and band LOW"},
            {"level": "L3", "role": "Credit Manager", "required": False, "reason": "Advance ≤ 300,000 and band LOW"},
        ],
        "sla": {"submitted": "10:42", "due": "14:42", "state": "ON TRACK"},
        "invoices": {
            "GF-INV-5521": {
                "goods_value": 43000.0, "freight": 1200.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 44200.0, "recomputed_total": 44200.0,
                "fx_rate": 1.0, "eligible_base_usd": 44200.0,
                "payment_terms_days": 60, "due_date": "2027-01-01",
                "transport_list": [{"doc_no": "BL-BRV-778120", "date": "2026-11-05", "quantity": "100,000 KG"}],
            }
        },
        "parties": [
            {"name": "Sunfield Agro Supplies Ltd", "role": "Applicant · invoice buyer", "compared_to": "Customer CUST-1001", "score": 1.00, "result": "PASS", "rule": "T01"},
            {"name": "Greenleaf Fertilisers Co.", "role": "Invoice seller", "compared_to": "Approved counterparty", "score": 1.00, "result": "PASS", "rule": "T12"},
            {"name": "Greenleaf Fertilisers Company", "role": "Bill of lading shipper", "compared_to": "Invoice seller", "score": 1.00, "result": "PASS", "rule": "T02"},
            {"name": "Greenleaf Fertilisers Co.", "role": "Seller", "compared_to": "Watchlist (4 entries)", "score": 0.31, "result": "CLEAR", "rule": "S01"},
        ],
        "commodities": [
            {"code": "FERT-UREA", "description": "Urea fertiliser (granular)", "quantity": "100 MT", "weighted_price": 430.00, "benchmark": 420.00, "deviation": 2.4, "result": "PASS"},
        ],
        "checks": {"T11": ("N/A", "No packing list required or provided", 0)},
        "timeline": [
            {"time": "10:41", "status": "RECEIVED", "actor": "Agents", "note": "Application IA-APP-26-1101 identified"},
            {"time": "10:41", "status": "PROCESSING", "actor": "Agents", "note": "Classify · extract · check"},
            {"time": "10:42", "status": "NEEDS_REVIEW", "actor": "Agents", "note": "0 flags · route L1"},
            {"time": "10:42", "status": "PENDING_L1", "actor": "Aisha Rahman", "note": "Submitted · maker cannot approve"},
        ],
    },
    "IA-APP-26-1102": {
        "requested_amount": 190000.0,
        "requested_currency": "USD",
        "requested_tenor": 90,
        "margin": 0.85,
        "limit": 300000,
        "outstanding": 40000,
        "available": 260000,
        "goods_value": 214460.0,
        "freight": 500.0,
        "tax": 0.0,
        "discount": 0.0,
        "value_used": 214960.0,
        "eligible_base": 214460.0,
        "binding_cap_json": "eligible × margin",
        "binding_reason": "Eligible × margin (174,003.50) is below requested (190,000) and available limit (260,000).",
        "compliance_required": False,
        "levels_detail": [
            {"level": "L1", "role": "Team Lead", "required": True, "reason": "Always required"},
            {"level": "L2", "role": "Ops Manager", "required": False, "reason": "Matrix would require (advance > 100,000) but MUST acceptance fixes route at L1", "matrix": True},
            {"level": "L3", "role": "Credit Manager", "required": False, "reason": "Advance ≤ 300,000 and band LOW"},
        ],
        "sla": {},
        "invoices": {
            "NT-24017": {
                "goods_value": 62000.0, "freight": 0.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 62000.0, "recomputed_total": 62000.0,
                "fx_rate": 1.08, "eligible_base_usd": 66960.0,
                "payment_terms_days": 90, "due_date": "2027-01-26",
                "transport_list": [{"doc_no": "BL-ALD-55012", "date": "2026-11-02", "quantity": "20,000 KG"}],
            },
            "NT-24018": {
                "goods_value": 49500.0, "freight": 500.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 50000.0, "recomputed_total": 50000.0,
                "fx_rate": 1.0, "eligible_base_usd": 50000.0,
                "payment_terms_days": 60, "due_date": "2027-01-02",
                "transport_list": [{"doc_no": "BL-ALD-55087", "date": "2026-11-04", "quantity": "15,000 KG"}],
            },
            "NT-24019": {
                "goods_value": 97500.0, "freight": 0.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 97500.0, "recomputed_total": 97500.0,
                "fx_rate": 1.0, "eligible_base_usd": 97500.0,
                "payment_terms_days": 90, "due_date": "2027-02-04",
                "transport_list": [
                    {"doc_no": "DN-NT-9031", "date": "2026-11-07", "quantity": "18,000 KG"},
                    {"doc_no": "DN-NT-9044", "date": "2026-11-08", "quantity": "9,000 KG"},
                ],
            },
        },
        "parties": [
            {"name": "Northgate Textiles Ltd", "role": "Applicant · invoice seller", "compared_to": "Customer CUST-1003", "score": 1.00, "result": "PASS", "rule": "T01"},
            {"name": "Marlowe Apparel Co.", "role": "Invoice buyer", "compared_to": "Approved counterparty", "score": 1.00, "result": "PASS", "rule": "T12"},
            {"name": "Riverside Garments Ltd", "role": "Invoice buyer", "compared_to": "Approved counterparty", "score": 1.00, "result": "PASS", "rule": "T12"},
            {"name": "Northgate Textiles Ltd", "role": "Seller", "compared_to": "Watchlist (4 entries)", "score": 0.22, "result": "CLEAR", "rule": "S01"},
        ],
        "commodities": [
            {"code": "COTTON-YARN", "description": "Cotton yarn", "quantity": "65,000 KG", "weighted_price": 3.215, "benchmark": 3.20, "deviation": 0.5, "result": "PASS"},
        ],
        "checks": {
            "T06": ("FAIL", "NT-24019 shipped 27,000 of 30,000 KG (90.0%); prorated per WE-002", 10),
            "C00": ("WARN", "doc_10.pdf classified UNKNOWN (marketing flyer); ignored", 0),
            "T11": ("N/A", "No packing list required for CUST-1003", 0),
        },
        "timeline": [
            {"time": "10:38", "status": "RECEIVED", "actor": "Agents", "note": "Application IA-APP-26-1102 identified"},
            {"time": "10:38", "status": "PROCESSING", "actor": "Agents", "note": "10 files · 1 UNKNOWN"},
            {"time": "10:39", "status": "NEEDS_REVIEW", "actor": "Agents", "note": "T06 MAJOR · route L1"},
        ],
    },
    "IA-APP-26-1103": {
        "requested_amount": 170000.0,
        "requested_currency": "USD",
        "requested_tenor": 120,
        "margin": 0.80,
        "limit": 500000,
        "outstanding": 120000,
        "available": 380000,
        "goods_value": 219500.0,
        "freight": 0.0,
        "tax": 0.0,
        "discount": 0.0,
        "value_used": 219500.0,
        "eligible_base": 219500.0,
        "binding_cap_json": "eligible × margin",
        "binding_reason": "Eligible × margin (126,400) is below requested (170,000) and available limit (380,000).",
        "compliance_required": False,
        "levels_detail": [
            {"level": "L1", "role": "Team Lead", "required": True, "reason": "Always required"},
            {"level": "L2", "role": "Ops Manager", "required": True, "reason": "Advance > 100,000 and band HIGH"},
            {"level": "L3", "role": "Credit Manager", "required": True, "reason": "Band HIGH"},
        ],
        "sla": {},
        "invoices": {
            "INV 2026/0042": {
                "goods_value": 61500.0, "freight": 0.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 61500.0, "recomputed_total": 61500.0,
                "fx_rate": 1.0, "eligible_base_usd": 61500.0,
                "payment_terms_days": 60, "due_date": "2026-11-13",
                "transport_list": [{"doc_no": "BL-BRV-771904", "date": "2026-09-18", "quantity": "150,000 KG"}],
            },
            "TG-7781": {
                "goods_value": 158000.0, "freight": 0.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 158000.0, "recomputed_total": 158000.0,
                "fx_rate": 1.0, "eligible_base_usd": 158000.0,
                "payment_terms_days": 90, "due_date": "2027-02-08",
                "transport_list": [{"doc_no": "BL-CAS-20211", "date": "2026-11-12", "quantity": "400,000 KG"}],
            },
        },
        "parties": [
            {"name": "Sunfield Agro Supplies Ltd", "role": "Applicant · invoice buyer", "compared_to": "Customer CUST-1001", "score": 1.00, "result": "PASS", "rule": "T01"},
            {"name": "Greenleaf Fertilisers Co.", "role": "Invoice seller", "compared_to": "Approved counterparty", "score": 1.00, "result": "PASS", "rule": "T12"},
            {"name": "Tidewater Grain Traders Ltd", "role": "Invoice seller", "compared_to": "Approved counterparty", "score": 1.00, "result": "PASS", "rule": "T12"},
            {"name": "Greenleaf Fertilisers Co.", "role": "Seller", "compared_to": "Watchlist (4 entries)", "score": 0.31, "result": "CLEAR", "rule": "S01"},
        ],
        "commodities": [
            {"code": "FERT-UREA", "description": "Urea fertiliser (granular)", "quantity": "150 MT", "weighted_price": 410.00, "benchmark": 420.00, "deviation": -2.4, "result": "PASS"},
            {"code": "GRAIN-WHEAT", "description": "Milling wheat", "quantity": "400 MT", "weighted_price": 395.00, "benchmark": 280.00, "deviation": 41.1, "result": "WARN"},
        ],
        "checks": {
            "D01": ("FAIL", "INV 2026/0042 exactly matches registry entry financed in IA-2026-0815", 40),
            "T10": ("FAIL", "Cassmere (MEDIUM) on wheat invoice, PO and bill of lading", 10),
            "P01": ("FAIL", "Wheat 395.00/MT vs 280.00 benchmark (+41.1%)", 15),
            "T11": ("N/A", "No packing list required for CUST-1001", 0),
        },
        "timeline": [
            {"time": "10:35", "status": "RECEIVED", "actor": "Agents", "note": "Application IA-APP-26-1103 identified"},
            {"time": "10:35", "status": "PROCESSING", "actor": "Agents", "note": "7 files · 0 UNKNOWN"},
            {"time": "10:36", "status": "NEEDS_REVIEW", "actor": "Agents", "note": "D01 CRITICAL · route L1 → L2 → L3"},
        ],
    },
    "IA-APP-26-1104": {
        "requested_amount": 60000.0,
        "requested_currency": "USD",
        "requested_tenor": 90,
        "margin": 0.75,
        "limit": 1000000,
        "outstanding": 650000,
        "available": 350000,
        "goods_value": 76000.0,
        "freight": 2500.0,
        "tax": 0.0,
        "discount": 0.0,
        "value_used": 78500.0,
        "eligible_base": 78500.0,
        "binding_cap_json": "eligible × margin",
        "binding_reason": "Eligible × margin (58,875) is below requested (60,000) and available limit (350,000).",
        "compliance_required": True,
        "levels_detail": [
            {"level": "Compliance", "role": "Compliance Officer", "required": True, "reason": "Watchlist strong match and HIGH-risk country"},
            {"level": "L1", "role": "Team Lead", "required": True, "reason": "Always required"},
            {"level": "L2", "role": "Ops Manager", "required": True, "reason": "Band HIGH"},
            {"level": "L3", "role": "Credit Manager", "required": True, "reason": "Band HIGH"},
        ],
        "sla": {},
        "invoices": {
            "OMT-2210": {
                "goods_value": 76000.0, "freight": 2500.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 78500.0, "recomputed_total": 78500.0,
                "fx_rate": 1.0, "eligible_base_usd": 78500.0,
                "payment_terms_days": 60, "due_date": "2027-01-11",
                "transport_list": [{"doc_no": "BL-VEL-30877", "date": "2026-11-14", "quantity": "12,950 KG"}],
            }
        },
        "parties": [
            {"name": "Bluecrest Marine Parts Co.", "role": "Applicant · invoice buyer", "compared_to": "Customer CUST-1002", "score": 1.00, "result": "PASS", "rule": "T01"},
            {"name": "Ostrana Maritime Trading LLC", "role": "Invoice seller", "compared_to": "Approved counterparty list", "score": 0.00, "result": "FAIL", "rule": "T12"},
            {"name": "Ostrana Maritime Trading LLC", "role": "Seller / shipper", "compared_to": "Watchlist WL-001", "score": 1.00, "result": "STRONG MATCH", "rule": "S01"},
            {"name": "Veldra Bay", "role": "Port of loading", "compared_to": "Country risk — Veldra", "score": None, "result": "HIGH", "rule": "T10"},
        ],
        "commodities": [
            {"code": "MARINE-PUMP", "description": "Marine centrifugal pump", "quantity": "40 UNIT", "weighted_price": 1900.00, "benchmark": 1850.00, "deviation": 2.7, "result": "PASS"},
        ],
        "checks": {
            "S01": ("FAIL", "Ostrana = WL-001 strong match (1.00); compliance hold required", 0),
            "T10": ("FAIL", "Veldra (HIGH) on invoice, PO and BOL; Veldra Bay loading port", 30),
            "T11": ("FAIL", "Packing list 12,400 kg vs transport 12,950 kg (4.25% > 2%)", 10),
            "T12": ("FAIL", "Ostrana not on Bluecrest approved counterparty list", 15),
        },
        "timeline": [
            {"time": "10:32", "status": "RECEIVED", "actor": "Agents", "note": "Application IA-APP-26-1104 identified"},
            {"time": "10:32", "status": "PROCESSING", "actor": "Agents", "note": "5 files · screening run"},
            {"time": "10:33", "status": "NEEDS_REVIEW", "actor": "Agents", "note": "S01 hit · route COMPLIANCE_HOLD → L1 → L2 → L3"},
        ],
    },
    "IA-APP-26-1105": {
        "requested_amount": 40000.0,
        "requested_currency": "USD",
        "requested_tenor": 90,
        "margin": 0.80,
        "limit": 250000,
        "outstanding": 20000,
        "available": 230000,
        "goods_value": 30250.0,
        "freight": 0.0,
        "tax": 0.0,
        "discount": 0.0,
        "value_used": 30250.0,
        "eligible_base": 30250.0,
        "binding_cap_json": "n/a",
        "binding_reason": "No eligible value — missing transport document and PE-3302.",
        "compliance_required": False,
        "levels_detail": [],
        "sla": {},
        "invoices": {
            "PE-3301": {
                "goods_value": 30250.0, "freight": 0.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 32050.0, "recomputed_total": 30250.0,
                "fx_rate": 1.0, "eligible_base_usd": 30250.0,
                "payment_terms_days": 60, "due_date": "2026-12-31",
                "transport_list": [],
            },
            "PE-3302": {
                "goods_value": 0.0, "freight": 0.0, "tax": 0.0, "discount": 0.0,
                "stated_total": 0.0, "recomputed_total": 0.0,
                "fx_rate": 1.0, "eligible_base_usd": 0.0,
                "payment_terms_days": None, "due_date": "—",
                "transport_list": [],
            },
        },
        "parties": [
            {"name": "Pinecrest Electronics Ltd", "role": "Applicant · invoice buyer", "compared_to": "Customer CUST-1004", "score": 1.00, "result": "PASS", "rule": "T01"},
            {"name": "Zentra Circuit Works Ltd", "role": "Invoice seller", "compared_to": "Approved counterparty", "score": 1.00, "result": "PASS", "rule": "T12"},
            {"name": "Zentra Circuit Works Ltd", "role": "Seller", "compared_to": "Watchlist (4 entries)", "score": 0.18, "result": "CLEAR", "rule": "S01"},
        ],
        "commodities": [
            {"code": "ELEC-PCB", "description": "Printed circuit board assembly", "quantity": "2,500 UNIT", "weighted_price": 12.10, "benchmark": 12.50, "deviation": -3.2, "result": "PASS"},
        ],
        "checks": {
            "C01": ("FAIL", "Required TRANSPORT_DOCUMENT missing", 0),
            "T03": ("FAIL", "Application lists PE-3302; no invoice with that number was provided", 0),
            "T04": ("FAIL", "Line sum 30,250.00 vs stated total 32,050.00; value used 30,250.00", 10),
            "T06": ("FAIL", "No transport document — no shipped quantity to compare", 0),
            "T02": ("N/A", "Transport missing; only invoice and PO parties compared", 0),
            "T11": ("N/A", "No packing list required for CUST-1004", 0),
        },
        "timeline": [
            {"time": "10:29", "status": "RECEIVED", "actor": "Agents", "note": "Application IA-APP-26-1105 identified"},
            {"time": "10:29", "status": "PROCESSING", "actor": "Agents", "note": "3 files · OCR confidence 0.74"},
            {"time": "10:30", "status": "DOCS_REQUESTED", "actor": "Agents", "note": "Missing PE-3302 and TRANSPORT_DOCUMENT"},
        ],
    },
}


def build_checks(app_no: str) -> list[dict]:
    overrides = CASE_META.get(app_no, {}).get("checks", {})
    rows = []
    for rule in RULES:
        override = overrides.get(rule["id"])
        if override:
            result, detail, points = override
        else:
            result, detail, points = "PASS", "Passed", 0
        rows.append(
            {
                **rule,
                "result": result,
                "detail": detail,
                "points": points,
            }
        )
    return rows


def enrich(case: dict) -> None:
    """Merge presentation metadata into a seeded case in place."""
    app_no = case["application_no"]
    meta = CASE_META.get(app_no, {})
    for key, value in meta.items():
        if key != "invoices":
            case[key] = value

    for invoice in case.get("invoices", []):
        invoice.update(meta.get("invoices", {}).get(invoice["invoice_no"], {}))

    case["checks"] = build_checks(app_no)
    case.setdefault("parties", [])
    case.setdefault("commodities", [])
    case.setdefault("levels_detail", [])
    case.setdefault("timeline", [])
    case.setdefault("sla", {})
    case["route_json"] = case["route"].replace(" → ", " -> ")
    case["requested_amount_usd"] = case.get("requested_amount", 0)
    case["binding_cap_json"] = case.get("binding_cap_json", case.get("binding_cap", ""))
