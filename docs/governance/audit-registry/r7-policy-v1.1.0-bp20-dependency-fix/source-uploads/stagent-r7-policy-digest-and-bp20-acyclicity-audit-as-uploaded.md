# Stagent R-7 — Policy v1 Digest Integrity and BP-20 Acyclicity Remediation

**Classification:** Read-only design remediation and independent consistency review  
**Repository baseline supplied:** `c51306868ce04f9d15413201c727c05c6ad40372`  
**Selected model:** Model B; final and not reopened  
**Trust state:** `MODEL_B_SELECTED`  
**Signing / implementation authorization:** NONE

## Executive conclusion

The BP-20 circularity can be removed with the explicitly acyclic sequence:

`BPR-PRE-20 → T → BP-20 → BPR-FINAL → Final Establishment Anchor → state recognition`.

A machine-checkable graph and a standard-library Python validation script are supplied as companion files. The graph was validated: 19 nodes, 62 edges, `RESULT=ACYCLIC`.

The Policy v1 digest cannot be certified in this audit because the two exact named JSON files were not present in the current working directory or upload mount. There is also a hash-format discrepancy: the digest printed in the request, `369a3e384189d16e15413201c727c05c6ad40372`, has 40 hexadecimal characters, whereas SHA-256 must be 64 hexadecimal characters. It is not a valid SHA-256 digest. The prior 64-character candidate `369a3e384189d16b7ceed10647617c7c1ce0e621aaaa02feee298cfb19468e5d` was produced in the earlier draft using Python's standard `json.dumps(sort_keys=True, ...)`; that does not independently prove RFC 8785 JCS conformance. The other 64-character reference `f9d650...` must not be reused, but a full global file occurrence audit is blocked until the exact files are supplied in this session.

Correcting BP-20 changes normative policy content. Preserve the original Policy v1 bytes unchanged; create a new candidate policy version (recommended `1.1.0`) containing the corrected BP-20, aggregate rule, and anchor protocol. The first Genesis Declaration adopts that exact candidate policy digest through its own constitutive signature; no prior PO or separate policy approver is required. Do not use the old v1 digest for the new policy version.

The final declaration, Scope Manifest, E0, Initial Anchor, BPR records and Final Anchor digests cannot be frozen until their exact final contents and evidence references exist. A digest over placeholder templates would not be a signing digest.

**Final disposition: `BLOCKED_ON_DESIGN_REMEDIATION_AND_EXTERNAL_EVIDENCE`**.

---

## 1. Policy v1 digest integrity verification

### 1.1 Exact source-file availability

Requested inputs:

- `Stagent_R7_Bootstrap_Policy_v1_DRAFT.json`
- `Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json`

Neither file was found in `/mnt/data`, in the available mounted files, or by a filesystem search for the exact filenames. Consequently this audit could not:

- parse both exact source files;
- compare their parsed JSON objects;
- compare the canonical file byte-for-byte with JCS output;
- compute the exact Policy v1 digest from the supplied canonical bytes;
- search every occurrence of the old digest in the exact declaration and Scope Manifest templates.

This is `NOT_VERIFIABLE`, not a pass.

### 1.2 Hash-format discrepancy

The digest string printed in the request is:

`369a3e384189d16e15413201c727c05c6ad40372`

It contains 40 hexadecimal characters. SHA-256 outputs 32 bytes, represented by 64 hexadecimal characters. Therefore the printed string cannot be accepted as the specified SHA-256 digest. It may be a truncated value or a transcription error; this audit does not guess the missing characters.

Other values appearing in the preceding package history:

| Value | Length | Assessment |
|---|---:|---|
| `f9d650adf6dc6ecf41767353244ae3e2bae381efbf4c2a5af201ad9f6e98bf79` | 64 hex | Old/inconsistent reference identified by the user; do not reuse without exact source verification. |
| `369a3e384189d16e15413201c727c05c6ad40372` | 40 hex | Invalid as a SHA-256 digest. |
| `369a3e384189d16b7ceed10647617c7c1ce0e621aaaa02feee298cfb19468e5d` | 64 hex | Prior draft candidate from Python standard JSON serialization; not independently established as RFC 8785 JCS. |

