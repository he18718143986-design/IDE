# Stagent R-7 Review Package — Uploaded Sources

**Repository:** `he18718143986-design/IDE`  
**Branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Base main SHA at branch creation:** `c51306868ce04f9d15413201c727c05c6ad40372`  
**Current source policy version uploaded:** `1.0.0` (draft; preserved as supplied)

## Directory map

### `source-v1.0.0/`
- `Stagent_R7_Bootstrap_Policy_v1_DRAFT.json`
- `Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json`

These are the supplied Policy v1.0.0 source pair. Do not edit these files in place.

### `bp20-dag/`
- `Stagent_R7_Bootstrap_Dependency_Graph.json`
- `Stagent_R7_Acyclicity_Validation.py`

The Python validator expects the graph file beside it in this directory.

### `source-uploads/`
- `Stagent_R7_Policy_Digest_and_BP20_Acyclicity_Audit_as-uploaded.md`

This is the supplied audit, preserved as an upload snapshot. Its historical statements are not silently rewritten; consult the verification note below for the current file checks.

## Verification note

- Parsed JSON object equality: PASS.
- Duplicate JSON key check: PASS.
- Canonical bytes compared using Node.js v22.16.0 ECMAScript serialization and default UTF-16 property ordering: PASS for the uploaded ASCII-only policy object (no numeric JSON nodes).
- Canonical byte length: `20411`.
- Policy v1.0.0 domain-separated SHA-256: `369a3e384189d16b7ceed10647617c7c1ce0e621aaaa02feee298cfb19468e5d`.
- BP-20 dependency graph: `ACYCLIC`, 19 nodes, 62 edges.

The previously circulated 40-character string `369a3e384189d16e15413201c727c05c6ad40372` is not a SHA-256 digest. The old `f9d650...` reference is not used as the verified v1.0.0 digest.

## Version boundary

The supplied policy is v1.0.0 and contains the previous BP-20 wording. Any substantive BP-20 correction belongs in a separate v1.1.0 candidate with its own content, canonical bytes, version-specific digest and review. No v1.1.0 policy files are represented as uploaded by this source-only package.

## Governance boundary

This package does not establish identity, account control, signing-key binding, rights, witness validity, either external anchor, or the governance trust root. It does not authorize signing, implementation, task conversion, PR approval, merge, runtime acceptance or release. GOV-003, GOV-004 and GOV-005 remain unchanged.
