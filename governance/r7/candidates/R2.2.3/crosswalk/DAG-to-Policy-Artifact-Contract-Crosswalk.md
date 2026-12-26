# Stagent R-7 — DAG-to-Policy / Artifact Contract Crosswalk

**Candidate:** `Policy v1.1.0 Candidate R2.2.3`  
**Policy digest:** `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6`  
**Graph:** DAG v2 — 19 nodes / 64 required direct edges / 3 forbidden edges  
**Schema pairing:** Document Schema 2 / Predicate Schema 2  
**Status:** local candidate contract; unsigned and unadopted

## Contract interpretation

Dependency direction is `from` (producer/dependency) → `to` (consumer/dependent). Each edge below identifies the producer artifact, consumer artifact, exact consumer field paths, necessity, normative basis, rejection test, consumer schema, producer schema and digest-binding source. The consumer paths are present, required at every nested object level, and type/format checked by `tools/validate_crosswalk_schema_contracts.py`.

Producer digest modes are deliberately distinct:
- `SCHEMA_REQUIRED_DIGEST_FIELD`: digest is a required field in the producer record schema.
- `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`: digest is computed from the exact Policy canonical bytes using the Policy-specific domain.
- `CANONICAL_BYTES_SHA256`: digest is SHA-256 of the exact producer canonical bytes under the artifact-specific domain/contract.

## Edge-by-edge crosswalk

### R7E-001 — `P` → `S`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Canonical Project Governance Scope Manifest
- **Consumer schema:** `schemas/project-scope-manifest.schema.json`
- **Required input paths:** `policy_ref.digest`, `policy_version`, `document_schema_version`, `predicate_schema_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The manifest must be authored against one frozen policy/schema combination; otherwise its allow-list and validation rules are ambiguous.
- **Normative source / evidence class:** R2 Section5.2 Project Scope Manifest Contract; inherited v1.0.0 scope_rules. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-001` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-002 — `P` → `ACCTV`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** GitHub Account-Control Verification Attestation
- **Consumer schema:** `schemas/account-control-verification-attestation.schema.json`
- **Required input paths:** `challenge.payload.policy_digest`, `challenge_profile`, `challenge_digest_domain`
- **Digest binding:** `EXACT_POLICY_OR_SCOPE_DIGEST_PROJECTION`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `challenge.payload.policy_digest`; claim/version correlation=`true`
- **Why necessary:** The account challenge must commit to the exact selected policy and challenge profile before it is issued.
- **Normative source / evidence class:** R2 Section6.1 Account-Control Challenge Contract; BP-08. This is a new explicit R2 contract; v1.0.0 BP-08 did not specify this exact binding. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-002` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-003 — `S` → `ACCTV`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** GitHub Account-Control Verification Attestation
- **Consumer schema:** `schemas/account-control-verification-attestation.schema.json`
- **Required input paths:** `challenge.payload.scope_manifest_digest`
- **Digest binding:** `EXACT_POLICY_OR_SCOPE_DIGEST_PROJECTION`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `challenge.payload.scope_manifest_digest`; claim/version correlation=`true`
- **Why necessary:** The challenge must be bound to the exact frozen scope manifest so a different scope cannot be substituted after account proof.
- **Normative source / evidence class:** R2 Section6.1 Account-Control Challenge Contract; BP-08. This formalizes the dependency rationale documented by PR #804. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-003` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-004 — `IDV` → `KEYBIND`

- **Producer artifact:** Independent Natural-Person Identity Verification Attestation
- **Producer schema/source:** `schemas/identity-verification-attestation.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `attestation_digest`; computed=`false`
- **Consumer artifact:** Signing-Credential-to-Identity Binding Attestation
- **Consumer schema:** `schemas/signing-key-binding-attestation.schema.json`
- **Required input paths:** `identity_subject_ref`, `identity_attestation_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `attestation_digest` → `identity_attestation_ref.digest`; claim/version correlation=`true`
- **Why necessary:** A signing key is bound to the same independently verified natural-person subject, not merely to a GitHub login.
- **Normative source / evidence class:** v1.0.0 BP-05/BP-06/BP-09; R2 Section6.2 Credential Binding. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-004` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-005 — `P` → `E0`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Pre-Signing Evidence Manifest
- **Consumer schema:** `schemas/e0-pre-signing-evidence-manifest.schema.json`
- **Required input paths:** `policy_ref.artifact_id`, `policy_ref.digest`, `policy_version`, `document_schema_version`, `predicate_schema_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E0 freezes the exact governing policy and version/schema tuple consumed by every subsequent artifact.
- **Normative source / evidence class:** R2 Section6.3 E0 Contract; BP-02/BP-17. Direct digest binding is normative in R2. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-005` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-006 — `S` → `E0`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Pre-Signing Evidence Manifest
- **Consumer schema:** `schemas/e0-pre-signing-evidence-manifest.schema.json`
- **Required input paths:** `scope_manifest_ref.artifact_id`, `scope_manifest_ref.digest`, `scope_manifest_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E0 identifies the exact deny-by-default scope under which the claimant's declaration is evaluated.
- **Normative source / evidence class:** v1.0.0 scope_rules; BP-14/BP-15; R2 Section6.3. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-006` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-007 — `IDV` → `E0`

- **Producer artifact:** Independent Natural-Person Identity Verification Attestation
- **Producer schema/source:** `schemas/identity-verification-attestation.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `attestation_digest`; computed=`false`
- **Consumer artifact:** Pre-Signing Evidence Manifest
- **Consumer schema:** `schemas/e0-pre-signing-evidence-manifest.schema.json`
- **Required input paths:** `identity_verification_ref.artifact_id`, `identity_verification_ref.digest`, `identity_subject_ref`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `attestation_digest` → `identity_verification_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E0 carries the pre-signing identity evidence reference required for BP-05 and signer continuity.
- **Normative source / evidence class:** v1.0.0 BP-05/BP-06; R2 Section6.3. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-007` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-008 — `ACCTV` → `E0`

