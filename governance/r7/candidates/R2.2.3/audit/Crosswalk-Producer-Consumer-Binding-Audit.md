# Candidate R2.2.3 — Crosswalk Producer / Consumer Digest Binding Audit

**Policy digest:** `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6`  
**Result:** `PASS — LOCAL CONTRACT AND FIXTURE TESTS`  
**Direct DAG edges:** 64  
**Producer digest bindings:** 66 (64 primary + 2 witness disclosure component bindings)  
**Consumer field paths:** 143/143 present, required and type-checked  

## Digest source classes

| Producer digest source | Count | Rule |
|---|---:|---|
| `SCHEMA_REQUIRED_DIGEST_FIELD` | 54 | The producer schema requires a lowercase SHA-256 digest field. |
| `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | 9 | Hash the exact canonical Policy bytes with the v1.1.0 policy domain and NUL separator. |
| `CANONICAL_BYTES_SHA256` | 3 | Hash the exact canonical producer artifact bytes under the artifact contract. |

Every binding also requires exact lowercase SHA-256 equality and claim/version correlation. The consumer reference digest must equal the digest produced by the declared producer source; a similarly named field or matching display label is insufficient.

## Per-edge bindings

| Edge | Producer → Consumer | Producer schema/source | Producer digest field | Consumer field path | Mode |
|---|---|---|---|---|---|
| R7E-001 (P; DIRECT_DEPENDENCY) | P → S | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-002 (P; DIRECT_DEPENDENCY) | P → ACCTV | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `challenge.payload.policy_digest` | `EXACT_POLICY_OR_SCOPE_DIGEST_PROJECTION` |
| R7E-003 (S; DIRECT_DEPENDENCY) | S → ACCTV | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `challenge.payload.scope_manifest_digest` | `EXACT_POLICY_OR_SCOPE_DIGEST_PROJECTION` |
| R7E-004 (IDV; DIRECT_DEPENDENCY) | IDV → KEYBIND | `schemas/identity-verification-attestation.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `attestation_digest` | `identity_attestation_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-005 (P; DIRECT_DEPENDENCY) | P → E0 | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-006 (S; DIRECT_DEPENDENCY) | S → E0 | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-007 (IDV; DIRECT_DEPENDENCY) | IDV → E0 | `schemas/identity-verification-attestation.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `attestation_digest` | `identity_verification_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-008 (ACCTV; DIRECT_DEPENDENCY) | ACCTV → E0 | `schemas/account-control-verification-attestation.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `attestation_digest` | `account_control_verification_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-009 (KEYBIND; DIRECT_DEPENDENCY) | KEYBIND → E0 | `schemas/signing-key-binding-attestation.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `attestation_digest` | `signing_key_binding_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-010 (P; DIRECT_DEPENDENCY) | P → D | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `bootstrap_policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-011 (S; DIRECT_DEPENDENCY) | S → D | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-012 (E0; DIRECT_DEPENDENCY) | E0 → D | `schemas/e0-pre-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e0_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-013 (D; DIRECT_DEPENDENCY) | D → SIG | `schemas/founder-genesis-declaration.schema.json` / `CANONICAL_BYTES_SHA256` | `sha256(canonical_bytes(D))` | `signed_bytes_digest` | `DERIVED_CANONICAL_SOURCE_BYTES_SHA256` |
| R7E-014 (KEYBIND; DIRECT_DEPENDENCY) | KEYBIND → SIG | `schemas/signing-key-binding-attestation.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `attestation_digest` | `credential_binding_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-015 (D; DIRECT_DEPENDENCY) | D → WITNESS | `schemas/founder-genesis-declaration.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `declaration_digest` | `declaration_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-016 (SIG; DIRECT_DEPENDENCY) | SIG → WITNESS | `schemas/detached-declaration-signature.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `signature_digest` | `signature_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-017 (P; DIRECT_DEPENDENCY) | P → E1 | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-018 (S; DIRECT_DEPENDENCY) | S → E1 | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-019 (E0; DIRECT_DEPENDENCY) | E0 → E1 | `schemas/e0-pre-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e0_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-020 (D; DIRECT_DEPENDENCY) | D → E1 | `schemas/founder-genesis-declaration.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `declaration_digest` | `declaration_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-021 (SIG; DIRECT_DEPENDENCY) | SIG → E1 | `schemas/detached-declaration-signature.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `signature_digest` | `signature_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-022 (WITNESS; DIRECT_DEPENDENCY) | WITNESS → E1 | `schemas/witness-attestation.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `attestation_digest` | `witness_attestation_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-022 (WITNESS; DIRECT_PRODUCER_OUTPUT) | WITNESS → E1 | `schemas/witness-conflict-disclosure.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `disclosure_digest` | `witness_conflict_disclosure_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-023 (P; DIRECT_DEPENDENCY) | P → IA_PAYLOAD | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-024 (S; DIRECT_DEPENDENCY) | S → IA_PAYLOAD | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-025 (E0; DIRECT_DEPENDENCY) | E0 → IA_PAYLOAD | `schemas/e0-pre-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e0_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-026 (D; DIRECT_DEPENDENCY) | D → IA_PAYLOAD | `schemas/founder-genesis-declaration.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `declaration_digest` | `declaration_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-027 (SIG; DIRECT_DEPENDENCY) | SIG → IA_PAYLOAD | `schemas/detached-declaration-signature.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `signature_digest` | `signature_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-028 (E1; DIRECT_DEPENDENCY) | E1 → IA_PAYLOAD | `schemas/e1-post-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e1_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-029 (IA_PAYLOAD; DIRECT_DEPENDENCY) | IA_PAYLOAD → IA_RECEIPT_VERIFIED | `schemas/initial-anchor-payload.schema.json` / `CANONICAL_BYTES_SHA256` | `payload_digest` | `payload_digest` | `EXACT_DIGEST_EQUALITY` |
| R7E-030 (P; DIRECT_DEPENDENCY) | P → BPR_PRE20 | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-031 (S; DIRECT_DEPENDENCY) | S → BPR_PRE20 | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-032 (E0; DIRECT_DEPENDENCY) | E0 → BPR_PRE20 | `schemas/e0-pre-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e0_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-033 (D; DIRECT_DEPENDENCY) | D → BPR_PRE20 | `schemas/founder-genesis-declaration.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `declaration_digest` | `declaration_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-034 (SIG; DIRECT_DEPENDENCY) | SIG → BPR_PRE20 | `schemas/detached-declaration-signature.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `signature_digest` | `signature_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-035 (E1; DIRECT_DEPENDENCY) | E1 → BPR_PRE20 | `schemas/e1-post-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e1_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-035 (WITNESS; REFERENCED_COMPONENT_OF_PRODUCER_OUTPUT) | E1 → BPR_PRE20 | `schemas/witness-conflict-disclosure.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `disclosure_digest` | `witness_conflict_disclosure_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-036 (IA_RECEIPT_VERIFIED; DIRECT_DEPENDENCY) | IA_RECEIPT_VERIFIED → BPR_PRE20 | `schemas/anchor-receipt-verification.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `verification_event_digest` | `initial_anchor_verification_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-037 (P; DIRECT_DEPENDENCY) | P → T | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-038 (S; DIRECT_DEPENDENCY) | S → T | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-039 (E0; DIRECT_DEPENDENCY) | E0 → T | `schemas/e0-pre-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e0_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-040 (D; DIRECT_DEPENDENCY) | D → T | `schemas/founder-genesis-declaration.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `declaration_digest` | `declaration_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-041 (SIG; DIRECT_DEPENDENCY) | SIG → T | `schemas/detached-declaration-signature.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `signature_digest` | `signature_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-042 (E1; DIRECT_DEPENDENCY) | E1 → T | `schemas/e1-post-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e1_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-043 (IA_RECEIPT_VERIFIED; DIRECT_DEPENDENCY) | IA_RECEIPT_VERIFIED → T | `schemas/anchor-receipt-verification.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `verification_event_digest` | `initial_anchor_verification_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-044 (BPR_PRE20; DIRECT_DEPENDENCY) | BPR_PRE20 → T | `schemas/bpr-pre20.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `report_digest` | `bpr_pre20_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-045 (BPR_PRE20; DIRECT_DEPENDENCY) | BPR_PRE20 → BP20_RESULT | `schemas/bpr-pre20.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `report_digest` | `bpr_pre20_digest` | `EXACT_DIGEST_EQUALITY` |
| R7E-046 (T; DIRECT_DEPENDENCY) | T → BP20_RESULT | `schemas/terminal-transition-intent.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `intent_digest` | `terminal_intent_digest` | `EXACT_DIGEST_EQUALITY` |
| R7E-047 (BPR_PRE20; DIRECT_DEPENDENCY) | BPR_PRE20 → BPR_FINAL | `schemas/bpr-pre20.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `report_digest` | `bpr_pre20_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-048 (T; DIRECT_DEPENDENCY) | T → BPR_FINAL | `schemas/terminal-transition-intent.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `intent_digest` | `terminal_intent_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-049 (BP20_RESULT; DIRECT_DEPENDENCY) | BP20_RESULT → BPR_FINAL | `schemas/bp20-result.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `result_digest` | `bp20_result_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-050 (P; DIRECT_DEPENDENCY) | P → FA_PAYLOAD | `policy/Policy-v1.1.0-Candidate-R2.2.3.json` / `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES` | `policy_digest` | `policy_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-051 (S; DIRECT_DEPENDENCY) | S → FA_PAYLOAD | `schemas/project-scope-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `scope_manifest_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-052 (E0; DIRECT_DEPENDENCY) | E0 → FA_PAYLOAD | `schemas/e0-pre-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e0_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-053 (D; DIRECT_DEPENDENCY) | D → FA_PAYLOAD | `schemas/founder-genesis-declaration.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `declaration_digest` | `declaration_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-054 (SIG; DIRECT_DEPENDENCY) | SIG → FA_PAYLOAD | `schemas/detached-declaration-signature.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `signature_digest` | `signature_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-055 (E1; DIRECT_DEPENDENCY) | E1 → FA_PAYLOAD | `schemas/e1-post-signing-evidence-manifest.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `manifest_digest` | `e1_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-056 (IA_RECEIPT_VERIFIED; DIRECT_DEPENDENCY) | IA_RECEIPT_VERIFIED → FA_PAYLOAD | `schemas/anchor-receipt-verification.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `verification_event_digest` | `initial_anchor_verification_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-057 (BPR_PRE20; DIRECT_DEPENDENCY) | BPR_PRE20 → FA_PAYLOAD | `schemas/bpr-pre20.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `report_digest` | `bpr_pre20_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-058 (T; DIRECT_DEPENDENCY) | T → FA_PAYLOAD | `schemas/terminal-transition-intent.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `intent_digest` | `terminal_intent_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-059 (BP20_RESULT; DIRECT_DEPENDENCY) | BP20_RESULT → FA_PAYLOAD | `schemas/bp20-result.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `result_digest` | `bp20_result_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-060 (BPR_FINAL; DIRECT_DEPENDENCY) | BPR_FINAL → FA_PAYLOAD | `schemas/bpr-final.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `report_digest` | `bpr_final_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-061 (FA_PAYLOAD; DIRECT_DEPENDENCY) | FA_PAYLOAD → FA_RECEIPT_VERIFIED | `schemas/final-anchor-payload.schema.json` / `CANONICAL_BYTES_SHA256` | `payload_digest` | `payload_digest` | `EXACT_DIGEST_EQUALITY` |
| R7E-062 (FA_RECEIPT_VERIFIED; DIRECT_DEPENDENCY) | FA_RECEIPT_VERIFIED → STATE_RECOGNITION | `schemas/anchor-receipt-verification.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `verification_event_digest` | `final_anchor_verification_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-063 (BPR_FINAL; DIRECT_DEPENDENCY) | BPR_FINAL → STATE_RECOGNITION | `schemas/bpr-final.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `report_digest` | `bpr_final_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |
| R7E-064 (T; DIRECT_DEPENDENCY) | T → STATE_RECOGNITION | `schemas/terminal-transition-intent.schema.json` / `SCHEMA_REQUIRED_DIGEST_FIELD` | `intent_digest` | `terminal_intent_ref.digest` | `ARTIFACT_REFERENCE_DIGEST_EQUALITY` |

