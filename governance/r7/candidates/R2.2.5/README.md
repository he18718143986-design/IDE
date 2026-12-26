# Stagent R-7 — Policy v1.1.0 Candidate R2.2.5

**Candidate revision:** `R2.2.5`  
**Parent:** Candidate `R2.2.4` (preserved byte-for-byte)  
**Policy version:** `1.1.0`  
**Document Schema / Predicate Schema:** `2 / 2`  
**Candidate status:** `DRAFT_UNSIGNED_UNADOPTED_NOT_FROZEN`  
**Trust root:** `NOT_ESTABLISHED`  
**Implementation authorization:** `NONE`

## Scope of this child

R2.2.5 is regenerated from the authoritative R2.2.4 archive selected in `audits/R2.2.4-PARENT-LINEAGE-RESOLUTION.md`. It inherits the mandatory persistent bidirectional Registry identity indexes, the `FORKED`/freeze collision disposition, and the strict phase-bound typed/mutually-exclusive Fork Recovery modes. It also retains the R2.2.5 source-traceability corrections for R7E-001, R7E-008, and R7E-010 through R7E-014.

### Corrected Crosswalk sources

- `R7E-001`: cites R2.2 `§2.1 Bounded scope` and v1.0.0 `scope_rules` by exact JSON Pointer; it no longer misidentifies R2.2 `§5.2` as a Project Scope Manifest section.
- `R7E-008`: cites R2.2 `§6.3 E0` and v1.0.0 `BP-08`. PR #804 README lines 22–28 is separately locked as contextual dependency rationale only, not as normative Policy text.
- `R7E-010`: cites v1.0.0 `BP-02` and R2.2 `§6.4 D and SIG`.
- `R7E-011`: cites R2.2 `§2.1` and `§6.4`, and v1.0.0 Scope Manifest rules / `BP-14`.
- `R7E-012`: cites R2.2 `§6.3` and `§6.4`, and v1.0.0 `BP-17`.
- `R7E-013`: cites v1.0.0 `BP-03` / `BP-10` and R2.2 `§6.4`.
- `R7E-014`: cites R2.2 `§6.2` / `§6.4` and v1.0.0 `BP-06` / `BP-09` / `BP-10`.

The corrected text is mirrored in both `policy/Policy-v1.1.0-Candidate-R2.2.5.json` (`artifact_contracts.edge_contracts`) and `crosswalk/DAG-to-Policy-Artifact-Contract-Crosswalk.json`, and in the readable Crosswalk Markdown. The source lock binds the R2.2 Policy member to its preserved archive hash, v1.0.0 readable/canonical JSON hashes and JSON Pointers, the PR #804 DAG blob, and the PR #804 README Git blob at the exact head commit.

## Candidate lineage and integrity

The authoritative Candidate R2.2.4 baseline archive is preserved under `preservation/candidate-r2.2.4/` with SHA-256 `d02b70d75d0f280a5225b5f985e7e6ac40ba56e63e830ec7b694d57d35d6dda9`. The superseded alternate R2.2.4 archive is preserved separately under `preservation/candidate-r2.2.4-alternate/` with SHA-256 `1b026ea782476d243537fe5c27134e5c53b7b45bc458a158590f1af53257cdea`. The selected parent's canonical Policy bytes, file SHA-256 and Policy digest are recorded in the source lock. Its independent review was `PASS_FOR_SEPARATE_NORMATIVE_FREEZE_DECISION`; this is not a freeze or adoption decision.

R2.2.5 recomputes its own Policy canonical bytes, canonical SHA-256 and domain-separated digest after the corrected edge source references and candidate labels are incorporated. See `policy/Policy-v1.1.0-Candidate-R2.2.5.digest.txt`. The Policy digest is distinct from the package ZIP SHA-256.

## Package contents

- `policy/` — R2.2.5 Policy JSON, canonical JSON, digest manifest and readable Policy.
- `crosswalk/` — DAG v2, corrected 64-edge Crosswalk and immutable upstream-source lock.
- `schemas/`, `tools/`, `tests/` — strict Registry/Fork Recovery Schema 2 contracts and validators inherited from the selected parent, plus candidate-specific paths/metadata and the expanded 197-case negative suite.
- `audits/` — inherited R2.2.4 evidence retained as historical records (rerun outputs are kept under `history-r2.2.4/`), plus the R2.2.5 source-traceability review.
- `preservation/` — authoritative R2.2.4 parent, superseded alternate R2.2.4 variant, and earlier historical packages retained byte-for-byte.

## Validation boundary

The source review verifies local source-document identities and section / JSON Pointer references. It does not verify the real external supersession signature, live Registry, human identity, GitHub account control, key custody, legal rights, Witness independence, or external Anchor services. The PR #804 README is contextual rationale, not an authority source.

No Policy freeze, adoption, Genesis signing, trust-root establishment, implementation authorization, external Registry operation, external anchoring, runtime acceptance or release is conferred by this candidate or its local tests.
