# Stagent R-7 Review Package — Uploaded Sources and DAG Validation

**Repository:** `he18718143986-design/IDE`  
**Branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Base main SHA at branch creation:** `c51306868ce04f9d15413201c727c05c6ad40372`  
**Policy source actually uploaded:** v1.0.0 draft; preserved unchanged

## Authoritative files

- `source-v1.0.0/`: immutable Policy v1.0.0 readable/canonical source pair and its historical intake log.
- `bp20-dag/r7-bootstrap-dependency-graph.json`: canonical DAG version 2.
- `scripts/governance/validate_r7_bootstrap_dag.py`: single authoritative DAG validator.
- `tests/governance/test_r7_bootstrap_dag.py`: 15 mutation tests.
- `source-uploads/stagent-r7-policy-digest-and-bp20-acyclicity-audit-as-uploaded.md`: one preserved upload snapshot. Its bytes are unchanged; it records the original review state.
- `policy-digest-bp20-acyclicity-audit.md`: current review summary and corrected DAG interpretation.
- `upload-status.md`: current package inventory and validation boundary.
- `validation-output.log`: local validator and mutation-test output for DAG version 2.

The two previously stored source-upload Markdown copies were byte-identical. One canonical upload snapshot is retained; the duplicate copy is removed. The duplicate DAG JSON files and duplicate validators are consolidated into one graph and one validator.

## DAG version 2

The graph has 19 required nodes and 64 edges. The critical account-control challenge dependencies are:

- `P -> ACCTV`
- `S -> ACCTV`
- `P -> S`

This ordering follows the E0 input contract: the challenge is bound to the claim identifier, policy digest and frozen Scope Manifest digest. The graph models the policy input (`P`) and frozen Scope Manifest (`S); the claim identifier is preallocated context, not a separate graph node in this version.

The validator keeps required nodes, required edges, forbidden edges and exact terminal-record relationships in fixed code constants, independently of the input JSON. The input graph cannot make a missing invariant pass by deleting its own `forbidden_dependencies` declaration.

## Validation

A local pre-commit harness used Python 3.13.5 and reported:

- Validator: PASS; 19 nodes, 64 edges; topology acyclic.
- Mutation suite: 15 tests passed.
- The mutation suite demonstrates rejection of removed mandatory edges, missing nodes, reduced/removed forbidden-edge policy, forbidden edges, duplicate nodes, unknown edges, duplicate JSON keys and cycles.

The CI workflow now includes a dedicated `R-7 bootstrap DAG` job to repeat the validator and mutation suite from the actual checkout. GitHub Actions results for the new PR head remain the authoritative CI evidence; local results are not represented as a GitHub run.

## Policy version boundary

The supplied policy source pair is v1.0.0 and contains the earlier BP-20 wording. The original source files and their historical intake log are not edited. This package does **not** contain a corrected Policy v1.1.0 JSON/canonical JSON pair and does not claim a v1.1.0 digest. The v1.0.0 digest/canonicalization record remains separately qualified in the current review summary; it is not transferred to a future policy version.

## Governance boundary

This package does not establish natural-person identity, account control, signing-key binding, rights, Witness validity, either external anchor, or the governance trust root. It does not authorize Genesis signing, task conversion, further implementation, PR approval, merge, runtime acceptance or release. GOV-003, GOV-004 and GOV-005 remain unchanged.
