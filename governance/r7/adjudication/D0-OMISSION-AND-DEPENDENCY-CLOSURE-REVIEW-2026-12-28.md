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


---

## 7. Superseding OM-10 / OM-11, Crosswalk consumer reconciliation and Policy authority review — 2026-12-28

This section supersedes the earlier NOT RUN results for OM-10 and OM-11 and the initial direct-path-only interpretation of OM-04.

### 7.1 OM-10 — Source Lock fixed-source verification

The R2.2.5 Source Lock is governance/r7/candidates/R2.2.5/upstream-source-lock.json (Git Blob SHA-1 9bdff4b484e45895885985ab661eb177ef8d0f08). All four source records have now been independently checked:

| Source ID | Verification | Expected identity | Actual identity | Result |
|---|---|---|---|---|
| SRC-PR804-DAG | Fetch exact file at commit a0dfb46419c17d3a5e8646c22896c7282ba7b87a | Git Blob SHA-1 be70578bb7b89b965e867e96db664eda9f7e9631 | Exact match | PASS |
| SRC-PR804-README | Fetch exact file at same fixed commit | Git Blob SHA-1 6eb1d4433dae5870667ab5dfdbb1eb0906fb9269 | Exact match | PASS |
| SRC-R2.2-POLICY | Fetch preserved R2.2.4 ZIP at governance/r7/candidates/R2.2.3/preservation/candidate-r2.2/; rehash ZIP and extract the locked Markdown member | ZIP SHA-256 d1aa5a6dc29876fbc741a30ecb2f4c129f173db54843cdd60521c495497d7343; member SHA-256 96087d4c66c292f3b1e077bb195946d95866a3b8e29ca7c64c22c68a16d9f745 | ZIP and member hashes match; member 31,868 bytes; CRC-32 expected/actual 0e54e919 | PASS |
| SRC-V1.0.0-POLICY | Fetch preserved raw and canonical Policy files; recompute SHA-256 over exact bytes | Raw 1ad0b69204aa587d5a087848ba4d3da04d47633178e2bbea70cbe73cee464370; canonical b147543a8dea0cfb86a524222643c6694341a43f296f9bfe6d238f0e0906e8c3 | Both exact matches | PASS |

Both SHA-256 and Git Blob SHA-1 implementations passed their standard abc test vectors. OM-10 is PASS, 4/4 Source Lock sources verified.

### 7.2 OM-11 — part mutation rejection

For the final R2.2.5 archive at fixed commit 12f075be44200dba942164047848cbb2ecddda25, all 14 decoded parts matched their manifest-declared byte sizes and Git Blob SHA-1 values (14/14). Three mutations were applied to in-memory copies only:

| Mutation | Detector evidence | Result |
|---|---|---|
| Swap part-001 and part-002 | Both positional Git Blob SHA-1 values mismatch their manifest entries; the first four ZIP bytes change from 50 4b 03 04 to 93 86 20 9f | REJECTED |
| Remove the final byte of part-014 | Size 767,620 instead of 767,621; computed Git Blob SHA-1 differs from declared 6829bca47e429325ff316bbc91ec9bc0c28fb6f | REJECTED |
| Flip byte offset 137 in part-001 | Size unchanged, but computed Git Blob SHA-1 differs from declared f13fd0bea2bbe06dd3532ecdc811bcf6f7106531 | REJECTED |

The manifest's positional part-identity and byte-size checks reject all three mutations. No candidate ZIP or part was written or modified. OM-11 is PASS, 3/3 mutations rejected, baseline 14/14 part identities match.

### 7.3 Crosswalk reconciliation of the nine direct-path findings

The initial nine-file comparison used only the Crosswalk JSON fields consumer_schema_file and producer_schema_files. A review of the full 64-edge JSON and the Crosswalk Markdown ACCTV artifact-boundary clause resolves two entries at narrative-contract level. Seven remain absent from direct Crosswalk JSON file-path mappings.

