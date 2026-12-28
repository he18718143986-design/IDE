# D0 Omission Tests and Normative Dependency Closure Review

**Review date:** 2026-12-28  
**Fixed candidate input:** R2.2.5 final distribution at `12f075be44200dba942164047848cbb2ecddda25`  
**Archive SHA-256:** `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`  
**Review branch:** `r7/task-p0-identity-closure`  
**Classification:** Independent technical baseline / in-memory adversarial tests only. No repository candidate bytes were modified.

## 1. Executive conclusion

D0 baseline checks now establish the following for the exact reconstructed R2.2.5 final archive:

- The Policy Schema Catalog contains **29** paths: **28** `*.schema.json` documents plus one `schema-version-matrix.json` file. All 29 catalog paths exist in the reconstructed package. The previously reported 28-vs-29 discrepancy is therefore a counting-scope distinction, not a missing 29th schema document.
- The 28 Schema documents contain **382** local `$ref` occurrences; all referenced local files and JSON Pointer targets resolved in the package.
- Policy `/artifact_contracts/required_dependencies` and `crosswalk/r7-bootstrap-dependency-graph-v2.json` agree on **19 nodes and 64 dependency edges**. The baseline graph has no cycle; the three Policy forbidden edges are not present in the actual graph.
- The Crosswalk has **64 mapping edges**. Under its explicit `consumer_schema_file` and `producer_schema_files` fields, nine Policy-catalog Schema files are not directly named. One further support Schema, `common.schema.json`, is reached by local `$ref` from mapped schemas. The nine direct mapping gaps are recorded below as a **potential Crosswalk coverage gap**, not a final declaration that each is normatively required to be a direct consumer.
- The synthetic in-memory negative tests successfully detected the targeted omissions, path collision, injected bad reference, DAG cycle and missing dependency. These validate the test predicates/detectors, not the actual unmodified candidate as an exhaustive normative inventory.
- D0-OM-02, D0-OM-08 and D0-OM-12 remain BLOCKED because no Policy-authorized exhaustive normative artifact inventory root / classification rule is in force. D0-OM-10 and D0-OM-11 were not executed in this test batch.
- **D0 remains NOT PASSED.** A technically consistent Policy/DAG/Schema subset does not prove the archive inventory is exhaustive or that every package file has normative classification and consumer coverage.

## 2. Inputs and evidence boundary

- Fixed source commit: `12f075be44200dba942164047848cbb2ecddda25`.
- Reconstructed final archive SHA-256: `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`.
- Policy member: `policy/Policy-v1.1.0-Candidate-R2.2.5.json`.
- Schema catalog: Policy JSON Pointer `/record_schema_catalog/schemas`.
- Crosswalk: `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json`.
- Bootstrap DAG: `crosswalk/r7-bootstrap-dependency-graph-v2.json`.
- Source lock member: `crosswalk/upstream-source-lock.json`.

All tests used decompressed archive members in an in-memory file map. The synthetic mutations were performed only in memory. No candidate ZIP, Schema, Policy, Crosswalk, DAG, Registry, Genesis or Anchor file was edited.

## 3. Baseline dependency closure results

| Check | Expected | Actual | Result |
|---|---|---|---|
| Policy Schema Catalog paths | Every listed path exists in package | 29/29 exist | PASS |
| Schema documents | Count only `*.schema.json` paths | 28 Schema documents + 1 non-Schema matrix JSON | PASS; counting scope clarified |
| Local Schema `$ref` | Every local target and pointer resolves | 382/382 resolve; 0 unresolved | PASS |
| Policy/DAG node set | Exact same node identities | 19/19 equal | PASS |
| Policy/DAG dependency set | Exact same directed dependency pairs | 64/64 equal | PASS |
| DAG cycle check | No cycle | 0 cycles | PASS |
| Forbidden dependency edges | No forbidden pair appears | 3 forbidden pairs defined; 0 found | PASS |
| Crosswalk coverage | Normative constraints/record consumers mapped | 64 edges; nine Catalog Schema filenames not directly present in the explicit producer/consumer Schema path fields | PARTIAL / POTENTIAL GAP |

