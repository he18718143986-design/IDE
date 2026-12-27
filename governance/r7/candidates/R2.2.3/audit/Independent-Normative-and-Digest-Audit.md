# Stagent R-7 — Candidate R2.2.3 Independent Normative Freeze Review

**Review date:** 2026-12-26  
**Policy:** `STAGENT-R7-BOOTSTRAP-POLICY` v1.1.0  
**Candidate:** `R2.2.3` (local-only child of immutable Candidate R2.2)  
**Document Schema / Predicate Schema:** `2 / 2`  
**Disposition:** `PASS_FOR_HUMAN_FREEZE_DECISION`  
**Policy lifecycle:** `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`  
**Repository / GitHub mutation:** `NONE`

## 1. Executive decision

The requested R2.2.3 corrections are complete in a new local candidate. The parent R2.2 ZIP and its checksum are preserved byte-for-byte. The review independently re-ran the package validators, 185 policy conformance negative cases, 798 unit tests, the complete Schema 2 inventory, all local schema references, the 64-edge Crosswalk field contracts, and the two declared constrained-profile canonicalizers.

**Decision:** Candidate R2.2.3 passes the local normative and artifact-contract review and is ready for a separate human decision on whether to freeze Policy v1.1.0. This review does not itself freeze, adopt, sign, activate, or publish the Policy. The Model B trust root remains unestablished.

The JCS conclusion is deliberately scoped: Python 3.13.5 and Node.js v22.16.0 independently produced identical canonical bytes for the explicitly constrained printable-ASCII/no-number profile. The profile rejects values outside that domain. This supports the exact Policy object under the declared profile; it is not a certification of either runtime as a general-purpose RFC 8785 implementation for arbitrary I-JSON documents.

## 2. Candidate identity and digest

| Item | Value |
|---|---|
| Policy ID | `STAGENT-R7-BOOTSTRAP-POLICY` |
| Policy version | `1.1.0` |
| Candidate revision | `R2.2.3` |
| Document Schema / Predicate Schema | `2 / 2` |
| Canonicalization | RFC 8785 JCS constrained printable-ASCII/no-number profile |
| Canonical bytes | `125030` |
| Canonical file SHA-256 | `0624b9bce0c50a4299cdbd92a319d115ad9c302a02b7cfa1dc64bee31240b2a3` |
| Digest domain | `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0` |
| Domain-separated Policy digest | `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6` |

Formula:

```text
SHA-256(UTF8("STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0") || 0x00 || canonical_policy_bytes)
```

Both canonicalizer logs report an exact byte match against the frozen canonical file and the same file hash and domain-separated digest. No digest is embedded in the Policy object itself.

## 3. R2.2 findings closed

### 3.1 Terminal Intent positive baseline and `contains_placeholders`

**PASS.** `valid_terminal_intent()` now builds a complete record against the actual Terminal Transition Intent Schema 2. It includes the required `scope_review_result_ref` and `included_predicate_range: "BP-01..BP-19"`. The untouched fixture is first checked as Schema-valid and semantically valid before any mutation is applied.

The Schema now requires:

- `contains_placeholders` with `const: false`;
- `prohibited_refs` with the exact constant list `BPR_FINAL`, `BP20_RESULT`, `FINAL_ANCHOR_RECEIPT`, `STATE_RECOGNITION_EVENT`;
- `scope_review_result_ref`;
- `included_predicate_range` with `const: "BP-01..BP-19"`.

`tools/validate_terminal_transition_intent.py` additionally scans every other string value recursively for bracketed, angle-bracketed, double-brace and reserved placeholder markers. It rejects hidden forward artifact references, even where the surrounding reference field itself is otherwise permitted. The boolean is therefore not accepted as a caller-controlled assertion by itself.

The new `NEG-BP20-010` through `NEG-BP20-016` cases exercise one-field mutations from a Schema-valid positive baseline. The semantic cases remain Schema-valid after their target mutation and are rejected by the semantic validator, not by an unrelated Schema error.

### 3.2 Fork Recovery required assertions

**PASS.** `fork-recovery.schema.json` now lists both `no_silent_tip_selection` and `history_rewritten` as required fields and constrains them to `true` and `false` respectively. `tools/validate_fork_recovery.py` checks the Schema and also rejects duplicate competing-tip digests or repeated tip artifact references.

