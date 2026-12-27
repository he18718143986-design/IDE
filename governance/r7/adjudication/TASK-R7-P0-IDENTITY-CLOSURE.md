# TASK-R7-P0-IDENTITY-CLOSURE
## Candidate Identity & Genesis Binding Closure

**Status:** DESIGN / EVIDENCE PHASE — OPEN  
**Work class:** Documentation-only normative adjudication and design  
**Branch:** `r7/task-p0-identity-closure`  
**Base commit:** `19a5601b6dcd0d5e9c759cc5b2b11c40b05b270f`  
**Related ledger:** [Issue #810](https://github.com/he18718143986-design/IDE/issues/810)  
**Controlling review:** [R-7 P0-A–P0-E Normative Adjudication Specification](./R-7-P0-NORMATIVE-ADJUDICATION-SPECIFICATION.md)

---

## 1. Purpose and controlling question

Resolve the shared identity problem underlying P0-A (Candidate Identity) and P0-D (Genesis Binding) before any formal candidate revision is proposed.

> Can every normative artifact adopted by Genesis be identified unambiguously by immutable content identity, reconstructed independently from preserved source evidence, and bound to Genesis without relying on version labels or mutable repository locations alone?

This task must first determine what the existing Policy already requires. It must separately label:
1. existing normative requirements;
2. conclusions supported by existing normative text;
3. unresolved normative gaps;
4. proposed design options requiring authorization.

A design proposal is not an amendment to the Policy and does not become normative merely because it is committed, reviewed, tested, or merged on GitHub.

## 2. Decision boundaries

### In scope
- Reconstruct and compare the original R2.2.5 and R2.2.6 candidate archives and their source lineage.
- Establish the exact Policy Identity, Schema Identity, and Candidate Identity represented by each candidate.
- Resolve whether R2.2.6 is an evidence/materialization child of R2.2.5 or a distinct normative candidate; do not assume either outcome from its label.
- Define candidate identity manifest design options and digest boundaries.
- Trace existing Genesis Declaration, E0, Initial Anchor, Registry, Crosswalk, DAG, and Schema contracts.
- Determine which identity fields are already mandatory and which would be new requirements.
- Design a testable Genesis binding contract and negative-test matrix.
- Record downstream compatibility, migration, and historical-preservation impacts.

### Explicitly out of scope
- Editing, replacing, or reissuing R2.2.3, R2.2.4, R2.2.5, or R2.2.6.
- Creating or publishing R2.2.7 or another formal Policy candidate.
- Changing Policy v1.1.0 semantics or Schema version declarations.
- Signing Genesis, establishing a Trust Root, or asserting that a real-world authority has been established.
- Treating GitHub ownership, commits, PR approval/merge, CI success, or AI review as normative authorization.
- Introducing a Product Owner approval, generic mandatory human reviewer, or other pre-Genesis gate not required by the existing Policy.

P0-B (E0 technical freeze semantics) and P0-C (Model B authority interpretation) remain PASS as previously adjudicated. This task must not reopen or weaken those decisions without new contradictory primary-source evidence.

## 3. Work packages and order

### WP-1 — Immutable source reconstruction
1. Identify the authoritative original archives for R2.2.5 and R2.2.6.
2. Record archive SHA-256, source commit, parent candidate, manifests, payload inventories, and extraction procedure.
3. Verify archive integrity and every declared internal file digest.
4. Distinguish original candidate payload from later audit, overlay, materialization, and publication artifacts.
5. Preserve all original bytes; any derived extraction or comparison is a separate evidence artifact.

**Exit evidence:** reproducible source inventory and archive verification record.

**WP-1 status:** PASS for the current R2.2.5 parent and R2.2.6 output archive. Historical R2.2.5 archive variants and the unresolved 151-to-164 payload-count history are recorded in [WP-1 evidence](./WP-1-IMMUTABLE-SOURCE-RECONSTRUCTION.md); WP-2 must account for them without silently collapsing distinct byte identities.

**WP-2 status:** P0-A three-layer identity adjudication recorded. Policy Identity PASS; Schema Identity BLOCKED; Candidate archive-byte identity PASS; normative Candidate Identity BLOCKED. R2.2.6 is classified **C — UNRESOLVED** because the Schema contract changed while the unchanged Policy still binds the 1.1.0/2/2 tuple to Candidate R2.2.5. See [WP-2 evidence](./WP-2-THREE-LAYER-IDENTITY-ADJUDICATION.md).

### WP-2 — Three-layer identity adjudication (P0-A)
For each candidate, separately establish:

- **Policy Identity:** Policy ID, version, canonicalization profile, canonical bytes digest, domain-separated Policy Digest, and source/derivation lineage.
- **Schema Identity:** schema family/type, declared version, exact content digest, inventory digest, reference closure, and compatibility relation.
- **Candidate Identity:** candidate ID, parent/lineage, immutable source commit, complete payload inventory, candidate manifest digest, and archive digest.

Test for collisions and contradictions, including:
- same Policy version with different canonical Policy bytes or Policy Digest;
- same Schema version with different Schema content;
- same Policy/Schema version tuple attributed to multiple candidate identities;
- archive digest changes caused only by packaging or evidence additions;
- candidate labels that do not correspond to a distinct normative change.

**Required adjudication:** explicitly classify R2.2.6 as (A) non-normative evidence/materialization child, (B) distinct normative candidate, or (C) unresolved due to insufficient source authority/evidence. State the exact evidence and normative basis for the classification.

### WP-3 — Genesis/E0/Initial Anchor contract trace (P0-D)
Build a field-by-field traceability matrix covering:
- Genesis Declaration;
- E0 Freeze Manifest;
- Initial Anchor;
- Scope Manifest;
- Policy and Schema references;
- Crosswalk, Registry, Fork Recovery, and DAG artifacts;
- signature and witness evidence;
- Registry establishment and State Recognition.

For every proposed identity field, record:
1. existing source clause/schema path;
2. current required/optional/absent status;
3. whether the field is content-derived or merely referential;
4. the exact object whose bytes are committed;
5. whether transitive closure is complete and independently reconstructible;
6. whether making it mandatory would be a new normative requirement.

### WP-4 — Candidate Identity Manifest design
Evaluate a manifest that can identify, at minimum, the following artifact classes where present and applicable:
- Policy canonical content and Policy Digest;
- Document Schema inventory and each schema content digest;
- Predicate Schema inventory and each schema content digest;
- Crosswalk;
- Registry protocol/schema;
- Fork Recovery rules/schema;
- DAG;
- source manifest and source commit;
- complete candidate payload inventory;
- candidate archive bytes.

Do not assume that all listed fields must become Genesis-required fields. Compare at least:
- **Option A:** Genesis binds a single Candidate Manifest Digest whose manifest closes over all normative artifact digests;
- **Option B:** Genesis binds a typed, explicit set of component digests;
- **Option C:** a hybrid with a manifest digest plus selected critical component digests.

For each option assess canonicalization, domain separation, deterministic ordering, omission/null semantics, recursive references, digest algorithm agility, archive reproducibility, and resistance to substitution or ambiguous identity.

### WP-5 — Normative authorization and change classification
For each proposed change, identify:
- the existing Policy clause that authorizes it, if any;
- whether it is clarification, implementation detail, evidence-format change, or substantive normative change;
- which authorized actor or process the existing Policy requires;
- whether a new candidate/version is required;
- whether Genesis compatibility or a new Genesis is implicated.

If no authorization source is found, mark the proposal **UNAUTHORIZED / DESIGN ONLY**. Do not infer authority from repository permissions or this task.

### WP-6 — Verification and adversarial tests
Specify executable tests before implementation. Include at least:
- byte mutation with unchanged declared version;
- version mutation with unchanged content;
- schema substitution under an existing version;
- candidate archive substitution;
- omitted schema from an inventory;
- reordered inventory entries;
- duplicate artifact identity with different bytes;
- dangling or cyclic manifest reference;
- Genesis bound to a manifest whose transitive content changes;
- Genesis bound to one candidate while Registry/E0 references another;
- evidence-only repackaging that must not silently change normative identity;
- normative change that must not retain the prior normative identity.

Tests must distinguish expected rejection from permitted evidence-only extension. Passing tests do not themselves authorize a normative change or freeze.

### WP-7 — Independent evidence package
Deliver:
- source and archive reconstruction record;
- three-layer identity adjudication;
- Genesis/E0/Initial Anchor traceability matrix;
- Candidate Identity Manifest design comparison;
- normative authorization matrix;
- adversarial test specification and reproducible results, if executable against existing artifacts;
- downstream impact map for Schema, Crosswalk, Registry, Fork Recovery, DAG, Genesis, Anchor, and historical candidates;
- unresolved questions and explicit decision requests.

## 4. Required invariants

1. Historical candidate bytes and identities remain immutable.
2. A version label alone never proves content identity.
3. A package/archive digest does not, by itself, prove normative adoption.
4. A Policy Digest does not, by itself, prove the identity of every related Schema or normative artifact.
5. Genesis must not be claimed to bind artifacts that its normative contract does not actually bind.
6. Evidence extension must not silently become normative revision.
7. Normative revision must not masquerade as evidence-only repackaging.
8. Every newly proposed mandatory field or transition must have an explicit authorization basis or remain design-only.
9. P0-B E0 technical freeze and P0-C Model B authority boundaries remain intact.
10. GitHub commits, PR states, CI results, and AI conclusions are evidence inputs only; they do not substitute for signatures, witnesses, anchors, or governance authority required by Policy.

## 5. Completion criteria

This task is complete only when all are satisfied:

- [x] R2.2.5 and R2.2.6 source archives are independently reconstructible and integrity-verified. See [WP-1 Immutable Source Reconstruction Evidence](./WP-1-IMMUTABLE-SOURCE-RECONSTRUCTION.md).
- [ ] Policy, Schema, and Candidate identities are separately defined and their mapping is unambiguous.
- [x] R2.2.6 receives an evidence-backed identity classification or is explicitly left unresolved. WP-2 selects **C — UNRESOLVED**; see [WP-2 Three-Layer Identity Adjudication](./WP-2-THREE-LAYER-IDENTITY-ADJUDICATION.md).
- [ ] Genesis/E0/Initial Anchor field trace is complete.
- [ ] A Candidate Identity Manifest design is selected for recommendation, with alternatives and trade-offs recorded.
- [ ] The Genesis binding contract is precise, deterministic, and independently verifiable.
- [ ] Existing requirements are separated from proposed new requirements.
- [ ] Every proposed normative change has an identified authorization source or is marked design-only.
- [ ] Adversarial tests cover substitution, omission, mutation, and cross-object mismatch.
- [ ] Downstream impacts and historical compatibility are documented.
- [ ] An independent review can reproduce the evidence without modifying historical candidates.

Completion of this task does **not** mean Policy Freeze, Genesis signing, Trust Root establishment, or implementation authorization.

## 6. Current decision

**TASK STATUS: OPEN — DESIGN AND EVIDENCE ONLY.**

The accepted sequence is:
1. resolve P0-A identity first;
2. resolve P0-D Genesis binding against the adjudicated identity model;
3. preserve P0-B and P0-C;
4. do not begin P0-E normative lifecycle implementation in this task;
5. do not create a new formal candidate until the identity adjudication and Genesis binding design have passed independent review and the required normative authority is established under the existing Policy.

The final output must answer whether the existing R-7 framework can identify and bind one complete normative candidate without ambiguity, and exactly which gaps require authorized normative amendment rather than implementation-only clarification.