No value in this table is certified as the Policy v1 SHA-256 digest.

### 1.3 Canonicalization requirements and implementation finding

Required digest formula:

```text
lowercase_hex(
  SHA-256(
    UTF8("STAGENT-R7-BOOTSTRAP-POLICY-V1")
    || 0x00
    || RFC8785_JCS(policy_object_without_digest_field)
  )
)
```

The earlier draft generation used Python's standard `json.dumps(..., sort_keys=True, separators=(",", ":"), ensure_ascii=False)`. This creates deterministic JSON for that particular object, but is not itself proof of RFC 8785 conformance. Python key ordering, JSON number formatting and escaping must meet the JCS rules; merely sorting Python keys is insufficient evidence.

Environment check performed in this session:

- Python modules `rfc8785`, `jcs`, and `canonicaljson`: not installed.
- Node modules `json-canonicalize`, `canonicalize`, `jcs`, and `@digitalbazaar/canonicalize`: not found.
- `orjson` is present, but was not used or represented as an RFC 8785 JCS implementation.

Required reproducible verification when the two exact files are available:

1. Parse both JSON documents with duplicate-key detection enabled.
2. Compare their parsed data models for exact equality.
3. Canonicalize the parsed object with a pinned, separately identified RFC 8785 implementation.
4. Compare canonical UTF-8 bytes byte-for-byte with the `.canonical.json` file.
5. Recompute the domain-separated SHA-256 digest using the formula above.
6. Record implementation name/version, package source or release digest, runtime version, command, input file SHA-256 values, canonical byte length and final digest.
7. Independently repeat with a second JCS-conformant implementation or independently reviewed reference implementation before signing.

Until these checks pass, the digest is `NOT_VERIFIABLE`.

### 1.4 Policy versioning requirement

BP-20's correction changes normative acceptance semantics. The original Policy v1 content must not be edited in place or silently re-digested.

Recommended handling:

- Preserve original Policy v1.0.0 bytes and their eventual verified digest as an immutable historical artifact.
- Prepare candidate Policy v1.1.0 with the corrected BP-20, BPR-PRE-20/BPR-FINAL definitions, aggregate rules and two-stage anchor protocol.
- Freeze candidate v1.1.0 content and canonical bytes.
- Compute a new domain-separated digest for v1.1.0 using a version-specific domain string, e.g. `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0`.
- The first Founder Genesis Declaration adopts the exact v1.1.0 ID/version/digest through its own signature. No prior PO or separate policy approver is required.
- Candidate v1.1.0 remains pending activation until every bootstrap predicate, both anchors and terminal state recognition pass.

This preserves Policy v1 and prevents the corrected semantics from being misrepresented as the old policy bytes.

---

## 2. Digest reference crosswalk

The old `f9d650...` reference must be removed from the declaration, Scope Manifest, E0, E1 and downstream anchor/report templates. Its replacement depends on the exact policy version adopted. Do not replace it with the 40-character string in the request.

