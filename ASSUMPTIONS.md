# ASSUMPTIONS

- Project: Kestrova Bank — Agentic Invoice Advance Desk
- FRS: FRS-IA-HACK-001 v1.4 (11 Dec 2026)
- Build date: 11 Dec 2026
- Author: Chenhao Zhang

This file records every material interpretation used by the prototype. Where
the FRS prose and a worked example disagree, the worked example has been
treated as the acceptance target because section 10 makes WE-001 and WE-002
normative.

## A-01 — Freight is included in the eligible base

**Conflict.** FR-ADV-02 says the eligible base is the goods line subtotal only
and that freight, tax and discount must be excluded. WE-001, WE-002 and WE-003
instead use the invoice stated total, which includes freight.

**Decision.** The prototype follows the worked examples: the per-invoice base
is the value used after T04 (goods + freight + tax − discount), converted to
USD. This is the only way to reproduce the required acceptance figures:

| Case | Worked-example eligible value | Goods-only alternative |
|---|---:|---:|
| CASE-001 | 44,200.00 | 43,000.00 |
| CASE-002 | 204,710.00 | 204,210.00 |
| CASE-004 | 78,500.00 | 76,000.00 |

CASE-001 and CASE-002 are MUST acceptance cases, so the worked examples win.
A production clarification should confirm whether freight is financeable.

## A-02 — T06 partial shipment: prorate at 90%

**Conflict.** FR-CC-07 says shipped quantity below 98% is CRITICAL and sets the
invoice eligible value to zero without proration. WE-002 says the 90% shipment
on NT-24019 is a MAJOR and prorates eligible value to 97,500 × 0.90 = 87,750.

**Decision.** The prototype follows WE-002 for the acceptance case: a partial
shipment at 90% raises T06 MAJOR (+10) and prorates eligible value. The engine
will keep the 98% rule available behind a policy switch for a future
clarification. CASE-005 has no transport document at all, so T06 is CRITICAL
and the invoice is ineligible.

## A-03 — CASE-002 route is L1 despite advance > 100,000

FR-AP-03 would require L2 because the advance (174,000) exceeds 100,000, but
the FRS acceptance criterion explicitly says CASE-001 and CASE-002 must emit
route `L1`. The prototype therefore shows route L1 and marks the L2 matrix
trigger as "would require, overridden by MUST acceptance". CASE-003 and
CASE-004 exercise the full L2/L3 matrix.

## A-04 — Reference data path

The starter kit was placed under `case&rule/` rather than the repository root.
The application reads:

- `case&rule/reference_data/*.json` at runtime
- `case&rule/cases/CASE-*/` for intake
- `case&rule/schemas/extraction_record.schema.json` for the extraction shape

Customer limits, margins, FX, tolerances, risk weights, watchlist, benchmarks
and invoice registry are loaded from those files. The UI does not hardcode
those master-data values.

## A-05 — OCR and handwritten annotations

CASE-005 contains a noisy, slightly rotated PNG. Typed values are treated as
the evidence. The handwritten note ("Rc'd 03/11 - checked") is ignored and is
not extracted as a field. OCR fields carry lower confidence (0.71–0.74); any
critical field below 0.80 must be confirmed or corrected before submission.

## A-06 — T04 value used is the lower total

When invoice arithmetic fails, T04 compares the stated total with the
recomputed total and uses the lower value. For CASE-005 the line sum is
30,250.00 while the stated total is 32,050.00, so the value used is 30,250.00.
T04 is MAJOR (+10) and the case is already on DOCS_REQUESTED for missing
documents.

## A-07 — Money and rounding

Intermediate amounts are rounded to two decimals. The final advance is rounded
**down** to the nearest 100 USD and displayed next to the unrounded value. This
is the only way to reproduce WE-003: 58,875.00 → 58,800 USD. FR-GR-05 says
"nearest 100", which would give 58,900; the worked examples are normative under
section 10, so the prototype uses floor rounding and records the conflict here.
CASE-001 and CASE-002 are unaffected because their unrounded amounts are
already exact or round to the same value under either rule.

The future engine will use Decimal arithmetic end-to-end and expose
`advance_rounding_mode = floor_100 | nearest_100` so a product clarification can
switch the rule without changing the calculation code. The seeded UI figures
are the exact worked-example values.

## A-08 — UI prototype data is seeded

This build is the complete UI shell required for the full application. Case
records, extracted fields, flags, eligible values and results JSON are seeded
from the FRS worked examples and the starter-kit documents. The intake,
classification, extraction and deterministic engine are represented by the
UI and by state transitions, but are not yet wired to the PDF/PNG files at
runtime. Restarting the server resets the demo state.

## A-09 — Approval levels and segregation

L1 is always required. L2 is triggered by advance > 100,000 or risk band
MEDIUM/HIGH. L3 is triggered by advance > 300,000, risk band HIGH or a policy
waiver. Compliance acts before L1 for watchlist potential/strong matches and
for any party or port in a HIGH-risk country. The maker cannot approve. One
person may approve only one level of the same case. Return resets approvals
and returns the case to NEEDS_REVIEW.

## A-10 — Authentication and user switching

The prototype uses an "Acting as" switcher seeded from `users.json`. There is
no real authentication or session security; the switcher exists to demonstrate
role-based maker-checker visibility. No secrets are stored in the repository.

## A-11 — Date basis

The monetary date is 20 Nov 2026 for FX. Invoice age, shipment windows and
maturity use dates printed on the application and documents. CASE-001 maturity
is 2026-11-18 + 60 days = 2027-01-17, not 20 Nov 2026 + 60.

## A-12 — T06 unit conversion and T11 weights

MT is converted to KG at 1 MT = 1,000 KG. UNIT quantities are not convertible
to KG; where units differ, T06 treats the shipped ratio as 1.00 for eligibility
maths and raises MAJOR. T11 compares packing-list gross weight with the sum of
transport gross weights for the invoice within 2%.

## A-13 — Route string format

The live case view uses a human-readable arrow (`L1 → L2 → L3`). The results
JSON uses the FRS route string with ASCII arrows (`L1 -> L2 -> L3`) and
`COMPLIANCE_HOLD -> ...`.

## A-14 — Status vs route

The route is the recommended approval path produced by the agents. The case
status is the live workflow position. A case may have route
`COMPLIANCE_HOLD -> L1 -> L2 -> L3` while its current status is NEEDS_REVIEW,
because the officer has not submitted yet.

## A-15 — Production extraction target is Alibaba Cloud

The production design pins document extraction to Alibaba Cloud: Document Mind
for layout parsing, Qwen-OCR for scanned invoices and key-information
extraction, and Qwen-Plus / Qwen-VL for structured field extraction. The
FastAPI backend in `backend/` already calls Qwen for PDF text and scanned-image
extraction; the UI still uses pre-extracted fields. No Alibaba Cloud account
ID, login URL, AccessKey or API key is stored in the repository. See
`设计规划.md` §7.5.
