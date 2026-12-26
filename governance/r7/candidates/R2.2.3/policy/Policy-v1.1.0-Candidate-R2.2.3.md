# Stagent R-7 — Bootstrap Policy v1.1.0 Candidate R2.2.3

**Status:** `DRAFT_UNSIGNED_UNADOPTED`  
**Policy ID:** `STAGENT-R7-BOOTSTRAP-POLICY`  
**Policy version:** `1.1.0`  
**Document Schema:** `2`  
**Predicate Schema:** `2`  
**Bootstrap model:** Model B — Founder-Governed Genesis with bounded self-establishment assumption  
**Upstream DAG:** PR #804 DAG v2, 19 nodes / 64 direct edges  
**Implementation authorization:** `NONE`  
**Trust root:** `NOT_ESTABLISHED`

---

## 1. Status, applicability and authority

### 1.1 Candidate status

This document and its companion JSON are an unsigned, unadopted local candidate. They are not an accepted repository policy, appointment instrument, legal opinion, Founder Genesis Declaration, external anchor, authority certificate or implementation authorization.

The JSON policy contains no mutable `policy_status` field. Candidate/package status and subsequently derived lifecycle state belong in the append-only Policy Registry event stream, not in the immutable bytes whose digest is being verified.

### 1.2 Selected bootstrap model

Model B is selected as the design basis. The initial Founder Genesis Declaration is the constitutive Model B instrument. It may be submitted by a Founder Claimant without a previously authenticated Product Owner and without a separate policy approver.

The Founder Claimant has no interim Product Owner authority. Authority is recognized only after all mandatory predicates, the Initial Genesis Anchor, the Final Establishment Anchor and the separate State Recognition Event have passed.

### 1.3 Constitutive assumption

The Founder Claimant expressly assumes that they may constitute the initial bounded internal governance authority for the specifically identified Stagent project and only within the resource and operation scope permitted by the Project Governance Scope Manifest.

This is a self-establishment assumption. It is not an externally issued appointment, proof of legal ownership, proof of historical authorship, proof of control over contributors, or proof of authority over employer, customer, institutional or organizational assets.

### 1.4 No prior authority

No prior PO, appointing authority or separate policy approver is required for the first Model B declaration. The declaration signature adopts the exact Policy ID, version, Document Schema version, Predicate Schema version and policy digest. The Registry records that signed event; it does not create or grant the authority.

## 2. Authority and resource boundaries

### 2.1 Bounded scope

Authority applies only to Stagent project-level internal governance decisions and to individual resources/actions listed as `INCLUDED` in a versioned Scope Manifest after independent evidence of:

1. operational control for the exact operation;
2. relevant rights, license, agreement, assignment or consent; and
3. authority to make the specified governance decision.

Unknown, disputed or insufficiently evidenced resources remain excluded or suspended.

### 2.2 Non-equivalences

The following must never be inferred:

- GitHub repository owner ≠ natural-person identity.
- GitHub administrator ≠ Product Owner appointment.
- Commit author ≠ authenticated natural person.
- Repository administration ≠ IP ownership.
- Account control ≠ authorship or ownership.
- External timestamp ≠ truth or authority.
- Witness attestation ≠ founder appointment.
- Predicate verification ≠ legal validation of the self-establishment assumption.
- Stagent Product Owner ≠ every runtime project's User Authority.

### 2.3 Third-party protections

This policy does not create or transfer copyright, patent, trademark, data, design or other rights. It does not override contributor rights, open-source licenses, contracts, employment agreements, customer rights, platform terms or applicable law. A credible rights dispute excludes or suspends the affected resource and operations; a root-level identity or authority dispute suspends the whole governance root.

## 3. Role and decision separation

