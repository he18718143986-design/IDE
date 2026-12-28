# R7 R-01–R-10 Authority and Freeze Adjudication Matrix

**Review date:** 2026-12-28  
**Review basis:** R2.2.5 Policy v1.1.0, fixed source commit `12f075be44200dba942164047848cbb2ecddda25`; Pre-Genesis Authority and Freeze Determination (2026-12-28); Issue #811 as fetched on 2026-12-28.  
**Purpose:** evidence mapping and recommended review status only. This matrix is not a Policy amendment, approval instrument, adoption, Freeze event, Genesis record, authority grant, or candidate-generation authorization.

## 1. Controlling safeguards

1. Issue #811 requires exactly one disposition per R-01–R-10, but its creation/comment/review/closure does not itself establish Policy authority.
2. Technical findings are not automatically governance dispositions. A schema or interpretation finding marked PASS does not approve a proposed normative change, select a candidate baseline, or authorize candidate generation.
3. Existing Model B terms do not require a prior Product Owner or separate Policy Approver. No such role is created or implied by this matrix.
4. E0 is the defined pre-signature technical/artifact freeze mechanism. The E0 author/operator and any separate governance Freeze approver are not normatively assigned. No authority is inferred from producing or recording E0.
5. Pre-establishment material correction mechanics require a new package version, new signature, and new Initial Genesis Anchor; the text does not identify a correction initiator or an independent materiality adjudicator.
6. P0-D remains `BLOCKED`. The present authority/Freeze determination does not cure missing mandatory Schema/package identity closure.
7. The four status labels below are **recommendations for a future authorized reviewer**, not recorded Issue #811 dispositions.

## 2. Status recommendation summary

| ID | Recommended status | Evidence-mapping result | Why this is not a final disposition |
|---|---|---|---|
| R-01 | `NOT DECIDED` | R2.2.5 archive is reconstructable at the cited source commit; historical same-name archive lead remains unresolved. | Archive reconstruction alone does not decide the correction baseline; the unresolved historical lead and authority path remain to be adjudicated. |
| R-02 | `NOT DECIDED` | R2.2.6 non-selection and preservation are proposal-level positions; no Policy clause in the cited R2.2.5 source selects or rejects that baseline for this correction. | Requires an explicit review decision; do not import R2.2.6 semantics or rewrite history by implication. |
| R-03 | `RETURN FOR REVISION` | NAC is a proposed normative change, not an existing Policy requirement. | No authorized change instrument, complete NAC specification, or adopted authority path is evidenced. |
| R-04 | `RETURN FOR REVISION` | Option C Candidate Identity Manifest is a proposed design/normative change. | Inventory, closure semantics, canonicalization, dependency rules, and authorized adoption route require specification and review. |
| R-05 | `RETURN FOR REVISION` | Common Manifest binding across E0, Genesis Declaration, and Initial Anchor is a proposed normative change. | Existing contracts bind their currently specified objects; they do not mandate the proposed common Manifest profile. |
| R-06 | `RETURN FOR REVISION` | Mandatory ZIP Archive Attestation is a separate proposed normative change. | It is not an existing mandatory E0/Genesis/Anchor input; the proposed attestation contract and authority path are not established. |
| R-07 | `NOT DECIDED` | P0-E lifecycle instruments, Registry handoff, and lifecycle DAG are separate scope. | No explicit authorized scope decision includes P0-E in this review; digest binding alone would not complete lifecycle semantics. |
| R-08 | `NOT DECIDED` | Narrow Model B interpretation is supported: no prior PO/separate Policy Approver; claimant has no authority before establishment; E0 is technical freeze. | The technical/normative interpretation can be recorded as supported, but Issue #811 disposition still requires the applicable review authority and must not be inferred from GitHub activity. |
| R-09 | `NOT DECIDED` | No successor Policy/Schema/candidate version should be assigned in this matrix. | Version selection depends on a properly authorized scope and change decision. |
| R-10 | `NOT DECIDED` | No candidate generation is authorized by this evidence mapping. | Remains contingent on the prior scope, authority, and disposition path; no new candidate may be generated now. |

## 3. Detailed row mapping