- **Producer artifact:** GitHub Account-Control Verification Attestation
- **Producer schema/source:** `schemas/account-control-verification-attestation.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `attestation_digest`; computed=`false`
- **Consumer artifact:** Pre-Signing Evidence Manifest
- **Consumer schema:** `schemas/e0-pre-signing-evidence-manifest.schema.json`
- **Required input paths:** `account_control_verification_ref.artifact_id`, `account_control_verification_ref.digest`, `account_control_challenge_digest`, `observed_actor_numeric_id`, `account_control_verified_at`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `attestation_digest` → `account_control_verification_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E0 cannot freeze until the fresh, single-use challenge has been observed and verified.
- **Normative source / evidence class:** PR #804 README E0 rationale; R2 Section6.3 and BP-08. This is an explicit R2 artifact contract. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-008` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-009 — `KEYBIND` → `E0`

- **Producer artifact:** Signing-Credential-to-Identity Binding Attestation
- **Producer schema/source:** `schemas/signing-key-binding-attestation.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `attestation_digest`; computed=`false`
- **Consumer artifact:** Pre-Signing Evidence Manifest
- **Consumer schema:** `schemas/e0-pre-signing-evidence-manifest.schema.json`
- **Required input paths:** `signing_key_binding_ref.digest`, `public_key_fingerprint`, `credential_status_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `attestation_digest` → `signing_key_binding_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E0 commits the independent key-to-person binding that the declaration signature will later rely on.
- **Normative source / evidence class:** v1.0.0 BP-09; R2 Section6.3. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-009` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-010 — `P` → `D`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Founder Genesis Declaration
- **Consumer schema:** `schemas/founder-genesis-declaration.schema.json`
- **Required input paths:** `bootstrap_policy_ref.artifact_id`, `bootstrap_policy_ref.digest`, `policy_version`, `document_schema_version`, `predicate_schema_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `bootstrap_policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The constitutive declaration adopts the exact Policy v1.1.0 Candidate R2.2.3 digest and schema pair.
- **Normative source / evidence class:** v1.0.0 BP-02/adoption rule; R2 Section4.2 Declaration Contract. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-010` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-011 — `S` → `D`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Founder Genesis Declaration
- **Consumer schema:** `schemas/founder-genesis-declaration.schema.json`
- **Required input paths:** `scope_manifest_ref.artifact_id`, `scope_manifest_ref.digest`, `scope_manifest_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The declaration must commit to the exact scope allow-list, not a mutable path or later manifest.
- **Normative source / evidence class:** v1.0.0 BP-14 and scope_rules; R2 Section4.2. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-011` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-012 — `E0` → `D`

- **Producer artifact:** Pre-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e0-pre-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Founder Genesis Declaration
- **Consumer schema:** `schemas/founder-genesis-declaration.schema.json`
- **Required input paths:** `e0_ref.artifact_id`, `e0_ref.digest`, `e0_manifest_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e0_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The declaration binds the pre-signing evidence snapshot that contains selection, identity, account-control and key-binding records.
- **Normative source / evidence class:** R2 Section4.2; BP-17. This is an explicit R2 declaration binding. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-012` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-013 — `D` → `SIG`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `CANONICAL_BYTES_SHA256`; field `sha256(canonical_bytes(D))`; computed=`true`
- **Consumer artifact:** Detached Genesis Declaration Signature
- **Consumer schema:** `schemas/detached-declaration-signature.schema.json`
- **Required input paths:** `declaration_id`, `declaration_version`, `signed_bytes_digest`
- **Digest binding:** `DERIVED_CANONICAL_SOURCE_BYTES_SHA256`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `sha256(canonical_bytes(D))` → `signed_bytes_digest`; claim/version correlation=`true`
- **Why necessary:** The detached signature must cover the exact canonical declaration bytes and identify its immutable version.
- **Normative source / evidence class:** v1.0.0 BP-03/BP-10; R2 Section4.3 Signature Contract. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-013` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-014 — `KEYBIND` → `SIG`