| Artifact / field | Correct reference rule | Final digest status |
|---|---|---|
| Original Policy v1 | Exact verified digest of immutable v1 bytes | NOT_VERIFIABLE |
| Candidate Policy v1.1.0 | New digest after BP-20 change and exact canonicalization | NOT_COMPUTED |
| Genesis Declaration `policy_digest` | Exact adopted policy version's digest; recommended v1.1.0 candidate | PENDING |
| Scope Manifest `policy_digest` | Same policy ID/version/digest as the declaration | PENDING |
| Scope Manifest digest `S` | SHA-256 of final canonical manifest with exact claim/policy/resource fields | NOT_COMPUTABLE until filled/frozen |
| E0 `policy_digest` | Same adopted policy digest | PENDING |
| E0 `scope_manifest_digest` | Exact frozen `S` | PENDING |
| E0 digest | SHA-256 of final canonical E0 evidence references | NOT_COMPUTABLE until evidence refs frozen |
| Declaration `scope_manifest_digest` | Exact `S` | PENDING |
| Declaration `pre_signing_evidence_manifest_digest` | Exact E0 digest | PENDING |
| Declaration digest `D` | Digest of exact canonical declaration payload | Post-freeze/signature input |
| Signature digest `SIG` | Digest/reference for detached signature bytes | Post-signing |
| E1 digest | Post-signing evidence manifest binding D, SIG and Witness evidence | Post-signing |
| Initial Anchor payload digest | Exact payload binding P, S, E0, D, SIG and E1 | Post-signing |
| BPR-PRE-20 digest | Frozen report BP-01..BP-19 and verified Initial Anchor | Post-verification |
| Terminal Intent digest `T` | Frozen intent referencing BPR-PRE-20 and upstream digests | Post-BPR-PRE-20 |
| BPR-FINAL digest | Final report including BP-20 result and references to BPR-PRE-20/T | Post-BP-20 |
| Final Anchor payload digest | Binds BPR-FINAL, T and upstream digests | Post-BPR-FINAL |

### 2.1 Exact template changes required

For the Founder Genesis Declaration:

```yaml
bootstrap_policy:
  policy_id: STAGENT-R7-BOOTSTRAP-POLICY
  policy_version: "1.1.0"  # proposed candidate; freeze only after review
  policy_digest: "sha256:[verified candidate v1.1.0 digest]"
  adoption_method: FIRST_GENESIS_DECLARATION_SIGNATURE
```

For the Project Governance Scope Manifest:

```yaml
bootstrap_policy:
  policy_id: STAGENT-R7-BOOTSTRAP-POLICY
  policy_version: "1.1.0"
  policy_digest: "sha256:[same verified candidate v1.1.0 digest]"
```

For E0:

```yaml
policy:
  id: STAGENT-R7-BOOTSTRAP-POLICY
  version: "1.1.0"
  digest: "sha256:[same verified candidate v1.1.0 digest]"
scope_manifest:
  digest: "sha256:[final frozen S]"
```

These are corrected reference rules, not final values. Exact source templates were unavailable, so a line-by-line global correction has not been performed.

---

## 3. Corrected Genesis Declaration template

```yaml
document_type: STAGENT_FOUNDER_GENESIS_DECLARATION
schema_version: "1"
status: UNSIGNED_DRAFT
claim_id: "[unique immutable claim ID]"
declaration_version: 1
project_id: STAGENT
repository_id: "1439783319"
selected_bootstrap_model: MODEL_B_FOUNDER_GOVERNED_GENESIS

bootstrap_policy:
  policy_id: STAGENT-R7-BOOTSTRAP-POLICY
  policy_version: "1.1.0"  # candidate; requires frozen content and digest
  schema_version: "[exact schema version]"
  policy_digest: "sha256:[verified candidate policy digest]"
  adoption_method: FIRST_GENESIS_DECLARATION_SIGNATURE
  prior_product_owner_required: false
  prior_policy_approver_required: false
  activation: ONLY_AFTER_BP01_BP19_BP20_AND_BOTH_ANCHORS_PASS

scope_manifest:
  manifest_id: "[unique ID]"
  version: 1
  digest: "sha256:[final frozen S]"

pre_signing_evidence_manifest:
  manifest_id: "[E0 ID]"
  version: 1
  digest: "sha256:[final frozen E0]"

founder_claimant:
  verified_identity_subject_ref: "[independent identity attestation]"
  github_numeric_user_id: "[independently observed immutable numeric ID]"
  account_control_attestation_ref: "[fresh challenge evidence]"
  signing_key_fingerprint: "[public fingerprint only]"
  signing_key_binding_ref: "[independent credential attestation]"

constitutive_assumption:
  accepted: true
  external_appointment_claimed: false
  text: >-
    I constitute the initial bounded internal Stagent project-governance
    authority under Model B. This is a founder self-establishment assumption,
    not an externally proven appointment. No authority is effective before
    all mandatory predicates and both external anchors are independently
    verified. Resources without separate control, rights and authority
    evidence are excluded.

role_mapping:
  stagent_project_governance_principal: SAME_VERIFIED_HUMAN_SUBJECT
  stagent_product_owner: SAME_VERIFIED_HUMAN_SUBJECT
  runtime_user_authority: SEPARATE_PROJECT_SPECIFIC_PRINCIPAL
  supervisor_execution_authority: NONE
  daemon_lifecycle_authority: PRESERVED

signature:
  canonicalization: RFC8785_JCS
  canonicalization_profile_version: "[pinned implementation/profile]"
  signature_algorithm: "[approved profile]"
  public_key_fingerprint: "[PENDING]"
  signature_ref: "[PENDING]"
  signed_payload_digest: "sha256:[PENDING]"
  signed_at: "[authenticated timestamp]"

initial_anchor:
  request_id: "[preallocated request ID]"
  receipt_ref: "[post-anchor verification record; not in anchor payload]"

authority_effect:
  target_state: AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION
  effective_at: FINAL_ANCHOR_RECEIPT_TIMESTAMP_AFTER_VERIFICATION
  retroactive_effect: false
```