| Role | Authority |
|---|---|
| Stagent Project Governance Principal | Initial bounded human governance principal after terminal establishment |
| Stagent Product Owner | Durable project-governance representation of that same human principal |
| Runtime User Authority | Separate, per-runtime-project principal; never inherited from Stagent PO |
| Supervisor | Requirement interpretation, planning and proposals only; zero execution authority |
| Daemon | Authoritative persistent lifecycle records, validation, transitions and enforcement; no product judgment in place of the User |
| Identity / Account / Credential Verifier | Verifies only its assigned evidence domain; cannot appoint or grant authority |
| Witness | Attests only to bounded observed or independently verified facts; cannot appoint or approve the founder |
| Bootstrap Predicate Verifier | Checks fixed predicates; cannot appoint, waive or legitimize the constitutive assumption |
| Registry Recorder | Records signed events and stream integrity; is not a governance authority |
| Anchor Provider | Proves digest existence/integrity at an evidenced time; does not prove truth, ownership or authority |

The Stagent project principal and Stagent PO map to the same verified human subject. Runtime User Authority is independent and project-specific. The Supervisor/Daemon separation is preserved.

## 4. Versioning and canonical digest

### 4.1 Supported version matrix

| Policy version | Document Schema | Predicate Schema | Meaning |
|---|---:|---:|---|
| `1.0.0` | `1` | `1` | Historical version only |
| `1.1.0` | `2` | `2` | Candidate R2.2.3; effective only after adoption and all establishment gates |

Mixed combinations and unknown versions MUST be rejected. A historical v1.0.0 report MUST NOT be silently interpreted as Schema 2 or upgraded to v1.1.0.

### 4.2 Canonicalization profile

Policy bytes use UTF-8 RFC 8785 JSON Canonicalization Scheme (JCS), no BOM, no trailing line feed in the canonical file, duplicate-key rejection, array order preservation and lowercase hexadecimal digests.

To make the immutable Policy object deterministic and independently reproducible, Candidate R2.2.3 constrains the policy JSON value domain:

- all object keys and string values are printable ASCII;
- JSON numeric values are forbidden in the Policy object; numeric-like version/limits values are represented as strings;
- booleans and null are permitted;
- duplicate keys, invalid UTF-8, BOM and unpaired surrogates are rejected.

For this constrained subset, ASCII key ordering is identical under Unicode code-point and UTF-16 ordinal ordering, and the independent Python and Node JSON serializers produce the same canonical bytes. This is a constrained-profile reproduction, not a claim that either serializer is a general-purpose JCS library for arbitrary I-JSON numeric or Unicode inputs.

### 4.3 Policy digest

The policy digest is:

```text
lowercase_hex(
  SHA-256(
    UTF8("STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0")
    || 0x00
    || RFC8785_JCS(policy_object_without_digest_field)
  )
)
```

The policy does not contain its own digest, declaration digest, anchor payload or anchor receipt. The digest is computed over the exact canonical policy object and is version-specific.

Companion digest manifest records the exact canonical file SHA-256 separately from the domain-separated Policy digest. These are different values with different purposes.

## 5. Document and Predicate Schema 2/2

Candidate R2.2.3 ships the following formal schema artifacts (28 JSON Schema Draft 2020-12 documents plus the standalone `schema-version-matrix.json` data file): `common.schema.json`, `schema-version-matrix.json`, `document-envelope.schema.json`, `predicate-schema-2.schema.json`, `model-b-selection-record.schema.json`, `project-scope-manifest.schema.json`, `founder-genesis-declaration.schema.json`, `detached-declaration-signature.schema.json`, `identity-verification-attestation.schema.json`, `signing-key-binding-attestation.schema.json`, `account-control-challenge.schema.json`, `account-control-verification-attestation.schema.json`, `e0-pre-signing-evidence-manifest.schema.json`, `witness-attestation.schema.json`, `witness-conflict-disclosure.schema.json`, `e1-post-signing-evidence-manifest.schema.json`, `account-control-challenge-lifecycle-event.schema.json`, `bp18-source-query.schema.json`, `bpr-pre20.schema.json`, `terminal-transition-intent.schema.json`, `bp20-result.schema.json`, `bpr-final.schema.json`, `initial-anchor-payload.schema.json`, `anchor-receipt-verification.schema.json`, `final-anchor-payload.schema.json`, `state-recognition.schema.json`, `policy-registry-record.schema.json`, `policy-registry-event.schema.json` and `fork-recovery.schema.json`.