- **Producer artifact:** Signing-Credential-to-Identity Binding Attestation
- **Producer schema/source:** `schemas/signing-key-binding-attestation.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `attestation_digest`; computed=`false`
- **Consumer artifact:** Detached Genesis Declaration Signature
- **Consumer schema:** `schemas/detached-declaration-signature.schema.json`
- **Required input paths:** `public_key_fingerprint`, `signer_subject_ref`, `credential_binding_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `attestation_digest` → `credential_binding_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Signature verification must use the key independently bound to the same identity subject.
- **Normative source / evidence class:** v1.0.0 BP-06/BP-09/BP-10; R2 Section4.3. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-014` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-015 — `D` → `WITNESS`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `declaration_digest`; computed=`false`
- **Consumer artifact:** Independent Witness Attestation and Conflict Disclosure
- **Consumer schema:** `schemas/witness-attestation.schema.json;schemas/witness-conflict-disclosure.schema.json`
- **Required input paths:** `declaration_ref.digest`, `claim_id`, `observed_declaration_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `declaration_digest` → `declaration_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The witness attests to the specific declaration, not merely a general signing ceremony or claimant.
- **Normative source / evidence class:** v1.0.0 witness_rules; R2 Section6.4. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-015` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-016 — `SIG` → `WITNESS`

- **Producer artifact:** Detached Genesis Declaration Signature
- **Producer schema/source:** `schemas/detached-declaration-signature.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `signature_digest`; computed=`false`
- **Consumer artifact:** Independent Witness Attestation and Conflict Disclosure
- **Consumer schema:** `schemas/witness-attestation.schema.json;schemas/witness-conflict-disclosure.schema.json`
- **Required input paths:** `signature_ref.digest`, `signature_verification_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `signature_digest` → `signature_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The witness statement covers the signed declaration envelope actually presented/observed; it cannot attest to a pre-signature draft.
- **Normative source / evidence class:** R2 Section6.4 Witness Contract. New direct dependency formalized for signed-act provenance. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-016` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-017 — `P` → `E1`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Post-Signing Evidence Manifest
- **Consumer schema:** `schemas/e1-post-signing-evidence-manifest.schema.json`
- **Required input paths:** `policy_ref.digest`, `predicate_schema_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Post-signing evidence is interpreted under the same immutable policy/schema versions as the signed declaration.
- **Normative source / evidence class:** v1.0.0 BP-17; R2 Section6.5. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-017` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-018 — `S` → `E1`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Post-Signing Evidence Manifest
- **Consumer schema:** `schemas/e1-post-signing-evidence-manifest.schema.json`
- **Required input paths:** `scope_manifest_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The post-signing manifest must remain bound to the same scope signed by the claimant.
- **Normative source / evidence class:** v1.0.0 BP-14/BP-17; R2 Section6.5. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-018` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-019 — `E0` → `E1`

- **Producer artifact:** Pre-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e0-pre-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Post-Signing Evidence Manifest
- **Consumer schema:** `schemas/e1-post-signing-evidence-manifest.schema.json`
- **Required input paths:** `e0_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e0_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E1 links to the pre-signing snapshot without rewriting or expanding it.
- **Normative source / evidence class:** R2 Section6.5; BP-17. New explicit evidence-chain contract. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-019` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-020 — `D` → `E1`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `declaration_digest`; computed=`false`
- **Consumer artifact:** Post-Signing Evidence Manifest
- **Consumer schema:** `schemas/e1-post-signing-evidence-manifest.schema.json`
- **Required input paths:** `declaration_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `declaration_digest` → `declaration_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E1 records the exact declaration version that the post-signing witness observed.
- **Normative source / evidence class:** v1.0.0 BP-17; R2 Section6.5. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-020` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-021 — `SIG` → `E1`

- **Producer artifact:** Detached Genesis Declaration Signature
- **Producer schema/source:** `schemas/detached-declaration-signature.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `signature_digest`; computed=`false`
- **Consumer artifact:** Post-Signing Evidence Manifest
- **Consumer schema:** `schemas/e1-post-signing-evidence-manifest.schema.json`
- **Required input paths:** `signature_ref.digest`, `signed_bytes_digest`, `signature_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `signature_digest` → `signature_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E1 links the signature object and signed bytes to the observed declaration.
- **Normative source / evidence class:** v1.0.0 BP-10/BP-17; R2 Section6.5. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-021` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-022 — `WITNESS` → `E1`

