# WP-6 — Adversarial Verification Plan

**Result: Test design complete; executable implementation-level results NOT VERIFIED.**

## 1. Test oracle

A verifier must distinguish normative identity mutation, version-label mutation, evidence-only repackaging, incomplete/ambiguous inventory, cross-object candidate mismatch, and invalid reference graph.

A test PASS means the verifier returns the specified result. It never grants Freeze, adoption, or authority.

## 2. Adversarial matrix

| ID | Mutation / attack | Expected result | Reason |
|---|---|---|---|
| T01 | Change Schema bytes but retain declared Schema version | REJECT | Same version cannot silently identify different content |
| T02 | Change version label but retain identical bytes | REJECT or explicit new metadata identity; never infer new content | Label cannot substitute for content identity |
| T03 | Substitute a different Schema under existing path/version | REJECT | Raw digest mismatch |
| T04 | Replace candidate archive while retaining declared archive digest | REJECT | Exact archive-byte digest mismatch |
| T05 | Omit a Policy-catalogued Schema from inventory | REJECT | Closed inventory completeness |
| T06 | Reorder inventory entries | Canonical result unchanged only if ordering is explicitly normalized; otherwise reject noncanonical input | Deterministic ordering |
| T07 | Duplicate artifact identity with different bytes | REJECT | Identity collision |
| T08 | Add dangling reference | REJECT | Closure failure |
| T09 | Add cyclic manifest reference | REJECT | Cycles prohibited |
| T10 | Mutate transitive artifact while keeping Genesis manifest digest | REJECT | Root digest must close over descendants |
| T11 | Genesis references manifest A while E0/Registry identifies candidate B | REJECT | Cross-object identity mismatch |
| T12 | Evidence-only repackaging adds logs without changing normative payload | Normative identity unchanged; evidence/package digest changes | Separate evidence and normative namespaces |
| T13 | Represent normative Schema change as evidence-only extension | REJECT | Prevent normative mutation masquerading as evidence |
| T14 | Same Policy/Schema tuple assigned to two Candidate IDs | REJECT unless authorized lineage rule explicitly distinguishes them | Unique tuple mapping |
| T15 | Change absent/null/empty semantics | REJECT if meaning changes or required data is omitted | No ambiguity |
| T16 | Change digest algorithm without declared profile/version transition | REJECT | Algorithm agility must be explicit |
| T17 | Genesis manifest digest correct but required critical direct digest differs | REJECT | Hybrid-root consistency |
| T18 | Source commit changes but payload bytes remain same | Preserve distinct provenance identity; normative content identity may remain same | Source lineage ≠ content bytes |
| T19 | Same normative payload but archive compression/order changes | Normative identity stable; archive digest changes | Archive bytes ≠ normative content |
| T20 | Backfill legacy Genesis as if it had bound a new manifest | REJECT | No retroactive claim/history rewrite |

## 3. Existing evidence actually available

- WP-1 archive integrity and payload reconstruction: PASS for selected R2.2.5 parent and R2.2.6 output; historical R2.2.5 variants remain separately recorded.
- WP-2 Policy byte identity and domain-separated digest recomputation: PASS.
- WP-2 29/29 Schema catalog/path inventory match: PASS.
- WP-2 package-local Draft 2020-12 validation demonstrates the R2.2.5/R2.2.6 Model B Schema acceptance difference: PASS as reproduced artifact-level check.
- WP-2 identifies the conflicting candidate mapping for unchanged 1.1.0/2/2 tuple: PASS as reproduced comparison.

These checks do not execute T01–T20 against a production Candidate Identity Manifest/Genesis verifier because no such normative manifest contract or implementation exists.

## 4. Execution status

| Test group | Status |
|---|---|
| Existing archive/schema evidence checks | PASS as recorded in WP-1/WP-2 |
| New manifest mutation tests T01–T20 | SPECIFIED; NOT EXECUTED |
| Genesis/E0/Registry cross-object integration | NOT EXECUTED; no live Genesis/Registry chain |
| Signed Anchor/Witness lifecycle tests | NOT EXECUTED; no signed Genesis/real receipts |

## 5. Minimum future executable suite

Implement a manifest verifier only after the normative contract is authorized. Build positive baseline fixtures first, then mutate one field at a time. Every negative test must start from a schema-valid, semantically valid baseline. Preserve baseline bytes and exact expected error codes. Include property-based permutation tests for deterministic inventories and cross-language canonicalization tests.

No implementation authorization is granted by this plan.

## 6. Additional required adversarial cases — design amendment

The original T01–T20 matrix remains intact. Add the following cases before approving any executable verifier suite. These cases are specified, not executed.

| ID | Mutation / attack | Expected result | Reason |
|---|---|---|---|
| T21 | Manifest contains a digest of a distribution archive that includes that same Manifest, directly or through an embedded attestation | REJECT as self-reference/dependency cycle | Archive digest must not be a recursive input to Manifest digest |
| T22 | Add a normative-semantics-changing file absent from the authoritative artifact classification/catalog, and place it in an evidence-only or unclassified area | REJECT or BLOCKED if inventory authority is unresolved; never silently accept | Manifest cannot define its own completeness |

T22 requires a positive baseline that identifies the authoritative classification source and a controlled mutation that adds a semantically normative artifact outside the declared inventory. If no existing Policy clause or authorized contract defines the classification root, the oracle is BLOCKED / AUTHORITY NOT ESTABLISHED, not an invented allow-list.

T21 must test direct self-reference and indirect cycles (Manifest → archive attestation → archive → Manifest). It must also verify that a separate archive attestation can bind exact distribution bytes without changing normative payload identity.

All T01–T22 remain unexecuted against a production Manifest Verifier. No verifier implementation or normative field is authorized by this amendment.
