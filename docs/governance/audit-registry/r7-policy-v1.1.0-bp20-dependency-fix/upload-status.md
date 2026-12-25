# R-7 Policy / BP-20 Review Upload Status

**Review branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Branch base:** `c51306868ce04f9d15413201c727c05c6ad40372`  
**Policy source actually uploaded:** v1.0.0 draft  
**Policy digest recorded in the original intake files:** `369a3e384189d16b7ceed10647617c7c1ce0e621aaaa02feee298cfb19468e5d`

## Current package files

- `source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.json`
- `source-v1.0.0/Stagent_R7_Bootstrap_Policy_v1_DRAFT.canonical.json`
- `bp20-dag/r7-bootstrap-dependency-graph.json` — DAG version 2, 19 nodes, 64 edges.
- `scripts/governance/validate_r7_bootstrap_dag.py` — canonical validator.
- `tests/governance/test_r7_bootstrap_dag.py` — 15 positive/negative mutation tests.
- `source-uploads/stagent-r7-policy-digest-and-bp20-acyclicity-audit-as-uploaded.md` — byte-preserved original audit upload.
- `source-v1.0.0/policy-and-dag-validation.log` — preserved historical intake log; it records the original 62-edge graph and is not current DAG evidence.
- `validation-output.log` — current local DAG version 2 validation record.

## DAG correction and checks

The canonical graph now requires `P -> S` and both `P -> ACCTV` and `S -> ACCTV`. The final payload must precede its receipt verification, and verified receipt must precede state recognition.

The validator independently fixes:
- the complete required node set;
- the required direct dependency edges;
- the exact forbidden-edge policy;
- the exact BP20 result/final report relationships;
- the final receipt and state-recognition relationships.

It also rejects duplicate JSON keys, duplicate nodes/edges, unknown nodes, self-edges, cycles and unrecognized graph versions.

The local pre-commit harness passed the validator and all 15 mutation tests. A dedicated GitHub Actions job is included to repeat those checks on the actual PR head.

## Policy version boundary

The uploaded policy remains the original v1.0.0 draft. Its source files and historical intake log are preserved. No corrected Policy v1.1.0 JSON/canonical JSON pair or v1.1.0 digest is included in this package. The value recorded above is not represented here as an independently verified RFC 8785/JCS digest. No Scope Manifest or E0 digest is asserted.

## Authorization boundary

No declaration was signed or submitted. No identity, GitHub account, key, Witness or external anchor was verified or created. No trust root was established. No task status was changed. This update is limited to the DAG specification, validator, mutation tests, CI invocation and audit-package synchronization; it does not grant Genesis signing, further implementation, PR approval, merge, runtime acceptance or release authorization.