The positive Fork Recovery fixture is Schema-valid and passes the semantic validator. `NEG-REGISTRY-020` through `NEG-REGISTRY-024` remove or mutate one field or one tip digest at a time. Each mutation is applied only after the baseline passes the actual Schema.

### 3.3 Registry Snapshot authority assertion

**PASS.** `policy-registry-record.schema.json` requires `authority_source` and constrains it to `false`. A Registry snapshot cannot omit the assertion or claim that the Registry is an authority source. `NEG-REGISTRY-025` and `NEG-REGISTRY-026` start from a valid positive Snapshot and mutate only that field.

### 3.4 Negative test harness integrity

**PASS.** The existing `NEG-REGISTRY-009` fork-recovery scenario now starts from a valid positive Fork Recovery record and changes one target assertion. The dedicated test suite also asserts positive-baseline acceptance and one-field mutations directly against Schema 2 and the semantic validators.

## 4. BP-20, BPR and two-stage Anchor review

**PASS.** Policy, graph and schemas preserve the non-recursive sequence:

```text
BPR_PRE20
   -> T
   -> BP20_RESULT
   -> BPR_FINAL
   -> FA_PAYLOAD
   -> FA_RECEIPT_VERIFIED
   -> STATE_RECOGNITION
```

- `BPR_PRE20` contains BP-01 through BP-19 only.
- T is a complete, immutable Terminal Transition Intent referencing BPR_PRE20 and Initial Anchor verification, with the preallocated Final Anchor request ID and exact target state.
- BP20_RESULT evaluates BPR_PRE20 plus T; it does not assert that the Final Anchor already exists.
- `BPR_FINAL` includes BP20_RESULT and exactly BP-01 through BP-20.
- Both BPR Schemas require `aggregate_status: PASS` and child predicate `status: PASS`; each child has `claim_binding`.
- The aggregate validator checks exact predicate-key completeness and equality of each child claim binding with the BPR root binding.
- Final Anchor payload binds BPR_FINAL and T. The receipt is excluded from the payload it anchors and is verified independently.
- State Recognition is a separate post-receipt event and is rejected before verified receipt.

The three forbidden DAG edges remain absent: `BPR_FINAL -> T`, `FA_RECEIPT_VERIFIED -> FA_PAYLOAD`, and `STATE_RECOGNITION -> FA_PAYLOAD`.

## 5. E0 / E1 time boundary

**PASS.** E1 Schema 2 is closed-world (`additionalProperties: false`). Its `included_artifact_types` constant permits only Policy, Scope Manifest, E0, Declaration, Signature, Witness Attestation and Witness Conflict Disclosure. Its `prohibited_fields` constant excludes Initial Anchor payload/receipt/timestamp/inclusion/verification event and all subsequent BPR, T and Final Anchor artifacts.

The documented order remains `WITNESS -> E1 freeze -> IA_PAYLOAD -> IA_RECEIPT_VERIFIED`. E1 cannot contain outputs that do not yet exist. Five E1 negative scenarios are included in the 185-case suite.

## 6. Registry and Fork Recovery review

**PASS.** The policy and Schema contracts agree on:

- the exact version pair `1.0.0 / Schema 1 / Predicate 1` as historical-only;
- the exact version pair `1.1.0 / Schema 2 / Predicate 2` as the R2.2.3 candidate;
- rejection of unknown and mixed version combinations;
- immutable UUID stream identity and UUIDv7 event identity;
- canonical positive-decimal string sequence, no gaps, sequence 1 with null predecessor, and sequence N greater than 1 with the immediately preceding event digest;
- append-only events, event signatures, writer identity and write authorization;
- event-specific source instrument requirements for all nine Registry event types;
- fork detection freezes authority-changing transitions and preserves competing tips;
- pre-establishment and post-establishment fork recovery use distinct authority rules;
- no silent tip selection and no history rewriting;
- Registry snapshots require `authority_source: false`.

The event source requirement map contains all nine event types; the Registry Event Schema has conditional schema-version and sequence/predecessor rules. The full negative suite contains 26 Registry cases, including source-evidence, sequence continuity, fork, writer authority and the new Fork Recovery / Snapshot mutations.

## 7. Full Schema inventory and local references

**PASS.** Independently checked all 28 `*.schema.json` documents against the JSON Schema Draft 2020-12 meta-schema. Resolved all 374 local `$ref` references. No unresolved references were found. The Policy record-schema catalogue matches the 28 Schema files plus the separately versioned `schema-version-matrix.json`.

