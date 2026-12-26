# Candidate R2.2.5 - Source Traceability Revision

**Branch:** `r7/candidate-r2.2.5-normative-traceability`  
**Parent commit:** `f4b11dbef807e1e9183f915842c17f1bed7596c1`  
**Parent candidate:** R2.2.4
**Policy version / Schema pair:** 1.1.0 / 2 / 2

This is the reviewable source-traceability delta on top of the preserved R2.2.3 snapshot in PR #805. It does not duplicate or rewrite R2.2.3 historical files. The complete Candidate R2.2.5 archive is stored inside this candidate directory under `distribution/` as fourteen ordered binary parts. Reconstruct and verify the original ZIP by running `distribution/reassemble.sh`; the part manifest, exact byte count, and original SHA-256 are recorded in `distribution/ARCHIVE-PARTS.json`.

## Candidate identity

- Selected R2.2.4 parent archive SHA-256: `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea`
- Parent Policy canonical SHA-256: `76f3af2c238419f1fa191bab8ddf30e79f3e60513bc57326ab976577af26ccd1`
- Parent Policy digest: `50e4ec71468540bc1514e7411ad9f0192ebb6a7943e7614f1cf2d1e2ae4ea954`
- R2.2.5 canonical bytes: `128743`
- R2.2.5 canonical SHA-256: `b9538c41d4fa741c07b7487f4a1943e76171d012ceb37c7a5ba2fc077bd06df8`
- R2.2.5 Policy digest: `a73d3486fda4b0f7d31b8d864c3737757a0ecab303cf41c6e167ab27b8b62e1e`
- R2.2.5 ZIP SHA-256: `16d478faf1f2bdcaccecf66e3e08d086ce9e27529d6cee0135ef70b2aeafa82a`

## Scope

Correct source references for R7E-001, R7E-008, and R7E-010 through R7E-014 in the Policy `artifact_contracts.edge_contracts` and corresponding Crosswalk entries. Add immutable source identities for the PR #804 DAG and README, preserved R2.2 Policy source and v1.0.0 source JSON. The PR #804 README is explicitly contextual rationale only, not normative Policy authority.

The correction changes canonical Policy bytes and therefore its digest. It does not intentionally change Registry or Fork Recovery semantics, DAG topology, Schema 2 behavior, or the 192-case negative-test inventory.

## Local verification

817/817 unit tests, 192/192 negative cases, 28/28 Schema meta-validation, 381/381 local references, 64/64 DAG edges and 143/143 Crosswalk consumer-field assertions passed. Python and Node canonicalizers produced identical bytes. The 152-member candidate ZIP was independently re-extracted and its 151-entry package checksum manifest was verified.

## Governance boundary

Candidate R2.2.5 remains `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`. No trust root is established, no Genesis Declaration is signed, and no implementation authorization is granted. This commit creates no PR and does not approve or merge PR #805 or PR #804.