### R-01 — Select R2.2.5 archive as correction input

- **Decision requested:** Select the currently reconstructable R2.2.5 archive as correction input while retaining the historical same-name archive lead as unresolved.
- **Primary classification:** DESIGN CHOICE / review selection (not an existing Policy requirement).
- **Policy source:** R2.2.5 Policy v1.1.0, source commit `12f075be44200dba942164047848cbb2ecddda25`. Relevant identity clauses: `/policy_id`, `/policy_version`, `/schema_version`, `/document_schema_version`, `/predicate_schema_version`, `/canonicalization_and_digests`. These identify the Policy object; they do not select the archive as the correction baseline.
- **Policy text boundary:** §1.1 identifies the R2.2.5 Policy as unsigned/unadopted candidate material, not an accepted Policy or authority instrument.
- **Schema / Crosswalk / DAG / Registry evidence:** The archive reconstruction record identifies ZIP SHA-256 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`, size 10,746,746 bytes, source commit above. The `/artifact_contracts/required_dependencies` DAG describes Genesis runtime dependencies, not a decision rule selecting an archive baseline. Registry lifecycle status is append-only; it does not supply the missing baseline adjudication.
- **Conclusion and boundary:** The R2.2.5 archive is technically reconstructable from the cited source commit. This supports the factual premise in the proposal, not the normative or governance decision to select it. The historical same-name archive lead remains unresolved.
- **Missing evidence:** An adjudication resolving the historical same-name lead or explaining why it does not displace the reconstructable source; an authorized disposition for this correction input.
- **Recommended status:** `NOT DECIDED`.

### R-02 — Do not select R2.2.6 as Genesis-adoption baseline; preserve its history

- **Decision requested:** Do not select R2.2.6 as this correction's Genesis-adoption baseline, do not import its added `decision_time_precision` semantics, and preserve its history unchanged.
- **Primary classification:** DESIGN CHOICE / review selection.
- **Policy source:** R2.2.5 Policy v1.1.0 source commit above. Relevant: `/bootstrap/selected_model`, `/bootstrap/policy_adoption_rule`, `/amendment_and_supersession/initial_v1_adoption`, `/amendment_and_supersession/no_in_place_mutation`, and `/amendment_and_supersession/no_retroactive_loosening_of_failed_predicates`. These govern Model B and version/change integrity; none expressly adjudicates R2.2.6 as the correction baseline.
- **Schema / Crosswalk / DAG / Registry evidence:** The R2.2.5 artifact contract DAG is scoped to the Genesis package chain and does not select between candidate histories. Registry append-only principles support preserving historical events, but do not decide non-selection of R2.2.6.
- **Conclusion and boundary:** Preserve historical artifacts and do not silently import R2.2.6 semantics. However, the requested non-selection remains a proposal pending an explicit disposition.
- **Missing evidence:** Comparative source adjudication of the R2.2.6 delta and the applicable authority path for selecting the correction baseline.
- **Recommended status:** `NOT DECIDED`.

### R-03 — Normative Artifact Catalogue (NAC)

- **Decision requested:** Decide whether a Policy-authorized NAC should define complete normative-artifact classification and closure root.
- **Primary classification:** PROPOSED NORMATIVE CHANGE.
- **Policy source:** No current R2.2.5 Policy JSON Pointer mandates a NAC. Relevant existing structure: `/record_schema_catalog`, `/artifact_contracts/nodes`, `/artifact_contracts/required_dependencies`, and `/registry_protocol`. These are not an NAC mandate or a complete package-wide normative inventory.
- **Schema / Crosswalk / DAG / Registry evidence:** Existing Schema catalogue entries identify record schemas/version pair but do not provide per-file content digest closure. The artifact-contract DAG covers Genesis runtime nodes, not every normative artifact. P0-D adjudication (blob `bce2fd02655ddc33278ac30a3a5cb34c9333688f`, lines 58–68) records the incomplete complete-package binding. P0-B references Crosswalk R7E-005 for narrow E0 semantics; that does not create NAC authority.
- **Conclusion and boundary:** A NAC may be evaluated as a proposed corrective design. It must not be represented as current Policy. Its root, classification rules, dependency closure, versioning, canonicalization, and authorization/adoption mechanism remain to be specified.
- **Missing evidence:** Complete NAC schema/specification; exact normative authority path; impact analysis against Policy/Document Schema/Predicate Schema; signed adoption and anchoring requirements if adopted.
- **Recommended status:** `RETURN FOR REVISION`.

### R-04 — Option C hybrid Candidate Identity Manifest

- **Decision requested:** Decide whether to adopt Option C hybrid Candidate Identity Manifest design and inventory/dependency closure.
- **Primary classification:** PROPOSED NORMATIVE CHANGE / DESIGN CHOICE.
- **Policy source:** No existing Policy pointer mandates a Candidate Identity Manifest. Relevant existing pointers: `/record_schema_catalog`, `/artifact_contracts/nodes`, `/artifact_contracts/required_dependencies`, `/initial_genesis_anchor/must_bind`, and `/canonicalization_and_digests`. These specify current record identities and Genesis dependencies, not the proposed complete candidate inventory.
- **Schema / Crosswalk / DAG / Registry evidence:** E0 Schema requires Policy/Scope/Model B Selection/IDV/ACCTV/KEYBIND references and digest/time fields, but no candidate archive SHA or full schema inventory digest. Genesis Declaration Schema has no candidate archive or schema inventory digest fields. Initial Anchor Schema's `e0_component_digest_set` allows SHA-256-valued additional properties but does not require named candidate/schema inventory keys. The current artifact-contract DAG is not a full candidate file inventory DAG. P0-D remains BLOCKED.
- **Conclusion and boundary:** Option C is not an existing requirement. Its detailed inventory and closure semantics need specification before an authorized decision; current optional fields/sidecars cannot be treated as mandatory.
- **Missing evidence:** Manifest schema; exhaustive inventory rules; dependency DAG semantics; canonical digest profile; mutation/omission/fork handling; bindings and compatibility analysis across E0, Declaration, Anchor, Registry and Crosswalk.
- **Recommended status:** `RETURN FOR REVISION`.

### R-05 — Same Manifest identity/digest profile in E0, Declaration, Initial Anchor

- **Decision requested:** Decide whether E0, Genesis Declaration and Initial Anchor must bind the same Manifest identity/digest profile.
- **Primary classification:** PROPOSED NORMATIVE CHANGE.
- **Policy source:** Existing pointers: `/artifact_contracts/required_dependencies`, `/initial_genesis_anchor/must_bind`, and `/required_genesis_package`. They require binding the currently enumerated P/S/E0/D/SIG/E1 and related evidence, not a Candidate Identity Manifest.
- **Schema / Crosswalk / DAG / Registry evidence:** E0 Schema and Founder Genesis Declaration Schema do not contain mandatory Candidate Manifest identity/digest fields. Initial Anchor Schema's required fields bind Policy, Scope, E0, Declaration, Signature and E1; its extensible E0 component digest map does not require a Manifest key. DAG dependencies do not introduce such a node.
- **Conclusion and boundary:** A common Manifest binding is a proposed extension, not a current contract clarification that can be declared mandatory without normative change.
- **Missing evidence:** Exact Manifest identity format, digest profile, required fields, cross-artifact equality constraints, migration/version compatibility, and authority to amend the contracts.
- **Recommended status:** `RETURN FOR REVISION`.

### R-06 — Mandatory ZIP Archive Attestation

- **Decision requested:** Separately decide whether ZIP Archive Attestation must be a mandatory E0/Genesis/Anchor input.
- **Primary classification:** PROPOSED NORMATIVE CHANGE.
- **Policy source:** No current Policy pointer makes ZIP Archive Attestation a mandatory Genesis input. `/required_genesis_package`, `/artifact_contracts/nodes`, `/artifact_contracts/required_dependencies`, and `/initial_genesis_anchor/must_bind` enumerate the current package and anchor contracts; ZIP attestation is not listed as a required node.
- **Schema / Crosswalk / DAG / Registry evidence:** E0 Schema explicit exclusions and included artifact types do not include a ZIP archive attestation. Founder Genesis Declaration Schema has no archive-attestation field. Initial Anchor Schema does not require archive SHA/attestation identity. P0-D's missing archive/package closure is a blocker finding, not an implicit adoption of a particular attestation design.
- **Conclusion and boundary:** The need to close candidate-package identity does not by itself prove that ZIP Archive Attestation is the required or only solution. R-06 must remain separate from R-04/R-05 and must not be smuggled into the current contract.
- **Missing evidence:** Attestation content and signer/issuer model; exact archive canonicalization and digest; verification, retention and anchoring rules; failure/reissue semantics; normative authorization path.
- **Recommended status:** `RETURN FOR REVISION`.

### R-07 — Keep P0-E lifecycle evolution separate absent authorized scope expansion

- **Decision requested:** Decide whether P0-E lifecycle instruments, Registry handoff and lifecycle DAG remain separately tracked or are expressly included by a properly authorized scope decision.
- **Primary classification:** DESIGN CHOICE / scope decision.
- **Policy source:** Existing relevant pointers include `/registry_protocol`, `/state_model`, `/artifact_contracts/nodes`, `/artifact_contracts/required_dependencies`, and `/retention_and_audit`. These define current lifecycle and recording provisions but do not themselves expand Issue #811's review scope to all P0-E evolution work.
- **Schema / Crosswalk / DAG / Registry evidence:** Registry Writer is recorder, not governance authority (`/registry_protocol/writer_authority`); artifact-contract DAG describes the current Genesis dependency chain. WP-5 (blob `a569742b29a752940006ef13769c89af1e622ffd`) treats candidate preparation/GitHub administration as non-authoritative and proposed package-binding fields as design-only pending authorized correction. Digest-binding P0-E files would not establish semantic completeness.
- **Conclusion and boundary:** Keep P0-E lifecycle evolution separately tracked unless an actual Policy-authorized scope decision expressly includes it. This matrix cannot make that scope decision.
- **Missing evidence:** Explicit authorized scope expansion (if desired), complete P0-E lifecycle analysis, Registry handoff semantics and lifecycle DAG review.
- **Recommended status:** `NOT DECIDED`.

### R-08 — Narrow Model B pre-establishment authority interpretation

- **Decision requested:** Review the narrow Model B interpretation: no prior Product Owner/general candidate-review gate is inferred; GitHub review is not Policy authority.
- **Primary classification:** EXISTING POLICY REQUIREMENT + EXISTING CONTRACT CLARIFICATION.
- **Policy source:** Exact pointers:
  - `/bootstrap/selected_model` = `MODEL_B_FOUNDER_GOVERNED_GENESIS`
  - `/bootstrap/prior_product_owner_required` = `false`
  - `/bootstrap/prior_governance_authority_required` = `false`
  - `/bootstrap/founder_claimant_has_no_authority_before_establishment` = `true`
  - `/bootstrap/policy_adoption_occurs_through_founder_genesis_declaration_signature` = `true`
  - `/bootstrap/policy_adoption_rule`
  - `/bootstrap/policy_activation_rule`
  - `/constitution/assumption`, `/constitution/bounded_scope`
  - `/roles/identity_verifier`, `/roles/account_verifier`, `/roles/credential_verifier`, `/roles/scope_reviewer`, `/roles/bootstrap_predicate_verifier`, `/roles/witness`
  - `/registry_protocol/writer_authority`
  - `/service_engagement/engagement_is_not_governance_appointment`
  - `/service_engagement/no_verifier_may_appoint_founder_grant_authority_or_waive_mandatory_predicates`
- **Policy text:** §1.1–1.4 (candidate and Model B adoption); §2.2 (role limits); §6.3–6.5 (E0/D/SIG/Witness/E1); §7.1 (Initial Anchor); §9.3 (State Recognition/effective time).
- **Schema / Crosswalk / DAG / Registry evidence:** E0 Schema 2 requires pre-signing references, `frozen_at`, `manifest_digest`, fixed included types and explicit exclusions; it has no `frozen_by_authority` or independent Freeze-approval signature field. Genesis Declaration Schema 2 requires the Policy/Scope/E0 references and constrains the constitutive assumption to no prior appointment/prior PO and no authority before establishment. Initial Anchor Schema 2 binds the current Genesis chain but not the full candidate package. Policy artifact-contract DAG sequences E0 before Declaration/Signature/Witness/E1/Initial Anchor. Registry Writer is recorder only; State Recognition follows verified Final Anchor. P0-B (blob `17bb2e770ac4622c9bf7e90d656364cce0a779e1`, lines 53–79) supports the narrow technical E0 Freeze interpretation; P0-C (blob `becad208cad20651bf42e710988db2c79fb4c127`, lines 61–71) supports the internal Model B authority boundary.
- **Conclusion and boundary:** Current Model B does not require a separate pre-Genesis governance approver or prior PO. E0 is the pre-signature technical/artifact freeze mechanism; its physical author/operator and any separate governance approval responsibility are not specified. The Founder Claimant's first signed Genesis Declaration is constitutive initial adoption, but the claimant has no authority before establishment; signature yields adoption-pending only. Effective authority follows mandatory predicates, Initial/Final Anchor receipt verification and append-only State Recognition. GitHub admin, PR review, Registry Writer, Witness, verifier, CI or AI cannot fill an unassigned authority role.
- **Missing evidence / unresolved subissues:** Actual E0/IDV/ACCTV/KEYBIND evidence and operator identity are not verified. No separate E0 governance approver is specified. For a material correction after a pre-establishment signature, the new package/version, new signature and new Initial Anchor mechanics are specified, but the correction initiator and materiality adjudicator are not. P0-D package/schema closure remains absent.
- **Conclusion status:** Narrow normative interpretation is source-supported; actual execution and authority establishment are not verified. Do not conflate this finding with full R-08 formal approval.
- **Recommended status:** `NOT DECIDED` (record the narrow interpretation as a supported technical/normative finding; reserve formal disposition).

### R-09 — Future Policy / Schema / candidate version numbers

- **Decision requested:** Decide any future Policy, Document Schema, Predicate Schema or candidate revision numbers under applicable versioning rules.
- **Primary classification:** DESIGN CHOICE / future version decision.
- **Policy source:** `/amendment_and_supersession` requires versioned correction/supersession and prohibits in-place mutation; `/document_schema_version`, `/predicate_schema_version`, and `/registry_protocol/version_matrix` bind current version combinations. These do not authorize assigning a future version number in this review.
- **Schema / Crosswalk / DAG / Registry evidence:** Current Schema version pair is 2/2; Registry version matrix maps Policy 1.1.0 / Document Schema 2 / Predicate Schema 2 to Candidate R2.2.5 subject to signed adoption and activation gates. No successor version is assigned here.
- **Conclusion and boundary:** Defer all future version-number decisions until scope and authority are resolved. Do not name R2.2.7 or another successor.
- **Missing evidence:** Formal scope and change decision; impact/compatibility analysis; applicable authorized version decision and corresponding signed/anchored evidence where required.
- **Recommended status:** `NOT DECIDED`.

### R-10 — Enter new candidate-package generation

- **Decision requested:** Decide whether work may enter new candidate-package generation after required scope and authority path are resolved.
- **Primary classification:** DESIGN CHOICE / authorization-gated workflow decision.
- **Policy source:** `/amendment_and_supersession` requires a new package/version and new signature/Initial Anchor for material pre-establishment correction; `/no_implied_authorization` prohibits inferring authorization; `/registry_protocol/writer_authority` prevents the recorder from creating authority. Issue #811 explicitly prohibits candidate generation pending resolution.
- **Schema / Crosswalk / DAG / Registry evidence:** Current artifact-contract DAG describes the required Genesis evidence order, but no new candidate has been authorized. P0-D remains BLOCKED because the current Genesis contract lacks complete candidate/Schema package closure. R2.2.5 remains `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`.
- **Conclusion and boundary:** No candidate generation now. This evidence mapping does not authorize a successor candidate, nor does it imply that resolving R-08 alone satisfies R-01–R-09 or P0-D.
- **Missing evidence:** Authorized scope and correction decision; resolved baseline and normative design decisions; P0-D remediation through an authorized path; any required version and signed/anchored evidence.
- **Recommended status:** `NOT DECIDED`.

## 4. Three explicitly open authority/Freeze questions

| Question | Current evidence-grounded finding | Boundary / remaining gap |
|---|---|---|
| Is an independent governance approver required before Genesis? | No. Model B expressly says prior PO and prior governance authority are not required; first Founder Genesis Declaration is constitutive. | Do not add an approver role. This does not make the claimant an authority before establishment. |
| Who is responsible for E0 Freeze? | E0 technical/artifact freeze contract exists and is sequenced before Declaration signing. | E0 physical author/operator and independent governance approval responsibility are not normatively specified. Do not infer authority from preparation or recording. |
| Who initiates/adjudicates a material correction after pre-establishment signature? | New package version, new signature, new Initial Genesis Anchor; prior attempts are not silently overwritten. | Initiator and materiality adjudicator are not specified. Do not invent an actor or assign the function to GitHub reviewers/administrators. |

## 5. P0-D remains a separate blocker

P0-D is not an authority/Freeze question and is not cured by this matrix.

- **Policy identity binding:** supported for the exact Policy ID/version/schema pair/digest and the existing Genesis chain.
- **Complete Schema inventory/content digest closure:** not mandatory in E0 or Genesis Declaration Schema; Initial Anchor's extensible digest map does not require the relevant keys.
- **Candidate archive digest closure:** the complete candidate ZIP digest is not a mandatory Genesis-bound field/node.
- **DAG scope:** `/artifact_contracts/required_dependencies` is a Genesis runtime dependency DAG, not an exhaustive inventory DAG of all normative package files.
- **Status:** `P0-D = BLOCKED` (unchanged).

No R-01–R-10 status recommendation in this matrix substitutes for P0-D remediation or changes its state.

## 6. Evidence index

### Normative source
- R2.2.5 fixed source commit: https://github.com/he18718143986-design/IDE/commit/12f075be44200dba942164047848cbb2ecddda25
- Archive parts: https://github.com/he18718143986-design/IDE/tree/12f075be44200dba942164047848cbb2ecddda25/governance/r7/candidates/R2.2.5/distribution/archive-parts
- Candidate PR #806: https://github.com/he18718143986-design/IDE/pull/806
- Policy JSON member: `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.json`
- Policy Markdown member: `Stagent_R7_Policy_v1.1.0_Candidate_R2.2.5/policy/Policy-v1.1.0-Candidate-R2.2.5.md`

### Existing adjudication / trace records
- P0-B: https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-B-pre-genesis-freeze.md#L53-L79 — blob `17bb2e770ac4622c9bf7e90d656364cce0a779e1`.
- P0-C: https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-C-normative-authority.md#L61-L71 — blob `becad208cad20651bf42e710988db2c79fb4c127`.
- P0-D: https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-D-genesis-binding.md#L58-L68 — blob `bce2fd02655ddc33278ac30a3a5cb34c9333688f`.
- WP-3: https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/WP-3-GENESIS-E0-ANCHOR-TRACE.md
- WP-5: https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/WP-5-NORMATIVE-AUTHORIZATION-MATRIX.md

### Formal review
- Issue #811: https://github.com/he18718143986-design/IDE/issues/811
- Pre-Genesis Authority and Freeze Determination: local review artifact created 2026-12-28; SHA-256 `017a4f30355aec672a37f3d327edaf80f1328cf1e23478ce0a717975031c0e23`. Its detailed source trace is the companion determination and is not superseded by this matrix.

## 7. Preservation and non-authority statement

This matrix:
- does not modify Policy v1.1.0, R2.2.5, R2.2.6, any Schema, archive part, source lock or Genesis artifact;
- does not create a new candidate or assign a candidate version;
- does not add an approver, reviewer, correction authority or other role;
- does not claim actual E0 Freeze, Genesis signature, Adoption, Activation, Authority Establishment or Trust Root;
- does not change P0-D from `BLOCKED`;
- does not record final R-01–R-10 dispositions.

**Overall recommendation:** preserve the narrow Model B / E0 interpretation as a source-supported finding; retain formal R-01–R-10 dispositions as pending the applicable review authority. Keep P0-D separately BLOCKED.