### 5.1 General document envelope

Every R2 governance artifact MUST carry `document_schema_version = "2"`, `policy_version = "1.1.0"` and the exact `policy_digest`, plus a stable record ID and UTC timestamp. Digest references MUST be lowercase 64-character SHA-256 hex.

### 5.2 Predicate result and success-only BPR semantics

A predicate evaluation outside a success report may be `PASS`, `FAIL` or `INCONCLUSIVE`; missing, stale, inaccessible, conflicting or unverifiable evidence is not PASS. `BPR_PRE20` and `BPR_FINAL`, however, are **success-only aggregate report types**: every included predicate result MUST have status `PASS`. Failure or inconclusive evidence MUST be preserved in separate non-success evidence/diagnostic records and MUST NOT be represented inside a BPR whose `aggregate_status` is `PASS`.

`BPR_PRE20` contains exactly BP-01 through BP-19. `BPR_FINAL` contains exactly BP-01 through BP-20. Each predicate result carries a `claim_binding` tuple (`claim_id`, `declaration_version`, `policy_digest`, `scope_manifest_digest`, `e0_digest`, `e1_digest`) that MUST exactly equal the report-root values. A deterministic aggregate validator MUST independently check Schema 2 validity, the exact predicate key set and count, `aggregate_status = PASS`, every child status `PASS`, and every child binding's exact equality with the root tuple. JSON Schema `const: PASS` prevents FAIL/INCONCLUSIVE children in success-only BPR records; the aggregate validator enforces completeness and cross-record binding.

## 6. Pre-signing, signing and post-signing contracts

### 6.1 Account-Control Challenge, Verification Attestation and Lifecycle

The DAG node `ACCTV` means the signed **Account-Control Verification Attestation** output. It is not the challenge input object and is not the challenge lifecycle event stream. These three record types are separate and MUST NOT be substituted for each other.

#### 6.1.1 Immutable Challenge input

`account-control-challenge.schema.json` defines the issued challenge. Its `payload` MUST contain exactly these five fields, all as JSON strings:

| Field | Exact format |
|---|---|
| `claim_id` | ASCII identifier `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$` |
| `policy_digest` | lowercase SHA-256 hex, 64 characters |
| `scope_manifest_digest` | lowercase SHA-256 hex, 64 characters |
| `github_numeric_user_id` | ASCII decimal string `^(0|[1-9][0-9]*)$` |
| `challenge_nonce` | unpadded base64url encoding of exactly 32 CSPRNG-generated bytes |

The nonce MUST contain at least 256 bits of entropy. The challenge digest domain and profile are `STAGENT-R7-ACCOUNT-CONTROL-CHALLENGE-V2`. The challenge payload MUST NOT include `declaration_digest`, `D_digest`, `E0_digest` or `signature_digest`, because those artifacts do not yet exist when the challenge is issued. The authenticated GitHub event must expose the same immutable numeric actor ID as the challenge payload.

A challenge record is immutable and contains no mutable `status` property. Used, expired, invalidated, superseded or revoked challenges are permanently non-reusable. Any identity, account, policy or scope binding change invalidates the outstanding challenge.

#### 6.1.2 ACCTV verification output

`account-control-verification-attestation.schema.json` defines the signed ACCTV output consumed by E0. It MUST bind:

- the exact immutable challenge reference and embedded challenge payload;
- challenge profile and V2 digest domain;
- challenge digest;
- claimed GitHub numeric user ID and observed authenticated-event actor numeric ID;
- authenticated GitHub event reference;
- the verification result `PASS`;
- verification time, verifier subject and verifier signature; and
- its own attestation digest.

The schema requires `github_numeric_user_id = observed_actor_numeric_id` to be validated by the independent verifier. A challenge input or a lifecycle event alone is not an ACCTV verification result and cannot satisfy the `ACCTV -> E0` dependency.

