"""Case read model for the first backend slice.

The repository is deliberately an interface, backed by the same seeded cases
as the UI today.  Replacing it with RDS/PostgreSQL queries later should not
change the API layer.
"""

from __future__ import annotations

from app.case_meta import enrich
from app.demo_data import seed


class CaseRepository:
    def __init__(self) -> None:
        self._cases: dict[str, dict] = {}
        for application_no, case in seed().items():
            enrich(case)
            self._cases[application_no] = case

    def list_cases(
        self,
        *,
        status: str | None = None,
        route: str | None = None,
        q: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[dict], int]:
        items = list(self._cases.values())

        if status:
            wanted = status.upper()
            items = [c for c in items if c["status"].upper() == wanted]
        if route:
            needle = route.upper().replace("→", "->").strip()
            items = [
                c
                for c in items
                if needle in c.get("route_json", c["route"]).upper().replace("→", "->")
            ]
        if q:
            needle = q.lower().strip()
            items = [
                c
                for c in items
                if needle
                in " ".join(
                    str(c.get(key, ""))
                    for key in ("application_no", "applicant", "customer_name", "folder")
                ).lower()
            ]

        items.sort(key=lambda c: c["application_no"])
        total = len(items)
        return items[offset : offset + limit], total

    def get(self, application_no: str) -> dict | None:
        return self._cases.get(application_no)

    def result_payload(self, application_no: str) -> dict | None:
        case = self.get(application_no)
        if case is None:
            return None
        maturity = case.get("maturity")
        return {
            "application_no": case["application_no"],
            "case_status": case["status"],
            "route": case.get("route_json", case["route"]).replace(" → ", " -> "),
            "advance_usd": case.get("advance"),
            "advance_before_rounding_usd": case.get("advance_unrounded"),
            "binding_cap": case.get("binding_cap_json", case.get("binding_cap")),
            "eligible_value_usd": case.get("eligible"),
            "tenor_days": case.get("tenor"),
            "maturity_date": None if maturity in {None, "—", ""} else maturity,
            "risk_score": case.get("risk_score"),
            "risk_band": case.get("risk_band"),
            "levels": case.get("levels", []),
            "flags": [
                {
                    "rule": flag.get("rule"),
                    "severity": flag.get("severity"),
                    "points": flag.get("points"),
                }
                for flag in case.get("flags", [])
            ],
        }
