# Stage 2.1 — Pre-Establishment Authority Path and Review-Record Boundary

**Review date:** 2026-12-28  
**Scope:** Authority to record formal R-03–R-06 review dispositions; authority to authorize normative correction before Model B establishment; initiation and materiality determination for pre-establishment correction.  
**Classification:** Evidence-based authority-gap determination. This document is not a formal R-03–R-06 disposition, Policy amendment, Freeze, Adoption, Genesis instrument, or authorization to implement.

## 1. Executive determination

The reviewed records establish a bounded GitHub execution authorization, but they do not establish an actor empowered to issue the formal R-03–R-06 dispositions or to authorize the proposed normative corrections.

Three powers must remain distinct:

1. **Review disposition authority** — authority under the review procedure to issue one of the four permitted outcomes for each review request.
2. **Normative correction authority** — authority under the applicable Policy lifecycle to authorize a new normative package/version and its correction content.
3. **Genesis constitutive/adoption authority** — the Model B Founder Genesis Declaration signature and the subsequent conditions by which adoption and authority become effective.

No one of these powers can be inferred from possession of another.

## 2. Source-grounded authorization evidence

### 2.1 Issue #810 execution authorization

Issue #810 comment 8117679180 (2026-12-27T10:09:23Z) states that the Product Owner explicitly authorized GitHub writes and PR operations to pursue R-7 closure. It also says Stage 2 is governed by the existing applicable Policy text, does not add a mandatory Product Owner-designated candidate reviewer, and requires the actually empowered Policy authority—not the GitHub execution authorization—to make the formal Freeze/Adoption decision.

**Finding:** This is repository-execution authorization. It is not an amendment authorization, formal adjudicator appointment, Policy Freeze, Genesis-signing authority, or Trust Root authority.

### 2.2 Issue #811 review boundary

Issue #811 states that GitHub comments, PR approval/merge, CI, and AI output do not independently establish normative authority. Its review framework requires a unique disposition per request but does not itself create the Policy authority needed to issue that disposition.

**Finding:** The ability to post a comment or edit the issue is not evidence that the actor is authorized to make a formal normative adjudication. The Issue is a review ledger, not a source of Policy authority.

### 2.3 Model B authority provisions

The existing Policy interpretation recorded in the R-01–R-10 Authority/Freeze Matrix and WP-5 includes:

- no prior Product Owner or prior governance authority is required;
- the Founder Claimant has no authority before establishment;
- the first Founder Genesis Declaration signature is the constitutive initial-adoption instrument;
- Registry Writer is a recorder, not governance authority;
- candidate authors, repository administrators, verifiers, Witnesses, Anchor providers, CI and AI do not acquire governance authority merely by performing those functions.

**Finding:** The current Model B path does not support inventing a separate pre-Genesis approver. It also does not make an unestablished Founder Claimant an already competent correction authority.

## 3. Three authority questions

| Question | Evidence-supported result | Status |
|---|---|---|
| Who may record the fact that evidence/recommendations were reviewed? | A person with bounded GitHub write authorization can create a documentary record, provided it is clearly labelled as evidence/recommendation and not represented as a formal Policy disposition. | Supported for documentation only |
| Who may issue formal R-03–R-06 dispositions? | No applicable clause or valid appointment has been identified that assigns this review-disposition power. Issue #811 defines allowed outcomes but does not appoint the decision-maker. | **NORMATIVE / PROCEDURAL GAP** |
| Who may authorize a pre-establishment normative correction? | The Policy correction/adoption lifecycle must govern. The current materials require a new package/version, new signature and new Initial Genesis Anchor for material pre-establishment correction, but do not identify a competent correction initiator or materiality adjudicator. The unestablished claimant has no authority before establishment. | **NORMATIVE GAP** |

The first row is not equivalent to the second. A documentary recorder may accurately report that no formal decision has been made; that does not make the recorder the formal adjudicator.

## 4. Pre-establishment correction path — what is and is not specified

### 4.1 Existing requirements

The source interpretation requires material pre-establishment correction to proceed through a new package/version, a new Genesis Declaration signature, and a new Initial Genesis Anchor. Prior attempts must not be silently overwritten. The first valid Founder Genesis Declaration is constitutive under Model B, and subsequent predicates, receipt verification and append-only State Recognition determine later effectiveness.