#### 6.1.3 Append-only challenge lifecycle

`account-control-challenge-lifecycle-event.schema.json` defines the append-only lifecycle stream. Its event types are `CHALLENGE_ISSUED`, `CHALLENGE_CONSUMED`, `CHALLENGE_EXPIRED`, `CHALLENGE_INVALIDATED`, `CHALLENGE_SUPERSEDED`, `CHALLENGE_REVOKED` and `CHALLENGE_REISSUED`. Stream identity is bound to claim ID, policy digest, scope digest and GitHub numeric account ID.

Reissue is atomic: a `CHALLENGE_REISSUED` event names every invalidated outstanding challenge, the replacement challenge reference and one atomic operation ID; all predecessors are invalidated before the replacement becomes usable. Lifecycle state is derived only from signed events; it is not edited into the immutable challenge object.

### 6.2 Identity and signing credential

Natural-person identity, GitHub account control and signing-key control are separate proofs. The signing public-key fingerprint is bound to the verified identity subject by an independent credential verifier. Private keys, tokens, passwords and recovery secrets MUST NOT be stored in the package, repository or chat.

### 6.3 E0 — Pre-Signing Evidence Manifest

E0 is frozen only after P, S, IDV, ACCTV and KEYBIND are available. E0 contains:

- exact Policy ID/version/schema pair/digest;
- exact Scope Manifest ID/version/digest;
- Model B Selection Record reference and digest;
- natural-person identity attestation reference and digest;
- fresh account-control challenge result and digest;
- signing-key binding attestation and public-key fingerprint.

E0 MUST NOT contain D, SIG, Witness, E1, Initial Anchor payload/receipt, BPR, T or Final Anchor artifacts. Any correction to an E0 component creates a new E0 version and digest.

### 6.4 D and SIG

The Founder Genesis Declaration D is canonical and binds P, S and E0 exact digests. It expressly selects Model B, accepts the bounded self-establishment assumption, identifies the claimant and project, states exclusions, maps the same verified human to Stagent Project Governance Principal and Stagent PO, and defines prospective effective-time and recovery rules.

SIG is a detached signature over the exact canonical D bytes. It uses the independently bound signing key. A signature over different bytes or a different key/subject binding fails.

### 6.5 WITNESS and E1

The Witness attests only to specified directly observed or independently checked facts. The attestation binds claim ID, declaration ID/version, D digest and SIG digest. The Witness's conflict disclosure is a separate signed record; the Witness cannot verify their own independence or serve as final predicate verifier.

E1 is frozen after Witness and before the Initial Anchor payload. E1 contains references to P, S, E0, D, SIG, Witness attestation and conflict disclosure. E1 MUST NOT contain `IA_PAYLOAD`, Initial Anchor receipt, receipt timestamp, inclusion proof, receipt-verification event, BPR, T or any Final Anchor artifact. Receipt evidence is stored separately and referenced by later reports.

## 7. Initial Genesis Anchor

### 7.1 Initial Anchor Payload

The Initial Anchor payload is created only after E1 is frozen. It directly binds P, S, E0, D, SIG and E1 exact digests, plus claim ID/declaration version and a preallocated request ID.

The receipt, receipt timestamp, inclusion proof and receipt-verification event are not included in the payload. The payload digest uses `STAGENT-R7-INITIAL-GENESIS-ANCHOR-V2`.

### 7.2 Initial receipt verification

A separate verifier retrieves the receipt through an independent channel and verifies provider/log identity, trust basis, request ID, exact payload digest, timestamp/inclusion proof and retrieval integrity. The verification event is separately signed and stored; it is not written back into E1 or the payload.

## 8. BP-01 through BP-20 and BP-20 sequencing

