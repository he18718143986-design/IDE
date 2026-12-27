# R-7 P0-A / P0-B Normative Adjudication Specification

**Status:** OPEN — initial framework; no final normative adjudications  
**Work type:** Documentation-only, source-grounded normative review  
**Branch:** r7/normative-adjudication-p0-a-e  
**Base commit:** 580aa56c75c6aeb6a9026bbba976424652720a19  
**Project ledger:** [Issue #810](https://github.com/he18718143986-design/IDE/issues/810)

## 1. Purpose and controlling question

This Specification coordinates five independent review work packages, P0-A through P0-E, while preserving a separate adjudication and evidence record for each.

> Does the existing R-7 normative framework provide a complete, lawful, and verifiable lifecycle from candidate specification formation, through formal freeze and Genesis adoption, to subsequent normative amendment and governance evolution?

The review determines what existing normative sources actually require, permit, prohibit, or leave unspecified. It must not silently repair gaps by inventing authority, process, evidence, or approval gates.

## 2. Scope and non-goals

### In scope
- Candidate and package identity, versioning, digests, source lineage, and cross-document consistency.
- Meaning, timing, authority, and evidence of pre-Genesis Policy Freeze.
- Source and limits of authority to create, select, freeze, adopt, amend, supersede, correct, and recover normative artifacts.
- Exact normative artifact set adopted by Genesis and the declaration's ability to bind it unambiguously.
- Post-freeze amendment, supersession, correction, recovery, and preservation of historical evidence.
- Relationships among Policy, Schemas, Crosswalk, Registry, Fork Recovery, DAG, source traceability, Genesis, and lifecycle records.

### Out of scope
This branch does not modify or replace R2.2.5/R2.2.6 or their historical artifacts; select or publish R2.2.7; sign Genesis; establish a Trust Root; fabricate identity, key-custody, Witness, Anchor, Registry, or external-service evidence; declare Policy Freeze/adoption; authorize implementation, runtime acceptance, or release; or implement governance software.

It does not create a mandatory Product Owner, general human reviewer, GitHub Review, or AI approval gate unless an exact applicable normative source requires it or a separately authorized prospective governance change adopts it.

Creation or merge of this documentation branch is not a normative freeze, adoption, Genesis act, or implementation authorization.

## 3. Review baseline and provenance discipline

This branch is created from main at 580aa56c75c6aeb6a9026bbba976424652720a19. The candidate lineage is referenced, not made a parent of this branch:

| Artifact | Fixed reference | Role |
|---|---|---|
| R2.2.5 candidate branch / PR #806 head | r7/candidate-r2.2.5-normative-traceability / 12f075be44200dba942164047848cbb2ecddda25 | Candidate lineage |
| R2.2.6 materialization branch / PR #809 head | r7/candidate-r2.2.6-materialized / 89154c84e5c93578d24ac89adf65d6ff4167c27c | Candidate package lineage |
| R2.2.6 source-overlay commit | fa42515a798f4a6bf54b17364a293b09cc1e579f | Fixed source-overlay reference |
| R2.2.6 archive | Stagent_R7_Policy_v1.1.0_Candidate_R2.2.6.zip | SHA-256: dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c |
| End-to-end closure ledger | [Issue #810](https://github.com/he18718143986-design/IDE/issues/810) | Project-level evidence and gates |

These are provenance anchors, not proof that every artifact has already been independently re-examined in this adjudication. Each package must identify exact source path, commit, content/digest, applicable clause, and inspection evidence.

Issue #810 contains prior audit findings and package-test results. They are review leads and recorded project evidence; they do not replace direct inspection of normative source files for a final adjudication.

## 4. Normative review method

For each material proposition, record:

1. **Normative Source** — exact file, version, commit, JSON pointer/section/clause, and source bytes or digest where relevant.
2. **Text** — minimum exact source text needed to support the proposition.
3. **Interpretation** — reading supported by the text and context.
4. **Counter-Interpretation** — strongest plausible alternative reading.
5. **Evidence** — reproducible checks, artifact identities, records, test outputs, and provenance.
6. **Adjudication** — conclusion, reasoning, scope, and qualifications.
7. **Impact** — affected lifecycle stages, artifacts, and downstream packages.

Do not treat a project issue, PR description, CI result, assistant-generated summary, or test fixture as a normative source unless the Policy itself gives it that role.

### 4.1 Controlled result vocabulary

- PASS — applicable normative requirements are sufficiently clear and required evidence demonstrates compliance.
- BLOCKED — an identified contradiction, unmet normative condition, or unresolved dependency prevents passing.
- NOT SPECIFIED — inspected applicable normative sources do not specify the matter.
- NOT VERIFIED — a relevant requirement or claim exists, but evidence is insufficient to verify it.
- NOT APPLICABLE — only where source-grounded scope analysis demonstrates non-applicability.

A package may contain findings with different states. Its overall result must not hide a blocking subfinding.

### 4.2 Interpretation safeguards

- NOT SPECIFIED does not mean PROHIBITED.
- NOT PROHIBITED does not mean AUTHORIZED.
- Technical ability, repository permissions, CI success, a Git commit, archive digest, or PR merge does not by itself establish Policy authority or formal adoption.
- A package integrity digest identifies bytes; it does not by itself prove Genesis adopted those bytes.
- A version string does not necessarily identify immutable Schema contents.
- Distinguish technical immutability of an artifact from a normative/governance decision declaring it frozen.
- Do not infer a general candidate-review appointment requirement from Witness-independence, conflict-review, identity-verification, or scope-rights-review provisions.
- Do not treat a Registry writer as governance authority where the Policy characterizes the writer as a recorder.
- Distinguish pre-signature Witness readiness checks from declaration-bound post-signature Witness attestations required by the Policy.

## 5. Independent work packages

| ID | Work package | Primary question | Decision record |
|---|---|---|---|
| P0-A | Candidate Identity | What exact normative candidate and artifact set is uniquely identified? | [P0-A](decisions/P0-A-candidate-identity.md) |
| P0-B | Pre-Genesis Freeze | What does Freeze mean, who or what may attest it, and what evidence represents it? | [P0-B](decisions/P0-B-pre-genesis-freeze.md) |
| P0-C | Normative Source and Authority | Where does authority to create, freeze, adopt, amend, and supersede normative material come from? | [P0-C](decisions/P0-C-normative-authority.md) |
| P0-D | Genesis Binding | Does Genesis unambiguously bind the exact candidate and normative dependencies it adopts? | [P0-D](decisions/P0-D-genesis-binding.md) |
| P0-E | Post-Freeze Evolution | Can the normative system evolve without unauthorized mutation or loss of historical verifiability? | [P0-E](decisions/P0-E-post-freeze-evolution.md) |

Dependencies must be recorded, but a result in one package must not be copied into another as if independently established.

## 6. Lifecycle completeness model

The final synthesis must assess:

1. **Formation** — normative source material is created and provenance and authority are knowable.
2. **Candidate publication** — a candidate is uniquely identified, historically immutable, and reproducible.
3. **Verification** — applicable normative, identity, authority, evidence, conflict/Witness, and independent checks are performed as the Policy actually requires.
4. **Freeze** — meaning, authority or attestation mechanism, artifact set, event/record, and verification method are defined by applicable normative sources.
5. **Genesis adoption** — authorized Founder/signer and Genesis instrument adopt the exact frozen normative identity with required signatures and evidence.
6. **Activation / Trust Root** — state transitions and required Registry, Witness, Anchor, and other evidence are validly represented and verifiable.
7. **Amendment / supersession** — later changes have a valid authority basis, explicit version/identity transition, and preserved predecessor history.
8. **Correction / recovery / fork handling** — defects and forks can be addressed without rewriting prior signed or anchored history.
9. **Ongoing governance** — the effective normative version can be determined and its legitimacy reconstructed.

For every transition, record source of authority, actor/role, preconditions, artifact identity, event/evidence, verification method, failure behavior, and historical-retention rule. If a source does not define one, record NOT SPECIFIED; do not invent it.

## 7. Overall adjudication rule

The overall lifecycle conclusion is a synthesis, not a vote or average of five package statuses.

Assess four dimensions independently:
- **Identity integrity** — candidate and dependent normative artifacts are uniquely identifiable and traceable.
- **Authority legitimacy** — formation, freeze, adoption, amendment, and supersession have a valid normative authority basis.
- **Genesis completeness** — Genesis binds the exact normative artifact set and required evidence.
- **Evolution verifiability** — later changes, corrections, forks, and recovery preserve immutable history and allow the effective normative state to be reconstructed.

The lifecycle may be declared COMPLETE only if all required transitions are supported by clear normative sources and sufficient verifiable evidence. Any material BLOCKED, NOT SPECIFIED, or NOT VERIFIED finding affecting a required transition prevents an unqualified COMPLETE conclusion. The final report must distinguish normative defect, evidence gap, unresolved interpretation, and inapplicable requirement.

## 8. Initial project-reported findings — not final adjudications

Issue #810 currently reports two material issues requiring direct source re-examination:

- **P0-A lead:** Policy version matrix and Schema version matrix reportedly assign different candidate interpretations to the same Policy 1.1.0 / Document Schema 2 / Predicate Schema 2 tuple; the R2.2.6 Model B Schema reportedly adds a required field while retaining Schema version 2. The reported Policy digest remains unchanged.
- **P0-B lead:** Policy reportedly requires Policy v1 freeze before Genesis Declaration signature while also stating that no prior Product Owner or prior governance authority is required; the reported state model does not explicitly define a pre-signature Freeze state/event or its authority/evidence contract.

Issue #810 also reports a potential package/schema-inventory binding gap, an unresolved normative-authority question, and the absence of actual Genesis, Trust Root, Witness, Anchor, and live Registry evidence.

These are inherited project-reported findings pending direct inspection and independent adjudication. This Specification does not pre-judge whether any finding is a defect, ambiguity, evidence gap, or permissible interpretation.

## 9. Current adjudication status

| Work package | Normative design result | Operational evidence | Decision record |
|---|---|---|---|
| P0-A | BLOCKED — Policy/Schema/Candidate identity is not internally consistent | Package ZIP and 159/159 payload integrity verified | [P0-A](decisions/P0-A-candidate-identity.md) |
| P0-B | PASS — Freeze is a pre-signature technical artifact lock represented by E0; no separate prior governance approval is required | Actual claimant-bound E0/IDV/ACCTV/KEYBIND not supplied; NOT VERIFIED | [P0-B](decisions/P0-B-pre-genesis-freeze.md) |
| P0-C | PASS — Model B supplies a bounded internal constitutive authority model | External/legal authority and real establishment evidence NOT VERIFIED | [P0-C](decisions/P0-C-normative-authority.md) |
| P0-D | BLOCKED — Genesis does not mandatorily bind the complete candidate and Schema content identity | No signed Genesis or anchor evidence | [P0-D](decisions/P0-D-genesis-binding.md) |
| P0-E | BLOCKED — amendment/recovery principles exist, but successor instrument and cross-version lifecycle contracts are incomplete | No live Registry, supersession, anchor, or recovery events | [P0-E](decisions/P0-E-post-freeze-evolution.md) |

**Overall lifecycle conclusion:** BLOCKED / NOT COMPLETE. The existing Policy contains a coherent bounded internal bootstrap authority model and a technical pre-signature Freeze mechanism. It does not yet establish one consistent normative candidate identity, Genesis binding of the complete Schema/package bytes, or a fully typed and verifiable post-freeze evolution path.

### 9.1 Cross-package interpretation

- P0-B corrects an overbroad earlier concern: the Policy does specify technical Freeze through E0. The lack of a separate pre-Genesis governance Freeze event is not itself a defect under Model B.
- P0-C confirms that no prior Product Owner or general candidate-reviewer gate should be invented. The Founder self-establishment mechanism is an internal normative assumption, not external proof of legal ownership or third-party rights.
- P0-A and P0-D remain material blockers: a package digest identifies R2.2.6 bytes, but the Policy/Schema matrices disagree on the normative candidate and Genesis does not require the package/Schema-inventory digest.
- P0-E retains the strong append-only, no-in-place-mutation, authority-separation and mode-specific recovery rules, while identifying missing typed successor-instrument and cross-version transition contracts.

No R2.2.5/R2.2.6 artifact was modified. No R2.2.7 was created. No Policy Freeze, Genesis signature, Trust Root, implementation authorization, or release is declared by these adjudications.

## 10. Change log

- Initial framework created on r7/normative-adjudication-p0-a-e from 580aa56c75c6aeb6a9026bbba976424652720a19.
- Initial contents establish review scope and decision records only; they do not amend R-7 Policy or candidate artifacts.


## 11. WP-3 through WP-7 completion update — 2026-12-27

The documentation/evidence design work packages are now recorded:
- WP-3 Genesis/E0/Initial Anchor trace: [WP-3](./WP-3-GENESIS-E0-ANCHOR-TRACE.md) — BLOCKED on mandatory complete candidate/Schema/dependency closure.
- WP-4 Candidate Identity Manifest design: [WP-4](./WP-4-CANDIDATE-IDENTITY-MANIFEST-DESIGN.md) — Option C hybrid recommended, DESIGN ONLY.
- WP-5 normative authorization matrix: [WP-5](./WP-5-NORMATIVE-AUTHORIZATION-MATRIX.md) — proposed new mandatory fields and lifecycle instruments remain DESIGN ONLY absent an exact authorization basis.
- WP-6 adversarial verification plan: [WP-6](./WP-6-ADVERSARIAL-VERIFICATION-PLAN.md) — T01–T20 specified; not executed against a production manifest verifier.
- WP-7 independent evidence package and synthesis: [WP-7](./WP-7-INDEPENDENT-EVIDENCE-PACKAGE.md).

**Documentation package status: COMPLETE. Overall R-7 lifecycle: BLOCKED / NOT COMPLETE.** P0-A and P0-D remain BLOCKED; P0-E remains BLOCKED; P0-B and P0-C remain PASS within their adjudicated normative scope, with operational evidence qualifications unchanged.

No new normative candidate, Policy amendment, Policy Freeze, Genesis signature, Trust Root, implementation authorization, or release is created by these records. Historical candidates remain untouched.
