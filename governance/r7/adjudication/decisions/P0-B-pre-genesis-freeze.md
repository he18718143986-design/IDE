# P0-B — Pre-Genesis Freeze

**Initial status:** NOT VERIFIED  
**Final adjudication:** Pending  
**Dependencies:** P0-A (artifact identity), P0-C (authority), P0-D (Genesis timing and binding)

## 1. Controlling question

What does the Policy requirement that Policy v1 be frozen before Genesis Declaration signature mean, and what normative source defines the authority, procedure, artifact set, evidence, and verification of that Freeze?

## 2. Required semantic separation

Test both interpretations without assuming either is correct:

- **Technical / artifact Freeze:** the exact candidate artifact set is fixed, content-addressed, reproducible, and protected from mutation.
- **Normative / governance Freeze:** an authorized actor or process makes a formal decision that the identified Policy/candidate is frozen for Genesis adoption.

Determine whether the Policy defines these as one concept, separate concepts, or leaves the distinction unspecified. Do not infer that a Git commit, ZIP digest, CI pass, or branch protection is a formal governance Freeze unless the normative source gives it that effect.

## 3. Required source checks

- Exact freeze-before-signature clause and surrounding amendment/supersession provisions.
- Bootstrap rules on prior Product Owner and prior governance authority.
- Founder Claimant's pre-establishment authority limits.
- State model: explicit pre-signature freeze state, transition, event, or attestation.
- Freeze actor/process, preconditions, exact artifact set, evidence format, timestamp/sequence, digest references, and verification.
- Relationship between Freeze, Genesis signature, adoption, Registry recording, activation, and Trust Root.
- Whether the Policy permits a non-governance technical attestation to satisfy the freeze clause.

## 4. Inherited lead from Issue #810 — not adjudicated

Issue #810 reports that the Policy requires pre-signature Freeze while also stating no prior Product Owner or prior governance authority is required, and that the Founder Claimant has no authority before establishment. It further reports no explicit pre-signature Freeze state/event or named authority in the inspected state model.

This creates a question to adjudicate, not permission to invent a Product Owner, reviewer, Registry writer, claimant authority, or AI authority.

## 5. Required adjudication

Determine whether existing Policy text supports a complete and internally consistent Freeze mechanism. If the source does not define an authority, record, or evidence requirement, classify the exact omission as NOT SPECIFIED; do not silently convert it into an implied approval gate.

## 6. Decision record

- Normative sources and exact refs: Pending
- Technical Freeze interpretation: Pending
- Normative Freeze interpretation: Pending
- Counter-interpretation: Pending
- Reproducible evidence: Pending
- **Adjudication:** NOT VERIFIED
- Genesis prerequisite impact: Pending


## 7. Independent source adjudication — 2026-12-27

**Normative result: PASS for technical Freeze semantics. Operational execution: NOT VERIFIED.**

The Policy has more Freeze semantics than a reading limited to the `state_model` would reveal:

- `/amendment_and_supersession/policy_v1_frozen_before_genesis_declaration_signature = true`.
- `/artifact_contracts/records/E0` defines E0 as a pre-signing evidence manifest frozen after IDV, ACCTV and KEYBIND.
- Crosswalk edge `R7E-005` requires E0 to carry Policy artifact ID/digest and the Policy/Document-Schema/Predicate-Schema version tuple. Its necessity clause says E0 freezes the exact governing Policy and tuple consumed by subsequent artifacts; its binding contract requires exact SHA-256 equality to the Policy's domain-separated canonical digest.
- E0 Schema requires `policy_ref`, Policy/schema versions, `frozen_at` and `manifest_digest`.
- The bootstrap DAG orders P/S/IDV/ACCTV/KEYBIND → E0 → D → SIG. The Genesis Declaration references P, S and E0.

**Adjudication:** Freeze means a pre-signature technical artifact lock represented by E0. A separate governance Freeze decision is not specified or required: the Policy says no prior PO or governance authority is required, the Founder Claimant has no authority before establishment, and the first Genesis Declaration is the constitutive adoption instrument. The state model and Registry event vocabulary have no separate Policy-Frozen state/event, but this is not itself a defect under this reading. Do not invent a reviewer, PO, Registry writer, claimant authority, or AI authority.

E0 freezes the exact Policy digest and schema-version tuple; it does not prove that every Schema file or the complete candidate archive is bound. That is P0-D.

No real claimant-bound E0 with IDV/ACCTV/KEYBIND evidence has been supplied. Therefore the normative semantics PASS, but actual execution of the Freeze procedure remains NOT VERIFIED.

## 8. Final dual-layer adjudication clarification — 2026-12-27

**Normative semantics: PASS, narrowly. Operational execution: NOT VERIFIED.**

The Policy requires Policy v1 to be frozen before Genesis Declaration signature. The inspected E0 record contract and Crosswalk R7E-005 define a pre-signing evidence manifest, frozen after IDV, ACCTV and KEYBIND, carrying the Policy artifact identity/digest and the Policy/Document-Schema/Predicate-Schema version tuple. The bootstrap DAG places E0 before the Declaration and signature. Read together, these provisions support the technical/artifact interpretation: E0 is the Policy-defined pre-signature technical Freeze mechanism. The existing text does not establish a separate prior Product Owner, general reviewer, or governance-approval gate; none is to be invented.

This PASS is limited to the meaning and existence of the E0 technical-freeze mechanism in the contract. It does not establish that a real claimant-bound E0 has been produced; that IDV, ACCTV and KEYBIND have been completed for a real subject; that the complete Schema inventory, every Schema byte, or candidate archive is bound by E0; or that signed Genesis, Initial Anchor or Registry State Recognition exists.

**Operational execution remains NOT VERIFIED.** The incomplete candidate/Schema binding is adjudicated separately under P0-D and remains BLOCKED. The absence of an actual E0 package cannot be converted into a PASS for execution.

Any question about whether E0's exact artifact set and evidence fields are sufficient for a future Candidate Identity Manifest is a design question under TASK-R7-CANDIDATE-IDENTITY-CLOSURE-DESIGN; it does not authorize new mandatory fields.
