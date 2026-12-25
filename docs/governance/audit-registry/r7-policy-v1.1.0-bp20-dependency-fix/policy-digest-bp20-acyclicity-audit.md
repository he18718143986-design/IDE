# Stagent R-7 Policy Digest and BP-20 Acyclicity Review

**Review branch:** `review/r7-policy-v1.1.0-bp20-dependency-fix`  
**Repository:** `he18718143986-design/IDE`  
**Base:** `main` at `c51306868ce04f9d15413201c727c05c6ad40372` (re-read immediately before branch creation)  
**Model:** B — Founder-Governed Genesis with bounded self-establishment assumption (selected; not re-opened)  
**Disposition:** `BLOCKED_ON_DESIGN_REMEDIATION_AND_EXTERNAL_EVIDENCE`

## Digest integrity

The exact readable and canonical Policy v1.1.0 JSON inputs were not present in the supplied execution files and were not found in the repository's indexed `main` tree. Consequently, parse-tree equality, canonical-byte equality, and an RFC 8785/JCS digest cannot be asserted. The supplied value `369a3e384189d16e15413201c727c05c6ad40372` contains 40 hexadecimal characters, not the 64 required for SHA-256. The historical 64-character value `f9d650adf6dc6ecf41767353244ae3e2bae381efbf4c2a5af201ad9f6e98bf79` is not accepted as a verified digest. A prior standard-library JSON serialization hash is also not accepted as proof of JCS conformance.

Policy v1.0.0 must remain immutable. The proposed v1.1.0 candidate must be built from the exact reviewed policy object and exact canonical bytes, with a version-specific domain separator. The readable and canonical files, Genesis Declaration, Scope Manifest, and E0 must all bind the same finalized policy version and digest. No placeholder policy JSON or digest has been published by this review branch.

## BP-20 dependency correction

The acyclic order is:

`P -> IDV -> ACCTV -> S -> KEYBIND -> E0 -> D -> SIG -> WITNESS -> E1 -> IA_PAYLOAD -> IA_RECEIPT_VERIFIED -> BPR_PRE20 -> T -> BP20_RESULT -> BPR_FINAL -> FA_PAYLOAD -> FA_RECEIPT_VERIFIED -> STATE_RECOGNITION`

The graph contains 19 nodes and 62 dependency edges. `BPR-PRE-20` freezes BP-01 through BP-19. Immutable terminal intent `T` references the exact `BPR-PRE-20` digest and upstream inputs, but never `BPR-FINAL`. `BP20_RESULT` validates exactly `BPR-PRE-20` and `T`. `BPR-FINAL` aggregates BP-01 through BP-20 and references `BPR-PRE-20`, `T`, and `BP20_RESULT`. The Final Establishment Anchor binds `BPR-FINAL`, `T`, and upstream digests. The final receipt is verified outside its own payload; state recognition is a separate append-only event.

Forbidden edges include `BPR-FINAL -> T`, `FA_RECEIPT_VERIFIED -> FA_PAYLOAD`, and `STATE_RECOGNITION -> FA_PAYLOAD`. The validator checks acyclicity, unknown/self/duplicate edges, these forbidden edges, and the BP-20-specific reference rules.

## Validation result

The checked-in Python validator uses only the Python standard library. Captured local execution result: `EXIT_CODE=0`, `RESULT=ACYCLIC`, `NODE_COUNT=19`, `EDGE_COUNT=62`. See `validation-output.log`.

## Governance and authority boundaries

This is a design and artifact-integrity review only. The Supervisor has no execution authority; the Daemon remains lifecycle owner, not product decision-maker; Product Owner governance representation does not replace project-specific Runtime User Authority. No IP ownership, founder identity, account authority, third-party rights, witness validity, anchor receipt, Product Owner authority, task status, implementation permission, or release authorization is established by these files. Unknown/disputed resources remain excluded by default. No automatic implementation, PR, merge, acceptance, or release permission follows.

## Required blockers

1. Supply the exact Policy v1.1.0 readable JSON and its canonical JSON bytes.
2. Verify parse-tree equality, byte-for-byte canonical equality with an identified RFC 8785/JCS implementation, and compute the domain-separated SHA-256 digest from the exact bytes.
3. Regenerate and cross-check Genesis Declaration, Scope Manifest, and all downstream digests including E0 against that single finalized policy digest.
4. Complete the separately required external identity, account-control, key-binding, rights, witness, and anchor evidence; keep authority unestablished until every mandatory predicate is met.
