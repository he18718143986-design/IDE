# Stagent R-7 — Candidate R2.1 Negative-Test Execution and Independent Review

**Policy:** `STAGENT-R7-BOOTSTRAP-POLICY` `1.1.0`  
**Candidate:** `R2.1`  
**Schemas:** Document `2` / Predicate `2`  
**Disposition:** `LOCAL_NEGATIVE_CONFORMANCE_PASS — EXTERNAL_EVIDENCE_NOT_TESTED`

## 1. Result

The 157 inherited R2 baseline scenarios were executed against Candidate R2.1's current Policy, DAG, Crosswalk and schemas. Result: **157/157 PASS**, zero failed cases. The immutable inherited specification's original status fields were not rewritten; execution results are reported separately.

The independent result audit confirms 157 unique IDs, no missing or unexpected IDs, all 64 edge-removal cases linked one-to-one with the current Crosswalk, and all 3 forbidden-edge cases.

Specification SHA-256: `12705be4a0346129e274dd426ea9c03ba041a634ebeec67c5ebbd13e13b87839`  
Candidate R2.1 Policy digest: `91cbf243e6215638be8601860662f2f22893bd49b7abcdd38e0f76a93193d585`

## 2. Category coverage

| Category | Cases | Result |
|---|---:|---|
| `REQUIRED_EDGE_REMOVAL` | 64 | PASS |
| `FORBIDDEN` | 3 | PASS |
| `GRAPH` | 6 | PASS |
| `VERSION` | 4 | PASS |
| `POLICY` | 4 | PASS |
| `CHALLENGE` | 15 | PASS |
| `E0` | 5 | PASS |
| `E1` | 5 | PASS |
| `BP18` | 17 | PASS |
| `REGISTRY` | 12 | PASS |
| `BP20` | 9 | PASS |
| `ANCHOR` | 8 | PASS |
| `CHALLENGE_LIFECYCLE` | 5 | PASS |
| **Total** | **157** | **157/157 PASS** |

## 3. Observed dispositions

| Disposition | Count | Meaning |
|---|---:|---|
| `REJECTED` | 138 | Invalid graph, policy, challenge, manifest, registry, BP-20 or anchor mutation rejected. |
| `INCONCLUSIVE` | 8 | Required BP-18 source/evidence missing or not sufficiently verifiable; never promoted to PASS. |
| `STALE` | 5 | BP-18 source result exceeds the policy-defined freshness limit. |
| `INCOMPLETE` | 1 | Source evidence does not cover the target claim/scope. |
| `SUSPENDED` | 2 | Root-level dispute or compromised authority freezes governance transitions. |
| `RESOURCE_EXCLUDED` | 1 | Localized resource dispute excludes only the affected resource and related operations. |
| `FORKED` | 1 | Competing Registry events share a predecessor; stream is frozen pending recovery. |
| `BLOCKED` | 1 | Competing constitutive claims cannot be uniquely reconstructed; no silent tip selection. |

## 4. Execution commands

```bash
python3 tools/execute_negative_tests.py
python3 tools/audit_negative_test_results.py
python3 -m unittest discover -s tests -v
```

The 157 individual cases are also discoverable in `tests/test_policy_negative_conformance.py`. The combined local unittest suite executed **729/729 PASS**: 7 structural tests, 157 inherited negative scenarios and 565 Crosswalk/Schema/producer-consumer binding tests.

## 5. Limitations

All mutation tests use local synthetic records. They do not exercise live GitHub API events, actual human identity, account control, key custody, legal rights, a deployed Registry, Witness independence, external timestamping, or real Initial/Final Anchor providers. The suite is not GitHub Actions CI or production integration testing.

No GitHub files, branches, commits, PRs, reviews or settings were changed. Candidate R2.1 remains unsigned and unadopted; no trust root or implementation authorization exists.