| Predicate | Normative acceptance condition |
|---|---|
| `BP-01_MODEL_B_SELECTION_RECORDED` | Model B selection record exists and is preserved as a decision record only. |
| `BP-02_POLICY_V1_1_0_ADOPTED_BY_GENESIS_DECLARATION` | Signed Genesis Declaration adopts the exact Policy 1.1.0 digest and exact Schema 2/2 pair; no prior PO or separate policy approver is required. |
| `BP-03_DECLARATION_COMPLETE_AND_CANONICAL` | Declaration is complete, canonical, duplicate-key-free, versioned and has a unique claim/declaration identity. |
| `BP-04_CONSTITUTIVE_ASSUMPTION_AND_BOUNDS_EXPLICIT` | Constitutive Model B assumption, bounded scope, absence of external appointment claim and prospective effective-time rule are explicit. |
| `BP-05_NATURAL_PERSON_IDENTITY_VERIFIED` | Natural-person identity is independently verified by an appropriately qualified verifier. |
| `BP-06_DECLARANT_SIGNER_IDENTITY_MATCH_VERIFIED` | Declaration signer and signing credential bind to the same verified natural-person subject. |
| `BP-07_GITHUB_NUMERIC_ACCOUNT_ID_MATCHED` | Claimed immutable GitHub numeric user ID matches an authenticated API observation. |
| `BP-08_FRESH_GITHUB_ACCOUNT_CONTROL_VERIFIED` | Fresh single-use GitHub account-control challenge passes using the exact five-field pre-signing payload and valid actor numeric ID. |
| `BP-09_SIGNING_CREDENTIAL_BOUND_TO_VERIFIED_PERSON` | Signing public key is independently bound to the verified natural-person subject. |
| `BP-10_DECLARATION_SIGNATURE_VALID` | Detached signature verifies over the exact canonical declaration bytes. |
| `BP-11_WITNESS_IDENTITY_AND_CREDENTIAL_OR_FACTUAL_BASIS_VERIFIED` | Witness identity and credential or first-hand factual basis are independently verified. |
| `BP-12_WITNESS_INDEPENDENCE_AND_CONFLICTS_ASSESSED` | Witness independence and conflict disclosures are separately assessed. |
| `BP-13_INITIAL_GENESIS_ANCHOR_VERIFIED` | Initial Genesis Anchor receipt is independently verified against the exact payload digest. |
| `BP-14_SCOPE_MANIFEST_COMPLETE_AND_DIGEST_BOUND` | Scope Manifest is complete, canonical, versioned and digest-bound. |
| `BP-15_EACH_INCLUDED_RESOURCE_HAS_CONTROL_RIGHTS_AND_AUTHORITY_EVIDENCE` | Every included resource has separate evidence of operational control, relevant rights and governance authority. |
| `BP-16_THIRD_PARTY_CONTRIBUTOR_EMPLOYER_CUSTOMER_AND_ORG_RIGHTS_EXCLUDED_OR_PROVEN` | Third-party, contributor, employer, customer and organization rights are excluded unless resource-specific authority, agreement, license, assignment or consent is proven. |
| `BP-17_ALL_PACKAGE_DIGESTS_AND_VERSIONS_CONSISTENT` | All artifacts, versions, schemas and digests form one acyclic, internally consistent evidence graph. |
| `BP-18_NO_UNRESOLVED_ROOT_DISPUTE_REVOCATION_OR_COMPROMISE` | No unresolved root-level dispute, revocation, compromise or fraud signal exists at verification time; localized rights disputes are scoped out. |
| `BP-19_ROLE_MAPPING_EFFECTIVE_TIME_AND_NO_IMPLIED_AUTHORITY_VALIDATED` | User Authority / Stagent PO role mapping, runtime separation, Supervisor/Daemon boundaries, effective time and no implied authorization are correct. |
| `BP-20_TERMINAL_TRANSITION_INTENT_COMPLETE_AND_READY_FOR_FINAL_ANCHOR` | Terminal Transition Intent is complete and acyclic, references BPR_PRE20 and Initial Anchor verification, and is ready for final anchoring without claiming the Final Anchor already exists. |

### 8.1 BPR_PRE20

