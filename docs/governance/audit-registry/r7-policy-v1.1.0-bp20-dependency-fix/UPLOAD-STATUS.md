# R-7 Policy / BP-20 Review Upload Status

**Review branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Branch base:** `c51306868ce04f9d15413201c727c05c6ad40372`  
**Source Policy version actually uploaded:** `1.0.0`  
**Verified v1.0.0 domain-separated SHA-256:** `369a3e384189d16b7ceed10647617c7c1ce0e621aaaa02feee298cfb19468e5d`

## Uploaded source files

- `source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.json`
- `source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json`
- `bp20-dag/Stagent_R7_Bootstrap_Dependency_Graph.json`
- `bp20-dag/Stagent_R7_Acyclicity_Validation.py`
- `source-uploads/Stagent_R7_Policy_Digest_and_BP20_Acyclicity_Audit_as-uploaded.md`

The directory `README.md` documents the organization. `source-v1.0.0/policy-and-dag-validation.log` records the actual local verification results.

## Verification

- Readable/canonical JSON parsed object equality: PASS.
- Duplicate-key check: PASS.
- Canonical byte comparison using Node.js v22.16.0 ECMAScript serialization and default UTF-16 property ordering: PASS for the uploaded ASCII-only policy object (no numeric JSON nodes).
- Canonical byte length: 20,411.
- Policy v1.0.0 digest: `369a3e384189d16b7ceed10647617c7c1ce0e621aaaa02feee298cfb19468e5d`.
- DAG validator: `EXIT_CODE=0`, `RESULT=ACYCLIC`, 19 nodes, 62 edges.

The previously supplied 40-character value `369a3e384189d16e15413201c727c05c6ad40372` is not a SHA-256 digest. The earlier `f9d650...` value is not accepted as the verified v1.0.0 digest.

## Version boundary

The uploaded policy files are the original v1.0.0 draft and are preserved unchanged. They contain the previous BP-20 wording. This commit does **not** claim to contain the corrected Policy v1.1.0 candidate JSON pair. A substantive BP-20 amendment must be a separate v1.1.0 candidate with its own canonical bytes and version-specific digest; it must not overwrite source v1.0.0.

No Scope Manifest digest or E0 digest has been computed because the final evidence-bearing artifacts are not populated/frozen.

## Authorization

No declaration was signed or submitted. No identity, GitHub account, key, witness or external anchor was verified or created. No trust root was established. No task status was changed. No implementation, task conversion, PR approval, merge, runtime acceptance or release authorization is granted.