---

## 4. Corrected Scope Manifest template

```yaml
document_type: STAGENT_PROJECT_GOVERNANCE_SCOPE_MANIFEST
schema_version: "1"
manifest_id: "[unique ID]"
version: 1
claim_id: "[Genesis claim ID]"
bootstrap_policy:
  id: STAGENT-R7-BOOTSTRAP-POLICY
  version: "1.1.0"
  digest: "sha256:[same verified candidate policy digest]"
default: DENY

governance_domain:
  project: Stagent
  permitted_internal_decisions:
    - Stagent product objectives and priorities
    - Stagent internal product/design decisions
    - Stagent internal governance and task-registration decisions
    - Explicit operation-specific authorizations within established scope
  limitation: Internal governance does not bind non-consenting contributors or third parties.

resources:
  - resource_id: "[unique ID]"
    resource_type: "[repository | service | domain | other]"
    canonical_identifier: "[immutable identifier]"
    operational_control:
      status: PENDING
      evidence_ref: "[PENDING]"
    rights:
      status: PENDING
      evidence_ref: "[license | contract | assignment | consent | other]"
    governance_authority:
      status: PENDING
      evidence_ref: "[specific authority basis]"
    permitted_operations: []
    prohibited_operations: []
    inclusion_status: EXCLUDED_PENDING_EVIDENCE

mandatory_exclusions:
  - third_party_ip_without_specific_rights_evidence
  - contributor_rights_without_applicable_agreement_or_consent
  - employer_customer_or_organizational_resources_without_separate_authority
  - disputed_or_unidentified_resources
  - source_code_authorship_or_ownership_inferred_from_commit_metadata
  - repository_content_rights_inferred_from_administrator_permissions

change_control:
  additions_require_new_version: true
  additions_require_new_digest: true
  additions_require_independent_rights_review: true
  additions_require_applicable_anchor: true
  no_retroactive_inclusion: true
```

A resource is INCLUDED only if the exact operation passes all three tests: operational control, relevant rights/permission, and governance authority. Unknown or disputed facts mean EXCLUDED or SUSPENDED. GitHub repository administration does not establish copyright ownership or contributor rights.

---

## 5. Corrected E0 pre-signing evidence manifest

E0 is frozen before the declaration is signed. Its challenge inputs must not depend on E0's own digest. A fresh account/signing-key challenge can be bound to the preallocated claim ID, policy digest, scope digest and a one-time nonce; E0 then records the resulting attestation digest.

