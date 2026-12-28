# Pre-Genesis Authority and Freeze Determination — Review Archive Summary

**Date:** 2026-12-28  
**Companion to:** `R7-R01-R10-Authority-Freeze-Adjudication-Matrix.md`  
**Underlying full determination artifact SHA-256:** `017a4f30355aec672a37f3d327edaf80f1328cf1e23478ce0a717975031c0e23`  
**Source baseline:** R2.2.5 fixed source commit `12f075be44200dba942164047848cbb2ecddda25`.

> This is an archival summary of the separately prepared full determination, not a byte-for-byte copy of that local report. It records the operative findings for Issue #811. It is not a Policy amendment, approval, adoption, Freeze event, Genesis record, authority grant, or candidate-generation authorization.

## Determination

1. **No separate pre-Genesis governance approver is specified or required by the current Model B path.** Policy v1.1.0 selects `MODEL_B_FOUNDER_GOVERNED_GENESIS`; `/bootstrap/prior_product_owner_required` and `/bootstrap/prior_governance_authority_required` are false. The first Founder Genesis Declaration is the constitutive initial adoption instrument. This does not give the Founder Claimant authority before establishment.
2. **E0 is the pre-signature technical/artifact Freeze mechanism.** Policy §6.3 and the E0 Schema require the defined pre-signing evidence references, freeze timestamp, manifest digest, included artifact types and explicit exclusions. The Policy's `/amendment_and_supersession/policy_v1_frozen_before_genesis_declaration_signature` is read together with that E0 contract. It does not create a separate governance Freeze approval event.
3. **E0 operator / Freeze responsibility is not assigned as a governance role.** The current E0 Schema has no `frozen_by_authority` or separate Freeze approval signature field. The physical author or technical operator is not normatively specified. No authority may be inferred for a candidate preparer, repository administrator, Registry Writer, Witness, verifier, CI or AI.
4. **Genesis signature is not immediate activation or established authority.** The declaration binds exact Policy identity/version/schema pair/digest, Scope Manifest and E0. A valid signature yields adoption-pending. Operational status and authority effectiveness require mandatory predicates, verified Initial and Final Anchor receipts, and append-only State Recognition. Policy §9.3 ties effective time to authenticated Final Anchor time, not candidate selection, submission or signature.
5. **Pre-establishment material correction mechanics are partially specified.** A material correction requires a new package version, new signature and new Initial Genesis Anchor; prior attempts are not silently overwritten. The text does not identify a correction initiator or independent materiality adjudicator for an already signed but not established attempt. Do not invent an actor or assign this function to GitHub reviewers/admins.
6. **P0-D remains BLOCKED and is independent.** Policy identity binding exists, but mandatory full Schema inventory/content digest closure and whole-candidate archive digest closure are not established by the current E0, Founder Genesis Declaration and Initial Anchor Schema contracts. The artifact-contract DAG is a Genesis runtime dependency graph, not an exhaustive inventory DAG for every normative package file. Optional digest maps or sidecars do not become mandatory bindings by implication.

## Exact Policy source map

The following pointers are relative to the R2.2.5 Policy JSON at the fixed source commit above:

- Model B / no prior PO / no prior authority / no pre-establishment claimant authority: `/bootstrap/selected_model`, `/bootstrap/prior_product_owner_required`, `/bootstrap/prior_governance_authority_required`, `/bootstrap/founder_claimant_has_no_authority_before_establishment`.
- Constitutive initial adoption: `/bootstrap/genesis_declaration_is_constitutive_instrument`, `/bootstrap/policy_adoption_occurs_through_founder_genesis_declaration_signature`, `/bootstrap/policy_adoption_rule`, `/amendment_and_supersession/initial_v1_adoption`.
- Activation and authority timing: `/bootstrap/policy_activation_rule`, `/state_model`, `/final_establishment_anchor/must_bind`; Policy Markdown §9.3.
- Freeze-before-signature and E0: `/amendment_and_supersession/policy_v1_frozen_before_genesis_declaration_signature`; Policy Markdown §6.3; E0 Schema 2.
- Role limitations: `/roles/identity_verifier`, `/roles/account_verifier`, `/roles/credential_verifier`, `/roles/scope_reviewer`, `/roles/bootstrap_predicate_verifier`, `/roles/witness`, `/registry_protocol/writer_authority`, `/service_engagement/no_verifier_may_appoint_founder_grant_authority_or_waive_mandatory_predicates`.
- Correction and preservation: `/amendment_and_supersession/before_establishment`, `/amendment_and_supersession/no_in_place_mutation`, `/amendment_and_supersession/no_retroactive_loosening_of_failed_predicates`.
- Genesis dependency chain and anchor binding: `/required_genesis_package`, `/artifact_contracts/nodes`, `/artifact_contracts/required_dependencies`, `/initial_genesis_anchor/must_bind`.

## Schema and prior adjudication evidence

- `schemas/e0-pre-signing-evidence-manifest.schema.json`: E0 Schema 2; requires pre-signing evidence references, `frozen_at`, `manifest_digest`, fixed included types and exclusions; no separate Freeze authority field or full candidate archive/schema inventory digest.
- `schemas/founder-genesis-declaration.schema.json`: Genesis Declaration Schema 2; binds Policy/Scope/E0 and constrains the constitutive assumption; no mandatory candidate archive/schema inventory digest.
- `schemas/initial-anchor-payload.schema.json`: Initial Anchor Payload Schema 2; binds Policy/Scope/E0/Declaration/Signature/E1; extensible `e0_component_digest_set` does not require named full-inventory/archive keys.
- P0-B: blob `17bb2e770ac4622c9bf7e90d656364cce0a779e1`, lines 53–79 — narrow E0 technical Freeze semantics PASS; actual E0/IDV/ACCTV/KEYBIND execution NOT VERIFIED.
- P0-C: blob `becad208cad20651bf42e710988db2c79fb4c127`, lines 61–71 — internal Model B authority model PASS; actual identity/rights/establishment NOT VERIFIED.
- P0-D: blob `bce2fd02655ddc33278ac30a3a5cb34c9333688f`, lines 58–68 — full Schema/package closure absent; BLOCKED.
- WP-3 blob `f43806e08ad4048c8118ab27eacee825427d9383`; WP-5 blob `a569742b29a752940006ef13769c89af1e622ffd`.

## Limits

This determination does not formally dispose R-01–R-10; does not amend or approve Policy v1.1.0; does not modify R2.2.5 or R2.2.6; does not create a new candidate; does not establish actual E0 Freeze, Genesis signature, Adoption, Activation, Authority Establishment or Trust Root; and does not resolve P0-D. Issue #811 remains the formal review record, with each R-item requiring its own explicit disposition through the applicable authority path.

## Source links

- [R2.2.5 source commit](https://github.com/he18718143986-design/IDE/commit/12f075be44200dba942164047848cbb2ecddda25)
- [P0-B](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-B-pre-genesis-freeze.md#L53-L79)
- [P0-C](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-C-normative-authority.md#L61-L71)
- [P0-D](https://github.com/he18718143986-design/IDE/blob/f7d33481c70c25817fd737d6fdcbedf91fc8e0c8/governance/r7/adjudication/decisions/P0-D-genesis-binding.md#L58-L68)
- [Issue #811](https://github.com/he18718143986-design/IDE/issues/811)
