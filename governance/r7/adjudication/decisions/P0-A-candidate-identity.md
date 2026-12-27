# P0-A — Candidate Identity

**Initial status:** NOT VERIFIED  
**Final adjudication:** C — UNRESOLVED (P0-A BLOCKED)  
**Dependencies:** P0-C (authority/source), P0-D (Genesis binding), P0-E (successive identity)

## 1. Controlling question

Does the existing R-7 normative framework uniquely identify the normative candidate and every artifact whose contents affect its meaning, validation, compatibility, or adoption?

## 2. Required distinctions

Examine separately:

- **Policy Identity:** Policy ID, version, canonical bytes, digest algorithm/domain separation, and exact Policy object.
- **Schema Identity:** Document Schema and Predicate Schema versions plus immutable content identity for every relevant Schema file and the complete Schema inventory.
- **Candidate Identity:** candidate revision, parent lineage, source commit, overlay, archive, ordered parts, payload manifest, and archive digest.
- **Dependency Identity:** Crosswalk, Registry contracts, Fork Recovery, DAG, source locks, and other normative dependencies.

Do not assume equal version strings imply equal bytes or that a Policy digest covers Schema files or the candidate ZIP.

## 3. Required source checks

- Policy version matrix versus Schema version matrix for the same tuple.
- Candidate revision labels and normative/evidence-only child semantics.
- Schema catalog completeness and exact Schema byte digests.
- New required fields and version-compatibility rules.
- Crosswalk, Registry, Fork Recovery, DAG, and source-lock references to the selected candidate.
- Archive reconstruction, manifests, part ordering, payload hashes, and immutable source lineage.

## 4. Inherited lead from Issue #810 — not adjudicated

Issue #810 reports that Policy 1.1.0 / Document Schema 2 / Predicate Schema 2 is described as Candidate R2.2.5 in the Policy matrix but Candidate R2.2.6 in the Schema matrix. It also reports that R2.2.6 adds required decision_time_precision to a Schema still labeled version 2, while the Policy digest remains unchanged.

Recheck these statements against exact source bytes and commits. They are not the final P0-A finding.

## 5. Required adjudication

Record whether the sources establish one unique identity tree, whether any artifact can vary without changing a required identity/digest, and whether R2.2.6 is a normative revision or packaging/evidence child under the existing Policy.

Do not select either interpretation without source-grounded reasoning and the authority analysis in P0-C. Do not rewrite R2.2.5 or R2.2.6 or create R2.2.7 as part of this review.

## 6. Decision record

- Normative sources and exact refs: Policy JSON `/registry_protocol/version_matrix/1`, `/required_genesis_package`, `/artifact_contracts/nodes/P`, `/artifact_contracts/records/P`, `/record_schema_catalog`, `/amendment_and_supersession/before_establishment`, `/predicate_schema/acceptance_conditions/BP-17_ALL_PACKAGE_DIGESTS_AND_VERSIONS_CONSISTENT`; R2.2.6 `CANDIDATE-SOURCE-MANIFEST.json`, `materialization-audit.json`, `CANDIDATE-REVISION.json`, `schemas/model-b-selection-record.schema.json`, and `schemas/schema-version-matrix.json`.
- Interpretation: Policy Identity is unchanged; Schema content changes under the same declared 2/2 pair; archive bytes are distinct; the Policy and Schema Version Matrices conflict on the candidate represented by the tuple.
- Counter-interpretation: R2.2.6 may be an evidence child, or may be intended as a distinct normative package revision; neither classification is supported as a complete authorized result under the current Policy.
- Reproducible evidence: [WP-1 archive reconstruction](../WP-1-IMMUTABLE-SOURCE-RECONSTRUCTION.md) and [WP-2 three-layer identity adjudication](../WP-2-THREE-LAYER-IDENTITY-ADJUDICATION.md).
- Findings: Policy Identity PASS; Schema Identity BLOCKED; Candidate archive-byte identity PASS; normative Candidate Identity BLOCKED.
- **Adjudication:** C — UNRESOLVED
- Downstream impact: P0-D and P0-E cannot pass until adopted identity is unambiguous.

 
## 7. Independent source adjudication — 2026-12-27

**Final result: BLOCKED.** Sub-findings: Policy Identity value PASS; Schema Identity BLOCKED; normative Candidate Identity BLOCKED; archive-byte identity PASS.

The R2.2.6 Actions materialization artifact `17964317412` was downloaded and extracted. Its inner ZIP SHA-256 was recomputed as `dedfdebfb8ddd51e58f780b81ef3384dd060f008c51126a1382455984efc759c`; all 159 entries in the package's `PACKAGE-SHA256SUMS.txt` verified. The source manifest at `governance/r7/candidates/R2.2.6/CANDIDATE-SOURCE-MANIFEST.json` identifies parent source commit `12f075be44200dba942164047848cbb2ecddda25`, parent archive SHA-256 `271f645fd3c40af13788554fb700fd121fe3fedcd2579b2c765d7f53098eaf8c`, and the R2.2.6 overlay. The R2.2.6 source-overlay commit is `fa42515a798f4a6bf54b17364a293b09cc1e579f`; materialization closeout commit is `89154c84e5c93578d24ac89adf65d6ff4167c27c`.