```yaml
document_type: STAGENT_R7_PRE_SIGNING_EVIDENCE_MANIFEST
schema_version: "1"
manifest_id: "[E0 ID]"
version: 1
claim_id: "[same Genesis claim ID]"

policy:
  id: STAGENT-R7-BOOTSTRAP-POLICY
  version: "1.1.0"
  digest: "sha256:[same verified candidate policy digest]"
scope_manifest:
  id: "[manifest ID]"
  version: 1
  digest: "sha256:[final frozen S]"

evidence:
  natural_person_identity:
    reference: "[verifier-issued attestation reference]"
    digest: "sha256:[attestation digest]"
  github_account_observation:
    numeric_user_id: "[authenticated API observation]"
    reference: "[observation reference]"
    digest: "sha256:[observation digest]"
  github_account_control:
    challenge_id: "[single-use ID]"
    challenge_bound_to: [claim_id, policy_digest, scope_manifest_digest]
    event_reference: "[authenticated event reference]"
    digest: "sha256:[challenge evidence digest]"
  signing_credential_binding:
    public_key_fingerprint: "[public fingerprint]"
    reference: "[independent binding attestation]"
    digest: "sha256:[attestation digest]"

excluded_from_E0:
  - genesis_declaration_digest
  - genesis_declaration_signature
  - witness_attestation
  - witness_conflict_disclosure
  - initial_anchor_receipt
  - BPR_PRE20
  - terminal_transition_intent
  - BPR_FINAL
  - final_anchor_receipt

integrity:
  canonicalization: RFC8785_JCS
  digest_algorithm: SHA-256
  digest: "sha256:[computed after exact E0 bytes are frozen]"
```

E0 references P and S. The declaration references P, S and E0. E0 must not reference the declaration digest or signature, so no cycle is formed.

---

## 6. Revised BP-20 acceptance condition

**BP-20 — Terminal Transition Intent Acyclicity and Completeness**

BP-20 passes only if:

1. A frozen `BPR-PRE-20` exists and all BP-01 through BP-19 are individually PASS for the same claim ID, declaration version, policy digest, Scope Manifest digest, E0/E1 digests and verified Initial Genesis Anchor receipt.
2. An immutable Terminal Transition Intent `T` exists.
3. T references the exact `BPR-PRE-20` digest.
4. T references the exact upstream policy, declaration, signature, scope, E0, E1 and Initial Anchor digests.
5. `T.target_state` is exactly `AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION`.
6. T contains a preallocated Final Establishment Anchor request ID.
7. T defines `authority_effective_at` as the authenticated timestamp in the subsequently verified Final Establishment Anchor receipt.
8. T contains no reference to `BPR-FINAL`, its digest, or any value computed from BP-20.
9. T contains no unresolved placeholders, missing fields or inconsistent upstream digests.
10. BPR-PRE-20 and T have verifiable provenance and signatures under the frozen candidate policy.

BP-20 verifies that the transition intent is complete and acyclic. It does **not** assert that BPR-FINAL or the Final Establishment Anchor already exists.

---

## 7. Record definitions

### 7.1 BPR-PRE-20 — frozen pre-terminal report

```yaml
document_type: STAGENT_R7_BOOTSTRAP_VERIFICATION_REPORT_PRE20
schema_version: "1"
report_id: "[unique ID]"
claim_id: "[claim ID]"
declaration_version: 1
policy_digest: "sha256:[P]"
scope_manifest_digest: "sha256:[S]"
E0_digest: "sha256:[E0]"
declaration_digest: "sha256:[D]"
signature_digest: "sha256:[SIG]"
E1_digest: "sha256:[E1]"
initial_anchor_payload_digest: "sha256:[IA payload]"
initial_anchor_receipt_digest: "sha256:[verified IA receipt]"
predicate_range: BP-01..BP-19
results:
  BP-01: {disposition: PASS, evidence_refs: []}
  # Every predicate BP-01 through BP-19 appears exactly once.
aggregate:
  required: 19
  pass: 19
  non_pass: 0
  result: PASS
status: FROZEN
report_digest: "sha256:[BPR-PRE-20 digest]"
verifier_identity_ref: "[independent verifier]"
verifier_signature_ref: "[signature]"
created_at: "[authenticated timestamp]"
```

