"""Load runtime reference data from the starter kit.

The FRS requires master-data values to come from reference_data/*.json at
runtime, not from hardcoded constants. The UI reads the same files.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KIT_DIR = ROOT / "case&rule"
REF_DIR = KIT_DIR / "reference_data"
CASES_DIR = KIT_DIR / "cases"


def _load(name: str, default):
    path = REF_DIR / name
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


CUSTOMERS = _load("customers.json", [])
CUSTOMER_BY_ID = {c["customer_id"]: c for c in CUSTOMERS}
PRODUCT_POLICY = _load("product_policy.json", {})
APPROVAL_MATRIX = _load("approval_matrix.json", {})
FX_RATES = _load("fx_rates.json", {})
COUNTRY_RISK = _load("country_risk.json", {})
WATCHLIST = _load("watchlist.json", [])
PRICE_BENCHMARKS = _load("price_benchmarks.json", [])
INVOICE_REGISTRY = _load("invoice_registry.json", [])
USERS_REF = _load("users.json", [])

REFERENCE = {
    "customers": CUSTOMERS,
    "product_policy": PRODUCT_POLICY,
    "approval_matrix": APPROVAL_MATRIX,
    "fx_rates": FX_RATES,
    "country_risk": COUNTRY_RISK,
    "watchlist": WATCHLIST,
    "price_benchmarks": PRICE_BENCHMARKS,
    "invoice_registry": INVOICE_REGISTRY,
    "users": USERS_REF,
}


def required_documents(transaction_type: str, customer_id: str) -> list[str]:
    required = list(PRODUCT_POLICY.get("required_documents", {}).get(transaction_type, []))
    customer = CUSTOMER_BY_ID.get(customer_id, {})
    if customer.get("requires_packing_list") and "PACKING_LIST" not in required:
        required.append("PACKING_LIST")
    return required
