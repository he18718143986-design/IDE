# Candidate R2 — Independent Crosswalk / Schema Contract Audit

**Disposition:** `BLOCKED_ON_CROSSWALK_SCHEMA_FIELD_MISMATCH`  
**Scope:** read-only local audit of Candidate R2 Crosswalk consumer field paths against the exact schema catalog.  
**Policy digest:** `5487aaec9403bd84c155f7ad9e0f7636b0c81f163755376569c6475f98f9cf66`

## Executive finding

The Crosswalk contains **64 direct edge contracts** and **140 declared consumer-field assertions**. The topology set remains 64/64 aligned to the Policy graph, but the field paths are not aligned to the assigned Consumer Schema contracts: **42 paths exist; 98 paths are absent**, affecting **49 of 64 edges**.

This is a substantive R2 contract inconsistency. A graph edge can be present and acyclic while its claimed consumer input field does not exist in the formal record schema. Therefore the prior 157/157 synthetic negative-test pass and 164/164 local unittest pass do not establish Crosswalk-to-Schema conformance; those tests did not exercise every field-path assertion against the consumer schemas.

## Scope and method

- Loaded the machine-readable Crosswalk and all Candidate R2 schema files with duplicate-key rejection.
- Mapped each named consumer artifact to its catalogued JSON Schema file(s).
- Resolved local `$ref` pointers, including `common.schema.json#/$defs/artifact_ref` and `subject_ref`.
- Checked each dotted `consumer_required_fields` path segment against the consumer schema's `properties` tree.
- A path counted as present only if it resolved structurally in at least one schema mapped to that consumer artifact.
- This check does **not yet** prove every present property is listed as required, has the intended type/format, has the correct producer semantics, or is adequately validated by positive/negative instance fixtures.

## Results

| Measure | Result |
|---|---:|
| DAG direct edges | 64/64 |
| Consumer field assertions | 140 |
| Paths found in mapped schemas | 42 |
| Paths missing from mapped schemas | 98 |
| Edges with at least one missing field path | 49/64 |

## Per-edge results

