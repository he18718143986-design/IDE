# Candidate R2.2.3 — Package Status

**Policy:** `STAGENT-R7-BOOTSTRAP-POLICY` v1.1.0  
**Candidate revision:** `R2.2.3`  
**Document / Predicate Schema:** `2 / 2`  
**Candidate state:** `DRAFT_UNSIGNED_UNADOPTED`  
**Freeze review:** `PASS_FOR_HUMAN_FREEZE_DECISION`  
**Policy lifecycle:** `NOT_FROZEN_NOT_ADOPTED`  
**Trust root:** `NOT_ESTABLISHED`  
**Implementation authorization:** `NONE`

## Digest

- Domain: `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0`
- Canonical bytes: `125030`
- Canonical file SHA-256: `0624b9bce0c50a4299cdbd92a319d115ad9c302a02b7cfa1dc64bee31240b2a3`
- Domain-separated Policy digest: `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6`

## Requested R2.2 corrections

| Finding | R2.2.3 treatment | Evidence |
|---|---|---|
| Terminal Intent positive baseline omitted required fields | Positive fixture now contains `scope_review_result_ref` and `included_predicate_range`; unmutated record passes actual Schema 2 and semantic validator first | `tests/test_terminal_fork_recovery_contracts.py`, `tools/execute_negative_tests.py` |
| `contains_placeholders` optional and boolean-only | Required `const: false`; recursive semantic scan rejects unresolved placeholder markers in other fields | `schemas/terminal-transition-intent.schema.json`, `tools/validate_terminal_transition_intent.py` |
| Fork Recovery invariants optional | `no_silent_tip_selection: true` and `history_rewritten: false` are required Schema fields; duplicate tips rejected semantically | `schemas/fork-recovery.schema.json`, `tools/validate_fork_recovery.py` |
| Registry Snapshot authority assertion optional | `authority_source: false` is now required | `schemas/policy-registry-record.schema.json` |
| Negative tests could reject invalid fixtures for unrelated reasons | New cases start from Schema-valid positive instances and apply one targeted mutation; semantic cases remain Schema-valid until semantic validation | `tests/test_terminal_fork_recovery_contracts.py`, `tests/negative-test-specification.json` |

## Reproduced local verification

- 19 DAG nodes, 64 required direct edges, 3 forbidden edges; exact Policy/DAG/Crosswalk dependency sets and acyclic graph.
- 64/64 edge contract records are identical between Policy JSON and the standalone Crosswalk.
- Crosswalk: 143/143 consumer paths present and required; 143/143 type/format assertions pass.
- Schema inventory: 28/28 Draft 2020-12 meta-schema checks pass; all 374 local `$ref` targets resolve.
- E1 Schema 2 is closed-world and excludes Initial Anchor outputs and downstream BPR/T/Final Anchor material.
- Registry version matrix, nine event source tables, stream identity/sequence rules and fork recovery schema validate.
- Negative policy conformance: 185/185 PASS; independent result audit has 185 unique IDs, no missing or unexpected IDs.
- Full unittest discovery: 798/798 PASS.
- Focused tests: Terminal/Fork/Registry 17/17, BPR aggregate 4/4, Anchor receipts 3/3, Crosswalk field contracts 565/565.
- Python 3.13.5 and Node.js v22.16.0 produced byte-identical canonical bytes for the declared printable-ASCII/no-number profile. This is not a claim of general-purpose RFC 8785 certification outside that profile.
- Original Candidate R2.2 ZIP is preserved unchanged under `preservation/candidate-r2.2/`; R2.1 and v1.0.0 historical materials remain separately preserved.

## Limits and authorization

These are local artifact, Schema and synthetic-fixture checks, not GitHub Actions CI or production integration. Natural-person identity, live GitHub account control, signing-key custody, legal/contractual rights, Witness independence, external Registry administration, external Anchor receipts and actual Model B authority remain unverified. Candidate R2.2.3 is ready for a separate human freeze decision but remains unsigned, unadopted and not frozen. No repository, PR, implementation, Genesis signing, merge or release authorization is granted.