- **Producer artifact:** Independent Witness Attestation and Conflict Disclosure
- **Producer schema/source:** `schemas/witness-attestation.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `attestation_digest`; computed=`false`
- **Consumer artifact:** Post-Signing Evidence Manifest
- **Consumer schema:** `schemas/e1-post-signing-evidence-manifest.schema.json`
- **Required input paths:** `witness_attestation_ref.digest`, `witness_conflict_disclosure_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `attestation_digest` → `witness_attestation_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E1 freezes witness attestation and conflict-review evidence before the Initial Anchor payload is formed.
- **Normative source / evidence class:** v1.0.0 BP-11/BP-12; R2 Section6.5. E1 explicitly excludes all Initial Anchor outputs. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-022` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.
- **Additional producer binding:** node `WITNESS`; schema `schemas/witness-conflict-disclosure.schema.json`; source `SCHEMA_REQUIRED_DIGEST_FIELD`; producer field `disclosure_digest` → consumer `witness_conflict_disclosure_ref.digest`; relation `DIRECT_PRODUCER_OUTPUT`

---

### R7E-023 — `P` → `IA_PAYLOAD`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Initial Genesis Anchor Payload
- **Consumer schema:** `schemas/initial-anchor-payload.schema.json`
- **Required input paths:** `policy_ref.digest`, `policy_canonical_bytes_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Initial Anchor payload must bind the precise policy bytes/digest used for adoption.
- **Normative source / evidence class:** v1.0.0 initial_genesis_anchor.must_bind; R2 Section7.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-023` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-024 — `S` → `IA_PAYLOAD`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Initial Genesis Anchor Payload
- **Consumer schema:** `schemas/initial-anchor-payload.schema.json`
- **Required input paths:** `scope_manifest_ref.digest`, `scope_canonical_bytes_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Initial Anchor must bind the scope manifest bytes, not only an identifier.
- **Normative source / evidence class:** v1.0.0 initial_genesis_anchor.must_bind; R2 Section7.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-024` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-025 — `E0` → `IA_PAYLOAD`

- **Producer artifact:** Pre-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e0-pre-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Initial Genesis Anchor Payload
- **Consumer schema:** `schemas/initial-anchor-payload.schema.json`
- **Required input paths:** `e0_ref.digest`, `e0_component_digest_set`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e0_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Initial Anchor preserves the exact pre-signing evidence snapshot and its component references.
- **Normative source / evidence class:** v1.0.0 initial_genesis_anchor.must_bind; R2 Section7.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-025` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-026 — `D` → `IA_PAYLOAD`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `declaration_digest`; computed=`false`
- **Consumer artifact:** Initial Genesis Anchor Payload
- **Consumer schema:** `schemas/initial-anchor-payload.schema.json`
- **Required input paths:** `declaration_ref.digest`, `declaration_bytes_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `declaration_digest` → `declaration_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Initial Anchor binds exact declaration content.
- **Normative source / evidence class:** v1.0.0 initial_genesis_anchor.must_bind; R2 Section7.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-026` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-027 — `SIG` → `IA_PAYLOAD`

- **Producer artifact:** Detached Genesis Declaration Signature
- **Producer schema/source:** `schemas/detached-declaration-signature.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `signature_digest`; computed=`false`
- **Consumer artifact:** Initial Genesis Anchor Payload
- **Consumer schema:** `schemas/initial-anchor-payload.schema.json`
- **Required input paths:** `signature_ref.digest`, `signature_digest`, `signed_bytes_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `signature_digest` → `signature_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Initial Anchor binds the actual signature and signed bytes.
- **Normative source / evidence class:** v1.0.0 initial_genesis_anchor.must_bind; R2 Section7.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-027` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-028 — `E1` → `IA_PAYLOAD`

- **Producer artifact:** Post-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e1-post-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Initial Genesis Anchor Payload
- **Consumer schema:** `schemas/initial-anchor-payload.schema.json`
- **Required input paths:** `e1_ref.digest`, `e1_component_digest_set`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e1_ref.digest`; claim/version correlation=`true`
- **Why necessary:** E1 must be frozen before IA_PAYLOAD and contains only already-produced post-signing evidence.
- **Normative source / evidence class:** R2 Section6.5 and Section7.1; resolves the prior E1/Initial Anchor recursion ambiguity. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-028` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-029 — `IA_PAYLOAD` → `IA_RECEIPT_VERIFIED`

- **Producer artifact:** Initial Genesis Anchor Payload
- **Producer schema/source:** `schemas/initial-anchor-payload.schema.json`; `CANONICAL_BYTES_SHA256`; field `payload_digest`; computed=`true`
- **Consumer artifact:** Initial Genesis Anchor Receipt Verification Event
- **Consumer schema:** `schemas/anchor-receipt-verification.schema.json`
- **Required input paths:** `payload_digest`, `request_id`, `receipt_reference`
- **Digest binding:** `EXACT_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `payload_digest` → `payload_digest`; claim/version correlation=`true`
- **Why necessary:** A receipt verification is meaningful only for the exact payload submitted under the identified request.
- **Normative source / evidence class:** v1.0.0 BP-13 and initial_genesis_anchor.receipt_verification; R2 Section7.2. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-029` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-030 — `P` → `BPR_PRE20`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `policy_ref.digest`, `predicate_schema_version`, `graph_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** BP-01 through BP-19 are evaluated only against the exact policy, predicate schema and DAG contract version.
- **Normative source / evidence class:** v1.0.0 BP-01 through BP-19 aggregate_rule; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-030` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-031 — `S` → `BPR_PRE20`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `scope_manifest_ref.digest`, `resource_disposition_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The pre-BP20 report evaluates scope completeness, included resource rights and exclusions.
- **Normative source / evidence class:** v1.0.0 BP-14/BP-15/BP-16; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-031` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-032 — `E0` → `BPR_PRE20`

