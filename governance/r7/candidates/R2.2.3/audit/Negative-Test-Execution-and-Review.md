# Candidate R2.2.3 — Negative Test Execution and Independent Result Review

**Policy version:** `1.1.0`  
**Candidate:** `R2.2.3`  
**Schema pair:** `2 / 2`  
**Policy digest:** `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6`  
**Result:** `185/185 PASS`

## Executed result

The local runner `tools/execute_negative_tests.py` executed all 185 unique entries in `tests/negative-test-specification.json` against the candidate Policy, DAG, Crosswalk, Schema 2 documents and deterministic validators.

| Category | Cases |
|---|---:|
| Required edge removal | 64 |
| Forbidden edge insertion | 3 |
| Graph shape / duplicates / cycle | 6 |
| Version pairing | 4 |
| Policy immutability / digest | 4 |
| Account-control challenge | 15 |
| E0 | 5 |
| E1 | 5 |
| BP-18 | 17 |
| Registry | 26 |
| BP-20 | 16 |
| Anchor | 10 |
| Challenge lifecycle | 5 |
| BPR aggregation | 5 |
| **Total** | **185** |

## R2.2.3 Schema-valid single-point mutation additions

- BP20-010..016: missing/true `contains_placeholders`, placeholder token in an allowed reference, missing `prohibited_refs`, missing `scope_review_result_ref`, missing `included_predicate_range`, and hidden forbidden forward reference.
- REGISTRY-020..026: missing/wrong Fork Recovery `no_silent_tip_selection`, missing/wrong `history_rewritten`, repeated competing tip digest, and missing/wrong Registry Snapshot `authority_source`.

Each addition first asserts that its unmodified positive fixture passes the actual Schema 2. The target mutation is then applied alone. Cases targeting semantic validation are kept Schema-valid after mutation and must be rejected by the dedicated semantic validator.

The original `NEG-REGISTRY-009` harness case was also corrected to use a Schema-valid positive Fork Recovery baseline.

## Independent result audit

`tools/audit_negative_test_results.py` independently compares the executable result report against the frozen test specification, confirms 185 unique IDs with no missing or unexpected result, verifies exact DAG-edge test coverage, checks the expected rejection dispositions for BPR/Anchor/Registry critical cases, and checks that the executed report binds the current Policy digest.

**Result:** PASS — 185/185 executed, 185/185 pass, zero failures, no missing IDs, no unexpected IDs.

## Limits

All inputs are synthetic local fixtures. These tests do not verify natural-person identity, live GitHub actor/account control, private signing-key custody, legal or contractual rights, Witness independence, a deployed external Registry, or live Initial/Final Anchor receipts. They are not GitHub Actions CI or production integration tests.
