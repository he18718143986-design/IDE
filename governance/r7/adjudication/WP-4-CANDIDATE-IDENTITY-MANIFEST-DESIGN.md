# WP-4 — Candidate Identity Manifest Design

**Recommendation: Option C — Hybrid manifest commitment.**  
**Status: DESIGN ONLY / NOT NORMATIVE / NOT AUTHORIZED FOR IMPLEMENTATION.**

## 1. Design objective

Provide one deterministic, independently reconstructible identity object that closes over the exact normative artifact set, while keeping evidence-only packaging extensions distinct from normative content changes.

The manifest is not itself a Policy amendment, Freeze, Genesis adoption, or authorization instrument.

## 2. Options compared

| Criterion | A — One manifest digest | B — Explicit component digests in Genesis | C — Hybrid |
|---|---|---|---|
| Genesis field count | Low | High and grows with artifact families | Moderate |
| Extensibility | High if manifest schema is versioned | Low; Genesis schema changes per family | High with stable manifest envelope |
| Human auditability | Requires opening manifest | Strong at declaration level | Strong for critical roots plus manifest |
| Omission risk | Closed inventory schema required | Required fields must enumerate every family | Both manifest closure and critical roots |
| Canonicalization | Central manifest profile | Each component needs rules | Manifest profile plus component rules |
| Algorithm agility | Explicit profile; migration needs rules | Repeated per field | Profile plus critical digest algorithm |
| Recursive reference risk | Must prohibit or resolve cycles | Lower, but references can still cycle | Manifest closes references and forbids cycles |
| Best fit | Compact machine verification | Small fixed artifact set | Evolving multi-artifact governance package |

## 3. Recommended hybrid envelope

Proposed conceptual structure (illustrative; not a schema):
- manifest_type and immutable manifest_version;
- candidate_id, parent_candidate_id, candidate classification;
- policy_identity: Policy ID/version, canonicalization profile, canonical Policy SHA-256, domain-separated Policy Digest;
- schema_inventory: separate Document and Predicate inventories, each with stable artifact type, declared version, normalized relative path, byte length, raw SHA-256, and inventory digest;
- normative_dependencies: Crosswalk, Registry protocol/schema, Fork Recovery rules/schema, DAG, and every other Policy-designated normative artifact, each with exact content digest;
- provenance: source commit, source manifest, overlay/materialization identity, ordered archive parts and payload inventory;
- package_identity: archive format/profile, exact archive SHA-256 and byte length;
- evidence_extensions: separately typed non-normative audit/test/log additions, never silently included as normative dependencies.

## 4. Deterministic rules required

1. Canonicalization profile is named and versioned; do not assume generic JSON canonicalization without defining allowed values and number/string behavior.
2. Inventory entries are sorted by a specified bytewise key (for example artifact type then normalized relative path); duplicate keys are invalid.
3. Every normative artifact has one stable type, path, byte length, and raw-byte digest. Version labels are metadata and never substitute for digest identity.
4. Inventory is closed: every required catalogued artifact appears exactly once; no unrecognized normative artifact may be silently omitted.
5. null, absent, empty list, and empty object have distinct explicitly defined meanings; mandatory values cannot be omitted or represented as null.
6. References are relative identifiers resolved only within the manifest closure; external URLs are provenance hints, not content identity.
7. Cycles are rejected; recursive references terminate in content-addressed leaves.
8. Domain separation identifies manifest type/version before canonical bytes are hashed.
9. Digest algorithm is explicit. Algorithm migration creates a new manifest identity and preserves the old digest and verification method.
10. Archive digest is calculated over exact distributed bytes; it is not interchangeable with normative-content digest.
11. Evidence-only extension has a separate digest/namespace and must not alter normative identity unless a normative artifact changes.
12. A normative byte change changes the artifact digest and manifest digest, even if a version label is mistakenly retained; policy validation must reject illegal version reuse.

## 5. Genesis binding proposal

Under Option C, Genesis would bind the Candidate Identity Manifest digest as the closed normative inventory root and selected critical roots directly (at minimum Policy Digest and Schema Inventory Digest). The Initial Anchor would bind the declaration/signature and the same manifest digest. E0 would include the manifest identity in its frozen artifact set, subject to prospective authorized contract change.

The exact mandatory fields and whether archive bytes or only normative payload bytes are adopted must be decided by normative authority, not by this design document.

## 6. Identity distinctions

Policy Digest ≠ Schema Inventory Digest. Normative content digest ≠ Candidate Archive SHA-256. Source commit ≠ content digest. Evidence bundle digest ≠ normative candidate identity. GitHub branch/PR identity ≠ immutable candidate identity. A manifest commit does not itself constitute Freeze or Genesis adoption.

## 7. Compatibility and migration

The manifest envelope must declare its schema version. Legacy Genesis records lacking this manifest cannot be retroactively upgraded or represented as having bound data they did not bind. Existing Genesis history remains under its original contract; a new binding requirement applies prospectively through an authorized candidate/version and establishment path.

**Recommendation:** adopt Option C for further normative design review. This does not select a formal candidate, authorize new mandatory Genesis fields, or authorize implementation.

## 8. Corrected dependency and digest graph — authoritative design clarification

The recommended Option C must not create self-reference between the Manifest and the distribution ZIP, or a cycle among Manifest, E0, Genesis and Anchor. This is a design proposal, not an existing normative contract.

```mermaid
flowchart TD
  AUTH["Authorized artifact-classification source"]
  FILES["Exact normative artifact bytes"]
  INV["Closed Normative Inventory"]
  M["Candidate Identity Manifest"]
  NPD["Normative Payload Digest"]
  E0["E0 Freeze Record"]
  GEN["Genesis Declaration + signature"]
  ANCH["Initial Anchor"]
  ZIP["Distribution archive bytes"]
  ATTEST["Separate Archive Attestation"]

  AUTH --> INV
  FILES --> INV
  INV --> M
  M --> NPD
  NPD -->|"already-computed identity"| E0
  NPD -->|"mandatory manifest reference"| GEN
  E0 -->|"E0 reference"| GEN
  GEN --> ANCH
  NPD -->|"same identity commitment"| ANCH
  FILES --> ZIP
  ZIP --> ATTEST
  ATTEST -->|"archive SHA-256 + length"| GEN
```

Rules implied by this acyclic proposal:
- The Manifest commits to normative payload bytes and a closed inventory; it does not contain the digest of an archive that itself contains the Manifest.
- Distribution archive SHA-256 is computed over exact archive bytes and recorded in a separate Archive Attestation. It is not interchangeable with the normative payload digest.
- E0 references the already-computed Manifest identity. The Manifest does not reference E0, Genesis, signature, Anchor, Registry events or downstream records.
- Genesis references the same Manifest identity and E0. Initial Anchor commits to that same identity through its declaration/manifest component contract.
- E0, Genesis, signature, Anchor and Registry evidence are downstream of the Manifest and excluded from its normative payload inventory.
- The authoritative source defining normative inventory must be external to, or prior to, the Manifest. The Manifest cannot certify its own completeness.

This graph is a candidate design to test. It does not select final field names, algorithms, schema shape or authorization path.