BPR-PRE-20 contains BP-01..BP-19 only. It contains no BP-20 result, no T digest and no BPR-FINAL digest. Corrections create a new report version; changes to any upstream digest invalidate the report for establishment purposes.

### 7.2 T — immutable Terminal Transition Intent

```yaml
document_type: STAGENT_R7_TERMINAL_TRANSITION_INTENT
schema_version: "1"
transition_id: "[unique ID]"
claim_id: "[claim ID]"
declaration_version: 1
pre20_report:
  report_id: "[BPR-PRE-20 ID]"
  digest: "sha256:[BPR-PRE-20 digest]"
  aggregate_result: PASS
upstream_digests:
  policy: "sha256:[P]"
  scope_manifest: "sha256:[S]"
  E0: "sha256:[E0]"
  declaration: "sha256:[D]"
  signature: "sha256:[SIG]"
  E1: "sha256:[E1]"
  initial_anchor_payload: "sha256:[IA payload]"
  initial_anchor_receipt: "sha256:[verified IA receipt]"
target_state: AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION
final_anchor_request_id: "[preallocated request ID]"
authority_effective_at_rule: "Final Anchor receipt timestamp after independent receipt verification"
contains_BPR_FINAL_digest: false
contains_final_anchor_receipt: false
contains_unresolved_placeholders: false
created_at: "[authenticated timestamp]"
transition_intent_digest: "sha256:[T digest]"
verifier_signature_ref: "[signature]"
```

T is immutable. It references BPR-PRE-20, not BPR-FINAL.

### 7.3 BPR-FINAL — completed report

```yaml
document_type: STAGENT_R7_BOOTSTRAP_VERIFICATION_REPORT_FINAL
schema_version: "1"
report_id: "[unique ID]"
claim_id: "[claim ID]"
declaration_version: 1
pre20_report_digest: "sha256:[BPR-PRE-20]"
transition_intent_digest: "sha256:[T]"
predicate_results:
  BP-01_to_BP-19:
    source: "exact immutable results from BPR-PRE-20"
  BP-20:
    disposition: PASS
    checked_BPR_PRE20_digest: "sha256:[BPR-PRE-20]"
    checked_T_digest: "sha256:[T]"
    checks:
      - frozen_pre20_report
      - BP01_to_BP19_all_pass
      - T_references_exact_pre20_digest
      - all_upstream_digests_match
      - exact_target_state
      - final_anchor_request_id_present
      - correct_effective_time_rule
      - T_has_no_BPR_FINAL_reference
      - T_has_no_final_anchor_receipt
      - no_unresolved_placeholders
aggregate:
  required: 20
  pass: 20
  non_pass: 0
  result: PASS
status: FROZEN
report_digest: "sha256:[BPR-FINAL digest]"
verifier_identity_ref: "[independent verifier]"
verifier_signature_ref: "[signature]"
created_at: "[authenticated timestamp]"
```

BPR-FINAL aggregates BP-01..BP-19 by immutable reference to BPR-PRE-20 and includes BP-20's result against T. T never references BPR-FINAL.

---

## 8. Two-stage external anchoring

### 8.1 Initial Genesis Anchor

Payload binds:

- exact signed Genesis Declaration bytes and signature;
- exact adopted Bootstrap Policy bytes and digest;
- exact Scope Manifest bytes and digest;
- E0 and all E0 component evidence digests;
- E1, including Witness attestation and conflict disclosure digests;
- claim ID and declaration version.

The receipt is not included in the payload it anchors. A separate verifier retrieves the receipt independently and checks service/log identity, exact payload digest, timestamp/inclusion proof and retrieval integrity. BP-13 records this result.

