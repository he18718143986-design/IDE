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
