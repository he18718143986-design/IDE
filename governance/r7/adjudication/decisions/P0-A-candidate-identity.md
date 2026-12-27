# P0-A — Candidate Identity

**Initial status:** NOT VERIFIED  
**Final adjudication:** Pending  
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

- Normative sources and exact refs: Pending
- Interpretation: Pending
- Counter-interpretation: Pending
- Reproducible evidence: Pending
- Findings: Pending
- **Adjudication:** NOT VERIFIED
- Downstream impact: P0-D and P0-E cannot pass until adopted identity is unambiguous.
