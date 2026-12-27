# WP-5 — Normative Authorization and Change Classification

**Result: Existing authority model PASS within its stated internal scope; proposed identity/binding/evolution changes are DESIGN ONLY unless expressly authorized.**

## 1. Governing rules

- Policy v1.1.0 Model B bounded self-establishment is the internal authority model. It does not prove external legal title, appointment, or third-party rights.
- Candidate preparation and GitHub administration do not confer normative authority.
- Before establishment, material correction follows the Policy's new package version, new signature, and new Initial Genesis Anchor path.
- After establishment, changes require a decision by the currently established authority within scope, a new Policy version/digest, supersession record, independent verification, and applicable external anchoring.
- Registry writer is a recorder, not governance authority.
- P0-B E0 technical Freeze remains as adjudicated; no separate prior Product Owner/general reviewer gate is inferred.

## 2. Change classification matrix

| Proposed change / activity | Existing authorization basis | Classification | Required path / result |
|---|---|---|---|
| Reconstruct, hash, compare, preserve archives | Evidence activity; no normative mutation | Verification / evidence | Permitted as read-only evidence work |
| Write adjudication reports/design alternatives on task branch | Documentation task authorization; does not alter candidate | Documentation-only | Permitted; not normative adoption |
| Add Candidate Identity Manifest to future normative package | No existing mandatory manifest contract found | Substantive contract addition unless proven otherwise | DESIGN ONLY; authorized pre-establishment correction path required |
| Require Schema content/inventory digests in Genesis | No existing mandatory Genesis field/chain found | Substantive Genesis-binding change | DESIGN ONLY; new package/version, signature and Initial Genesis Anchor before establishment |
| Require candidate archive SHA-256 in Genesis | No existing mandatory requirement found | Substantive binding change | DESIGN ONLY; same pre-establishment correction path |
| Add Crosswalk/Registry/Fork Recovery/DAG digests to manifest | Not currently mandatory Genesis binding | Binding expansion unless already required elsewhere | DESIGN ONLY pending clause-level authority decision |
| Change Model B Schema required fields/semantics | Existing Policy correction rule governs material correction | Normative Schema change | New package version, new signature, new Initial Genesis Anchor; no silent version reuse |
| Change Schema version label without changing bytes | No authority to use label to mask content identity | Metadata correction or compatibility change depending effect | Explicit classification required; cannot silently resolve R2.2.6 |
| Add signed Supersession/Revocation/Suspension instrument schemas | Lifecycle concepts exist; typed instrument contracts incomplete | Substantive lifecycle contract addition | DESIGN ONLY; applicable pre- or post-establishment authority path |
| Add Registry cross-version migration/handoff | Current event/snapshot schemas lack complete handoff | Substantive protocol addition | DESIGN ONLY; versioned successor contract required |
| Add lifecycle DAG nodes/transitions | Bootstrap DAG lacks full post-establishment lifecycle | Substantive process contract addition | DESIGN ONLY; authority/version path required |
| Execute tests against candidate artifacts | Verification only | Evidence | Does not authorize normative change |
| GitHub commit, PR approval/merge, CI pass | Repository workflow only | Not normative authorization | Never substitutes for Policy authority, signature, Witness, or Anchor |

## 3. Role separation

| Role | May do | Does not thereby gain |
|---|---|---|
| Candidate author/editor | Prepare candidate material | Freeze/adoption authority |
| Repository owner/admin | Manage GitHub resources | Founder status, IP title, Policy authority |
| Founder Claimant | Constitutive role only through signed Genesis under Model B | Authority before establishment or external legal proof |
| Identity/account/credential verifier | Verify bounded facts | Governance appointment or waiver power |
| Scope reviewer | Review rights/scope evidence | Power to create rights |
| Predicate verifier | Verify predicates | Power to appoint or waive |
| Witness | Attest within Witness contract | Appointment or approval authority |
| Anchor provider | Attest digest/time/inclusion | Governance authority |
| Registry writer | Record valid events | Authority to decide the event |
| AI / CI / automated validator | Analyze or test evidence | Human identity, signature, Witness, or governance authority |

## 4. Decision rule

Where no exact existing clause authorizes a proposed new mandatory field, transition, or instrument, its status is **UNAUTHORIZED / DESIGN ONLY**. This does not prohibit future amendment; it prevents this documentation task from silently making a proposal normative.