`BPR_PRE20` is immutable and contains exactly BP-01 through BP-19. It is created only after the Initial Anchor receipt verification event exists. It MUST NOT contain BP-20, BP20_RESULT, BPR_FINAL or Final Anchor output. It is success-only: `aggregate_status` MUST be `PASS`, all 19 result statuses MUST be `PASS`, and every result's `claim_binding` MUST exactly match the report-root claim/version/policy/scope/E0/E1 tuple. Missing predicates, an extra predicate, any non-PASS status or a mismatched child binding rejects the BPR.

### 8.2 Terminal Transition Intent T

T is immutable and references BPR_PRE20, Initial Anchor receipt verification and the exact upstream digests. It includes:

The Schema 2 record MUST include all required fields, including `scope_review_result_ref`, `included_predicate_range: "BP-01..BP-19"`, `prohibited_refs` (the exact constant list), and `contains_placeholders: false`. A semantic validator MUST recursively scan every string value other than the `prohibited_refs` declaration for unresolved placeholder markers (bracketed, angle-bracketed, double-brace, or reserved `PENDING`/`TBD`/`TODO`/`PLACEHOLDER`/`REPLACE_ME`/`CHANGEME` tokens); the boolean alone is not sufficient. It MUST reject a forbidden forward artifact reference even if hidden in another reference field. Each negative test MUST first validate its untouched positive fixture against the actual Schema 2, then apply exactly one targeted mutation.


- claim ID and declaration version;
- exact Policy 1.1.0 / Document Schema 2 / Predicate Schema 2 tuple;
- exact P, S, E0, D, SIG, E1 and Initial Anchor verification references;
- BPR_PRE20 digest and explicit BP-01..BP-19 range;
- exact target `AUTHORITY_ESTABLISHED_MODEL_B_ASSUMPTION`;
- preallocated Final Anchor request ID;
- the rule that `authority_effective_at` is the authenticated Final Anchor receipt timestamp after independent verification.

T MUST NOT reference BP20_RESULT, BPR_FINAL, Final Anchor payload digest, Final Anchor receipt or State Recognition Event.

### 8.3 BP20_RESULT

BP20_RESULT evaluates exactly two immutable inputs: BPR_PRE20 and T. It validates BPR_PRE20 completeness/range, T field constraints, digest consistency, initial receipt verification and absence of self-reference. It does not assert that a Final Anchor has already been created or verified.

### 8.4 BPR_FINAL

BPR_FINAL reuses the immutable BP-01..BP-19 results from BPR_PRE20 and adds the verified BP20_RESULT. It contains exactly BP-01 through BP-20. It is immutable and digest-bound. `aggregate_status` MUST be `PASS`; every one of the 20 result statuses MUST be `PASS`; each child `claim_binding` MUST exactly equal the report-root binding tuple. The deterministic aggregate validator MUST re-check completeness and equality rather than relying on a caller-provided aggregate status alone.

## 9. Final Establishment Anchor and State Recognition

### 9.1 Final Anchor Payload

Final Anchor Payload binds the exact digests of P, S, E0, D, SIG, E1, Initial Anchor verification, BPR_PRE20, T, BP20_RESULT and BPR_FINAL, plus the exact target state and preallocated Final Anchor request ID.

The explicit flat references are intentional: the Final Anchor must remain independently auditable even if an intermediate report is unavailable. The payload digest uses `STAGENT-R7-FINAL-ESTABLISHMENT-ANCHOR-V2`.

The Final Anchor receipt is not included in its own payload. State Recognition is not included in the Final Anchor payload.

### 9.2 Final receipt verification

A separate verifier independently retrieves the Final Anchor receipt and verifies the provider identity, request ID, exact payload digest, BPR_FINAL digest, T digest, all upstream digests and authenticated timestamp/inclusion proof. The verification event MUST record `independent_retrieval = true`, a retrieval-channel reference, the provider administrative-domain identifier and the source-repository administrative-domain identifier. The provider domain MUST be distinct from the source-repository administration domain. The verification event is separately signed. The same evidence requirements apply to Initial Anchor receipt verification.

