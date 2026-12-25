# Stagent R-7 — Candidate R2 Independent Review & Policy Body Freeze Record

**Review result:** `PASS_WITH_RECORDED_LIMITATIONS — LOCAL CANDIDATE BODY FROZEN`

**Policy candidate:** `STAGENT-R7-BOOTSTRAP-POLICY` / `1.1.0`

**Readable JSON file SHA-256:** `ebde35ed3725f6b2beaebe6ba8067d7d89157fcf3395fd349d93686d49ebb53b` (exact file-byte integrity only; not the Policy digest)

**Document Schema / Predicate Schema:** `2 / 2`

**DAG schema:** `2` (independent)

**Registry Event Schema:** `1` (independent)

**Model:** Model B — bounded Founder self-establishment assumption

**Scope:** independent normative review of the four R2 decision domains and local freezing of the Policy body only.

**Repository / GitHub:** not touched.

## 1. Decision summary

| Decision domain | Independent decision | Result |
|---|---|---|
| BP-08 Challenge field contract | Adopt exactly five string fields; same `claim_id` may be reused for a reissued challenge, but each reissue requires a new CSPRNG nonce and signed envelope; pin proof to one GitHub REST issue-comment surface. | **Accepted with corrections** |
| BP-18 freshness | Keep five mandatory source families; fix hard maximum ages in Policy before queries; incomplete/stale/unavailable evidence is `INCONCLUSIVE` and blocks BP-18; make the conclusion explicitly bounded to source coverage. | **Accepted** |
| External Policy Registry | EPR is the canonical append-only governance event history and checkpoint publication mechanism, not an authority creator; R-7 Ledger is a downstream operational projection; Daemon remains Stagent's product lifecycle owner. | **Accepted with safeguards** |
| Schema and version rules | `1.1.0 → Document Schema 2 + Predicate Schema 2`; mixed/unknown pairs rejected; DAG v2 and Registry Event Schema 1 are independent; `policy_version` is explicitly a governance release identifier, not SemVer. | **Accepted** |

## 2. Independent review findings and corrections

### 2.1 BP-08 — Challenge contract

**Decision:** Adopt the five-field payload:

- `claim_id`
- `policy_digest`
- `scope_manifest_digest`
- `github_numeric_user_id`
- `challenge_nonce`

All five fields are required JSON strings; `additionalProperties` is false; duplicate JSON keys are rejected; digest strings are 64 lowercase hex characters; GitHub numeric user ID is a canonical positive decimal string; nonce is exactly 32 bytes from OS CSPRNG, encoded as canonical unpadded Base64url (43 characters).

**Correction 1 — claim identity versus challenge instance:** the R2 checklist's wording that treats a repeated `claim_id` as an invalid duplicate is too broad. `claim_id` identifies the Genesis claim, not an individual challenge attempt. The same claim ID must be reusable when a challenge expires or is replaced. Reissuance therefore creates a new `challenge_record_id`, nonce, payload digest and signed issuance envelope, and invalidates the prior unconsumed challenge. Only one challenge may be active per claim.

**Correction 2 — event surface must be singular and inspectable:** the accepted proof surface is a verifier-designated GitHub issue comment in a repository outside the claimant's and Stagent source-repository administrators' control. The exact comment body is `STAGENT-R7-ACCTV/1 <challenge_payload_digest>`. The verifier reads the official REST issue-comment object and checks `id`, exact `body`, `user.id`, `created_at`, and `updated_at == created_at`. Any edit, deletion, alternate event type, webhook-only observation or screenshot-only evidence is rejected. GitHub's REST response documents these identifiers and fields. citeturn803816search0turn803816search1

**Correction 3 — consumption semantics:** rereading the same immutable comment is idempotent; a second distinct comment using the same nonce is a replay and is rejected. This avoids treating ordinary verification retries as replay while preserving single-use semantics.

The Challenge proves control of the named GitHub account at the event time only. It does not prove natural-person identity, ownership, Founder status or governance authority.

### 2.2 BP-18 — freshness profile

**Decision:** Adopt the five mandatory source families and the R2 proposed hard caps:

| Source family | Maximum age |
|---|---:|
| Append-only governance register / registry head | `PT5M` |
| Identity and signing-credential status | `PT5M` |
| Account-control and security status | `PT5M` |
| Anchor provider and transparency-log status | `PT5M` |
| Signed disclosures and challenge channels | `PT24H`, with explicit signed reaffirmation |

The caps are intentionally fail-closed limits for the initial establishment gate, not claims that every provider is guaranteed to meet them. A provider that cannot provide the required freshness or coverage cannot produce a PASS; the remedy is a conforming source or a future Policy amendment, not a verifier-side relaxation.

Before the first source query, the verifier must sign the source list, query scope, coverage plan and fixed freshness profile. Every attestation must include the source identity, trust basis, query start/completion, source-as-of time, coverage, retrievable result, response digest and verifier signature. Clock uncertainty that could change the validity outcome is `INCONCLUSIVE`.

Missing, inaccessible, stale, incomplete or time-uncertain evidence is `INCONCLUSIVE`, which blocks BP-18. “No result” is never interpreted as “no dispute.” The BP-18 conclusion is limited to the named source families, documented coverage and freshness windows; it is not a universal proof that no unknown dispute exists.

### 2.3 External Policy Registry

**Decision:** EPR is the canonical append-only governance event history and publication layer. It is not a founder, Product Owner, appointing authority, verifier or source of authority. Registry namespace creation, transport acceptance, Writer access, a checkpoint or a row in the Registry cannot create authority.