- **Producer artifact:** Pre-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e0-pre-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `e0_ref.digest`, `selection_record_ref.digest`, `idv_ref.digest`, `acctv_ref.digest`, `keybind_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e0_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The report evaluates pre-signing identity, account and credential predicates against the frozen evidence set.
- **Normative source / evidence class:** v1.0.0 BP-01/BP-05 through BP-09; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-032` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-033 — `D` → `BPR_PRE20`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `declaration_digest`; computed=`false`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `declaration_ref.digest`, `declaration_version`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `declaration_digest` → `declaration_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The report evaluates declaration completeness, model assumption, scope binding and canonical bytes.
- **Normative source / evidence class:** v1.0.0 BP-02 through BP-04/BP-14; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-033` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-034 — `SIG` → `BPR_PRE20`

- **Producer artifact:** Detached Genesis Declaration Signature
- **Producer schema/source:** `schemas/detached-declaration-signature.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `signature_digest`; computed=`false`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `signature_ref.digest`, `signature_verification_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `signature_digest` → `signature_ref.digest`; claim/version correlation=`true`
- **Why necessary:** BP-10 cannot pass without the exact signature verification record.
- **Normative source / evidence class:** v1.0.0 BP-10; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-034` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-035 — `E1` → `BPR_PRE20`

- **Producer artifact:** Post-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e1-post-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `e1_ref.digest`, `witness_attestation_ref.digest`, `witness_conflict_disclosure_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e1_ref.digest`; claim/version correlation=`true`
- **Why necessary:** BP-11/BP-12 and evidence-chain consistency depend on the frozen witness evidence.
- **Normative source / evidence class:** v1.0.0 BP-11/BP-12/BP-17; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-035` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.
- **Additional producer binding:** node `WITNESS`; schema `schemas/witness-conflict-disclosure.schema.json`; source `SCHEMA_REQUIRED_DIGEST_FIELD`; producer field `disclosure_digest` → consumer `witness_conflict_disclosure_ref.digest`; relation `REFERENCED_COMPONENT_OF_PRODUCER_OUTPUT`

---

### R7E-036 — `IA_RECEIPT_VERIFIED` → `BPR_PRE20`

- **Producer artifact:** Initial Genesis Anchor Receipt Verification Event
- **Producer schema/source:** `schemas/anchor-receipt-verification.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `verification_event_digest`; computed=`false`
- **Consumer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Consumer schema:** `schemas/bpr-pre20.schema.json`
- **Required input paths:** `initial_anchor_verification_ref.digest`, `receipt_verification_result`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `verification_event_digest` → `initial_anchor_verification_ref.digest`; claim/version correlation=`true`
- **Why necessary:** BP-13 is one of BP-01..BP-19 and requires a verified Initial Anchor receipt.
- **Normative source / evidence class:** v1.0.0 BP-13; R2 Section8.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-036` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-037 — `P` → `T`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `policy_ref.digest`, `policy_version`, `target_state`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Terminal intent is policy-version-specific and cannot be replayed under a different policy or target state.
- **Normative source / evidence class:** R2 Section8.2 Terminal Intent Contract; BP-20. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-037` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-038 — `S` → `T`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `scope_manifest_ref.digest`, `scope_review_result_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Terminal intent records the exact scope whose rights/dispute status was evaluated.
- **Normative source / evidence class:** R2 Section8.2; BP-20 and BP-18. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-038` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-039 — `E0` → `T`

- **Producer artifact:** Pre-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e0-pre-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `e0_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e0_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The terminal intent commits to the exact pre-signing evidence base underlying the claim.
- **Normative source / evidence class:** R2 Section8.2; BP-17. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-039` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-040 — `D` → `T`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `declaration_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `declaration_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `declaration_digest` → `declaration_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The terminal intent identifies the exact constitutive declaration being recognized.
- **Normative source / evidence class:** R2 Section8.2; BP-20. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-040` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-041 — `SIG` → `T`

- **Producer artifact:** Detached Genesis Declaration Signature
- **Producer schema/source:** `schemas/detached-declaration-signature.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `signature_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `signature_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `signature_digest` → `signature_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The terminal intent identifies the exact signature envelope whose validity was checked.
- **Normative source / evidence class:** R2 Section8.2; BP-10/BP-20. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-041` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-042 — `E1` → `T`

- **Producer artifact:** Post-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e1-post-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `e1_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e1_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The terminal intent commits to the post-signing witness package without importing future anchor outputs.
- **Normative source / evidence class:** R2 Section8.2; BP-17. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-042` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-043 — `IA_RECEIPT_VERIFIED` → `T`