### 9.3 State Recognition

Only after FA_RECEIPT_VERIFIED passes may an append-only STATE_RECOGNITION event be recorded. It directly references FA_RECEIPT_VERIFIED, BPR_FINAL and T. `authority_effective_at` equals the authenticated timestamp in the valid Final Anchor receipt; `recognized_at` records the later state-recognition processing time. No authority is backdated to selection, submission or signature.

## 10. BP-18 freshness and dispute checks

BP-18 MUST query all five mandatory source classes:

1. append-only Policy Registry;
2. natural-person identity and signing-credential status;
3. GitHub account-control/security status;
4. Initial and Final Anchor provider status;
5. signed dispute and challenge channels.

Each query record MUST include source identity, trust basis, endpoint/retrieval reference, query scope, query time, source-as-of time, freshness limit, coverage, result reference, verifier identity, response digest and signature/proof.

Freshness limits are fixed by this Policy before any query and measured at `predicate_verified_at`:

| Source class | Maximum age |
|---|---:|
| Policy Registry | 15 minutes |
| Identity and signing credential status | 15 minutes |
| GitHub account-control/security status | 5 minutes |
| Anchor provider status | 15 minutes |
| Signed dispute/challenge channels | 15 minutes |

Clock-skew tolerance is 60 seconds. A missing source, inaccessible source, unsigned response, incomplete query scope, unknown source-as-of time or stale result is INCONCLUSIVE and cannot pass. Root-level disputes suspend all authority; localized resource disputes exclude only the affected resource and operations.

## 11. Policy Registry protocol

### 11.1 Role

The External Policy Registry is a canonical append-only evidence-backed event stream. It records policy candidate/adoption/activation/suspension/revocation/supersession events and their supporting instruments. It does not create governance authority, appoint the Founder or PO, prove legal rights, waive predicates or substitute for anchors.

### 11.2 Stream identity

The immutable stream key is `(project_id, governance_domain_id, policy_id)`. A new stream receives one immutable UUID `stream_id`; it is never reused for another key. Events have unique UUIDv7 `event_id`, monotonically increasing `stream_sequence`, `previous_event_digest`, event type, source instrument refs, derived state, recorder identity, recorder credential, write authorization reference, event digest and detached signature. `stream_sequence = "1"` MUST have `previous_event_digest = null`; every sequence greater than 1 MUST carry the exact lowercase SHA-256 digest of its immediate predecessor. This conditional is encoded in the Registry event Schema and rechecked by stream validation.

Only one canonical stream may exist for a stream key. Duplicate sequence numbers, competing successors to one previous digest, mismatched stream identity or invalid sequence continuity marks the stream `FORKED` and blocks all authority-changing transitions.

### 11.3 Version combinations

Policy 1.0.0 accepts only Document Schema 1 / Predicate Schema 1. Policy 1.1.0 accepts only Document Schema 2 / Predicate Schema 2. Mixed/unknown combinations are rejected. Historical records remain tied to the exact policy and schema pair with which they were created.

### 11.4 Writer authentication and authorization

The Registry writer is a recorder, not a governance decision-maker. Its identity and credential are independently verified; each event must carry a write authorization reference and evidence that the authorization applies to that event type. A registry writer cannot select a model, appoint a founder, activate a policy or resolve a contested authority claim.

Event source instruments are event-type-specific and schema-validated. `POLICY_CANDIDATE_REGISTERED` MUST reference the canonical Policy artifact. `POLICY_ADOPTION_RECORDED` MUST reference the canonical Policy artifact and signed Genesis Declaration. `POLICY_ACTIVATED` MUST reference the signed Genesis Declaration, successful `BPR_FINAL`, and verified Final Anchor receipt event. Suspension, revocation, supersession and fork events MUST reference their respective signed decision/recovery instruments. The Schema binds the required `source_instrument_refs` by `artifact_type` and constrains the derived state after each event. The event records evidence-backed lifecycle state; it does not create that state.

