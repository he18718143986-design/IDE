# Stagent R-7 Policy 1.1.0 — Schema 2/2 and Conformance Tests

**Policy:** `STAGENT-R7-BOOTSTRAP-POLICY` `1.1.0`  
**Document Schema / Predicate Schema:** `2 / 2`  
**DAG schema:** `2`, independent and inherited from PR #804  
**Registry Event Schema:** `1`, independent  
**Negative tests:** `NEG-01`.. `NEG-98`

## Frozen candidate integrity

The Candidate R2 Policy body is copied byte-for-byte. File-byte SHA-256: `ebde35ed3725f6b2beaebe6ba8067d7d89157fcf3395fd349d93686d49ebb53b`. This is not an RFC 8785 Policy digest. The body remains unsigned, unapproved, unadopted, with Policy digest `NOT_COMPUTED`. No Policy field or governance status is changed.

## Schemas

The schema directory defines strict Document Schema 2 and Predicate Schema 2 plus separate BP-08 payload/issuance/GitHub-observation schemas, BP-18 freshness, and Registry Event payload, detached envelope, service receipt and checkpoint schemas. DAG v2 and Registry Event Schema 1 remain independently versioned.

## Run

```bash
python -m pip install -r requirements-r7-schema.txt
python scripts/governance/r7_policy_v1_1_0/validate.py
python -m unittest discover -s tests/governance -p 'test_r7_policy_v1_1_0_conformance.py' -v
```

The plan preserves R1's 39 JSON case records and adds 59 R2 cases; the cumulative conformance plan contains 98 executable negative cases and 18 positive cases. R1 prose had a 38/39 count mismatch; the machine-readable list controls. NEG-04 is aligned to the frozen domain string `STAGENT-R7-BOOTSTRAP-POLICY-V1` (a differing value is rejected). NEG-39 rejects treating a future Final Anchor receipt as a BP-18 precondition. R2's same-comment reread is idempotent; a distinct second comment with the same nonce is replay; reissue invalidates all prior active challenges for the claim. BP-18 permits one authenticated source response to cover multiple classes only when its verified source contract explicitly names those classes and identity, key, response digest and observation are identical.

## Explicit limits

Tests validate structure, cross-artifact consistency, chronology, declared freshness, DAG linkage, Registry chain invariants and fail-closed state logic. They do not independently implement/compare RFC 8785, compute the Policy digest, verify Ed25519 cryptographically, prove identity or live GitHub account control, query live BP-18 sources, deploy EPR, retrieve external transparency proofs or anchors, or establish authority. The workflow does not convert CI success into governance authority or acceptance.