## Automated checks

- 565 Crosswalk/Schema contract tests passed, including positive valid instances, one-at-a-time field removal, wrong primitive type, and producer-digest match/mismatch checks for every primary edge binding and both additional witness disclosure component bindings.
- Policy digest reproduction test recomputes the policy domain-separated digest from the exact canonical Policy bytes.
- ACCTV contract test checks that challenge profile/domain in the challenge and verification output Schema match the Policy V2 challenge domain.
- Validator checks all 143 declared consumer field paths exist, are required at each object level, and have the declared type/format.
- Validator requires the Crosswalk edge records and Policy `artifact_contracts.edge_contracts` records to be exactly equal.

## ACCTV producer / consumer boundary

- Challenge input: `ACCOUNT_CONTROL_CHALLENGE` — immutable issuance record with exactly five typed payload fields.
- ACCTV output: `ACCOUNT_CONTROL_VERIFICATION_ATTESTATION` — signed verification result binding the challenge digest, actual authenticated GitHub actor numeric ID, expected numeric ID, outcome, evidence event and verifier identity.
- Challenge lifecycle event: separate append-only consume/invalidate/expire/reissue record. It is not an ACCTV output and cannot be substituted for the signed verification result.

## Limitations

These checks validate Candidate R2.2.3 schemas, local fixtures and digest-linking code. They do not establish real GitHub actor identity, live challenge delivery, natural-person identity, signing-key custody, repository/content rights, witness independence, deployed Registry integrity or external Anchor receipts. They are not GitHub CI.

**Disposition:** Candidate R2.2.3 remains `DRAFT_UNSIGNED_UNADOPTED`; the Model B trust root is not established and implementation is not authorized.