### 11.5 Append-only integrity and fork recovery

A `POLICY_REGISTRY_FORK_RECOVERY` Schema 2 record MUST include both `no_silent_tip_selection: true` and `history_rewritten: false` as required fields. Every omitted-field or wrong-value negative case MUST start from an otherwise Schema-valid positive recovery record and mutate one field only. A Registry stream snapshot MUST explicitly include `authority_source: false`; omission is rejected.

Events are canonicalized, domain-separated, hashed and signed. Existing events cannot be updated/deleted; corrections append new events. Stream head digest and sequence are periodically checkpointed to a separately administered transparency/retention domain.

On fork, preserve every competing tip and event, freeze the stream, and prohibit silent selection. Before establishment, an independent verifier may attest a unique cryptographic reconstruction only when source evidence proves one unambiguous chain; otherwise a new Genesis claim or valid Model A appointment is required. After establishment, only the current non-disputed authority may authorize a superseding stream. If that authority is disputed, remain suspended. No history rewriting is permitted.

## 12. Failure, recovery, supersession and no implied authorization

Missing, stale, invalid, conflicting or unverifiable evidence is not PASS. Failed attempts and corrections are append-only. Before establishment, any material change requires a new package/declaration version, new signature and new Initial Anchor. After establishment, policy changes require explicit in-scope authority decision, new version/digest, supersession record, independent verification and applicable anchoring.

No part of this Policy authorizes repository mutation, branch or PR creation, implementation, tests/builds on production resources, PR approval, merge, runtime acceptance, release or task-status change. No external identity or resource rights are inferred. Supervisor remains zero-execution; Daemon remains authoritative lifecycle owner but does not make product decisions for the User.

---

**Candidate R2.2.3 disposition:** `DRAFT_UNSIGNED_UNADOPTED`  
**Policy digest:** see `Policy-v1.1.0-Candidate-R2.2.3.digest.txt`  
**Canonical bytes:** `123,569` bytes in `Policy-v1.1.0-Candidate-R2.2.3.canonical.json`  
**Trust root:** `NOT_ESTABLISHED`  
**Implementation authorization:** `NONE`





## Candidate R2.2.3 normative remediation delta

Candidate R2.2.3 closes the five findings recorded by the independent R2.1 blind review without changing Policy version `1.1.0` or Document/Predicate Schema pair `2/2`:

1. The sole Policy digest domain and the machine-readable formula are both `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0`.
2. BPR_PRE20 and BPR_FINAL are success-only Schema 2 records. Child predicate statuses are `PASS` only; each child binds the exact report-root claim/declaration/policy/scope/E0/E1 tuple. The executable `tools/validate_bpr_aggregate.py` validates Schema, exact predicate membership, aggregate status and child binding equality.
3. Initial and Final Anchor receipt verification records require `independent_retrieval = true`, a retrieval-channel reference, and distinct provider/source-repository administrative-domain identifiers; `tools/validate_anchor_receipt.py` enforces actual identifier inequality after Schema validation.
4. Registry events require event-type-specific source instruments. Adoption and activation have explicit source requirements; sequence 1 requires a null predecessor and later sequence numbers require the previous event digest.
5. BPR, Anchor and Registry negative tests verify that an unmodified positive fixture passes the actual Schema before applying a targeted mutation and asserting rejection.

### Candidate R2.2.3 digest record

- Canonical bytes: `125030`
- Canonical file SHA-256: `0624b9bce0c50a4299cdbd92a319d115ad9c302a02b7cfa1dc64bee31240b2a3`
- Domain: `STAGENT-R7-BOOTSTRAP-POLICY-V1.1.0`
- Domain-separated digest: `6f334cafb1dabdebaee32d181eb8951c7a4738792eb7f684c55fd1b282152da6`
- Python and Node constrained-profile canonicalizers produced byte-identical bytes; this is not an external general-purpose RFC 8785 certification.
- Status remains `DRAFT_UNSIGNED_UNADOPTED`; this appendix does not freeze or approve the Policy.