| Edge | Dependency | Field paths | Present | Missing | Missing paths |
|---|---|---:|---:|---:|---|
| R7E-001 | P → S | 4 | 1 | 3 | `policy_ref.policy_digest`, `policy_ref.policy_version`, `predicate_schema_version` |
| R7E-002 | P → ACCTV | 3 | 0 | 3 | `challenge.payload.policy_digest`, `challenge_profile`, `challenge_digest_domain` |
| R7E-003 | S → ACCTV | 1 | 0 | 1 | `challenge.payload.scope_manifest_digest` |
| R7E-004 | IDV → KEYBIND | 2 | 0 | 2 | `key_binding.identity_subject_ref`, `key_binding.identity_attestation_digest` |
| R7E-005 | P → E0 | 4 | 0 | 4 | `policy_ref.policy_id`, `policy_ref.policy_version`, `policy_ref.policy_digest`, `schema_versions` |
| R7E-006 | S → E0 | 3 | 1 | 2 | `scope_manifest_ref.manifest_id`, `scope_manifest_ref.version` |
| R7E-007 | IDV → E0 | 3 | 0 | 3 | `identity_attestation_ref`, `identity_subject_ref`, `evidence_digest` |
| R7E-008 | ACCTV → E0 | 4 | 0 | 4 | `account_control_attestation_ref`, `challenge_digest`, `observed_actor_numeric_id`, `verified_at` |
| R7E-009 | KEYBIND → E0 | 3 | 0 | 3 | `signing_key_binding_attestation_ref`, `public_key_fingerprint`, `credential_status_ref` |
| R7E-010 | P → D | 5 | 0 | 5 | `bootstrap_policy.policy_id`, `bootstrap_policy.policy_version`, `bootstrap_policy.document_schema_version`, `bootstrap_policy.predicate_schema_version`, `bootstrap_policy.policy_digest` |
| R7E-011 | S → D | 3 | 0 | 3 | `scope_manifest.manifest_id`, `scope_manifest.version`, `scope_manifest.digest` |
| R7E-012 | E0 → D | 2 | 0 | 2 | `pre_signing_evidence_manifest.manifest_id`, `pre_signing_evidence_manifest.digest` |
| R7E-013 | D → SIG | 4 | 1 | 3 | `signed_object.declaration_id`, `signed_object.declaration_version`, `signed_object.canonical_payload_digest` |
| R7E-014 | KEYBIND → SIG | 3 | 0 | 3 | `signature.public_key_fingerprint`, `signature.signer_subject_ref`, `signature.credential_binding_digest` |
| R7E-015 | D → WITNESS | 3 | 1 | 2 | `witness_attestation.observed_declaration_digest`, `declaration_version` |
| R7E-016 | SIG → WITNESS | 2 | 0 | 2 | `witness_attestation.observed_signature_digest`, `signature_verification_ref` |
| R7E-017 | P → E1 | 3 | 1 | 2 | `policy_ref.policy_digest`, `predicate_schema_version` |
| R7E-018 | S → E1 | 1 | 1 | 0 | — |
| R7E-019 | E0 → E1 | 1 | 0 | 1 | `pre_signing_manifest_ref.digest` |
| R7E-020 | D → E1 | 1 | 0 | 1 | `declaration_ref.canonical_payload_digest` |
| R7E-021 | SIG → E1 | 2 | 0 | 2 | `signature_ref.signed_bytes_digest`, `signature_ref.signature_digest` |
| R7E-022 | WITNESS → E1 | 2 | 1 | 1 | `witness_independence_disclosure_ref.digest` |
| R7E-023 | P → IA_PAYLOAD | 2 | 0 | 2 | `policy_ref.policy_digest`, `policy_canonical_bytes_digest` |
| R7E-024 | S → IA_PAYLOAD | 2 | 1 | 1 | `scope_canonical_bytes_digest` |
| R7E-025 | E0 → IA_PAYLOAD | 2 | 1 | 1 | `e0_component_digest_set` |
| R7E-026 | D → IA_PAYLOAD | 2 | 0 | 2 | `declaration_ref.canonical_payload_digest`, `declaration_bytes_digest` |
| R7E-027 | SIG → IA_PAYLOAD | 2 | 0 | 2 | `signature_ref.signature_digest`, `signature_ref.signed_bytes_digest` |
| R7E-028 | E1 → IA_PAYLOAD | 2 | 1 | 1 | `e1_component_digest_set` |
| R7E-029 | IA_PAYLOAD → IA_RECEIPT_VERIFIED | 3 | 0 | 3 | `anchor_payload_digest`, `anchor_request_id`, `provider_receipt_ref` |
| R7E-030 | P → BPR_PRE20 | 3 | 1 | 2 | `policy_ref.policy_digest`, `graph_version` |
| R7E-031 | S → BPR_PRE20 | 2 | 1 | 1 | `resource_disposition_digest` |
| R7E-032 | E0 → BPR_PRE20 | 5 | 1 | 4 | `selection_record_ref`, `idv_ref`, `acctv_ref`, `keybind_ref` |
| R7E-033 | D → BPR_PRE20 | 2 | 2 | 0 | — |
| R7E-034 | SIG → BPR_PRE20 | 2 | 1 | 1 | `signature_verification_ref` |
| R7E-035 | E1 → BPR_PRE20 | 3 | 1 | 2 | `witness_ref`, `independence_disclosure_ref` |
| R7E-036 | IA_RECEIPT_VERIFIED → BPR_PRE20 | 2 | 0 | 2 | `initial_anchor_verification_event_ref.digest`, `receipt_verification_result` |
| R7E-037 | P → T | 3 | 2 | 1 | `policy_ref.policy_digest` |
| R7E-038 | S → T | 2 | 1 | 1 | `scope_review_result_ref` |
| R7E-039 | E0 → T | 1 | 1 | 0 | — |
| R7E-040 | D → T | 1 | 1 | 0 | — |
| R7E-041 | SIG → T | 1 | 1 | 0 | — |
| R7E-042 | E1 → T | 1 | 1 | 0 | — |
| R7E-043 | IA_RECEIPT_VERIFIED → T | 1 | 0 | 1 | `initial_anchor_verification_event_ref.digest` |
| R7E-044 | BPR_PRE20 → T | 2 | 1 | 1 | `included_predicate_range` |
| R7E-045 | BPR_PRE20 → BP20_RESULT | 2 | 1 | 1 | `bp01_to_bp19_result_digest` |
| R7E-046 | T → BP20_RESULT | 3 | 1 | 2 | `target_state`, `final_anchor_request_id` |
| R7E-047 | BPR_PRE20 → BPR_FINAL | 2 | 1 | 1 | `bp01_to_bp19_results` |
| R7E-048 | T → BPR_FINAL | 1 | 1 | 0 | — |
| R7E-049 | BP20_RESULT → BPR_FINAL | 2 | 1 | 1 | `bp20_status` |
| R7E-050 | P → FA_PAYLOAD | 2 | 0 | 2 | `policy_ref.policy_digest`, `policy_canonical_bytes_digest` |
| R7E-051 | S → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-052 | E0 → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-053 | D → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-054 | SIG → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-055 | E1 → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-056 | IA_RECEIPT_VERIFIED → FA_PAYLOAD | 2 | 0 | 2 | `initial_anchor_verification_event_ref.digest`, `initial_anchor_receipt_digest` |
| R7E-057 | BPR_PRE20 → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-058 | T → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-059 | BP20_RESULT → FA_PAYLOAD | 1 | 1 | 0 | — |
| R7E-060 | BPR_FINAL → FA_PAYLOAD | 2 | 1 | 1 | `bpr_final_digest` |
| R7E-061 | FA_PAYLOAD → FA_RECEIPT_VERIFIED | 3 | 0 | 3 | `final_anchor_payload_digest`, `final_anchor_request_id`, `provider_receipt_ref` |
| R7E-062 | FA_RECEIPT_VERIFIED → STATE_RECOGNITION | 3 | 0 | 3 | `final_anchor_verification_event_ref.digest`, `final_receipt_digest`, `authenticated_anchor_timestamp` |
| R7E-063 | BPR_FINAL → STATE_RECOGNITION | 2 | 1 | 1 | `aggregate_result` |
| R7E-064 | T → STATE_RECOGNITION | 3 | 2 | 1 | `final_anchor_request_id` |