### 3.1 Nine Schema paths without a direct Crosswalk Schema-file reference

The following Catalog Schema filenames were not found in the Crosswalk's explicit `consumer_schema_file` / `producer_schema_files` fields:

1. `account-control-challenge-lifecycle-event.schema.json`
2. `account-control-challenge.schema.json`
3. `bp18-source-query.schema.json`
4. `document-envelope.schema.json`
5. `fork-recovery.schema.json`
6. `model-b-selection-record.schema.json`
7. `policy-registry-event.schema.json`
8. `policy-registry-record.schema.json`
9. `predicate-schema-2.schema.json`

`common.schema.json` is also not directly named in those Crosswalk fields, but is referenced by other Schema documents through local `$ref`, so it is support-schema reachable.

**Boundary:** the nine-item list is a result of matching exact file paths in those two explicit Crosswalk fields. Before it is treated as a normative defect, the complete Crosswalk edge semantics and its record-type / artifact-level mapping must be checked to ensure none of these files are consumed through a different field or consumer contract. Do not infer “unused” solely from absence in the two filename fields. Until that mapping review is complete, Crosswalk completeness is PARTIAL, not PASS.

## 4. D0-OM-01 through D0-OM-14 execution matrix

“PASS” below means the **synthetic negative mutation was detected by the stated in-memory check**. It does not mean the candidate is free of the class of defect. “BLOCKED” means an authoritative normative oracle is missing. “NOT RUN” means the stated test was not executed in this pass.

| Test | Test intent | Mutation / check | Actual result | Status |
|---|---|---|---|---|
| D0-OM-01 | Detect omission of a Policy-catalog-required Schema | In-memory package file set removes `e0-pre-signing-evidence-manifest.schema.json`; catalog path check reports it missing | Missing E0 Schema detected | PASS (synthetic detector) |
| D0-OM-02 | Detect an extra normative file omitted from the declared inventory | Requires an authoritative exhaustive normative inventory root | No authorized completeness root exists | BLOCKED |
| D0-OM-03 | Detect a dangling local Schema reference | In-memory E0 Schema receives a synthetic `$ref` to `D0-OM03-MISSING.schema.json`; local target check detects absent target | Missing target detected | PASS (synthetic detector) |
| D0-OM-04 | Detect Policy-catalog Schema files without a Crosswalk consumer/producer mapping | Compare exact Schema paths in Policy Catalog with Crosswalk `consumer_schema_file` / `producer_schema_files` | Nine direct path gaps listed in §3.1; further edge-field/record-type review is needed | PARTIAL / GAP |
| D0-OM-05 | Detect omission of Registry event/record schemas | In-memory file set removes both Registry event and record Schema files | Both missing paths detected by Catalog check | PASS (synthetic detector) |
| D0-OM-06 | Detect omission of Fork Recovery Schema | In-memory file set removes `fork-recovery.schema.json` | Missing path detected | PASS (synthetic detector) |
| D0-OM-07 | Detect omission of E0 / Genesis / Initial Anchor schemas | In-memory file set removes all three Schema files | All three missing paths detected | PASS (synthetic detector) |
| D0-OM-08 | Detect a file incorrectly classified as non-normative / excluded from the normative set | Requires an adopted artifact classification rule and authoritative Manifest | No normative Manifest/classification contract is in force | BLOCKED |
| D0-OM-09 | Detect case-colliding / duplicate package paths | Baseline exact/case-fold path check, then add synthetic `schemas/Common.schema.json` beside `schemas/common.schema.json` | Baseline has no case-fold collision; synthetic collision detected | PASS (synthetic detector) |
| D0-OM-10 | Verify source-lock pinned source object | Requires fetching the exact pinned source at the recorded source commit and matching the declared Git Blob SHA-1 | Not executed in this pass | NOT RUN |
| D0-OM-11 | Detect archive part reorder, truncation or byte mutation | Requires running the immutable-part manifest / archive digest verifier over three mutated part sets | Not executed in this pass | NOT RUN |
| D0-OM-12 | Decide whether an unclassified file has normative effect | Requires an authorized exhaustive file-classification root | No such root is established | BLOCKED |
| D0-OM-13 | Detect a dependency cycle | Baseline cycle check; synthetic mutation adds `STATE_RECOGNITION` as a dependency of `P` | Baseline has zero cycles; synthetic mutation creates a detectable cycle | PASS (synthetic detector) |
| D0-OM-14 | Detect a missing transitive dependency node | Remove `KEYBIND` from in-memory graph node set while leaving dependent edges intact | Dangling dependency references detected | PASS (synthetic detector) |

