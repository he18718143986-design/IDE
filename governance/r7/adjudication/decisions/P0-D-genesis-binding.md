# P0-D — Genesis Binding

**Initial status:** NOT VERIFIED  
**Final adjudication:** Pending  
**Dependencies:** P0-A (candidate identity), P0-B (Freeze), P0-C (authority)

## 1. Controlling question

Does the Genesis Declaration, its schema, signature contract, and required linked records uniquely bind the exact frozen normative candidate and every dependency Genesis is intended to adopt?

## 2. Required binding dimensions

Inspect whether Genesis binds, directly or through mandatory immutable references:

- Policy ID, version, canonical digest, and digest algorithm;
- Document Schema and Predicate Schema versions and exact content/inventory identity;
- candidate revision and archive/package SHA-256;
- source commit, overlay, provenance lock, ordered part manifest, and payload inventory;
- Crosswalk identity/digest;
- Registry, Fork Recovery, DAG, and other normative dependency identities;
- declaration bytes, signer identity/credential binding, signature algorithm, and signature;
- required Witness/Anchor/Registry evidence and correct sequencing.

Do not assume every item must be a literal Genesis field if the normative design provides a mandatory, verifiable chain of references. Prove that chain from schemas, Policy clauses, Crosswalk, and DAG.

## 3. Required source checks

- Founder Genesis Declaration schema and required fields.
- E0 schema and policy/schema reference contracts.
- Signature and detached-signature rules.
- Crosswalk and DAG paths from Genesis to candidate/package/schema identity.
- Registry genesis event fields and append-only sequence/digest binding.
- Whether package sidecars, source commits, or archive hashes are signed, anchored, or referenced by a mandatory Genesis-bound record.
- Whether a same-version Schema can have different bytes without invalidating Genesis identity.

## 4. Inherited lead from Issue #810 — not adjudicated

Issue #810 reports that inspected Founder Genesis Declaration/E0 contracts bind Policy identity/digest and Schema version strings but do not visibly require a complete candidate archive or Schema-inventory digest. It also reports that Policy digest covers canonical Policy JSON, not the entire ZIP or every Schema file.

Recheck the full required-reference chain before deciding whether this is a defect or whether another mandatory artifact supplies the missing binding.

## 5. Required adjudication

Demonstrate that an independent verifier can start from the signed Genesis Declaration and deterministically recover the one exact normative artifact set adopted, with all digests and references checked. If not, identify the ambiguity and lifecycle consequence.

## 6. Decision record

- Normative sources and exact refs: Pending
- Binding graph: Pending
- Counter-interpretation: Pending
- Reproducible verification: Pending
- **Adjudication:** NOT VERIFIED
- Genesis adoption claim: Not established by this work package yet


## 8. Independent source adjudication — 2026-12-27

**Final result: BLOCKED.**

The Genesis contract does bind the exact Policy object and the evidence package: BP-02 requires Policy ID/version, Document/Predicate Schema versions and the exact Candidate R2.2.5 Policy digest. Crosswalk `R7E-010` and `R7E-012` bind the Policy and E0 references by exact digest equality. The Founder Genesis Declaration Schema requires `bootstrap_policy_ref`, `scope_manifest_ref`, and `e0_ref`. The Initial Anchor contract binds Policy canonical bytes/digest, Scope Manifest, E0, declaration bytes, signature and E1.

However, the mandatory Genesis/E0/Initial Anchor fields do not require the candidate archive SHA-256, source commit, complete Schema-inventory digest, individual Schema content digests, or Crosswalk digest. The Policy `record_schema_catalog` lists Schema filenames and version pair only. E0's fixed `included_artifact_types` excludes a Schema inventory or candidate archive. The Initial Anchor's `e0_component_digest_set` permits arbitrary digest keys but does not require any Schema/package keys. A ZIP sidecar or source lock is not thereby signed or anchored.

**Consequence:** an independent verifier can recover the exact Policy JSON from the Genesis-bound Policy digest, but cannot prove from mandatory Genesis-bound references which exact bytes of every Schema file and which complete candidate package were adopted. This is material because R2.2.6 changes a catalogued Schema's required-field contract without changing Policy digest or Schema version.

Counter-interpretation: an optional E0 component-digest entry or sidecar could carry the missing digest. But optional, unmandated inclusion is not a verifiable normative requirement.

No new binding design is authorized by this adjudication. A future authorized candidate must provide a mandatory, deterministic binding chain for the exact candidate, Schema inventory and normative dependencies. No Genesis has been signed.