- **Producer artifact:** Initial Genesis Anchor Receipt Verification Event
- **Producer schema/source:** `schemas/anchor-receipt-verification.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `verification_event_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `initial_anchor_verification_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `verification_event_digest` → `initial_anchor_verification_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Terminal intent cannot target establishment unless the Initial Anchor has already been independently verified.
- **Normative source / evidence class:** v1.0.0 BP-13 and final_anchor rule; R2 Section8.2. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-043` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-044 — `BPR_PRE20` → `T`

- **Producer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Producer schema/source:** `schemas/bpr-pre20.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `report_digest`; computed=`false`
- **Consumer artifact:** Terminal Transition Intent
- **Consumer schema:** `schemas/terminal-transition-intent.schema.json`
- **Required input paths:** `bpr_pre20_ref.digest`, `included_predicate_range`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `report_digest` → `bpr_pre20_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Terminal Intent must reference the immutable report that contains exactly BP-01 through BP-19, avoiding self-reference to BP-20 or the final report.
- **Normative source / evidence class:** R2 Section8.2; corrects BP-20 circularity in prior draft. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-044` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-045 — `BPR_PRE20` → `BP20_RESULT`

- **Producer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Producer schema/source:** `schemas/bpr-pre20.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `report_digest`; computed=`false`
- **Consumer artifact:** BP-20 Predicate Result
- **Consumer schema:** `schemas/bp20-result.schema.json`
- **Required input paths:** `bpr_pre20_digest`, `bp01_to_bp19_result_digest`
- **Digest binding:** `EXACT_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `report_digest` → `bpr_pre20_digest`; claim/version correlation=`true`
- **Why necessary:** BP-20 evaluates the exact pre-report and verifies that BP-01..BP-19 are complete and passing.
- **Normative source / evidence class:** R2 Section8.3 BP-20 Result Contract. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-045` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-046 — `T` → `BP20_RESULT`

- **Producer artifact:** Terminal Transition Intent
- **Producer schema/source:** `schemas/terminal-transition-intent.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `intent_digest`; computed=`false`
- **Consumer artifact:** BP-20 Predicate Result
- **Consumer schema:** `schemas/bp20-result.schema.json`
- **Required input paths:** `terminal_intent_digest`, `target_state`, `final_anchor_request_id`
- **Digest binding:** `EXACT_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `intent_digest` → `terminal_intent_digest`; claim/version correlation=`true`
- **Why necessary:** BP-20 validates exact target state, digest graph, non-recursive inputs and preallocated anchor request.
- **Normative source / evidence class:** R2 Section8.3 BP-20 Result Contract. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-046` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-047 — `BPR_PRE20` → `BPR_FINAL`

- **Producer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Producer schema/source:** `schemas/bpr-pre20.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `report_digest`; computed=`false`
- **Consumer artifact:** Final Bootstrap Predicate Report for BP-01 through BP-20
- **Consumer schema:** `schemas/bpr-final.schema.json`
- **Required input paths:** `bpr_pre20_ref.digest`, `bp01_to_bp19_results_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `report_digest` → `bpr_pre20_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The final report reuses the immutable pre-report rather than rewriting its earlier evidence.
- **Normative source / evidence class:** R2 Section8.4 BPR Final Contract. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-047` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-048 — `T` → `BPR_FINAL`

- **Producer artifact:** Terminal Transition Intent
- **Producer schema/source:** `schemas/terminal-transition-intent.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `intent_digest`; computed=`false`
- **Consumer artifact:** Final Bootstrap Predicate Report for BP-01 through BP-20
- **Consumer schema:** `schemas/bpr-final.schema.json`
- **Required input paths:** `terminal_intent_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `intent_digest` → `terminal_intent_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The final report records the exact transition intent evaluated by BP-20.
- **Normative source / evidence class:** R2 Section8.4; BP-20. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-048` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-049 — `BP20_RESULT` → `BPR_FINAL`

- **Producer artifact:** BP-20 Predicate Result
- **Producer schema/source:** `schemas/bp20-result.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `result_digest`; computed=`false`
- **Consumer artifact:** Final Bootstrap Predicate Report for BP-01 through BP-20
- **Consumer schema:** `schemas/bpr-final.schema.json`
- **Required input paths:** `bp20_result_ref.digest`, `bp20_status`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `result_digest` → `bp20_result_ref.digest`; claim/version correlation=`true`
- **Why necessary:** BPR_FINAL is the first report that may include BP-20, and must include the result produced from PRE20+T.
- **Normative source / evidence class:** R2 Section8.4; BP-20. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-049` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-050 — `P` → `FA_PAYLOAD`