The extracted Policy canonical bytes are 129,991 bytes, SHA-256 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`. Recomputing the declared domain-separated formula produces Policy digest `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`. The R2.2.5 branch's `Policy-Identity.txt` reports the same canonical SHA and Policy digest. R2.2.6 README and source manifest say Policy JSON/canonical bytes/digest are inherited unchanged; the parent archive itself was not separately re-extracted for a fresh byte-for-byte comparison in this review.

The contradiction is directly present in the extracted candidate:
- Policy JSON `/registry_protocol/version_matrix/1/interpretation`: Candidate R2.2.5 only after explicit signed adoption and all activation gates.
- Schema matrix `schemas/schema-version-matrix.json`: the same `(1.1.0, 2, 2)` tuple is `CANDIDATE_R2_2_6`, `candidate_revision: R2.2.6`.
- Policy `/record_schema_catalog` lists Schema filenames and version pair but no per-Schema content digests.
- Model B Schema SHA-256 is `44b384f7dbd509637ce44978c877200ace8c6968e02edb232c8200ffb96f8c69`; its `required` list adds `decision_time_precision` while retaining Schema 2.
- Schema matrix SHA-256 is `f023a43ea2b27b476011eb6b78e9f06d6264cefb4965fa91a68d8692398906e4`.

**Interpretation:** the R2.2.6 ZIP has a unique package identity, but the normative identity of the Policy/Schema tuple is inconsistent. Treating R2.2.6 as an evidence/package child is plausible, but the required Schema change affects validation semantics and the Schema matrix itself claims R2.2.6. Treating it as a new normative candidate is also plausible, but the Policy matrix and Policy digest were not revised.

No path is selected here. A competent normative disposition must either retain R2.2.5 as the sole normative candidate and justify/reclassify the Schema change, or publish a new immutable normative candidate with coherent Policy/Schema/Candidate identities and regenerated digests. Do not weaken the inventory assertion, rewrite R2.2.5/R2.2.6, or create R2.2.7 by inference.

**Updated limit after WP-1:** the current R2.2.5 parent archive was independently reconstructed from all fourteen remote Git blobs and its SHA-256 recomputed; the digest matched the exact parent pinned by R2.2.6. The earlier local R2.2.5 archive variant `40ae2…` remains unavailable as bytes, and its 151-to-164 payload-count difference remains unresolved. No Genesis adoption or live Registry evidence exists. See [WP-1](../WP-1-IMMUTABLE-SOURCE-RECONSTRUCTION.md).


## 8. WP-2 three-layer identity adjudication

**Classification: C — UNRESOLVED.** Policy Identity is the same; Schema content changed under the same declared 2/2 pair; archive-byte identities are distinct and reproducible; the Policy matrix and required Genesis package still name Candidate R2.2.5 while the R2.2.6 Schema Version Matrix names R2.2.6. The evidence supports neither a pure evidence-only child classification nor an authorized distinct normative candidate under the unchanged Policy. P0-A remains BLOCKED. See the [full WP-2 adjudication](../WP-2-THREE-LAYER-IDENTITY-ADJUDICATION.md).


## 9. Independent follow-up after WP-1 closure

A fresh archive-to-archive comparison and package-local Draft 2020-12 validation check confirmed the P0-A disposition:

- Raw Policy JSON is byte-identical across the selected R2.2.5 and R2.2.6 archives (156,754 bytes; SHA-256 `c57a333d5b69255f869edbefb0d09116d92669e3b402c5d4158e664dcaa32d22`). Canonical Policy bytes are also identical (129,991 bytes; SHA-256 `9e505779f93804141b291de43a70b4c8b7bb2b0bf808711a090d3fac5d0c41fb`), and the domain-separated Policy Digest recomputes to `7de7f1ee6731c199ed9b85b625e57f6f242414503abc771228ca219ddbb2e1c0`.
- The Policy catalog's 29 Schema-directory entries exactly match the 29 actual files in both packages. Two catalogued files change; 27 remain byte-identical.
- The Model B Schema adds required `decision_time_precision` while retaining Schema version 2. A package-local validator with local reference resolution confirms that the same record is accepted by one Schema and rejected by the other depending on presence of that field.
- The Schema Version Matrix changes the candidate mapping for the unchanged `(1.1.0, 2, 2)` tuple from R2.2.5 to R2.2.6. The Policy version matrix, required Genesis package, and DAG P artifact declarations remain on R2.2.5.
- The current R2.2.5 parent and R2.2.6 output archive bytes are independently identified; earlier same-label R2.2.5 archive variants remain historical unresolved leads.

The pre-establishment correction rule is the applicable Policy path for this unadopted state: material correction requires a new package version, new signature, and new Initial Genesis Anchor. The post-establishment supersession-record rule is not imported into this pre-establishment finding. The absence of a Genesis signature/Anchor at draft stage is not itself treated as proof of candidate invalidity.

**P0-A remains BLOCKED; R2.2.6 remains C — UNRESOLVED.** This is an identity adjudication only; it does not decide P0-D, authorize a candidate revision, or authorize Policy freeze, Genesis signing, Trust Root establishment, or implementation.
