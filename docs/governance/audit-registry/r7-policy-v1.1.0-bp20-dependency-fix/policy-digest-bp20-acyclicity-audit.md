# Stagent R-7 Policy Digest and BP-20 DAG Integrity Review

**Review branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Repository:** `he18718143986-design/IDE`  
**Base:** `main` at `c51306868ce04f9d15413201c727c05c6ad40372`  
**Model:** B — Founder-Governed Genesis with bounded self-establishment assumption (selected; not reopened)  
**Disposition:** `BLOCKED_ON_POLICY_V1.1.0_ARTIFACT_AND_EXTERNAL_EVIDENCE`

## Policy artifact and digest boundary

The committed source pair remains the original Policy v1.0.0 draft under `source-v1.0.0/`. Those files and their historical intake log are preserved unchanged.

This package does not contain the corrected Policy v1.1.0 readable JSON and canonical JSON pair. Therefore no v1.1.0 parse-tree equality, canonical-byte equality or version-specific digest is asserted.

The 40-character value `369a3e384189d16e15413201c727c05c6ad40372` is not a SHA-256 digest. The 64-character value recorded in the original intake is retained as a historical reported value, but this DAG remediation does not claim to have independently established RFC 8785/JCS conformance for it. The prior standard-library JSON serialization candidate is not promoted to a JCS-verified digest.

Policy v1.0.0 remains immutable. A future v1.1.0 candidate requires its own exact policy bytes, a pinned RFC 8785/JCS implementation, duplicate-key rejection, canonical byte comparison, domain-separated digest and independent reproduction. No Policy v1.1.0 artifact or digest is fabricated here.

## BP-20 and bootstrap DAG correction

The canonical graph is `bp20-dag/r7-bootstrap-dependency-graph.json`, version 2. It contains 19 required nodes and 64 edges.

The E0 template binds the account-control challenge to `claim_id`, `policy_digest` and `scope_manifest_digest`. Therefore the account-control challenge cannot precede the policy input and frozen Scope Manifest. The corrected direct dependencies are:

- `P -> S`
- `P -> ACCTV`
- `S -> ACCTV`

The claim identifier is a preallocated identifier in the E0 contract, not a distinct node in the current 19-node graph. If claim-ID allocation is intended to be an independently scheduled artifact, that needs a separately reviewed graph-model change; this fix does not invent another node.

The graph also requires:
- `FA_PAYLOAD -> FA_RECEIPT_VERIFIED`
- `FA_RECEIPT_VERIFIED -> STATE_RECOGNITION`

The BP-20 chain remains:
- `BPR_PRE20` and `T` feed `BP20_RESULT`;
- `BPR_PRE20`, `T` and `BP20_RESULT` feed `BPR_FINAL`;
- `BPR_FINAL` and `T` feed `FA_PAYLOAD`;
- the receipt is verified outside its own payload;
- state recognition follows verified receipt.

Forbidden edges remain fixed:
- `BPR_FINAL -> T`
- `FA_RECEIPT_VERIFIED -> FA_PAYLOAD`
- `STATE_RECOGNITION -> FA_PAYLOAD`

## Validator and negative-test design

The single authoritative validator is `scripts/governance/validate_r7_bootstrap_dag.py`. Required nodes, required direct edges, forbidden edges and exact terminal-record relationships are fixed in code and are not read from the input graph. The validator rejects missing or unknown nodes, missing mandatory edges, incomplete forbidden-edge declarations, forbidden edges, malformed/duplicate dependencies, duplicate JSON keys, self-edges, cycles and unsupported graph versions.

The mutation tests are in `tests/governance/test_r7_bootstrap_dag.py`. The 15 cases include:
1. Valid canonical graph.
2. Missing required node.
3. Missing `P -> S`.
4. Missing `S -> ACCTV`.
5. Missing `P -> ACCTV`.
6. Missing `FA_PAYLOAD -> FA_RECEIPT_VERIFIED`.
7. Missing `FA_RECEIPT_VERIFIED -> STATE_RECOGNITION`.
8. Missing forbidden-dependency policy.
9. Reduced forbidden-dependency policy.
10. Forbidden `BPR_FINAL -> T`.
11. Missing `BPR_PRE20 -> T`.
12. Duplicate node.
13. Unknown dependency.
14. Cycle.
15. Duplicate JSON key.

The scripts are placed under the existing `scripts/**` and `tests/**` knowledge modules. No new knowledge module or change to the knowledge rules is needed. The original Python files under the audit-documents directory were removed from that unregistered source location.

## Local validation record

A temporary repository-shaped harness built from the graph, validator and mutation-test contents used Python 3.13.5:

```text
RESULT=PASS
TOPOLOGY=ACYCLIC
NODE_COUNT=19
EDGE_COUNT=64
REQUIRED_EDGE_COUNT=15
FORBIDDEN_EDGE_RULE_COUNT=3
MUTATION_TESTS=15
MUTATION_TEST_EXIT=0
```

The CI workflow includes a dedicated `R-7 bootstrap DAG` job to repeat the validator and mutation suite in the actual GitHub checkout. The GitHub Actions run for the new PR head is the authoritative CI record and must be checked separately; local execution is not presented as CI success.

## Remaining blockers

1. Provide and review the exact Policy v1.1.0 readable JSON and canonical JSON.
2. Independently verify RFC 8785/JCS bytes and the version-specific domain-separated digest.
3. Freeze the final Scope Manifest and E0 and reconcile every downstream reference against the same policy digest.
4. Complete external identity, account-control, signing-key, rights, Witness and anchor evidence.
5. Independently review the new PR head and its complete GitHub Actions result.

## Governance and authorization boundary

This update corrects the audit DAG, validator, negative tests, file naming and CI execution path only. It does not establish founder identity, account authority, signing-key binding, IP rights, Witness validity, anchor receipt or the governance trust root. It does not sign or submit a Genesis Declaration. It does not change GOV-003, GOV-004 or GOV-005, establish any task conversion, or authorize further implementation, PR approval, merge, runtime acceptance or release.
