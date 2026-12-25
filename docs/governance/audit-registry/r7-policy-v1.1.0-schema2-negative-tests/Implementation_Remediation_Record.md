# Candidate R2 — Schema 2/2 implementation remediation record

**Branch:** `governance/r7-policy-v1.1.0-schema2-conformance`  
**Base head before remediation:** `288eb98a5a1e34e4a195874810fdcd3613fd5f9c`  
**Frozen Policy body:** unchanged; file-byte SHA remains `ebde35ed3725f6b2beaebe6ba8067d7d89157fcf3395fd349d93686d49ebb53b`.

## Changes
- BP-18 requires class-specific coverage tokens, root-subject coverage, distinct source identities/keys and source-contract-bound class coverage (including constrained same-response multi-class use), and clock-uncertainty-aware freshness.
- E1 forbidden-output detection traverses nested objects and arrays.
- Registry Event schema/validator enforce exact Policy/Document/Predicate schema tuples; chain checks bind one registry, stream, policy and claim; checkpoints bind stream identity and freshness.
- Fork resolution requires every competing head and preserved branch, consistency proofs and two distinct independent-verifier identities/keys with disqualification checks against caller-supplied actors.
- BP-20 validates a strict terminal-intent schema, exact target state, preallocated request ID, six upstream digests, exact PRE20/T upstream crosswalk, unique BP predicate cardinality and no unresolved placeholders.
- BP-08 issuance records superseded challenges; reissue invalidates every previous active challenge for that claim, preserves the claim-bound Policy/Scope/GitHub account tuple, and rejects expired, consumed, revoked or superseded challenge use.
- NEG-05 is explicitly a frozen-file-byte hash check, not a Policy digest test. NEG-32 is distinct from NEG-51. Added executable NEG-65..NEG-95; the plan records all 95 unique negative cases.

## Verification limits
The validator does not claim RFC 8785 dual-implementation certification, Ed25519 cryptographic verification, live identity/account-control verification, live BP-18 source queries, Registry deployment, external transparency proofs or Anchor verification. Those remain separate evidence gates. CI conformance is not governance authority and cannot establish the Model B trust root.