| Schema file | Policy-defined or documented consumer | Crosswalk evidence | Reconciled result |
|---|---|---|---|
| account-control-challenge.schema.json | ACCTV challenge-input validator | Crosswalk Markdown says ACCTV consumes an immutable Account-Control Challenge record of this Schema | NARRATIVE MAPPED; no JSON edge |
| account-control-challenge-lifecycle-event.schema.json | Append-only challenge lifecycle handler/store for consume, invalidate, expire and reissue | Same Markdown boundary identifies separate append-only lifecycle events under this Schema | NARRATIVE MAPPED; no JSON edge |
| bp18-source-query.schema.json | BP-18 source-query evaluator; result feeds the BP-18 determination in BPR_PRE20/BPR_FINAL | Schema defines source-query evidence and Policy has BP-18; no Crosswalk edge names the Schema or record type | DIRECT MAPPING GAP; consumer inferred from Policy/schema purpose |
| document-envelope.schema.json | Generic Document Schema 2 envelope validator | Required fields bind record type, Document Schema version, Policy version and Policy digest; Crosswalk edges carry Document Schema version, but no edge names this generic envelope Schema | IMPLICIT GENERIC CONSUMER; file-level map missing |
| fork-recovery.schema.json | Policy Registry fork-recovery validator/workflow | Policy /registry_protocol/fork_recovery defines phases, three mutually exclusive modes, evidence, stream-ID behavior and fail-closed recovery; no Crosswalk edge names this Schema | POLICY CONTRACT FOUND; Crosswalk map missing; outside current bootstrap DAG nodes |
| model-b-selection-record.schema.json | E0 pre-signing evidence manifest | Policy artifact_contracts.records.MODEL_B_SELECTION_RECORD defines the immutable choice record; E0 Schema requires model_b_selection_record_ref; required Genesis package says E0 contains Model B selection evidence; no edge binds it to E0 | DEFINITE MISSING EDGE: MODEL_B_SELECTION_RECORD -> E0 |
| policy-registry-event.schema.json | Registry append writer, event validator and lifecycle projector | Policy /registry_protocol/event_types, event_integrity and writer_authority define append-only events and writer requirements; no Crosswalk edge names this Schema | POLICY CONTRACT FOUND; Crosswalk map missing; Registry is outside current bootstrap DAG nodes |
| policy-registry-record.schema.json | Registry stream snapshot / derived-state projection and fork-state consumer | Policy /registry_protocol/stream_identity, registry_snapshot_contract and fork_recovery define snapshot and stream-head semantics; no Crosswalk edge names this Schema | POLICY CONTRACT FOUND; Crosswalk map missing; Registry is outside current bootstrap DAG nodes |
| predicate-schema-2.schema.json | Predicate result validator consumed by BPR_PRE20, BP20_RESULT and BPR_FINAL | Policy record_schema_catalog fixes Document Schema 2 + Predicate Schema 2; Crosswalk edges bind predicate_schema_version on R7E-001, 005, 010, 017 and 030, but no edge names the Predicate Schema file or individual predicate-result contract | VERSION-BOUND, FILE-LEVEL MAP MISSING |

common.schema.json is a separate support Schema reached through local $ref; it is not one of the nine files above.

Definitive OM-04 interpretation: the nine initial direct-path misses are 2 narrative mappings plus 7 file-level mapping gaps. Among the seven, MODEL_B_SELECTION_RECORD -> E0 is a definite missing edge. Document Envelope and Predicate Schema have implicit/generic or version-level relationships but incomplete file-level traceability. BP-18 and Registry/Fork Recovery have Policy-described consumers that are not represented in the Crosswalk mapping set. This does not mean all seven should become bootstrap DAG nodes: Registry/Fork Recovery may be a separate lifecycle subgraph, but the applicable contract/consumer must still be explicitly traceable. OM-04 remains PARTIAL / GAP, not PASS. No Crosswalk or Schema file was changed.

### 7.4 Existing Policy provisions and the completeness-authority boundary

The R2.2.5 Policy was inspected at the exact reconstructed archive member. Existing provisions provide bounded authority for specific Schema/record contracts, but none establishes an exhaustive cross-family normative-artifact inventory root.

