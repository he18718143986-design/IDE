# Stagent R-7 — Policy v1.1.0 Candidate R2.1 Independent Normative and Digest Audit

**Disposition:** `LOCAL_NORMATIVE_AND_CONTRACT_VALIDATION_PASS — DRAFT_UNSIGNED_UNADOPTED`  
**Review mode:** local independent revalidation; no GitHub writes  
**Candidate:** `R2.1`  
**Policy digest:** `91cbf243e6215638be8601860662f2f22893bd49b7abcdd38e0f76a93193d585`

## Executive conclusion

Candidate R2.1 resolves the Candidate R2 consumer-field/schema mismatch in a separate revision. It preserves the Candidate R2 ZIP and the original v1.0.0 policy sources. The 64-edge DAG topology remains unchanged. The revised Crosswalk contains 143 declared consumer field assertions; all 143 paths are present in their assigned schemas, required at each nested level, and type/format compatible. Producer digest sources are explicitly typed and checked against their producer schemas or canonical-byte derivation rules.

The ACCTV artifact boundary is now explicit and schema-backed: challenge input, signed verification output and append-only challenge lifecycle event are three different record types. The V2 challenge profile and digest domain are consistent with the Policy.

The complete local suite passes: 157 inherited negative cases, 565 Crosswalk/Schema and producer-consumer binding tests, 7 structural tests; total **729/729 PASS**. This is local conformance evidence, not GitHub Actions CI or production external evidence.

## 1. Immutable Policy identity and digest

| Field | Verified value |
|---|---|
| Policy ID | `STAGENT-R7-BOOTSTRAP-POLICY` |
| Policy version | `1.1.0` |
| Candidate | `R2.1` |
| Document / Predicate Schema | `2 / 2` |
| Canonicalization | Constrained RFC 8785 JCS profile, UTF-8 |
| Digest domain | `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0` |
| Canonical byte length | 122077 |
| Canonical file SHA-256 | `ac1e12e6e78d4a4778cbe46e7bc604d76d1ef68de75d362b99627f2934b5d8a6` |
| Domain-separated Policy digest | `91cbf243e6215638be8601860662f2f22893bd49b7abcdd38e0f76a93193d585` |

Python 3.13.5 and Node.js v22.16.0 independently reproduced byte-identical canonical content matching the committed canonical file and the same domain-separated digest. General-purpose JCS library certification for arbitrary numeric/Unicode JSON is not claimed; the immutable Policy profile forbids numeric JSON nodes and restricts strings/keys to printable ASCII.

## 2. DAG and Crosswalk

- Nodes: 19.
- Required direct edges: 64 unique records, matching the Policy dependency map and the upstream PR #804 DAG v2 source lock.
- Forbidden edges: 3; no cycle or forbidden dependency.
- Crosswalk contains producer, consumer, necessity, normative source/evidence class, unique negative test, consumer schema, producer schema, consumer field paths and producer digest binding contract.
- Policy `artifact_contracts.edge_contracts` and Crosswalk edge records must be exact object matches; validator confirms equality.

## 3. Consumer schema field contracts

| Check | Result |
|---|---:|
| Direct edge count | 64/64 |
| Consumer field assertions | 143/143 |
| Field paths exist | 143/143 |
| Required at every nested level | 143/143 |
| Primitive type / format contracts | 143/143 |
| Producer digest bindings | 66 |

The digest source classes are: `SCHEMA_REQUIRED_DIGEST_FIELD` (54), `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` (9) and `CANONICAL_BYTES_SHA256` (3). The two additional bindings cover the separately signed Witness conflict disclosure referenced from E1/BPR inputs.

See `audits/Crosswalk-Producer-Consumer-Binding-Audit.md` and `audits/crosswalk-schema-contract-validation.json`.

## 4. ACCTV contract

- Challenge input: `schemas/account-control-challenge.schema.json`; exactly five typed payload fields, policy/scope/claim and account ID binding, nonce proof and V2 challenge domain.
- Verification output: `schemas/account-control-verification-attestation.schema.json`; signed result binds the challenge record, authenticated GitHub actor numeric ID, claimed numeric ID, match result, event proof, verifier identity and attestation digest.
- Lifecycle stream: `schemas/account-control-challenge-lifecycle-event.schema.json`; append-only consume/invalidate/expire/reissue records.

No one record is substituted for another. The ACCTV output Schema challenge profile/domain constants match the Policy V2 digest domain.

## 5. BP-20, E0/E1 and anchors

The 19-node/64-edge dependency map is preserved, including `BPR_PRE20 → T → BP20_RESULT → BPR_FINAL → FA_PAYLOAD → FA_RECEIPT_VERIFIED → STATE_RECOGNITION`. E0 remains pre-signing evidence and explicitly excludes declaration/signature/Witness/E1/anchor outputs. E1 is frozen after Witness evidence and before Initial Anchor payload generation; it cannot recursively contain Initial Anchor payload/receipt/verification or Final Anchor outputs. Receipts remain external to their own anchor payloads. Terminal recognition occurs only after independent Final Anchor receipt verification.

## 6. Executed tests

| Suite | Executed | Passed | Failed |
|---|---:|---:|---:|
| Structural tests | 7 | 7 | 0 |
| Inherited negative scenarios | 157 | 157 | 0 |
| Crosswalk/schema/producer-consumer contract tests | 565 | 565 | 0 |
| **Combined unittest** | **729** | **729** | **0** |

The 157 negative-test IDs are unique and complete. The independent result-set audit verifies the 64 edge test mappings, 3 forbidden-edge tests and BP-18/Registry adverse disposition semantics.

## 7. Preservation

- Candidate R2 original ZIP is preserved byte-exact with SHA-256 `f366679cc12d74bb161944c6bc7c5fdb798143ed157dd7a08a291492e792a4ff`. Historical R2 reports and digest files are stored under `preservation/candidate-r2/`; they are not current R2.1 results.
- Original v1.0.0 readable Policy JSON SHA-256: `1ad0b69204aa587d5a087848ba4d3da04d47633178e2bbea70cbe73cee464370`.
- Original v1.0.0 canonical JSON SHA-256: `b147543a8dea0cfb86a524222643c6694341a43f296f9bfe6d238f0e0906e8c3`.
- Historical v1.0.0 validation log and bytes remain separately preserved; no in-place replacement occurred.

## 8. Assurance limitations

All tests were run locally against the candidate's files and synthetic fixtures. No GitHub Actions CI was run by this audit. The tests do not establish natural-person identity, actual GitHub account control, signing-key custody, ownership or contractual rights over repository contents, real Witness independence, an external append-only Registry deployment, independent timestamping, or actual Initial/Final Anchor receipts.

## 9. Final governance disposition

**Candidate R2.1:** `DRAFT_UNSIGNED_UNADOPTED`  
**Model B trust root:** `NOT_ESTABLISHED`  
**Genesis Declaration:** `NOT_SIGNED`  
**GitHub mutation:** `NONE`  
**Implementation authorization:** `NONE`  
**PR #804:** unchanged; not approved or merged by this work.

Local normative and artifact-contract validation passes, but this does not adopt the policy or create governance authority. Separate human policy adoption, external evidence and implementation authorization remain mandatory.