- **Producer artifact:** Policy v1.1.0 Candidate R2.2.3 canonical artifact
- **Producer schema/source:** `policy/Policy-v1.1.0-Candidate-R2.2.3.json`; `POLICY_DOMAIN_SEPARATED_CANONICAL_BYTES`; field `policy_digest`; computed=`true`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `policy_ref.digest`, `policy_canonical_bytes_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `policy_digest` → `policy_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor must bind the exact adopted policy again, independently of transitive references.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind all referenced policy; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-050` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-051 — `S` → `FA_PAYLOAD`

- **Producer artifact:** Canonical Project Governance Scope Manifest
- **Producer schema/source:** `schemas/project-scope-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `scope_manifest_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `scope_manifest_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor binds the scope actually established, permitting later independent recovery.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind all referenced scope; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-051` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-052 — `E0` → `FA_PAYLOAD`

- **Producer artifact:** Pre-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e0-pre-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `e0_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e0_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor directly commits the pre-signing evidence manifest used in the authority claim.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind all referenced pre-signing evidence; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-052` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-053 — `D` → `FA_PAYLOAD`

- **Producer artifact:** Founder Genesis Declaration
- **Producer schema/source:** `schemas/founder-genesis-declaration.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `declaration_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `declaration_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `declaration_digest` → `declaration_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor commits the exact constitutive act, not just the reports which summarize it.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind all referenced declaration; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-053` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-054 — `SIG` → `FA_PAYLOAD`

- **Producer artifact:** Detached Genesis Declaration Signature
- **Producer schema/source:** `schemas/detached-declaration-signature.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `signature_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `signature_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `signature_digest` → `signature_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor commits the actual declaration signature and proof chain.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind all referenced signature; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-054` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-055 — `E1` → `FA_PAYLOAD`

- **Producer artifact:** Post-Signing Evidence Manifest
- **Producer schema/source:** `schemas/e1-post-signing-evidence-manifest.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `manifest_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `e1_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `manifest_digest` → `e1_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor preserves the exact post-signing/witness evidence manifest.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind all referenced post-signing evidence; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-055` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-056 — `IA_RECEIPT_VERIFIED` → `FA_PAYLOAD`

- **Producer artifact:** Initial Genesis Anchor Receipt Verification Event
- **Producer schema/source:** `schemas/anchor-receipt-verification.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `verification_event_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `initial_anchor_verification_ref.digest`, `initial_anchor_receipt_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `verification_event_digest` → `initial_anchor_verification_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor must bind the verified Initial Anchor result and its receipt digest.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind Initial Anchor; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-056` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-057 — `BPR_PRE20` → `FA_PAYLOAD`

- **Producer artifact:** Bootstrap Predicate Report for BP-01 through BP-19
- **Producer schema/source:** `schemas/bpr-pre20.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `report_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `bpr_pre20_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `report_digest` → `bpr_pre20_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The final payload includes the immutable source report as a provenance component, even though BPR_FINAL aggregates it.
- **Normative source / evidence class:** R2 Section9.1 direct component digest crosswalk; intentional flattening for portable audit. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-057` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-058 — `T` → `FA_PAYLOAD`

- **Producer artifact:** Terminal Transition Intent
- **Producer schema/source:** `schemas/terminal-transition-intent.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `intent_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `terminal_intent_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `intent_digest` → `terminal_intent_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor directly binds the exact terminal intent required to set target state/effective-time semantics.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind terminal intent; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-058` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-059 — `BP20_RESULT` → `FA_PAYLOAD`

- **Producer artifact:** BP-20 Predicate Result
- **Producer schema/source:** `schemas/bp20-result.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `result_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `bp20_result_ref.digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `result_digest` → `bp20_result_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor directly commits the computed BP-20 result rather than relying only on the aggregate report.
- **Normative source / evidence class:** R2 Section9.1 direct component digest crosswalk; intentional flattening for portable audit. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-059` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-060 — `BPR_FINAL` → `FA_PAYLOAD`