### 8.2 Final Establishment Anchor

After BPR-FINAL is frozen, construct T if not already frozen from BPR-PRE-20 as above, evaluate BP-20, and freeze BPR-FINAL. The Final Anchor payload binds:

- BPR-FINAL digest;
- T digest;
- BPR-PRE-20 digest;
- exact P, S, E0, D, SIG, E1 digests;
- Initial Anchor payload and receipt digests;
- exact target state `AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION`;
- preallocated Final Anchor request ID.

The Final Anchor receipt is not included in its own payload. A separate verifier validates the receipt. Only after that verification may a separate append-only state-recognition event reference the final receipt digest and record the terminal state. The recognition event is not fed back into the Final Anchor payload.

Failure or unavailable receipt means no authority establishment.

---

## 9. Acyclic digest dependency graph

The companion JSON defines 19 nodes and 62 dependency edges. Direction is `dependency -> dependent`.

Key subgraph:

```text
BPR-PRE-20 ──┐
             ├──> BP-20 result ──┐
T ───────────┘                   │
BPR-PRE-20 ─────────────────────┤
T ──────────────────────────────┤──> BPR-FINAL ──┐
                                             │
T ──────────────────────────────────────────┤
                                             ▼
                                      Final Anchor
                                             │
                                             ▼
                                  Receipt verification
                                             │
                                             ▼
                                  State-recognition event
```

Forbidden edges:

- `BPR-FINAL -> T`
- `FA_RECEIPT_VERIFIED -> FA_PAYLOAD`
- `STATE_RECOGNITION -> FA_PAYLOAD`

The graph was checked by `Stagent_R7_Acyclicity_Validation.py`, which applies Kahn's topological-sort algorithm, rejects unknown nodes, duplicate dependencies and self-edges, checks the forbidden-edge list, and asserts the BP-20 dependency constraints.

Validated result:

```text
RESULT=ACYCLIC
NODE_COUNT=19
EDGE_COUNT=62
TOPOLOGICAL_ORDER=P -> IDV -> ACCTV -> S -> KEYBIND -> E0 -> D -> SIG -> WITNESS -> E1 -> IA_PAYLOAD -> IA_RECEIPT_VERIFIED -> BPR_PRE20 -> T -> BP20_RESULT -> BPR_FINAL -> FA_PAYLOAD -> FA_RECEIPT_VERIFIED -> STATE_RECOGNITION
```

This validates the proposed graph only. It does not validate real artifact bytes, signatures, receipts or evidence.

---

## 10. Revised state transitions

1. `MODEL_B_SELECTED` — selection only; current state.
2. `POLICY_CANDIDATE_FROZEN` — corrected candidate policy version and digest frozen; no authority.
3. `PACKAGE_PREPARED` — final Scope Manifest and E0 frozen; still unsigned.
4. `GENESIS_DECLARATION_SIGNED` — signed exact declaration adopting the exact policy/scope/E0 digests; claimant still has no active authority.
5. `POLICY_ADOPTED_PENDING_ACTIVATION` — adoption occurs through the declaration signature; not operational.
6. `INITIAL_GENESIS_ANCHOR_VERIFIED` — signed package and E1 are independently anchored.
7. `BPR_PRE20_VERIFIED` — BP-01..BP-19 all pass and BPR-PRE-20 is frozen.
8. `TERMINAL_INTENT_FROZEN` — T references BPR-PRE-20 and upstream digests.
9. `BP20_VERIFIED` — BP-20 validates BPR-PRE-20 and T.
10. `BPR_FINAL_FROZEN` — aggregates BP-01..BP-20 and references BPR-PRE-20/T.
11. `FINAL_ESTABLISHMENT_ANCHOR_VERIFIED` — receipt independently validates BPR-FINAL, T and upstream digests.
12. `AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION` — separate state-recognition event is appended after final receipt verification; effective time is the authenticated Final Anchor timestamp, with recognition recorded after verification.

