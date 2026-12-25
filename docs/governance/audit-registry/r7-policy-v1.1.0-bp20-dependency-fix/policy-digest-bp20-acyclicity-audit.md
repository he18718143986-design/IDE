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

The canonical graph is `bp20-dag/r7-bootstrap-dependency-graph.json`, version 2. It contains 19 required nodes and 64 direct edges.

The E0 template binds the account-control challenge to `claim_id`, `policy_digest` and `scope_manifest_digest`. Therefore the account-control challenge cannot precede the policy input and frozen Scope Manifest. The corrected direct dependencies are:

- `P -> S`
- `P -> ACCTV`
- `S -> ACCTV`

The graph also requires `ACCTV -> E0`: the pre-signing E0 manifest consumes the completed account-control evidence. The claim identifier is a preallocated identifier in the E0 contract, not a distinct node in the current 19-node graph. If claim-ID allocation is intended to be an independently scheduled artifact, that needs a separately reviewed graph-model change; this fix does not invent another node.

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

The single authoritative validator is `scripts/governance/validate_r7_bootstrap_dag.py`. It fixes the full direct-dependency map for all 19 nodes (all 64 edges), the forbidden-edge set and exact terminal-record relationships in code, independently of the input JSON. It rejects any missing or extra direct edge, missing or unknown node, incomplete forbidden-edge declaration, forbidden edge, malformed/duplicate dependency, duplicate JSON key, self-edge or cycle.

The mutation suite contains 18 test methods. One method individually deletes each of the 64 direct edges and requires rejection. A separate method reverses `ACCTV -> E0` into `E0 -> ACCTV` and requires rejection. Other cases cover missing nodes, extra dependencies, forbidden edges, malformed forbidden policy, unknown dependencies, duplicate nodes/JSON keys and cycles.

The scripts live under the existing `scripts/**` and `tests/**` knowledge modules. No new knowledge module or change to the knowledge rules is required.

## GitHub Actions validation

The `R-7 bootstrap DAG` job runs the canonical validator and mutation suite from the actual checkout. The current PR head's GitHub Actions run is the authoritative evidence for these checks and for Docs check / Knowledge check; no local result is substituted for GitHub CI.

## Remaining blockers

1. Provide and review the exact Policy v1.1.0 readable JSON and canonical JSON.
2. Independently verify RFC 8785/JCS bytes and the version-specific domain-separated digest.
3. Freeze the final Scope Manifest and E0 and reconcile every downstream reference against the same policy digest.
4. Complete external identity, account-control, signing-key, rights, Witness and anchor evidence.
5. Independently review the final PR head and its complete GitHub Actions result.

## Governance and authorization boundary

This update corrects the audit DAG, validator, negative tests, file naming and CI execution path only. It does not establish founder identity, account authority, signing-key binding, IP rights, Witness validity, anchor receipt or the governance trust root. It does not sign or submit a Genesis Declaration. It does not change GOV-003, GOV-004 or GOV-005, establish any task conversion, or authorize PR approval, merge, runtime acceptance or release.
