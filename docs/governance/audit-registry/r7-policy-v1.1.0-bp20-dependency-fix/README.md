# Stagent R-7 Review Package — Uploaded Sources and DAG Validation

**Repository:** `he18718143986-design/IDE`  
**Branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Base main SHA at branch creation:** `c51306868ce04f9d15413201c727c05c6ad40372`  
**Policy source actually uploaded:** v1.0.0 draft; preserved unchanged

## Authoritative files

- `source-v1.0.0/`: immutable Policy v1.0.0 readable/canonical source pair and its historical intake log.
- `bp20-dag/r7-bootstrap-dependency-graph.json`: canonical DAG version 2.
- `scripts/governance/validate_r7_bootstrap_dag.py`: single authoritative DAG validator.
- `tests/governance/test_r7_bootstrap_dag.py`: 18 test methods, including a 64-edge deletion sweep and an explicit ACCTV/E0 reversal test.
- `source-uploads/stagent-r7-policy-digest-and-bp20-acyclicity-audit-as-uploaded.md`: one preserved upload snapshot. Its bytes are unchanged; it records the original review state.
- `policy-digest-bp20-acyclicity-audit.md`: current review summary and corrected DAG interpretation.
- `upload-status.md`: current package inventory and validation boundary.

The two previously stored source-upload Markdown copies were byte-identical. One canonical upload snapshot is retained; the duplicate copy is removed. The duplicate DAG JSON files and duplicate validators are consolidated into one graph and one validator.

## DAG version 2

The graph has 19 required nodes and 64 direct edges. The critical account-control challenge dependencies are:

- `P -> ACCTV`
- `S -> ACCTV`
- `P -> S`

This ordering follows the E0 input contract: the challenge is bound to the claim identifier, policy digest and frozen Scope Manifest digest. The graph models the policy input (`P`) and frozen Scope Manifest (`S`); the claim identifier is preallocated context, not a separate graph node in this version.

The validator fixes the complete 19-node direct-dependency map, all 64 required edges, the forbidden-edge set and exact terminal-record relationships in code, independently of the input JSON. It rejects deletion or insertion of any dependency edge; deleting the input's own `forbidden_dependencies` declaration cannot weaken the rule set.

## Validation

The test suite has 18 test methods. One test removes each of the graph's 64 direct edges independently and requires rejection. Another explicitly reverses the account-control challenge / pre-signing-manifest relationship (`ACCTV -> E0`) and requires rejection. Additional cases cover missing nodes, extra dependencies, forbidden edges, malformed policy, duplicate JSON keys and cycles.

The dedicated `R-7 bootstrap DAG` GitHub Actions job runs the canonical validator and mutation suite from the actual checkout. Its result, tied to the PR head SHA, is authoritative; the committed files do not substitute a locally asserted CI result.

## Policy version boundary

The supplied policy source pair is v1.0.0 and contains the earlier BP-20 wording. The original source files and their historical intake log are not edited. This package does **not** contain a corrected Policy v1.1.0 JSON/canonical JSON pair and does not claim a v1.1.0 digest. The v1.0.0 digest/canonicalization record remains separately qualified in the current review summary; it is not transferred to a future policy version.

## Governance boundary

This package does not establish natural-person identity, account control, signing-key binding, rights, Witness validity, either external anchor, or the governance trust root. It does not authorize Genesis signing, task conversion, further implementation, PR approval, merge, runtime acceptance or release. GOV-003, GOV-004 and GOV-005 remain unchanged.
