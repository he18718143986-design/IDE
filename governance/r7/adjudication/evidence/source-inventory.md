# R-7 Normative Adjudication — Source Inventory and Evidence Register

**Status:** Initial register; source-level review incomplete  
**Baseline:** main@580aa56c75c6aeb6a9026bbba976424652720a19  
**Project ledger:** [Issue #810](https://github.com/he18718143986-design/IDE/issues/810)

## 1. Source families to inspect

| Source family | Required inspection | Relevant packages |
|---|---|---|
| Policy v1.1.0 JSON and canonical bytes | Exact candidate path, commit, JSON pointers, canonicalization, digest formula | A, B, C, D, E |
| Policy schemas / Document and Predicate Schemas | All schema files, versions, content digests, compatibility, local refs | A, B, D, E |
| Schema Version Matrix and Policy Version Matrix | Tuple interpretation, candidate revision, compatibility, activation semantics | A, D, E |
| Crosswalk | Source-to-schema/record mappings, field paths, consumers, completeness | A, D |
| Registry protocol / event schemas | Writer authority, append-only semantics, identity, sequence, state transitions | A, B, C, D, E |
| Fork Recovery | Mode-specific evidence, source lineage, recovery authority, history preservation | A, C, D, E |
| DAG | Allowed/forbidden edges, ordering, Freeze/Genesis/amendment dependencies | B, C, D, E |
| Source lock / provenance / archive manifests | Fixed commits, archive identity, ordered parts, payload hashes, reproducibility | A, D, E |
| Founder Genesis Declaration / E0 contracts | Required fields, signature binding, candidate/package/schema references, authority/timing | B, C, D |
| Amendment and supersession provisions | Version succession, correction, revocation, supersession, recovery, retention | B, C, E |
| State model and activation gates | Candidate, Freeze, adoption, Genesis, activation, Trust Root, amendment states/events | B, C, D, E |

This is a retrieval checklist, not a declaration that every listed artifact is normative.

## 2. Fixed project references currently recorded

Verify exact files at these refs before relying on their content.

- Repository: https://github.com/he18718143986-design/IDE
- Review branch base: main@580aa56c75c6aeb6a9026bbba976424652720a19
- Issue #810: https://github.com/he18718143986-design/IDE/issues/810
- PR #806: https://github.com/he18718143986-design/IDE/pull/806
  - Head branch: r7/candidate-r2.2.5-normative-traceability
  - Head SHA: 12f075be44200dba942164047848cbb2ecddda25
- PR #809: https://github.com/he18718143986-design/IDE/pull/809
  - Head branch: r7/candidate-r2.2.6-materialized
  - Head SHA: 89154c84e5c93578d24ac89adf65d6ff4167c27c
  - Source-overlay SHA: fa42515a798f4a6bf54b17364a293b09cc1e579f
  - Archive SHA-256: dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c

## 3. Evidence record format

For each item, record:
- Evidence ID and work package(s).
- Claim supported or challenged.
- Source type: normative / candidate artifact / Git metadata / CI / test / external attestation / project ledger.
- Exact repository path or external artifact identifier.
- Immutable ref (commit SHA, artifact ID, version).
- Blob SHA / SHA-256 / signature digest as applicable.
- Exact section, JSON pointer, line range, or record key.
- Acquisition and verification method.
- Result and limitations.
- Independent reproducibility instructions.
- Reviewer and review timestamp, if actually evidenced.

## 4. Evidence quality rules

- Prefer source bytes and immutable commits over mutable branch names.
- Keep candidate archive digest distinct from Policy digest, Schema content digests, Crosswalk digest, and Genesis signature digest.
- Record positive and negative evidence; do not omit failed assertions.
- Distinguish automated structural checks from normative interpretation and real-world identity/authority evidence.
- Do not represent fixtures or static declarations as actual human, Witness, Anchor, signature, or Registry events.
- A successful CI run proves only the checks actually executed against the commit actually tested.
- Record absent or inaccessible sources as NOT VERIFIED, not as proof that a requirement does not exist.


## 5. Direct source extraction and verification — 2026-12-27

R2.2.6 GitHub Actions materialization artifact `17964317412` was downloaded and extracted. The inner candidate ZIP SHA-256 was recomputed as `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`; all 159 package payload checksum entries verified.

- Policy canonical bytes: 129,991 bytes.
- Policy canonical SHA-256: `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`.
- Recomputed domain-separated Policy digest: `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`.
- Schema version matrix SHA-256: `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`.
- Model B Selection Record Schema SHA-256: `44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69`.

Directly inspected package paths include Policy JSON, Schema matrix, Model B Schema, Founder Genesis Declaration Schema, E0/E1 Schemas, Initial/Final Anchor Schemas, Registry event/snapshot Schemas, Fork Recovery Schema, Crosswalk, DAG and upstream source lock. Policy JSON pointers include `/bootstrap`, `/constitution`, `/roles`, `/service_engagement`, `/witness_rules`, `/amendment_and_supersession`, `/effective_time`, `/registry_protocol`, `/state_model`, `/initial_genesis_anchor`, `/record_schema_catalog`, and `/artifact_contracts`.

The parent R2.2.5 archive was not separately re-extracted for a fresh byte-for-byte comparison in this pass. Parent lineage and Policy identity were checked against the fixed parent commit/archive digest, R2.2.5 Policy-Identity record, and R2.2.6 inherited-source declarations. This evidence does not constitute Policy Freeze or Genesis adoption.