Any missing, stale, conflicting, revoked or unverifiable evidence results in `BLOCKED` or `AUTHORITY_DISPUTED_OR_SUSPENDED`. A localized resource-rights dispute excludes/suspends only that resource and affected operations if the root remains sound; root-level identity, signature, Witness or anchor compromise suspends all governance authority.

---

## 11. Full consistency crosswalk

| Previous element | Required correction | Status in this audit |
|---|---|---|
| Policy v1 hash `f9d650...` | Remove; never copy forward | Exact global occurrence audit blocked by missing files |
| Prompt-supplied 40-character `369a...` | Reject as SHA-256 digest; obtain full 64-hex value from exact bytes | Identified invalid length |
| Earlier 64-character Python stdlib candidate | Do not treat as JCS-verified | Corrected status |
| Policy v1 JSON/canonical JSON | Parse, compare, JCS byte-compare, recompute | Blocked: files unavailable |
| BP-20 inside Policy v1 | Preserve v1; move substantive correction into candidate new policy version | Required versioning remediation |
| Declaration policy reference | Bind exact new policy version/digest | Template corrected; final digest pending |
| Scope Manifest policy reference | Same exact policy version/digest | Template corrected; final S pending |
| E0 policy and scope references | Same exact P and S | Template corrected; final E0 pending |
| E1 | Bind D/SIG/Witness evidence; exclude Initial Anchor receipt | Corrected design |
| BPR-PRE-20 | Freeze BP-01..BP-19 only | Defined |
| T | Reference BPR-PRE-20 only; never BPR-FINAL | Defined |
| BP-20 | Validate BPR-PRE-20 and T | Corrected condition defined |
| BPR-FINAL | Aggregate BP-01..BP-20, reference BPR-PRE-20/T | Defined |
| Final Anchor | Bind BPR-FINAL, T, all upstream digests | Defined |
| Final Anchor receipt | Separate receipt-verification event, not in payload | Defined |
| Terminal authority state | Require verified Final Anchor and separate recognition event | Defined |

---

## 12. Remaining blockers and final signing-readiness answer

### Design/artifact blockers

1. The exact Policy v1 JSON and canonical JSON files must be supplied in the current working context.
2. The supplied 40-character digest must be corrected or explained; it cannot be SHA-256.
3. An independently identified and pinned RFC 8785 JCS implementation must reproduce the exact canonical bytes and digest.
4. Original Policy v1 must remain immutable. BP-20 correction requires a new policy version and digest; candidate v1.1.0 content must be frozen.
5. Exact Declaration, Scope Manifest and E0 templates must be available for global stale-reference search and correction.
6. The final Scope Manifest and E0 must be completed with real claim identifiers and evidence references before S and E0 can be calculated.

### External evidence blockers

- natural-person identity attestation;
- immutable GitHub numeric user ID and fresh account-control verification;
- signing-credential binding and signature;
- Witness identity, attestation and independence/COI assessment;
- resource control/rights/authority evidence for every included resource (unsupported resources remain excluded);
- Initial Genesis Anchor receipt;
- completed BPR-PRE-20, T, BP-20 and BPR-FINAL;
- Final Establishment Anchor receipt and independent verification.

### Explicit answer

**Can the first Model B Genesis Declaration now be treated as ready for human signing? No.**

The BP-20 dependency design is now acyclic and machine-validated. Policy v1 digest consistency is not verified because exact files are absent and the supplied digest has only 40 hex characters. The substantive BP-20 correction requires a new candidate policy version. The final Scope Manifest and E0 are not frozen, and external evidence is not supplied.

**Final disposition: `BLOCKED_ON_DESIGN_REMEDIATION_AND_EXTERNAL_EVIDENCE`.**

No declaration was signed or submitted. No key was generated. No identity, account control, credential, Witness or anchor was verified or created. No repository file, branch, issue, PR or task status was changed. No implementation, downstream decision, PR, merge, runtime acceptance or release authorization is granted.