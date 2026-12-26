# Candidate R2.2 — Package Status

**Policy:** `STAGENT-R7-BOOTSTRAP-POLICY` v1.1.0  
**Candidate:** `R2.2`  
**Policy digest:** `91cbf243e6215638be8601860662f2f22893bd49b7abcdd38e0f76a93193d585`  
**Package state:** `DRAFT_UNSIGNED_UNADOPTED`  
**Local validation:** `PASS`  
**Trust root:** `NOT_ESTABLISHED`  
**Implementation authorization:** `NONE`

## Current results

- Policy canonical bytes: 122077; canonical SHA-256 `ac1e12e6e78d4a4778cbe46e7bc604d76d1ef68de75d362b99627f2934b5d8a6`; domain-separated Policy digest reproduced by Python 3.13.5 and Node.js v22.16.0.
- 19 DAG nodes, 64 direct edges, 3 forbidden edges; topology is acyclic.
- 143/143 consumer fields exist, are required and have compatible types/formats.
- 66 producer digest bindings have explicit producer source schemas / canonical derivation modes and are tested for exact match and mismatch.
- ACCTV has separate schemas for challenge input, verification attestation output and append-only lifecycle event. V2 challenge profile/domain equals Policy.
- 28 JSON Schema Draft 2020-12 documents and 1 schema-version-matrix artifact pass structural/meta/reference checks.
- 157/157 inherited negative scenarios PASS.
- 565/565 Crosswalk/Schema and Producer-Consumer binding tests PASS.
- 7/7 structural tests PASS.
- Combined local unittest: **729/729 PASS**.

## Key audit artifacts

- `audits/Independent-Normative-and-Digest-Audit.md`
- `audits/Crosswalk-Producer-Consumer-Binding-Audit.md`
- `audits/Negative-Test-Execution-and-Review.md`
- `audits/crosswalk-schema-contract-validation.json`
- `audits/negative-test-execution-results.json`
- `audits/independent-negative-test-results-review.json`
- `audits/canonicalization-results.json`
- `audits/structural-validation-results.json`
- `audits/local-unittest-results.log`

## Preserved history

Candidate R2's original ZIP, R2 digest, historical audit reports and prior validator are retained under `preservation/candidate-r2/`. Policy v1.0.0 original readable and canonical source files and historical validation log remain under `preservation/v1.0.0/`. These historical records are not silently upgraded or rewritten as R2.1 evidence.

## Deliberately not claimed

This is not GitHub Actions CI or production integration testing. No human identity, live GitHub account-control challenge, key custody, IP/contractual rights, actual Witness independence, external Registry hosting or external Anchor receipt has been verified. The policy is not signed or adopted. Model B trust root is not established. No GitHub files, branches, commits, PRs, reviews, task states or settings were changed. No implementation, PR, merge, runtime acceptance or release authorization is granted.