## 5. Findings and consequences

### D0-F01 — Catalog count discrepancy explained

- **Severity:** P2 (counting/traceability clarification).
- **Evidence:** Policy `/record_schema_catalog/schemas`; reconstructed archive contains all listed paths.
- **Finding:** 29 catalog paths consist of 28 actual `*.schema.json` documents and `schema-version-matrix.json`. No 29th Schema document is missing.
- **Resolution status:** The numeric discrepancy is explained; this does not prove the catalog is exhaustive.

### D0-F02 — Potential Crosswalk coverage gap

- **Severity:** P1 pending mapping-semantic review.
- **Evidence:** Crosswalk's 64 edges and exact `consumer_schema_file` / `producer_schema_files` path references; Policy `/record_schema_catalog/schemas`.
- **Finding:** Nine Schema paths in §3.1 have no direct file-name mapping through those two fields. It remains to be established whether another edge field or record-type contract maps any of them.
- **Required resolution:** Review the full edge schema/record-type mapping and identify the intended consumer/validator for each of the nine files. Do not add mappings or change Policy/Schema in this audit task.

### D0-F03 — Exhaustive normative inventory root absent

- **Severity:** P0.
- **Evidence:** Policy catalog is a Schema catalog, not a Policy-authorized exhaustive inventory of every normative package file; Genesis bindings currently do not mandate complete file/package closure (separate P0-D finding).
- **Finding:** OM-02, OM-08 and OM-12 cannot be conclusively executed without an authoritative normative artifact classification root.
- **Required resolution:** A properly authorized normative correction/disposition must determine whether and how an exhaustive inventory root is introduced. This review does not create that authority or design as an effective requirement.

### D0-F04 — D0 negative test suite incomplete

- **Severity:** P1.
- **Evidence:** D0-OM execution matrix above.
- **Finding:** Eight synthetic detector tests pass, one Crosswalk test is partial, two tests are not run, and three are blocked by missing authority/completeness oracle.
- **Required resolution:** Complete OM-10/11; resolve Crosswalk coverage; leave OM-02/08/12 blocked until an authorized completeness oracle exists.

## 6. Overall disposition

- **Archive-byte reconstruction:** PASS for all three historical R2.2.5 states (see companion historical archive verification report).
- **R2.2.5 package extraction and internal checksum integrity:** PASS (164/164 payload SHA-256, all regular-file CRC-32 pass).
- **Policy Catalog path existence:** PASS (29/29).
- **Schema local reference closure:** PASS (382/382).
- **Policy/DAG consistency:** PASS (19 nodes, 64 edges, exact equality, zero cycles, zero forbidden edges).
- **Crosswalk coverage:** PARTIAL / potential nine-file mapping gap pending edge-semantic review.
- **D0 omission tests:** PARTIAL; three tests BLOCKED and two NOT RUN.
- **Exhaustive normative inventory authority:** NOT ESTABLISHED.
- **D0:** `NOT PASSED`.
- **P0-A / P0-D / P0-E:** remain BLOCKED.
- **Issue #811 R-01–R-10:** no formal disposition is changed by this report; all remain pending their applicable review authority.

No candidate, Policy, Schema, Crosswalk, DAG, Registry, Fork Recovery, Genesis, Anchor or historical archive was modified. All synthetic mutations were in-memory only.