| Existing Policy element | Existing scope | Why it is not the complete normative inventory |
|---|---|---|
| /record_schema_catalog/schemas | 29 Schema catalog paths: 28 *.schema.json documents plus schema-version-matrix.json; Document Schema 2 / Predicate Schema 2 pairing; explicit challenge-schema roles | Enumerates Schema paths only, not Crosswalk, DAG, Registry/Fork, source records and every normative file |
| /required_genesis_package | Named Genesis/evidence/anchor instruments including Policy, Scope, E0/E1, identity, account-control, key-binding, Witness, BPR, transition intent and anchors | Enumerates Genesis instruments, not the full normative source universe or every candidate package file |
| E0 Schema and E0 Policy contract | Required references for Policy, Scope, Model B selection, IDV, ACCTV and KEYBIND; includes included_artifact_types and explicit_exclusions | No complete candidate file-path inventory, per-file raw/canonical digest map, normative classification or dependency-closure root is required. E0 manifest_digest is the E0 digest, not a full Candidate Normative Inventory digest |
| /scope_rules and inherited v1.0.0 Scope Manifest rules | Deny-by-default Project Governance Scope Manifest for resources/actions, with control, rights and authority checks | Governs bounded project resources and permitted actions, not normative files in the candidate archive |
| BP-14 / BP-17 | Complete and digest-bound Scope Manifest; consistency of named Policy/Genesis/evidence package digests and versions | Does not add an unstated requirement to inventory every Policy, Schema, Crosswalk, DAG, Registry/Fork or source-lock file |
| /upstream-source-lock.json | Four pinned sources: two PR #804 GitHub files, one preserved R2.2 Policy ZIP/member and preserved v1.0.0 Policy/canonical files | Locks those named sources only; it is not the exhaustive candidate package list |
| /artifact_contracts/records and Registry protocol | Defines record roles and Registry/Fork protocol semantics; Registry is an evidence projection, not authority | Record descriptions do not establish that all normative package file classes have been enumerated |

Therefore OM-02 cannot determine whether an extra file is a normative file omitted from the declared inventory; OM-08 cannot determine whether an artifact was incorrectly classified/excluded as non-normative; and OM-12 cannot decide the normative effect of an unclassified file. These are missing-authority/oracle blockers, not failures of a technical detector. A reviewer must not turn an ordinary file list into an authoritative inventory.

### 7.5 Existing Policy correction/adoption route

The existing /amendment_and_supersession clauses distinguish two phases:

1. Before establishment: a material correction requires a new package version, a new signature and a new Initial Genesis Anchor; prior attempts remain historical and cannot be silently overwritten. The first Founder Genesis Declaration adopts the exact Policy ID, version and digest as part of the same signed constitutive package.
2. After establishment: a Policy change requires an explicit decision by the currently established authority within scope, a new Policy version and digest, a supersession record, independent verification and applicable external anchoring before the new version becomes effective.

This is the existing controlled route for a future material Policy correction that would introduce exhaustive-inventory authority. It does not mean this review has authority to make that correction. R2.2.5 remains unsigned, unadopted and not frozen; no established authority is demonstrated in this evidence set. An issue comment, audit report, branch, ordinary file manifest or reviewer recommendation cannot substitute for the Policy's constitutive adoption / authorized-change path.

If an authorized process later decides to introduce an exhaustive Candidate Normative Artifact Inventory, the normative correction would need to define the authority source, inclusion/exclusion classes, path and identity rules, raw/canonical digest commitments, dependency closure semantics, update/supersession rules and exact Genesis/E0/Anchor bindings. This is a list of issues for the authorized Policy process, not a new effective requirement enacted by this report.

OM-02, OM-08 and OM-12 remain BLOCKED. No exhaustive inventory root is created or inferred here.

### 7.6 Updated execution totals

- PASS: 10 (OM-01, OM-03, OM-05, OM-06, OM-07, OM-09, OM-10, OM-11, OM-13 and OM-14).
- PARTIAL / GAP: 1 (OM-04).
- BLOCKED: 3 (OM-02, OM-08 and OM-12).
- NOT RUN: 0.

A PASS indicates successful detector or fixed-source integrity verification, not proof of complete normative inventory.
