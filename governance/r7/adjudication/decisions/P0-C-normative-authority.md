# P0-C — Normative Source and Authority

**Initial status:** NOT VERIFIED  
**Final adjudication:** Pending  
**Dependencies:** P0-A (candidate lineage), P0-B (Freeze authority), P0-D (Genesis authority), P0-E (amendment authority)

## 1. Controlling question

Does the existing R-7 normative framework identify the source, scope, and limits of authority to create, revise, select, freeze, adopt, amend, supersede, correct, and recover normative artifacts?

## 2. Required role distinctions

Inspect exact normative definitions and do not conflate:

- candidate author or implementer;
- repository owner, administrator, collaborator, or PR reviewer;
- Policy-defined Founder Claimant / Founder;
- Product Owner, only if a source establishes that role and its authority;
- Registry writer / recorder;
- identity verifier, credential verifier, scope-rights reviewer, final predicate verifier;
- Witness and Witness-conflict assessor;
- Genesis signer;
- amendment or supersession authority;
- AI assistant, CI system, or automated validator.

A role's technical permissions or workflow participation do not automatically confer normative authority.

## 3. Required source checks

- Authority definitions, bootstrap provisions, role constraints, delegation, and succession.
- Source-of-authority rules for candidate formation and selection.
- Freeze and adoption authority, including pre-Genesis bootstrap.
- Policy amendment, supersession, correction, and recovery authority.
- Independence and conflict rules for verification and Witness roles.
- Registry writer authority and limits.
- Whether any role can authorize another role, and what evidence proves authority.
- Whether a proposed process change interprets existing Policy or constitutes a prospective normative amendment.

## 4. Inherited lead from Issue #810 — not adjudicated

Issue #810 reports that Registry writer is a recorder rather than governance authority; prior Product Owner and prior governance authority are not required by bootstrap fields; and no pre-signature Freeze authority is explicitly identified in the inspected model.

Trace these claims to exact normative clauses and assess them in context. Do not add a general candidate-reviewer or Product Owner gate by implication.

## 5. Required adjudication

Produce an authority map with each authority, normative source, scope, preconditions, evidence, independence/conflict constraints, and lifecycle stage. Identify every transition for which authority is NOT SPECIFIED or NOT VERIFIED.

## 6. Decision record

- Normative sources and exact refs: Pending
- Role/authority map: Pending
- Counter-interpretation: Pending
- Reproducible evidence: Pending
- **Adjudication:** NOT VERIFIED
- Unauthorized/inferred authority risks: Pending


## 9. Independent source adjudication — 2026-12-27

**Normative result: PASS for the internal Model B authority model. External/legal authority and actual establishment: NOT VERIFIED.**

The Policy `/bootstrap` selects `MODEL_B_FOUNDER_GOVERNED_GENESIS` and `BOUNDED_FOUNDER_SELF_ESTABLISHMENT_ASSUMPTION`. The `/constitution` states that the Founder Claimant constitutes the initial bounded internal governance authority through the signed Founder Genesis Declaration, expressly as a self-establishment assumption rather than an externally proven appointment.

The Policy explicitly says no prior Product Owner or prior governance authority is required, no external appointment is claimed, and the Founder Claimant has no authority before establishment. The first Genesis Declaration is constitutive; signature records adoption-pending only. Authority becomes effective only after BP-01..BP-20, Initial and Final Anchor receipt verification, and append-only State Recognition.

The role map is explicit: identity/account/credential verifiers verify only their respective facts and cannot grant authority; Scope Reviewer cannot create rights; predicate verifier cannot appoint or waive; Witness has no appointment/approval authority; Anchor Provider attests digest/time/inclusion only; Registry writer is recorder, not governance authority. Evidence-service engagement is not a governance appointment. Repository admin/commit history is not proof of IP ownership or Founder status.

After establishment, Policy changes require an explicit decision by the currently established authority within scope, a new Policy version/digest, supersession record, independent verification and applicable external anchoring. Draft candidate preparation does not itself adopt a candidate or confer authority; the Policy does not create a separate candidate-author approval gate.

**Limit:** this is an internal normative bootstrap model, not proof of external appointment, legal title, IP ownership, or rights over third-party/employer/customer resources. The Policy requires separate control, rights and authority evidence for each included resource and preserves third-party/contributor rights. No real identity, account-control, key-binding, signed Genesis, completed predicates, anchor receipt or State Recognition evidence exists. No general Product Owner-designated candidate reviewer is required by the inspected clauses.