### 4.2 Missing procedural assignments

The reviewed Policy and supporting records do not specify:

- who may initiate a proposed material correction before establishment;
- whether the initiator must be the candidate preparer, claimant, or another actor;
- who determines whether a proposed change is material;
- what evidence and decision rule govern materiality;
- how a disputed materiality classification is resolved;
- who may formally accept, reject, or return a correction proposal before the constitutive signature;
- how an already signed but not yet fully established attempt is superseded when a correction is required;
- whether any existing role may perform these functions without gaining broader governance authority.

These omissions cannot be filled by assigning the functions to the Product Owner, GitHub administrator, Registry Writer, reviewer, Witness, verifier, CI or AI. No such assignment is evidenced.

### 4.3 Safe interim handling

Until an authorized source resolves these gaps:

- candidate preparers may prepare non-normative proposals and evidence;
- technical reviewers may identify change impact and provide a reasoned materiality analysis, but cannot make that analysis binding;
- GitHub-authorized operators may preserve and publish documentary records, clearly labelled as non-authoritative;
- no proposed NAC, Manifest, E0/Genesis/Anchor binding or ZIP-attestation rule may be treated as adopted;
- no candidate revision, Policy amendment, Freeze, Genesis signing or Trust Root step is authorized by this determination.

## 5. Consequence for R-03–R-06

The previously recorded technical recommendations remain recommendations:

- R-03 NAC — recommendation: RETURN FOR REVISION;
- R-04 Option C Manifest — recommendation: RETURN FOR REVISION;
- R-05 common E0/Genesis/Initial Anchor binding — recommendation: RETURN FOR REVISION;
- R-06 ZIP Archive Attestation — recommendation: RETURN FOR REVISION.

They are **not formal dispositions**. The present authority review does not convert them into formal RETURN FOR REVISION decisions. Issue #811's formal R-01–R-10 dispositions therefore remain unchanged at NOT DECIDED.

Likewise, a future formal APPROVE of a review request would mean only that the review request was accepted within the review process. It would not, by itself, amend the Policy, adopt NAC/Manifest, create required Schema fields, authorize implementation, or establish Genesis Adoption.

## 6. Required resolution before formal dispositions or normative correction

A valid next step requires a source-grounded, authorized procedure that answers all of the following without inventing a prior PO/general approver:

1. **Disposition authority:** identify the exact existing Policy or duly authorized review-procedure clause that empowers a specific actor or constituted process to issue R-01–R-10 dispositions. If no such clause exists, record the gap rather than assigning the power by convention.
2. **Correction initiation:** identify who may submit a proposed pre-establishment correction and what minimum evidence/package is required.
3. **Materiality determination:** define a binding materiality test, competent decision-maker/process, conflict handling and dispute route.
4. **Pre-establishment acceptance:** define who may authorize the correction path before the constitutive Genesis signature, consistently with the no-prior-governance-authority and no-authority-before-establishment provisions.
5. **Post-signature replacement:** define how a material correction to an adoption-pending attempt is initiated and adjudicated while preserving the prior attempt and requiring the new package/version, signature and Initial Anchor.
6. **Record semantics:** distinguish a documentary record, a review disposition, a correction authorization, a signed constitutive Adoption instrument, and effective State Recognition.

No authority may be inferred merely because a GitHub user can write to the repository or because a person is named Product Owner, Founder Claimant, reviewer, or administrator outside the exact applicable Policy scope.

## 7. Preservation and non-authority statement

This determination:

- does not modify Policy v1.1.0, R2.2.5, R2.2.6, any Schema, Crosswalk, DAG, Registry contract or historical archive;
- does not implement NAC or Candidate Identity Manifest;
- does not assign a future candidate version or generate R2.2.7;
- does not declare Policy Freeze, Genesis Adoption, Trust Root establishment, implementation authorization or release;
- does not appoint a formal adjudicator, correction initiator, materiality adjudicator or new governance role;
- does not change any R-01–R-10 formal disposition.

**Overall result:** the repository-write authorization is sufficient for documentary work only. The formal review-disposition authority and pre-establishment correction initiation/materiality mechanism remain unresolved. Stage 2.1 must not promote R-03–R-06 recommendations into formal dispositions until those authority gaps are resolved by a valid source-grounded procedure.
