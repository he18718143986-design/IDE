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