The R2 proposal needs one bootstrap distinction, now frozen in the body:

- `SUBMISSION_RECEIVED` is a Registry service receipt proving only that exact bytes were received. It is a transport record, not a governance event.
- `GENESIS_CLAIM_SUBMITTED` is the Founder Claimant's signed constitutive assertion. It is not pre-existing authority and derives only `UNVERIFIED_CANDIDATE` until all establishment gates pass.

Governance events require an immutable payload, detached signature, explicit signer role and applicable authority-basis reference. The body fixes Ed25519 with a versioned JCS signature profile and a dedicated event-signature domain; the Registry receipt signature is separate from the actor's event signature. Writer submits signed bytes unchanged; Operator runs the service; neither can sign or alter governance. State is derived from the validated event chain and evidence. `AUTHORITY_STATE_RECOGNITION_ATTESTED` records independent verification; it does not grant authority.

**Anti-DoS correction:** `DISPUTE_REPORT_RECEIVED` is preserved but does not by itself change derived authority status. A verified root-level dispute/compromise, supported by independently verifiable evidence and a signed `DISPUTE_CONFIRMED` attestation, derives `SUSPENDED`. A first-party signed compromise notice is treated as an immediate fail-closed signal pending independent confirmation. Localized resource disputes remain resource-scoped.

**Equivocation safeguards:** signed checkpoints must be independently retrievable from the Registry and at least one external log/mirror in a separate administrative trust domain. Forks, split views, rollback, missing predecessors or conflicting heads yield `QUARANTINED`; there is no last-write-wins. Recovery requires a signed resolution referencing every competing branch head and two independent verifiers; no branch may be erased.

**Ledger boundary:** EPR holds governance history; R-7 Ledger is a derived operational projection. Conflict blocks new privileged actions. Daemon remains Stagent's authoritative product lifecycle owner and does not replace User product decisions or explicit approvals.

### 2.4 Schema and version rules

**Decision:** retain Candidate Policy release identifier `1.1.0` and require exact pair `Document Schema 2 + Predicate Schema 2`. `1.0.0` remains mapped to `1/1`. Mixed `1/2`, `2/1`, missing or unknown schema combinations are rejected. DAG schema `2` and Registry Event Schema `1` are separately versioned.

`policy_version` is explicitly a governance release identifier with three numeric components, **not SemVer**. It carries no implicit compatibility promise. Reader compatibility is determined only by exact schema IDs and versions. This makes `1.1.0` an unambiguous policy edition rather than a claim that the schema change is backward compatible.

The mutable `policy_status` field is removed from the immutable Policy object. Candidate state belongs only in the separate freeze metadata. `ADOPTED_PENDING_ACTIVATION`, `ESTABLISHED_WITHIN_MANIFEST_SCOPE`, `SUSPENDED`, `REVOKED` and `SUPERSEDED` are derived Registry states, not Policy JSON fields.

## 3. Invariants preserved

The frozen body preserves the existing governance boundaries:

- Model B does not require a prior Product Owner or prior Policy approver; the first signed Founder Genesis Declaration is constitutive.
- No Founder Claimant authority is effective before final establishment; self-establishment remains a bounded assumption, not an external appointment or legal-ownership claim.
- User retains product decisions and explicit approvals; Supervisor has no execution authority; Daemon remains Stagent's authoritative lifecycle owner.
- Runtime User Authority remains separately bound per runtime project.
- Scope remains deny-by-default; repository administration, repository presence and commit history do not prove IP ownership or third-party rights.
- Initial Anchor, BPR, Final Anchor and state recognition remain separate, ordered stages; a receipt is never included in its own anchor payload.
- No implementation, repository mutation, PR creation, PR approval, merge or release authority is inferred.

## 4. Freeze boundary and remaining non-freeze work

**Frozen:** normative content of the local readable JSON candidate named below.

**Not frozen or not performed:**

1. RFC 8785 canonical JCS byte generation and dual-independent-implementation comparison.
2. Policy 1.1.0 domain-separated signing-grade digest calculation.
3. Ed25519/JCS signature-profile implementation, test vectors, key handling and independent interoperability verification.
4. Executable Schema 2 / Predicate Schema 2 files and independent validator conformance.
5. NEG-01 through NEG-64 implementation and execution; the R1 38/39 documentation discrepancy still must be corrected in the R1 test materials before a final test-count claim.
6. End-to-end Registry implementation, external checkpoint/mirror provisioning and recovery test.
7. Downstream Declaration, Scope, E0/E1, BPR, T, Anchor and State Recognition artifact updates.
8. Human approval, Genesis Declaration signing, external anchor creation or authority establishment.

The R2 checklist's proposed 15-minute challenge TTL and the BP-18 hard age caps are frozen as conservative Policy limits. If a real conforming source cannot meet them, verification blocks; a verifier cannot widen them.

## 5. Local artifacts

- Frozen readable Policy body: `Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_FROZEN.json`
- Freeze metadata sidecar: `Stagent_R7_Bootstrap_Policy_v1.1.0_Candidate_R2_Freeze_Metadata.json`

The Policy JSON intentionally contains no mutable `policy_status`, no Policy digest, and no signature or anchor receipt. It is a frozen local candidate body, not an adopted or signed Policy.

## 6. Final status

`FROZEN_CANDIDATE_BODY / NOT_APPROVED / UNSIGNED / UNADOPTED / NO_AUTHORITY_ESTABLISHED / NO_REPOSITORY_MUTATIONS`