## Specific structural gap: ACCTV output contract

The Crosswalk names the ACCTV consumer/producer artifact as `GitHub Account-Control Verification Attestation`, but the R2 schema catalog contains only `account-control-challenge.schema.json` and `account-control-challenge-lifecycle-event.schema.json`. Neither is a schema for the named verification-attestation output with the fields asserted by R7E-002/R7E-003. The package needs either a dedicated ACCTV verification result/attestation schema or a normative correction that precisely identifies which record is the DAG node output and which record is only the challenge input/lifecycle event.

## Interpretation and required remediation

1. Do not change the Policy digest or claim the current Crosswalk has passed contract conformance. The Policy canonical file remains unchanged by this audit.
2. For each missing field, choose explicitly whether the Crosswalk path is wrong, the consumer schema is incomplete, or the artifact boundary was modelled incorrectly.
3. Where a generic artifact reference is intended, use the actual `artifact_ref` contract (`artifact_type`, `artifact_id`, `schema_version`, `digest`) rather than inventing `policy_digest`, `policy_version`, `manifest_id` or `version` below the ref object. Keep producer-specific version fields at the consumer root where the schema requires them.
4. Create or explicitly map the ACCTV verification output schema; do not substitute the challenge object for the verification attestation.
5. After the normative resolution, update the Crosswalk and/or Schema 2 artifacts as a new candidate revision. Add automated tests asserting every Crosswalk field path exists, is required at the intended depth, has compatible type/format, and binds the exact producer output digest.
6. Rerun all 157 negative cases and the full local suite, then recompute any affected artifact digests and package checksums. The policy digest only changes if the immutable Policy JSON itself changes.

## What remains valid

- The 19-node / 64-edge / 3-forbidden-edge topology and the PR #804 DAG v2 identity comparison remain separately verified.
- The 157/157 local synthetic negative cases and 164/164 local unittest run remain accurate for the assertions they actually execute.
- Python/Node constrained-profile canonicalization and the current Policy digest remain reproducible because this supplemental audit did not modify Policy JSON or canonical bytes.
- None of these results proves live identity, GitHub account control, rights, witness independence, Registry deployment, external anchors or governance authority.

## Evidence files

- Machine-readable result: `audits/crosswalk-schema-contract-audit.json`.
- Reproducer: `tools/audit_crosswalk_schema_fields.py`.
- Source Crosswalk: `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json`.
- Schema catalog: `policy/Policy-v1.1.0-Candidate-R2.json` → `record_schema_catalog`.

**Final result:** `BLOCKED_ON_CROSSWALK_SCHEMA_FIELD_MISMATCH`. Candidate R2 remains unsigned and unadopted; this audit makes no implementation or governance authorization.