| Contract | Result |
|---|---:|
| Schema documents meta-valid | 28/28 |
| Local `$ref` targets resolved | 374/374 |
| Crosswalk consumer paths present and required | 143/143 |
| Crosswalk consumer type/format assertions | 143/143 |
| DAG nodes / edges / forbidden rules | 19 / 64 / 3 |

The machine Policy edge-contract records and the separate Crosswalk contain the same 64 edge contracts; the graph dependency set matches the required dependency map and is acyclic.

## 8. JCS and digest audit

**PASS for the declared constrained canonicalization profile.** The Policy object is constrained to printable ASCII keys and strings, forbids JSON numeric values, rejects duplicate keys, BOM and invalid UTF-8, and preserves array order. In this domain, ASCII key ordering is the same under code-point and UTF-16 ordinal comparison, and the allowed string-escaping cases are the same in the two implementations used.

- Python: `tools/canonicalize_policy.py`, Python `3.13.5`.
- Node: `tools/canonicalize_policy.mjs`, Node.js `v22.16.0`.
- Both independently parse the Policy with duplicate-key rejection, enforce the restricted value profile, emit byte-identical canonical output, and reproduce the same domain-separated SHA-256.

No general-purpose third-party RFC 8785 package was available in this local environment. This report does not claim validation for arbitrary Unicode or numeric JSON values outside the declared constrained profile. The Policy's own profile and both canonicalizer scripts reject such values, so they cannot silently enter the signed Policy object.

## 9. Downstream references and digest consistency

**PASS at the specification/schema-binding level.** The Crosswalk metadata carries the exact canonical-file SHA-256 and Policy digest above. All 64 Policy/Crosswalk edge objects match. Every one of the 143 consumer field paths resolves in its assigned Schema, is required at every object level, and passes the applicable digest, timestamp, identifier or version type check.

The audit also checks the version/digest links for Policy -> Scope Manifest, Policy/Scope -> Account-Control Verification, E0 -> Declaration, Declaration -> Signature, Witness -> E1, E1 -> Initial Anchor, Initial Anchor receipt -> BPR_PRE20, BPR_PRE20 + T -> BP20_RESULT, BP20_RESULT -> BPR_FINAL, and BPR_FINAL + T -> Final Anchor and State Recognition contracts.

There are no actual signed Genesis Declaration, Scope Manifest, E0/E1, BPR or Anchor receipt instances in this candidate package. Therefore the review verifies the normative schemas and reference crosswalk, not real downstream evidence values or live external receipts. The future Genesis package must populate and verify each concrete digest before establishment.

## 10. Re-executed verification results

| Check | Result |
|---|---:|
| Negative policy conformance cases | 185/185 PASS |
| Independent result audit | PASS; 185 unique IDs; no missing/unexpected IDs |
| Full unittest discovery | 798/798 PASS |
| Terminal Intent / Fork Recovery / Registry Snapshot focused tests | 17/17 PASS |
| BPR aggregate focused tests | 4/4 PASS |
| Anchor receipt focused tests | 3/3 PASS |
| Crosswalk producer-consumer field tests | 565/565 PASS |
| Structural validator | PASS — local structural gates only |

All results are local synthetic-fixture tests. They are not GitHub Actions CI, production Registry verification, live identity/account verification or external Anchor receipt verification.

## 11. Preserved limitations and authorization boundary

- Model B remains the selected bootstrap design; actual Founder Genesis Declaration is not signed or submitted.
- Human identity, GitHub account control, signing-key binding, Witness identity/independence, third-party/resource rights, external Registry administration and Initial/Final Anchor receipts remain unverified.
- Policy v1.1.0 Candidate R2.2.3 remains unsigned, unadopted and not frozen.
- No repository files, branches, commits, issues, PRs, review comments, approvals, merges, task statuses or GitHub Actions were changed or invoked in this work.
- No implementation, Genesis signing, PR creation/approval/merge, runtime acceptance or release authorization is granted.

## 12. Independent recommendation

**PASS_FOR_HUMAN_FREEZE_DECISION.** The R2.2.3 local normative corrections and required re-audits pass. R2.2.3 may now be presented as the specific Policy v1.1.0 freeze candidate. A separate human decision is still required to freeze/adopt the Policy. This report is an independent review result, not that decision.