- **Producer artifact:** Final Bootstrap Predicate Report for BP-01 through BP-20
- **Producer schema/source:** `schemas/bpr-final.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `report_digest`; computed=`false`
- **Consumer artifact:** Final Establishment Anchor Payload
- **Consumer schema:** `schemas/final-anchor-payload.schema.json`
- **Required input paths:** `bpr_final_ref.digest`, `bpr_final_digest`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `report_digest` → `bpr_final_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The Final Anchor binds the completed twenty-predicate report.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.must_bind completed BPR; R2 Section9.1. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-060` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-061 — `FA_PAYLOAD` → `FA_RECEIPT_VERIFIED`

- **Producer artifact:** Final Establishment Anchor Payload
- **Producer schema/source:** `schemas/final-anchor-payload.schema.json`; `CANONICAL_BYTES_SHA256`; field `payload_digest`; computed=`true`
- **Consumer artifact:** Final Establishment Anchor Receipt Verification Event
- **Consumer schema:** `schemas/anchor-receipt-verification.schema.json`
- **Required input paths:** `payload_digest`, `request_id`, `receipt_reference`
- **Digest binding:** `EXACT_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `payload_digest` → `payload_digest`; claim/version correlation=`true`
- **Why necessary:** Receipt verification must validate the exact final payload digest and request identity.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.receipt_verification; R2 Section9.2. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-061` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-062 — `FA_RECEIPT_VERIFIED` → `STATE_RECOGNITION`

- **Producer artifact:** Final Establishment Anchor Receipt Verification Event
- **Producer schema/source:** `schemas/anchor-receipt-verification.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `verification_event_digest`; computed=`false`
- **Consumer artifact:** Terminal State Recognition Event
- **Consumer schema:** `schemas/state-recognition.schema.json`
- **Required input paths:** `final_anchor_verification_ref.digest`, `final_receipt_digest`, `authenticated_anchor_timestamp`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `verification_event_digest` → `final_anchor_verification_ref.digest`; claim/version correlation=`true`
- **Why necessary:** The terminal recognition event is forbidden until the exact final receipt has been independently verified.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.terminal_state_not_effective_until_receipt_verified; R2 Section9.3. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-062` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-063 — `BPR_FINAL` → `STATE_RECOGNITION`

- **Producer artifact:** Final Bootstrap Predicate Report for BP-01 through BP-20
- **Producer schema/source:** `schemas/bpr-final.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `report_digest`; computed=`false`
- **Consumer artifact:** Terminal State Recognition Event
- **Consumer schema:** `schemas/state-recognition.schema.json`
- **Required input paths:** `bpr_final_ref.digest`, `aggregate_status`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `report_digest` → `bpr_final_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Recognition independently confirms the exact final report is still the report bound into the verified final anchor.
- **Normative source / evidence class:** R2 Section9.3 State Recognition Contract; direct cross-check, not a source of authority. / `NEW_R2_NORMATIVE_CONTRACT`
- **Negative test:** `NEG-EDGE-063` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

### R7E-064 — `T` → `STATE_RECOGNITION`

- **Producer artifact:** Terminal Transition Intent
- **Producer schema/source:** `schemas/terminal-transition-intent.schema.json`; `SCHEMA_REQUIRED_DIGEST_FIELD`; field `intent_digest`; computed=`false`
- **Consumer artifact:** Terminal State Recognition Event
- **Consumer schema:** `schemas/state-recognition.schema.json`
- **Required input paths:** `terminal_intent_ref.digest`, `target_state`, `final_anchor_request_id`
- **Digest binding:** `ARTIFACT_REFERENCE_DIGEST_EQUALITY`; `EXACT_LOWERCASE_SHA256_EQUALITY`; producer → consumer `intent_digest` → `terminal_intent_ref.digest`; claim/version correlation=`true`
- **Why necessary:** Recognition verifies the target state and request ID match the terminal intent that was anchored.
- **Normative source / evidence class:** v1.0.0 final_establishment_anchor.terminal_transition_record_anchor_rule; R2 Section9.3. / `INHERITED_V1_0_AND_REFINED`
- **Negative test:** `NEG-EDGE-064` — Reject the consumer artifact if the producer reference, exact version, or digest-bound required fields are missing or do not match.

---

## Forbidden dependencies

- `BPR_FINAL` → `T`
- `FA_RECEIPT_VERIFIED` → `FA_PAYLOAD`
- `STATE_RECOGNITION` → `FA_PAYLOAD`

These exclusions preserve the acyclic BP-20 / Final Anchor boundary: `BPR_FINAL` must not be an input to `T`; an Anchor receipt cannot be part of its own payload; State Recognition cannot precede or feed the payload it recognizes.

## ACCTV artifact boundary

- `ACCTV` consumes an immutable `ACCOUNT_CONTROL_CHALLENGE` record (`account-control-challenge.schema.json`).
- It produces a signed `ACCOUNT_CONTROL_VERIFICATION_ATTESTATION` (`account-control-verification-attestation.schema.json`) containing exact challenge, observed authenticated GitHub actor/user numeric ID, matched claimant numeric ID, claim/policy/scope binding, verifier identity, source event reference and attestation digest.
- Challenge lifecycle changes (consume, invalidate, expire, reissue) are separate append-only records (`account-control-challenge-lifecycle-event.schema.json`). They are not substituted for the verification attestation consumed by E0.
- Challenge profile and digest domain are both V2 and must match the Policy constants.

## Verification results

- Crosswalk edges: 64 unique IDs.
- Consumer field assertions: 143.
- Paths present: 143/143.
- Paths required at every depth: 143/143.
- Type/format checks: 143/143.
- Producer digest-source contracts: validated against the relevant producer schema or the Policy/canonical-byte derivation rule.
- Crosswalk edge contracts in Policy `artifact_contracts.edge_contracts`: exact object equality.
- Policy digest: `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6`.

## Assurance limits

This validates local schema contracts and the candidate graph. It does not prove actual natural-person identity, live GitHub account control, key custody, resource ownership/rights, witness independence, Registry deployment, external timestamping/anchoring, policy adoption, or Model B trust-root establishment. PR #804 is an upstream read-only reference; this package does not alter it.
